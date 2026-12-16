// SPDX-License-Identifier: GPL-3.0-or-later
// Bảo dưỡng / sửa chữa: phiếu bảo dưỡng giữ lịch xe như một đơn thuê (BR-18).
import type { MaintenanceDoneInput, MaintenanceInput } from '@carrental/shared';
import type { z } from 'zod';
import type { Row } from '../db/database.ts';
import { requireBranch, type Actor, type AppContext } from '../core/context.ts';
import { badRequest, conflict, notFound } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { getAsset } from './assets.ts';
import { moveHold, placeHold, releaseHold } from './holds.ts';

function dto(r: Row) {
  return {
    id: r.id as string,
    code: r.code as string,
    assetId: r.asset_id as string,
    plate: r.plate as string,
    typeName: r.type_name as string,
    branchId: r.branch_id as string,
    kind: r.kind as string,
    title: r.title as string,
    status: r.status as 'planned' | 'in_progress' | 'done' | 'cancelled',
    startAt: r.start_at as number,
    endAt: r.end_at as number,
    startedAt: r.started_at as number | null,
    doneAt: r.done_at as number | null,
    vendor: r.vendor as string | null,
    estimatedCostMinor: r.estimated_cost_minor as number,
    costMinor: r.cost_minor as number,
    odometerKm: r.odometer_km as number | null,
    note: r.note as string | null,
    cancelReason: r.cancel_reason as string | null,
    createdAt: r.created_at as number,
  };
}
const SELECT = `SELECT m.*, a.plate, a.branch_id, t.name AS type_name FROM maintenance_orders m JOIN assets a ON a.id = m.asset_id JOIN asset_types t ON t.id = a.type_id`;

export function listMaintenance(ctx: AppContext, actor: Actor, f: { status?: string; assetId?: string; branchId?: string }) {
  const where = ['m.store_id = ?'];
  const params: any[] = [ctx.storeId()];
  const branch = actor.branchId ?? f.branchId;
  if (branch) {
    where.push('a.branch_id = ?');
    params.push(branch);
  }
  if (f.status) {
    const st = f.status.split(',');
    where.push(`m.status IN (${st.map(() => '?').join(',')})`);
    params.push(...st);
  }
  if (f.assetId) {
    where.push('m.asset_id = ?');
    params.push(f.assetId);
  }
  return ctx.db.all<Row>(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY CASE m.status WHEN 'in_progress' THEN 0 WHEN 'planned' THEN 1 ELSE 2 END, m.start_at DESC LIMIT 500`, ...params).map(dto);
}

function load(ctx: AppContext, actor: Actor, id: string): Row {
  const r = ctx.db.get<Row>(`${SELECT} WHERE m.id = ? AND m.store_id = ?`, id, ctx.storeId());
  if (!r) throw notFound('Phiếu bảo dưỡng');
  requireBranch(actor, r.branch_id);
  return r;
}

export function createMaintenance(ctx: AppContext, actor: Actor, input: z.infer<typeof MaintenanceInput>) {
  return ctx.db.tx(() => {
    const a = getAsset(ctx, actor, input.assetId);
    if (a.state === 'retired') throw conflict('ASSET_RETIRED', 'Xe đã ngừng khai thác');
    const id = uuidv7();
    const code = ctx.nextDocNo('BD');
    const now = ctx.now();
    ctx.db.run(
      `INSERT INTO maintenance_orders(id, store_id, asset_id, code, kind, title, status, start_at, end_at, vendor, estimated_cost_minor, note, created_by, created_at, updated_at)
       VALUES (?,?,?,?,?,?,'planned',?,?,?,?,?,?,?,?)`,
      id,
      ctx.storeId(),
      a.id,
      code,
      input.kind,
      input.title,
      input.startAt,
      input.endAt,
      input.vendor ?? null,
      input.estimatedCostMinor,
      input.note ?? null,
      actor.userId,
      now,
      now,
    );
    // BR-18: giữ lịch xe, không cho đặt chồng; không đệm thời gian chuẩn bị.
    placeHold(ctx, a.id, 'maintenance', id, input.startAt, input.endAt, 0);
    ctx.audit(actor, 'maintenance.create', 'maintenance', id, { code, assetId: a.id, title: input.title });
    return dto(load(ctx, actor, id));
  });
}

/** Bắt đầu làm: khóa xe (trạng thái bảo dưỡng). Xe đang cho thuê thì chưa bắt đầu được. */
export function startMaintenance(ctx: AppContext, actor: Actor, id: string) {
  return ctx.db.tx(() => {
    const m = load(ctx, actor, id);
    if (m.status !== 'planned') throw conflict('BAD_STATUS', 'Phiếu không ở trạng thái chờ');
    const a = getAsset(ctx, actor, m.asset_id);
    if (a.state === 'on_rent') throw conflict('ASSET_ON_RENT', 'Xe đang cho thuê, chưa bảo dưỡng được');
    const now = ctx.now();
    if (now < m.start_at) moveHold(ctx, 'maintenance', id, m.asset_id, now, Math.max(m.end_at, now + 60_000));
    ctx.db.run("UPDATE maintenance_orders SET status = 'in_progress', started_at = ?, updated_at = ? WHERE id = ?", now, now, id);
    ctx.db.run("UPDATE assets SET state = 'maintenance', updated_at = ? WHERE id = ?", now, m.asset_id);
    ctx.audit(actor, 'maintenance.start', 'maintenance', id);
    return dto(load(ctx, actor, id));
  });
}

/** Hoàn tất: ghi chi phí, km, lịch bảo dưỡng kế tiếp; trả xe về sẵn sàng và giải phóng lịch. */
export function completeMaintenance(ctx: AppContext, actor: Actor, id: string, input: z.infer<typeof MaintenanceDoneInput>) {
  return ctx.db.tx(() => {
    const m = load(ctx, actor, id);
    if (m.status !== 'in_progress' && m.status !== 'planned') throw conflict('BAD_STATUS', 'Phiếu đã kết thúc');
    const a = getAsset(ctx, actor, m.asset_id);
    if (a.state === 'on_rent') throw conflict('ASSET_ON_RENT', 'Xe đang cho thuê');
    if (input.odometerKm != null && input.odometerKm < a.odometerKm) throw badRequest(`Số km (${input.odometerKm}) nhỏ hơn km hiện tại của xe (${a.odometerKm})`);
    const now = ctx.now();
    ctx.db.run(
      "UPDATE maintenance_orders SET status = 'done', started_at = COALESCE(started_at, ?), done_at = ?, cost_minor = ?, odometer_km = ?, note = COALESCE(?, note), updated_at = ? WHERE id = ?",
      now,
      now,
      input.costMinor,
      input.odometerKm ?? a.odometerKm,
      input.note ?? null,
      now,
      id,
    );
    ctx.db.run(
      "UPDATE assets SET state = 'ready', odometer_km = ?, next_service_km = COALESCE(?, next_service_km), next_service_at = COALESCE(?, next_service_at), updated_at = ? WHERE id = ?",
      input.odometerKm ?? a.odometerKm,
      input.nextServiceKm ?? null,
      input.nextServiceAt ?? null,
      now,
      m.asset_id,
    );
    releaseHold(ctx, 'maintenance', id, now > m.start_at ? now : undefined);
    ctx.audit(actor, 'maintenance.done', 'maintenance', id, { costMinor: input.costMinor });
    return dto(load(ctx, actor, id));
  });
}

export function cancelMaintenance(ctx: AppContext, actor: Actor, id: string, reason: string) {
  return ctx.db.tx(() => {
    const m = load(ctx, actor, id);
    if (m.status !== 'planned' && m.status !== 'in_progress') throw conflict('BAD_STATUS', 'Phiếu đã kết thúc');
    const now = ctx.now();
    ctx.db.run("UPDATE maintenance_orders SET status = 'cancelled', cancel_reason = ?, updated_at = ? WHERE id = ?", reason, now, id);
    if (m.status === 'in_progress') ctx.db.run("UPDATE assets SET state = 'ready', updated_at = ? WHERE id = ? AND state = 'maintenance'", now, m.asset_id);
    releaseHold(ctx, 'maintenance', id);
    ctx.audit(actor, 'maintenance.cancel', 'maintenance', id, { reason });
    return dto(load(ctx, actor, id));
  });
}

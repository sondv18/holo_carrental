// SPDX-License-Identifier: GPL-3.0-or-later
// Chi nhánh, loại xe (bảng giá), từng xe (tài sản) và giấy tờ xe.
import {
  REQUIRED_DOCS,
  normalizePlate,
  normalizeSearch,
  rentalPrice,
  type AssetDocInput,
  type AssetInput,
  type AssetStateInput,
  type AssetTypeInput,
  type BranchInput,
} from '@carrental/shared';
import type { z } from 'zod';
import type { Row } from '../db/database.ts';
import { canSeeBranch, requireBranch, type Actor, type AppContext } from '../core/context.ts';
import { badRequest, conflict, notFound } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { findConflicts } from './holds.ts';

// ---------------- Chi nhánh
export function listBranches(ctx: AppContext) {
  return ctx.db
    .all<Row>('SELECT * FROM branches WHERE store_id = ? ORDER BY code', ctx.storeId())
    .map((r) => ({ id: r.id as string, code: r.code as string, name: r.name as string, address: r.address as string | null, phone: r.phone as string | null, active: !!r.active }));
}

export function saveBranch(ctx: AppContext, actor: Actor, id: string | null, input: z.infer<typeof BranchInput>): string {
  return ctx.db.tx(() => {
    if (!id) {
      id = uuidv7();
      const code = `CN${String(ctx.db.get<Row>('SELECT COUNT(*) AS n FROM branches WHERE store_id = ?', ctx.storeId())!.n + 1).padStart(2, '0')}`;
      ctx.db.run('INSERT INTO branches(id, store_id, code, name, address, phone, active, created_at) VALUES (?,?,?,?,?,?,?,?)', id, ctx.storeId(), code, input.name, input.address ?? null, input.phone ?? null, input.active, ctx.now());
    } else {
      const r = ctx.db.run('UPDATE branches SET name = ?, address = ?, phone = ?, active = ? WHERE id = ? AND store_id = ?', input.name, input.address ?? null, input.phone ?? null, input.active, id, ctx.storeId());
      if (!r.changes) throw notFound('Chi nhánh');
    }
    ctx.audit(actor, 'branch.save', 'branch', id, input);
    return id;
  });
}

// ---------------- Loại xe
function typeDto(r: Row) {
  return {
    id: r.id as string,
    name: r.name as string,
    kind: r.kind as 'car' | 'motorbike' | 'other',
    seats: r.seats as number | null,
    transmission: r.transmission as 'auto' | 'manual' | null,
    fuel: r.fuel as 'gasoline' | 'diesel' | 'electric' | 'hybrid' | null,
    licenseClass: r.license_class as string | null,
    rateHourMinor: r.rate_hour_minor as number | null,
    rateDayMinor: r.rate_day_minor as number,
    rateWeekMinor: r.rate_week_minor as number | null,
    depositMinor: r.deposit_minor as number,
    kmPerDay: r.km_per_day as number | null,
    extraKmFeeMinor: r.extra_km_fee_minor as number,
    lateHourFeeMinor: r.late_hour_fee_minor as number | null,
    fuelFeePerPctMinor: r.fuel_fee_per_pct_minor as number,
    accessories: JSON.parse(r.accessories_json) as string[],
    active: !!r.active,
    assetCount: (r.asset_count ?? 0) as number,
  };
}
export type AssetTypeDto = ReturnType<typeof typeDto>;

export function listTypes(ctx: AppContext) {
  return ctx.db
    .all<Row>(
      `SELECT t.*, (SELECT COUNT(*) FROM assets a WHERE a.type_id = t.id AND a.state <> 'retired') AS asset_count FROM asset_types t WHERE t.store_id = ? ORDER BY t.active DESC, t.kind, t.name`,
      ctx.storeId(),
    )
    .map(typeDto);
}

export function getType(ctx: AppContext, id: string): AssetTypeDto {
  const r = ctx.db.get<Row>('SELECT * FROM asset_types WHERE id = ? AND store_id = ?', id, ctx.storeId());
  if (!r) throw notFound('Loại xe');
  return typeDto(r);
}

export function saveType(ctx: AppContext, actor: Actor, id: string | null, input: AssetTypeInput): string {
  const now = ctx.now();
  const vals = [
    input.name,
    input.kind,
    input.seats ?? null,
    input.transmission ?? null,
    input.fuel ?? null,
    input.licenseClass ?? null,
    input.rateHourMinor,
    input.rateDayMinor,
    input.rateWeekMinor,
    input.depositMinor,
    input.kmPerDay,
    input.extraKmFeeMinor,
    input.lateHourFeeMinor,
    input.fuelFeePerPctMinor,
    JSON.stringify(input.accessories),
    input.active,
  ];
  return ctx.db.tx(() => {
    if (!id) {
      id = uuidv7();
      ctx.db.run(
        `INSERT INTO asset_types(id, store_id, name, kind, seats, transmission, fuel, license_class, rate_hour_minor, rate_day_minor, rate_week_minor, deposit_minor,
           km_per_day, extra_km_fee_minor, late_hour_fee_minor, fuel_fee_per_pct_minor, accessories_json, active, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        id,
        ctx.storeId(),
        ...vals,
        now,
        now,
      );
    } else {
      const r = ctx.db.run(
        `UPDATE asset_types SET name = ?, kind = ?, seats = ?, transmission = ?, fuel = ?, license_class = ?, rate_hour_minor = ?, rate_day_minor = ?, rate_week_minor = ?,
           deposit_minor = ?, km_per_day = ?, extra_km_fee_minor = ?, late_hour_fee_minor = ?, fuel_fee_per_pct_minor = ?, accessories_json = ?, active = ?, updated_at = ?
         WHERE id = ? AND store_id = ?`,
        ...vals,
        now,
        id,
        ctx.storeId(),
      );
      if (!r.changes) throw notFound('Loại xe');
    }
    // Đổi bảng giá không ảnh hưởng đơn đã tạo: giá đã chốt vào đơn (BR-04).
    ctx.audit(actor, 'asset_type.save', 'asset_type', id, { name: input.name, rateDayMinor: input.rateDayMinor });
    return id;
  });
}

// ---------------- Xe
function docStatus(expiresAt: number | null, now: number): 'ok' | 'expiring' | 'expired' | 'none' {
  if (!expiresAt) return 'none';
  if (expiresAt <= now) return 'expired';
  if (expiresAt - now < 30 * 86_400_000) return 'expiring';
  return 'ok';
}

const ASSET_SELECT = `SELECT a.*, t.name AS type_name, t.kind, b.name AS branch_name,
   (SELECT MIN(expires_at) FROM asset_documents d WHERE d.asset_id = a.id AND d.expires_at IS NOT NULL) AS min_doc_expiry,
   (SELECT COUNT(DISTINCT doc_type) FROM asset_documents d WHERE d.asset_id = a.id AND d.doc_type IN ('registration','inspection','insurance')) AS required_docs
 FROM assets a JOIN asset_types t ON t.id = a.type_id JOIN branches b ON b.id = a.branch_id`;

function assetDto(ctx: AppContext, r: Row) {
  const now = ctx.now();
  return {
    id: r.id as string,
    code: r.code as string,
    plate: r.plate as string,
    typeId: r.type_id as string,
    typeName: r.type_name as string,
    kind: r.kind as 'car' | 'motorbike' | 'other',
    branchId: r.branch_id as string,
    branchName: r.branch_name as string,
    vin: r.vin as string | null,
    engineNo: r.engine_no as string | null,
    color: r.color as string | null,
    year: r.year as number | null,
    state: r.state as 'ready' | 'on_rent' | 'maintenance' | 'retired',
    odometerKm: r.odometer_km as number,
    fuelPct: r.fuel_pct as number,
    purchaseCostMinor: r.purchase_cost_minor as number | null,
    nextServiceKm: r.next_service_km as number | null,
    nextServiceAt: r.next_service_at as number | null,
    serviceDue: (r.next_service_km !== null && r.odometer_km >= r.next_service_km - 500) || (r.next_service_at !== null && r.next_service_at - now < 7 * 86_400_000),
    /** 'missing' = thiếu giấy tờ bắt buộc (BR-08); còn lại theo giấy tờ hết hạn sớm nhất. */
    docStatus: (r.required_docs < REQUIRED_DOCS.length ? 'missing' : docStatus(r.min_doc_expiry ?? null, now)) as 'ok' | 'expiring' | 'expired' | 'none' | 'missing',
    note: r.note as string | null,
  };
}
export type AssetDto = ReturnType<typeof assetDto>;

export function listAssets(ctx: AppContext, actor: Actor, f: { q?: string; branchId?: string; typeId?: string; state?: string; kind?: string }) {
  const where = ['a.store_id = ?'];
  const params: any[] = [ctx.storeId()];
  const branch = actor.branchId ?? f.branchId;
  if (branch) {
    where.push('a.branch_id = ?');
    params.push(branch);
  }
  if (f.typeId) {
    where.push('a.type_id = ?');
    params.push(f.typeId);
  }
  if (f.state) {
    where.push('a.state = ?');
    params.push(f.state);
  }
  if (f.kind) {
    where.push('t.kind = ?');
    params.push(f.kind);
  }
  if (f.q?.trim()) {
    where.push('(a.search_text LIKE ? OR a.plate_normalized LIKE ?)');
    params.push(`%${normalizeSearch(f.q)}%`, `%${normalizePlate(f.q)}%`);
  }
  return ctx.db.all<Row>(`${ASSET_SELECT} WHERE ${where.join(' AND ')} ORDER BY a.state = 'retired', t.kind, t.name, a.plate`, ...params).map((r) => assetDto(ctx, r));
}

export function getAsset(ctx: AppContext, actor: Actor | null, id: string) {
  const r = ctx.db.get<Row>(`${ASSET_SELECT} WHERE a.id = ? AND a.store_id = ?`, id, ctx.storeId());
  if (!r) throw notFound('Xe');
  if (actor) requireBranch(actor, r.branch_id);
  const docs = ctx.db.all<Row>('SELECT * FROM asset_documents WHERE asset_id = ? ORDER BY doc_type, expires_at', id).map((d) => ({
    id: d.id as string,
    docType: d.doc_type as string,
    number: d.number as string | null,
    issuedAt: d.issued_at as number | null,
    expiresAt: d.expires_at as number | null,
    note: d.note as string | null,
    status: docStatus(d.expires_at, ctx.now()),
  }));
  return { ...assetDto(ctx, r), documents: docs };
}

export function saveAsset(ctx: AppContext, actor: Actor, id: string | null, input: AssetInput): string {
  requireBranch(actor, input.branchId);
  getType(ctx, input.typeId);
  if (!ctx.db.get('SELECT 1 FROM branches WHERE id = ? AND store_id = ?', input.branchId, ctx.storeId())) throw notFound('Chi nhánh');
  const plateN = normalizePlate(input.plate);
  if (plateN.length < 3) throw badRequest('Biển số không hợp lệ');
  const now = ctx.now();
  return ctx.db.tx(() => {
    // BR-01: biển số duy nhất trong cửa hàng
    const dup = ctx.db.get<Row>('SELECT code FROM assets WHERE store_id = ? AND plate_normalized = ? AND id <> ?', ctx.storeId(), plateN, id ?? '');
    if (dup) throw conflict('DUPLICATE_PLATE', `Biển số đã có ở xe ${dup.code}`);
    let code = input.code?.trim() || null;
    if (code && ctx.db.get('SELECT 1 FROM assets WHERE store_id = ? AND code = ? AND id <> ?', ctx.storeId(), code, id ?? '')) throw conflict('DUPLICATE_CODE', `Mã xe ${code} đã tồn tại`);
    const search = normalizeSearch(`${input.plate} ${code ?? ''} ${input.color ?? ''} ${input.vin ?? ''}`);
    if (!id) {
      id = uuidv7();
      code ??= `XE${String(ctx.nextCounter('XE')).padStart(4, '0')}`;
      ctx.db.run(
        `INSERT INTO assets(id, store_id, branch_id, type_id, code, plate, plate_normalized, search_text, vin, engine_no, color, year, state, odometer_km, fuel_pct,
           purchase_cost_minor, next_service_km, next_service_at, note, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'ready',?,?,?,?,?,?,?,?)`,
        id,
        ctx.storeId(),
        input.branchId,
        input.typeId,
        code,
        input.plate.toUpperCase(),
        plateN,
        normalizeSearch(`${search} ${code}`),
        input.vin ?? null,
        input.engineNo ?? null,
        input.color ?? null,
        input.year ?? null,
        input.odometerKm,
        input.fuelPct,
        input.purchaseCostMinor ?? null,
        input.nextServiceKm ?? null,
        input.nextServiceAt ?? null,
        input.note ?? null,
        now,
        now,
      );
      ctx.audit(actor, 'asset.create', 'asset', id, { plate: input.plate, code });
    } else {
      const cur = ctx.db.get<Row>('SELECT * FROM assets WHERE id = ? AND store_id = ?', id, ctx.storeId());
      if (!cur) throw notFound('Xe');
      requireBranch(actor, cur.branch_id);
      if (cur.branch_id !== input.branchId && ctx.db.get("SELECT 1 FROM asset_holds WHERE asset_id = ? AND status = 'active' AND source_type = 'rental' AND end_at > ?", id, now)) {
        throw conflict('ASSET_BOOKED', 'Xe còn đơn đặt sắp tới, chưa chuyển chi nhánh được');
      }
      // Km chỉ được sửa tay khi xe đang ở bãi; khi đang cho thuê km do biên bản cập nhật.
      const odometer = cur.state === 'on_rent' ? cur.odometer_km : input.odometerKm;
      ctx.db.run(
        `UPDATE assets SET branch_id = ?, type_id = ?, code = ?, plate = ?, plate_normalized = ?, search_text = ?, vin = ?, engine_no = ?, color = ?, year = ?, odometer_km = ?, fuel_pct = ?,
           purchase_cost_minor = ?, next_service_km = ?, next_service_at = ?, note = ?, updated_at = ? WHERE id = ?`,
        input.branchId,
        input.typeId,
        code ?? cur.code,
        input.plate.toUpperCase(),
        plateN,
        normalizeSearch(`${search} ${code ?? cur.code}`),
        input.vin ?? null,
        input.engineNo ?? null,
        input.color ?? null,
        input.year ?? null,
        odometer,
        cur.state === 'on_rent' ? cur.fuel_pct : input.fuelPct,
        input.purchaseCostMinor ?? null,
        input.nextServiceKm ?? null,
        input.nextServiceAt ?? null,
        input.note ?? null,
        now,
        id,
      );
      ctx.audit(actor, 'asset.update', 'asset', id, { plate: input.plate, odometerBefore: cur.odometer_km, odometerAfter: odometer });
    }
    return id;
  });
}

/** Ngừng khai thác / khai thác lại (có lý do). */
export function setAssetState(ctx: AppContext, actor: Actor, id: string, input: z.infer<typeof AssetStateInput>): void {
  ctx.db.tx(() => {
    const a = getAsset(ctx, actor, id);
    if (a.state === 'on_rent') throw conflict('ASSET_ON_RENT', 'Xe đang cho thuê');
    if (input.state === 'retired' && ctx.db.get("SELECT 1 FROM asset_holds WHERE asset_id = ? AND status = 'active' AND end_at > ?", id, ctx.now())) {
      throw conflict('ASSET_BOOKED', 'Xe còn lịch đặt hoặc bảo dưỡng, hãy chuyển hoặc hủy trước');
    }
    if (input.state === 'ready' && a.state === 'maintenance' && ctx.db.get("SELECT 1 FROM maintenance_orders WHERE asset_id = ? AND status = 'in_progress'", id)) {
      throw conflict('MAINTENANCE_OPEN', 'Xe đang có phiếu bảo dưỡng chưa xong');
    }
    ctx.db.run('UPDATE assets SET state = ?, updated_at = ? WHERE id = ?', input.state, ctx.now(), id);
    ctx.audit(actor, 'asset.state', 'asset', id, { from: a.state, to: input.state, reason: input.reason });
  });
}

export function saveAssetDoc(ctx: AppContext, actor: Actor, assetId: string, docId: string | null, input: z.infer<typeof AssetDocInput>): string {
  getAsset(ctx, actor, assetId);
  const now = ctx.now();
  return ctx.db.tx(() => {
    if (!docId) {
      docId = uuidv7();
      ctx.db.run(
        'INSERT INTO asset_documents(id, asset_id, doc_type, number, issued_at, expires_at, note, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
        docId,
        assetId,
        input.docType,
        input.number ?? null,
        input.issuedAt ?? null,
        input.expiresAt ?? null,
        input.note ?? null,
        now,
        now,
      );
    } else {
      const r = ctx.db.run(
        'UPDATE asset_documents SET doc_type = ?, number = ?, issued_at = ?, expires_at = ?, note = ?, updated_at = ? WHERE id = ? AND asset_id = ?',
        input.docType,
        input.number ?? null,
        input.issuedAt ?? null,
        input.expiresAt ?? null,
        input.note ?? null,
        now,
        docId,
        assetId,
      );
      if (!r.changes) throw notFound('Giấy tờ');
    }
    ctx.audit(actor, 'asset.doc', 'asset', assetId, input);
    return docId;
  });
}

export function deleteAssetDoc(ctx: AppContext, actor: Actor, assetId: string, docId: string): void {
  getAsset(ctx, actor, assetId);
  ctx.db.tx(() => {
    const d = ctx.db.get<Row>('SELECT * FROM asset_documents WHERE id = ? AND asset_id = ?', docId, assetId);
    if (!d) throw notFound('Giấy tờ');
    ctx.db.run('DELETE FROM asset_documents WHERE id = ?', docId);
    ctx.audit(actor, 'asset.doc_delete', 'asset', assetId, d);
  });
}

/** BR-08: giấy tờ bắt buộc còn hạn tới hết thời gian thuê. Trả về danh sách lỗi (rỗng = đạt). */
export function docProblems(ctx: AppContext, assetId: string, untilAt: number): string[] {
  const docs = ctx.db.all<Row>('SELECT doc_type, expires_at FROM asset_documents WHERE asset_id = ?', assetId);
  const out: string[] = [];
  const names: Record<string, string> = { registration: 'Đăng ký xe', inspection: 'Đăng kiểm', insurance: 'Bảo hiểm' };
  for (const t of REQUIRED_DOCS) {
    const list = docs.filter((d) => d.doc_type === t);
    if (!list.length) out.push(`Thiếu giấy tờ: ${names[t]}`);
    else if (!list.some((d) => d.expires_at === null || d.expires_at >= untilAt)) out.push(`${names[t]} hết hạn trước khi trả xe`);
  }
  return out;
}

/** Tìm xe trống trong khoảng thời gian, kèm báo giá (BR-02, BR-03, BR-04). */
export function availability(ctx: AppContext, actor: Actor, f: { startAt: number; endAt: number; branchId?: string; typeId?: string; kind?: string }) {
  if (!(f.endAt > f.startAt)) throw badRequest('Thời gian trả phải sau thời gian nhận');
  const list = listAssets(ctx, actor, { branchId: f.branchId, typeId: f.typeId, kind: f.kind }).filter((a) => a.state !== 'retired');
  const types = new Map(listTypes(ctx).map((t) => [t.id, t]));
  return list
    .filter((a) => canSeeBranch(actor, a.branchId))
    .map((a) => {
      const t = types.get(a.typeId)!;
      const conflicts = findConflicts(ctx, a.id, f.startAt, f.endAt);
      const price = rentalPrice(f.endAt - f.startAt, t);
      return {
        asset: a,
        available: conflicts.length === 0 && t.active,
        conflicts,
        docProblems: docProblems(ctx, a.id, f.endAt),
        quote: { ...price, depositMinor: t.depositMinor, kmAllowance: t.kmPerDay ? t.kmPerDay * price.billedDays : null },
      };
    })
    .sort((x, y) => Number(y.available) - Number(x.available));
}

export function getPhoto(ctx: AppContext, id: string): { mime: string; bytes: Uint8Array } {
  const r = ctx.db.get<Row>('SELECT mime, bytes FROM photos WHERE id = ? AND store_id = ?', id, ctx.storeId());
  if (!r) throw notFound('Ảnh');
  return { mime: r.mime, bytes: r.bytes };
}

// SPDX-License-Identifier: GPL-3.0-or-later
// Báo cáo: tổng quan, doanh thu, công suất và lợi nhuận từng xe (BR-22), dòng tiền.
import { businessDate, formatDate, formatDateTime } from '@carrental/shared';
import type { Row } from '../db/database.ts';
import type { Actor, AppContext } from '../core/context.ts';

export interface Range {
  from: number;
  to: number;
}

function branchFilter(actor: Actor, branchId: string | undefined, col: string): { sql: string; params: any[] } {
  const b = actor.branchId ?? branchId;
  return b ? { sql: ` AND ${col} = ?`, params: [b] } : { sql: '', params: [] };
}

/** Doanh thu ghi nhận khi nhận lại xe: tiền thuê + phụ phí − giảm giá của đơn đã nhận lại trong kỳ. */
function recognized(ctx: AppContext, actor: Actor, r: Range, branchId?: string) {
  const bf = branchFilter(actor, branchId, 'r.branch_id');
  return ctx.db.all<Row>(
    `SELECT r.id, r.code, r.actual_end_at, r.base_minor, r.discount_minor, r.branch_id,
       (SELECT COALESCE(SUM(amount_minor),0) FROM rental_charges WHERE rental_id = r.id AND voided_at IS NULL) AS charges
     FROM rentals r WHERE r.store_id = ? AND r.status IN ('returned','closed') AND r.actual_end_at >= ? AND r.actual_end_at < ?${bf.sql}`,
    ctx.storeId(),
    r.from,
    r.to,
    ...bf.params,
  );
}

export function revenueSummary(ctx: AppContext, actor: Actor, r: Range, branchId?: string) {
  const rows = recognized(ctx, actor, r, branchId);
  const base = rows.reduce((a, x) => a + x.base_minor, 0);
  const charges = rows.reduce((a, x) => a + x.charges, 0);
  const discount = rows.reduce((a, x) => a + x.discount_minor, 0);
  const bf = branchFilter(actor, branchId, 'r.branch_id');
  const pays = ctx.db.all<Row>(
    `SELECT p.kind, p.method, SUM(p.amount_minor) AS amount FROM rental_payments p JOIN rentals r ON r.id = p.rental_id
     WHERE p.store_id = ? AND p.created_at >= ? AND p.created_at < ?${bf.sql} GROUP BY p.kind, p.method`,
    ctx.storeId(),
    r.from,
    r.to,
    ...bf.params,
  );
  const bf2 = branchFilter(actor, branchId, 'a.branch_id');
  const maint = ctx.db.get<Row>(
    `SELECT COALESCE(SUM(m.cost_minor),0) AS c FROM maintenance_orders m JOIN assets a ON a.id = m.asset_id WHERE m.store_id = ? AND m.status = 'done' AND m.done_at >= ? AND m.done_at < ?${bf2.sql}`,
    ctx.storeId(),
    r.from,
    r.to,
    ...bf2.params,
  )!.c as number;
  return {
    rentals: rows.length,
    baseMinor: base,
    chargesMinor: charges,
    discountMinor: discount,
    revenueMinor: base + charges - discount,
    maintenanceCostMinor: maint,
    profitMinor: base + charges - discount - maint,
    cashflow: pays.map((p) => ({ kind: p.kind as string, method: p.method as string, amountMinor: p.amount as number })),
  };
}

/** Doanh thu theo ngày nhận lại xe. */
export function revenueByDay(ctx: AppContext, actor: Actor, r: Range, branchId?: string) {
  const tz = ctx.tz();
  const map = new Map<string, { day: string; rentals: number; revenueMinor: number; chargesMinor: number }>();
  for (const x of recognized(ctx, actor, r, branchId)) {
    const day = businessDate(x.actual_end_at, tz);
    const e = map.get(day) ?? { day, rentals: 0, revenueMinor: 0, chargesMinor: 0 };
    e.rentals += 1;
    e.revenueMinor += x.base_minor + x.charges - x.discount_minor;
    e.chargesMinor += x.charges;
    map.set(day, e);
  }
  return [...map.values()].sort((a, b) => a.day.localeCompare(b.day));
}

/**
 * BR-22: công suất = giờ xe ở chỗ khách trong kỳ / giờ của kỳ; lợi nhuận = doanh thu − chi phí bảo dưỡng.
 * Doanh thu đơn đổi xe chia theo thời gian từng xe.
 */
export function assetReport(ctx: AppContext, actor: Actor, r: Range, branchId?: string) {
  const now = ctx.now();
  const periodMs = Math.max(1, Math.min(r.to, Math.max(now, r.from + 1)) - r.from);
  const bf = branchFilter(actor, branchId, 'a.branch_id');
  const assets = ctx.db.all<Row>(
    `SELECT a.id, a.code, a.plate, a.state, a.purchase_cost_minor, t.name AS type_name, b.name AS branch_name FROM assets a
     JOIN asset_types t ON t.id = a.type_id JOIN branches b ON b.id = a.branch_id WHERE a.store_id = ?${bf.sql} ORDER BY t.name, a.plate`,
    ctx.storeId(),
    ...bf.params,
  );
  const out = new Map(
    assets.map((a) => [
      a.id as string,
      {
        assetId: a.id as string,
        code: a.code as string,
        plate: a.plate as string,
        typeName: a.type_name as string,
        branchName: a.branch_name as string,
        state: a.state as string,
        rentals: 0,
        rentedHours: 0,
        utilizationBp: 0,
        revenueMinor: 0,
        maintenanceCostMinor: 0,
        profitMinor: 0,
      },
    ]),
  );
  // Giờ cho thuê thực tế (cắt theo kỳ)
  const segs = ctx.db.all<Row>(
    `SELECT s.asset_id, s.start_at, COALESCE(s.end_at, ?) AS end_at FROM rental_segments s JOIN rentals r ON r.id = s.rental_id
     WHERE r.store_id = ? AND s.start_at < ? AND COALESCE(s.end_at, ?) > ?`,
    now,
    ctx.storeId(),
    r.to,
    now,
    r.from,
  );
  for (const s of segs) {
    const e = out.get(s.asset_id);
    if (!e) continue;
    e.rentedHours += (Math.min(s.end_at, r.to) - Math.max(s.start_at, r.from)) / 3_600_000;
  }
  // Doanh thu ghi nhận, chia theo thời gian từng đoạn
  for (const x of recognized(ctx, actor, r, branchId)) {
    const total = x.base_minor + x.charges - x.discount_minor;
    const ss = ctx.db.all<Row>('SELECT asset_id, start_at, end_at FROM rental_segments WHERE rental_id = ?', x.id);
    const dur = ss.reduce((a, s) => a + Math.max(1, (s.end_at ?? x.actual_end_at) - s.start_at), 0);
    let left = total;
    ss.forEach((s, i) => {
      const part = i === ss.length - 1 ? left : Math.round((total * Math.max(1, (s.end_at ?? x.actual_end_at) - s.start_at)) / dur);
      left -= part;
      const e = out.get(s.asset_id);
      if (e) e.revenueMinor += part;
    });
    const last = ss[ss.length - 1];
    if (last) {
      const e = out.get(last.asset_id);
      if (e) e.rentals += 1;
    }
  }
  const maint = ctx.db.all<Row>(
    "SELECT asset_id, SUM(cost_minor) AS c FROM maintenance_orders WHERE store_id = ? AND status = 'done' AND done_at >= ? AND done_at < ? GROUP BY asset_id",
    ctx.storeId(),
    r.from,
    r.to,
  );
  for (const m of maint) {
    const e = out.get(m.asset_id);
    if (e) e.maintenanceCostMinor = m.c;
  }
  return [...out.values()].map((e) => ({
    ...e,
    rentedHours: Math.round(e.rentedHours * 10) / 10,
    utilizationBp: Math.min(10000, Math.round((e.rentedHours * 3_600_000 * 10000) / periodMs)),
    profitMinor: e.revenueMinor - e.maintenanceCostMinor,
  }));
}

export function debtReport(ctx: AppContext) {
  return ctx.db
    .all<Row>('SELECT id, code, name, phone, debt_balance_minor FROM customers WHERE store_id = ? AND debt_balance_minor <> 0 ORDER BY debt_balance_minor DESC', ctx.storeId())
    .map((c) => ({ id: c.id, code: c.code, name: c.name, phone: c.phone, debtBalanceMinor: c.debt_balance_minor }));
}

/** Màn tổng quan: việc cần làm hôm nay và cảnh báo. */
export function dashboard(ctx: AppContext, actor: Actor, todayFrom: number, todayTo: number) {
  const now = ctx.now();
  const sid = ctx.storeId();
  const bf = branchFilter(actor, undefined, 'r.branch_id');
  const rentalRows = (sql: string, ...p: any[]) =>
    ctx.db
      .all<Row>(
        `SELECT r.id, r.code, r.status, r.start_at, r.end_at, c.name AS customer_name, c.phone, a.plate, t.name AS type_name FROM rentals r
         JOIN customers c ON c.id = r.customer_id JOIN assets a ON a.id = r.asset_id JOIN asset_types t ON t.id = r.type_id
         WHERE r.store_id = ?${bf.sql} AND ${sql} ORDER BY r.start_at LIMIT 50`,
        sid,
        ...bf.params,
        ...p,
      )
      .map((r) => ({ id: r.id, code: r.code, status: r.status, startAt: r.start_at, endAt: r.end_at, customerName: r.customer_name, phone: r.phone, plate: r.plate, typeName: r.type_name }));
  const pickups = rentalRows("r.status = 'reserved' AND r.start_at < ?", todayTo);
  const returns = rentalRows("r.status = 'active' AND r.end_at >= ? AND r.end_at < ?", now, todayTo);
  const overdue = rentalRows("r.status = 'active' AND r.end_at < ?", now);
  const toSettle = rentalRows("r.status = 'returned'");
  // Đơn sắp nhận bị ảnh hưởng vì xe đang ở chỗ khách quá hạn hoặc đang bảo dưỡng
  const blocked = rentalRows(
    `r.status = 'reserved' AND r.start_at < ? AND EXISTS (SELECT 1 FROM assets x WHERE x.id = r.asset_id AND x.state IN ('on_rent','maintenance'))`,
    now + 2 * 86_400_000,
  );
  const abf = branchFilter(actor, undefined, 'a.branch_id');
  const states = ctx.db.all<Row>(`SELECT a.state, COUNT(*) AS n FROM assets a WHERE a.store_id = ?${abf.sql} GROUP BY a.state`, sid, ...abf.params);
  const docs = ctx.db
    .all<Row>(
      `SELECT d.doc_type, d.expires_at, a.id AS asset_id, a.plate FROM asset_documents d JOIN assets a ON a.id = d.asset_id
       WHERE a.store_id = ?${abf.sql} AND a.state <> 'retired' AND d.expires_at IS NOT NULL AND d.expires_at < ? ORDER BY d.expires_at LIMIT 50`,
      sid,
      ...abf.params,
      now + 30 * 86_400_000,
    )
    .map((d) => ({ assetId: d.asset_id, plate: d.plate, docType: d.doc_type, expiresAt: d.expires_at, expired: d.expires_at <= now }));
  const service = ctx.db
    .all<Row>(
      `SELECT a.id, a.plate, a.odometer_km, a.next_service_km, a.next_service_at FROM assets a WHERE a.store_id = ?${abf.sql} AND a.state <> 'retired'
       AND ((a.next_service_km IS NOT NULL AND a.odometer_km >= a.next_service_km - 500) OR (a.next_service_at IS NOT NULL AND a.next_service_at < ?)) LIMIT 50`,
      sid,
      ...abf.params,
      now + 7 * 86_400_000,
    )
    .map((a) => ({ assetId: a.id, plate: a.plate, odometerKm: a.odometer_km, nextServiceKm: a.next_service_km, nextServiceAt: a.next_service_at }));
  const today = actor.permissions.has('reports.view') ? revenueSummary(ctx, actor, { from: todayFrom, to: todayTo }) : null;
  const total = states.reduce((a, s) => a + (s.n as number), 0);
  const onRent = (states.find((s) => s.state === 'on_rent')?.n ?? 0) as number;
  const retired = (states.find((s) => s.state === 'retired')?.n ?? 0) as number;
  return {
    now,
    pickups,
    returns,
    overdue,
    toSettle,
    blocked,
    assetStates: Object.fromEntries(states.map((s) => [s.state, s.n])) as Record<string, number>,
    utilizationNowBp: total - retired > 0 ? Math.round((onRent * 10000) / (total - retired)) : 0,
    docs,
    service,
    today,
  };
}

/** Chuyển dữ liệu báo cáo thành bảng (tiêu đề + dòng) để xuất Excel/CSV. */
export interface Sheet {
  title: string;
  columns: { key: string; header: string; type?: 'money' | 'qty' | 'date' | 'datetime' | 'text' | 'number' }[];
  rows: Record<string, unknown>[];
}

export function fmtCell(ctx: AppContext, v: unknown, type?: string): string | number | null {
  if (v === null || v === undefined) return null;
  if (type === 'qty') return (v as number) / 1000;
  if (type === 'date') return formatDate(v as number, ctx.tz());
  if (type === 'datetime') return formatDateTime(v as number, ctx.tz());
  return v as any;
}

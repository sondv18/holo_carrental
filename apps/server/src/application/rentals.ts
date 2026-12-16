// SPDX-License-Identifier: GPL-3.0-or-later
// Đơn thuê: báo giá → đặt (giữ lịch) → bàn giao → (gia hạn / đổi xe / sự cố) → nhận lại → quyết toán.
// Mã quy tắc BR-xx: docs/02-dac-ta.md.
import {
  extraKm,
  fuelFee,
  lateFee,
  normalizeSearch,
  rentalMoney,
  rentalPrice,
  type ChargeInput,
  type CollateralInput,
  type HandoverInput,
  type IncidentInput,
  type InspectionInput,
  type PaymentKind,
  type RentalCreateInput,
  type RentalPatchInput,
  type RentalPaymentInput,
  type RentalStatus,
  type ReturnInput,
  type SettleInput,
  type SwapInput,
} from '@carrental/shared';
import type { z } from 'zod';
import type { Row } from '../db/database.ts';
import { permOrApproval, requireBranch, requirePerm, type Actor, type AppContext } from '../core/context.ts';
import { AppError, badRequest, conflict, forbidden, notFound } from '../core/errors.ts';
import { uuidv7 } from '../core/ids.ts';
import { docProblems, getType } from './assets.ts';
import { findConflicts, moveHold, placeHold, releaseHold, setOpenEnded } from './holds.ts';
import { addLedger, getCustomer } from './partners.ts';
import { getDiscountLimits } from './settings.ts';
import { requireOpenShift } from './shifts.ts';

type Approval = string | null;

// ---------------- tiện ích
function idem<T>(ctx: AppContext, scope: string, key: string | undefined, fn: () => T): T {
  if (!key) return ctx.db.tx(fn);
  return ctx.db.tx(() => {
    const prev = ctx.db.get<Row>('SELECT result_json FROM idempotency_keys WHERE key = ? AND scope = ?', key, scope);
    if (prev) return JSON.parse(prev.result_json) as T;
    const r = fn();
    ctx.db.run('INSERT INTO idempotency_keys(key, scope, result_json, created_at) VALUES (?,?,?,?)', key, scope, JSON.stringify(r ?? null), ctx.now());
    return r;
  });
}

function event(ctx: AppContext, actor: Actor | null, rentalId: string, kind: string, message: string, data?: unknown): void {
  ctx.db.run(
    'INSERT INTO rental_events(id, rental_id, kind, message, data_json, created_by, created_at) VALUES (?,?,?,?,?,?,?)',
    uuidv7(),
    rentalId,
    kind,
    message,
    data === undefined ? null : JSON.stringify(data),
    actor?.userId ?? null,
    ctx.now(),
  );
}

function loadRow(ctx: AppContext, actor: Actor | null, id: string): Row {
  const r = ctx.db.get<Row>('SELECT * FROM rentals WHERE id = ? AND store_id = ?', id, ctx.storeId());
  if (!r) throw notFound('Đơn thuê');
  if (actor) requireBranch(actor, r.branch_id);
  return r;
}

function requireStatus(r: Row, ...allowed: RentalStatus[]): void {
  if (!allowed.includes(r.status)) {
    throw conflict('BAD_STATUS', `Đơn ${r.code} đang ở trạng thái không cho phép thao tác này`, { status: r.status, allowed });
  }
}

function rateOf(r: Row) {
  return { rateHourMinor: r.rate_hour_minor as number | null, rateDayMinor: r.rate_day_minor as number, rateWeekMinor: r.rate_week_minor as number | null };
}

function moneyOf(ctx: AppContext, r: Row) {
  const charges = ctx.db.all<Row>('SELECT amount_minor FROM rental_charges WHERE rental_id = ? AND voided_at IS NULL', r.id).map((c) => c.amount_minor as number);
  const pays = ctx.db.all<Row>('SELECT kind, amount_minor FROM rental_payments WHERE rental_id = ?', r.id).map((p) => ({ kind: p.kind as PaymentKind, amountMinor: p.amount_minor as number }));
  return rentalMoney(r.base_minor, r.discount_minor, charges, pays);
}

/** BR-16: giảm giá vượt hạn mức vai trò cần duyệt; luôn cần lý do. */
function checkDiscount(ctx: AppContext, actor: Actor, baseMinor: number, discountMinor: number, reason: string | null | undefined, approval: Approval): string | null {
  if (discountMinor <= 0) return null;
  if (discountMinor > baseMinor) throw badRequest('Giảm giá lớn hơn tiền thuê');
  if (!reason?.trim()) throw badRequest('Cần nhập lý do giảm giá');
  const lim = getDiscountLimits(ctx)[actor.role];
  const overBp = lim.orderBp !== null && discountMinor * 10000 > baseMinor * lim.orderBp;
  const overMax = lim.maxOrderMinor !== null && discountMinor > lim.maxOrderMinor;
  if (overBp || overMax) return permOrApproval(ctx, actor, 'rentals.discount', approval, 'Giảm giá vượt hạn mức, cần quản lý duyệt') ?? actor.userId;
  return actor.userId;
}

function savePhotos(ctx: AppContext, actor: Actor, ownerType: string, ownerId: string, photos: string[]): string[] {
  const ids: string[] = [];
  for (const p of photos) {
    const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(p);
    if (!m) throw badRequest('Ảnh không hợp lệ');
    const bytes = Buffer.from(m[2]!, 'base64');
    if (bytes.length > 3 * 1024 * 1024) throw badRequest('Ảnh quá lớn (tối đa 3 MB)');
    const id = uuidv7();
    ctx.db.run(
      'INSERT INTO photos(id, store_id, owner_type, owner_id, mime, size, bytes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      id,
      ctx.storeId(),
      ownerType,
      ownerId,
      m[1]!,
      bytes.length,
      bytes,
      actor.userId,
      ctx.now(),
    );
    ids.push(id);
  }
  return ids;
}

function addInspection(ctx: AppContext, actor: Actor, rentalId: string, assetId: string, kind: 'handover' | 'return', input: z.infer<typeof InspectionInput>): string {
  const id = uuidv7();
  ctx.db.run(
    'INSERT INTO rental_inspections(id, rental_id, asset_id, kind, at, odometer_km, fuel_pct, accessories_json, damage_note, note, signed_by, created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
    id,
    rentalId,
    assetId,
    kind,
    ctx.now(),
    input.odometerKm,
    input.fuelPct,
    JSON.stringify(input.accessories ?? []),
    input.damageNote ?? null,
    input.note ?? null,
    input.signedBy ?? null,
    actor.userId,
  );
  savePhotos(ctx, actor, 'inspection', id, input.photos ?? []);
  return id;
}

function addChargeRow(ctx: AppContext, actor: Actor, rentalId: string, kind: string, description: string, amount: number, auto: boolean, reason: string | null): string {
  const id = uuidv7();
  ctx.db.run(
    'INSERT INTO rental_charges(id, rental_id, kind, description, amount_minor, auto, reason, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    id,
    rentalId,
    kind,
    description,
    amount,
    auto,
    reason,
    actor.userId,
    ctx.now(),
  );
  return id;
}

function addPaymentRow(ctx: AppContext, actor: Actor, rentalId: string, kind: PaymentKind, method: string, amount: number, shiftId: string | null, note: string | null, key: string): string {
  const id = uuidv7();
  const docNo = ctx.nextDocNo(kind === 'deposit' || kind === 'payment' ? 'PT' : kind === 'deposit_refund' || kind === 'refund' ? 'PC' : 'CT');
  ctx.db.run(
    'INSERT INTO rental_payments(id, store_id, rental_id, doc_no, shift_id, kind, method, amount_minor, note, created_by, created_at, idempotency_key) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
    id,
    ctx.storeId(),
    rentalId,
    docNo,
    shiftId,
    kind,
    method,
    amount,
    note,
    actor.userId,
    ctx.now(),
    key,
  );
  ctx.touchTxnTime(ctx.now());
  return id;
}

// ---------------- đọc
export function getRental(ctx: AppContext, actor: Actor | null, id: string) {
  const r = loadRow(ctx, actor, id);
  const c = getCustomer(ctx, r.customer_id);
  const asset = ctx.db.get<Row>('SELECT a.id, a.code, a.plate, a.state, a.odometer_km, a.fuel_pct, a.color, t.name AS type_name, t.kind, t.accessories_json, t.license_class FROM assets a JOIN asset_types t ON t.id = a.type_id WHERE a.id = ?', r.asset_id)!;
  const branch = ctx.db.get<Row>('SELECT name, address, phone FROM branches WHERE id = ?', r.branch_id)!;
  const users = (uid: string | null) => (uid ? (ctx.db.get<Row>('SELECT full_name FROM users WHERE id = ?', uid)?.full_name ?? null) : null);
  const inspections = ctx.db.all<Row>('SELECT i.*, a.plate FROM rental_inspections i JOIN assets a ON a.id = i.asset_id WHERE i.rental_id = ? ORDER BY i.at', id).map((i) => ({
    id: i.id as string,
    kind: i.kind as 'handover' | 'return',
    assetId: i.asset_id as string,
    plate: i.plate as string,
    at: i.at as number,
    odometerKm: i.odometer_km as number,
    fuelPct: i.fuel_pct as number,
    accessories: JSON.parse(i.accessories_json) as string[],
    damageNote: i.damage_note as string | null,
    note: i.note as string | null,
    signedBy: i.signed_by as string | null,
    createdBy: users(i.created_by),
    photoIds: ctx.db.all<Row>("SELECT id FROM photos WHERE owner_type = 'inspection' AND owner_id = ? ORDER BY created_at", i.id).map((p) => p.id as string),
  }));
  const segments = ctx.db.all<Row>('SELECT s.*, a.plate FROM rental_segments s JOIN assets a ON a.id = s.asset_id WHERE s.rental_id = ? ORDER BY s.start_at', id).map((s) => ({
    id: s.id as string,
    assetId: s.asset_id as string,
    plate: s.plate as string,
    startAt: s.start_at as number,
    endAt: s.end_at as number | null,
    startKm: s.start_km as number,
    endKm: s.end_km as number | null,
    startFuelPct: s.start_fuel_pct as number,
    endFuelPct: s.end_fuel_pct as number | null,
  }));
  const charges = ctx.db.all<Row>('SELECT ch.*, u.full_name AS by_name FROM rental_charges ch JOIN users u ON u.id = ch.created_by WHERE ch.rental_id = ? ORDER BY ch.created_at', id).map((ch) => ({
    id: ch.id as string,
    kind: ch.kind as string,
    description: ch.description as string,
    amountMinor: ch.amount_minor as number,
    auto: !!ch.auto,
    reason: ch.reason as string | null,
    createdBy: ch.by_name as string,
    createdAt: ch.created_at as number,
    voidedAt: ch.voided_at as number | null,
    voidReason: ch.void_reason as string | null,
  }));
  const payments = ctx.db.all<Row>('SELECT p.*, u.full_name AS by_name FROM rental_payments p JOIN users u ON u.id = p.created_by WHERE p.rental_id = ? ORDER BY p.created_at', id).map((p) => ({
    id: p.id as string,
    docNo: p.doc_no as string,
    kind: p.kind as PaymentKind,
    method: p.method as string,
    amountMinor: p.amount_minor as number,
    note: p.note as string | null,
    createdBy: p.by_name as string,
    createdAt: p.created_at as number,
  }));
  const collaterals = ctx.db.all<Row>('SELECT * FROM rental_collaterals WHERE rental_id = ? ORDER BY received_at', id).map((x) => ({
    id: x.id as string,
    kind: x.kind as string,
    description: x.description as string,
    receivedAt: x.received_at as number,
    returnedAt: x.returned_at as number | null,
  }));
  const events = ctx.db.all<Row>('SELECT e.*, u.full_name AS by_name FROM rental_events e LEFT JOIN users u ON u.id = e.created_by WHERE e.rental_id = ? ORDER BY e.created_at, e.id', id).map((e) => ({
    id: e.id as string,
    kind: e.kind as string,
    message: e.message as string,
    data: e.data_json ? JSON.parse(e.data_json) : null,
    createdBy: e.by_name as string | null,
    createdAt: e.created_at as number,
  }));
  const now = ctx.now();
  const m = moneyOf(ctx, r);
  return {
    id: r.id as string,
    code: r.code as string,
    status: r.status as RentalStatus,
    branchId: r.branch_id as string,
    branch: { name: branch.name as string, address: branch.address as string | null, phone: branch.phone as string | null },
    customer: c,
    asset: {
      id: asset.id as string,
      code: asset.code as string,
      plate: asset.plate as string,
      state: asset.state as string,
      typeName: asset.type_name as string,
      kind: asset.kind as string,
      color: asset.color as string | null,
      odometerKm: asset.odometer_km as number,
      fuelPct: asset.fuel_pct as number,
      accessories: JSON.parse(asset.accessories_json) as string[],
      licenseClass: asset.license_class as string | null,
    },
    startAt: r.start_at as number,
    endAt: r.end_at as number,
    actualStartAt: r.actual_start_at as number | null,
    actualEndAt: r.actual_end_at as number | null,
    overdue: r.status === 'active' && now > r.end_at,
    rates: {
      ...rateOf(r),
      kmPerDay: r.km_per_day as number | null,
      extraKmFeeMinor: r.extra_km_fee_minor as number,
      lateHourFeeMinor: r.late_hour_fee_minor as number | null,
      fuelFeePerPctMinor: r.fuel_fee_per_pct_minor as number,
      graceMinutes: r.grace_minutes as number,
    },
    price: rentalPrice(r.end_at - r.start_at, rateOf(r)),
    discountReason: r.discount_reason as string | null,
    depositRequiredMinor: r.deposit_required_minor as number,
    money: m,
    pickupPlace: r.pickup_place as string | null,
    returnPlace: r.return_place as string | null,
    note: r.note as string | null,
    docsVerifiedAt: r.docs_verified_at as number | null,
    docsVerifiedBy: users(r.docs_verified_by),
    cancelReason: r.cancel_reason as string | null,
    closedAt: r.closed_at as number | null,
    createdBy: users(r.created_by),
    createdAt: r.created_at as number,
    segments,
    inspections,
    charges,
    payments,
    collaterals,
    events,
  };
}
export type RentalDto = ReturnType<typeof getRental>;

export interface RentalFilter {
  q?: string;
  status?: string;
  branchId?: string;
  assetId?: string;
  customerId?: string;
  from?: number;
  to?: number;
  /** 'pickup_today' | 'return_today' | 'overdue' */
  view?: string;
  limit?: number;
  offset?: number;
}

export function listRentals(ctx: AppContext, actor: Actor, f: RentalFilter) {
  const where = ['r.store_id = ?'];
  const params: any[] = [ctx.storeId()];
  const branch = actor.branchId ?? f.branchId;
  if (branch) {
    where.push('r.branch_id = ?');
    params.push(branch);
  }
  if (f.status) {
    const st = f.status.split(',').filter(Boolean);
    where.push(`r.status IN (${st.map(() => '?').join(',')})`);
    params.push(...st);
  }
  if (f.assetId) {
    where.push('(r.asset_id = ? OR r.id IN (SELECT rental_id FROM rental_segments WHERE asset_id = ?))');
    params.push(f.assetId, f.assetId);
  }
  if (f.customerId) {
    where.push('r.customer_id = ?');
    params.push(f.customerId);
  }
  if (f.from !== undefined && f.to !== undefined) {
    where.push('r.start_at < ? AND COALESCE(r.actual_end_at, r.end_at) >= ?');
    params.push(f.to, f.from);
  }
  const now = ctx.now();
  if (f.view === 'overdue') {
    where.push("r.status = 'active' AND r.end_at < ?");
    params.push(now);
  }
  if (f.q?.trim()) {
    const s = `%${normalizeSearch(f.q)}%`;
    where.push('(r.code LIKE ? OR c.search_text LIKE ? OR a.search_text LIKE ? OR a.plate_normalized LIKE ?)');
    params.push(`%${f.q.trim().toUpperCase()}%`, s, s, `%${f.q.toUpperCase().replace(/[\s.\-_/]/g, '')}%`);
  }
  const from = `FROM rentals r JOIN customers c ON c.id = r.customer_id JOIN assets a ON a.id = r.asset_id JOIN asset_types t ON t.id = r.type_id JOIN branches b ON b.id = r.branch_id WHERE ${where.join(' AND ')}`;
  const total = ctx.db.get<Row>(`SELECT COUNT(*) AS n ${from}`, ...params)!.n as number;
  const rows = ctx.db.all<Row>(
    `SELECT r.*, c.name AS customer_name, c.phone AS customer_phone, a.plate, a.code AS asset_code, t.name AS type_name, b.name AS branch_name,
       (SELECT COALESCE(SUM(amount_minor),0) FROM rental_charges WHERE rental_id = r.id AND voided_at IS NULL) AS charges_minor,
       (SELECT COALESCE(SUM(CASE kind WHEN 'payment' THEN amount_minor WHEN 'deposit_apply' THEN amount_minor WHEN 'to_debt' THEN amount_minor WHEN 'refund' THEN -amount_minor ELSE 0 END),0) FROM rental_payments WHERE rental_id = r.id) AS paid_minor,
       (SELECT COALESCE(SUM(CASE kind WHEN 'deposit' THEN amount_minor WHEN 'deposit_refund' THEN -amount_minor WHEN 'deposit_apply' THEN -amount_minor ELSE 0 END),0) FROM rental_payments WHERE rental_id = r.id) AS deposit_held
     ${from} ORDER BY CASE r.status WHEN 'active' THEN 0 WHEN 'reserved' THEN 1 WHEN 'returned' THEN 2 WHEN 'quote' THEN 3 ELSE 4 END, r.start_at DESC LIMIT ? OFFSET ?`,
    ...params,
    Math.min(f.limit ?? 100, 5000),
    f.offset ?? 0,
  );
  return {
    total,
    items: rows.map((r) => {
      const totalMinor = r.base_minor + r.charges_minor - r.discount_minor;
      return {
        id: r.id as string,
        code: r.code as string,
        status: r.status as RentalStatus,
        branchName: r.branch_name as string,
        customerId: r.customer_id as string,
        customerName: r.customer_name as string,
        customerPhone: r.customer_phone as string | null,
        assetId: r.asset_id as string,
        plate: r.plate as string,
        assetCode: r.asset_code as string,
        typeName: r.type_name as string,
        startAt: r.start_at as number,
        endAt: r.end_at as number,
        actualStartAt: r.actual_start_at as number | null,
        actualEndAt: r.actual_end_at as number | null,
        overdue: r.status === 'active' && now > r.end_at,
        totalMinor,
        paidMinor: r.paid_minor as number,
        balanceMinor: totalMinor - r.paid_minor,
        depositHeldMinor: r.deposit_held as number,
        createdAt: r.created_at as number,
      };
    }),
  };
}

// ---------------- tạo / sửa / hủy
export function createRental(ctx: AppContext, actor: Actor, input: RentalCreateInput, approval: Approval) {
  return idem(ctx, 'rental.create', input.clientKey, () => {
    const prev = ctx.db.get<Row>('SELECT id, code FROM rentals WHERE client_key = ?', input.clientKey);
    if (prev) return { id: prev.id as string, code: prev.code as string };
    const a = ctx.db.get<Row>('SELECT * FROM assets WHERE id = ? AND store_id = ?', input.assetId, ctx.storeId());
    if (!a) throw notFound('Xe');
    requireBranch(actor, a.branch_id);
    if (a.state === 'retired') throw conflict('ASSET_RETIRED', 'Xe đã ngừng khai thác');
    const t = getType(ctx, a.type_id);
    if (!t.active) throw conflict('TYPE_INACTIVE', 'Loại xe đang ngừng cho thuê');
    const c = getCustomer(ctx, input.customerId);
    if (!c.active) throw conflict('CUSTOMER_INACTIVE', 'Khách hàng đã ngừng giao dịch');
    let waivedBy: string | null = null;
    if (c.blacklisted) waivedBy = permOrApproval(ctx, actor, 'rentals.waive', approval, `Khách trong danh sách hạn chế: ${c.blacklistReason ?? ''}`.trim()) ?? actor.userId;
    const price = rentalPrice(input.endAt - input.startAt, t);
    const discountBy = checkDiscount(ctx, actor, price.totalMinor, input.discountMinor, input.discountReason, waivedBy ? null : approval);
    const id = uuidv7();
    const code = ctx.nextDocNo('HD');
    const now = ctx.now();
    const status: RentalStatus = input.quoteOnly ? 'quote' : 'reserved';
    ctx.db.run(
      `INSERT INTO rentals(id, store_id, branch_id, code, status, customer_id, asset_id, type_id, start_at, end_at, rate_hour_minor, rate_day_minor, rate_week_minor, km_per_day,
         extra_km_fee_minor, late_hour_fee_minor, fuel_fee_per_pct_minor, grace_minutes, base_minor, discount_minor, discount_reason, discount_by, deposit_required_minor,
         pickup_place, return_place, note, client_key, created_by, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id,
      ctx.storeId(),
      a.branch_id,
      code,
      status,
      c.id,
      a.id,
      t.id,
      input.startAt,
      input.endAt,
      t.rateHourMinor,
      t.rateDayMinor,
      t.rateWeekMinor,
      t.kmPerDay,
      t.extraKmFeeMinor,
      t.lateHourFeeMinor,
      t.fuelFeePerPctMinor,
      ctx.getSetting<number>('graceMinutes', 60),
      price.totalMinor,
      input.discountMinor,
      input.discountMinor > 0 ? (input.discountReason ?? null) : null,
      discountBy,
      input.depositRequiredMinor ?? t.depositMinor,
      input.pickupPlace ?? null,
      input.returnPlace ?? null,
      input.note ?? null,
      input.clientKey,
      actor.userId,
      now,
      now,
    );
    // BR-03: báo giá không giữ lịch; đặt thì giữ lịch, trùng thì từ chối (BR-02).
    if (status === 'reserved') placeHold(ctx, a.id, 'rental', id, input.startAt, input.endAt);
    event(ctx, actor, id, 'create', status === 'quote' ? 'Tạo báo giá' : 'Tạo đơn đặt xe', { baseMinor: price.totalMinor, discountMinor: input.discountMinor });
    if (waivedBy) event(ctx, actor, id, 'waive', 'Duyệt cho khách trong danh sách hạn chế', { approvedBy: waivedBy });
    ctx.audit(actor, 'rental.create', 'rental', id, { code, status, discountMinor: input.discountMinor, discountReason: input.discountReason ?? null }, discountBy !== actor.userId ? discountBy : null);
    ctx.outbox('rental', id, 'rental.created', { rentalId: id, code });
    return { id, code };
  });
}

/** Báo giá → đặt xe: giữ lịch (BR-02, BR-03). */
export function confirmRental(ctx: AppContext, actor: Actor, id: string) {
  ctx.db.tx(() => {
    const r = loadRow(ctx, actor, id);
    requireStatus(r, 'quote');
    if (r.end_at <= ctx.now()) throw badRequest('Báo giá đã quá thời gian, hãy đổi thời gian thuê');
    placeHold(ctx, r.asset_id, 'rental', id, r.start_at, r.end_at);
    ctx.db.run("UPDATE rentals SET status = 'reserved', updated_at = ? WHERE id = ?", ctx.now(), id);
    event(ctx, actor, id, 'confirm', 'Xác nhận đặt xe, giữ lịch');
    ctx.audit(actor, 'rental.confirm', 'rental', id);
  });
  return getRental(ctx, actor, id);
}

/** Sửa đơn chưa bàn giao (đổi giờ, đổi xe, cọc, giảm giá). Mọi sửa đổi ghi lý do + người + thời điểm (BR-16). */
export function updateRental(ctx: AppContext, actor: Actor, id: string, input: z.infer<typeof RentalPatchInput>, approval: Approval) {
  ctx.db.tx(() => {
    const r = loadRow(ctx, actor, id);
    requireStatus(r, 'quote', 'reserved', 'active');
    const changed: Record<string, [unknown, unknown]> = {};
    const now = ctx.now();
    if (r.status === 'active' && (input.startAt !== undefined || input.endAt !== undefined || input.assetId !== undefined)) {
      throw conflict('BAD_STATUS', 'Đơn đang thuê: dùng Gia hạn hoặc Đổi xe');
    }
    const startAt = input.startAt ?? r.start_at;
    const endAt = input.endAt ?? r.end_at;
    if (endAt <= startAt) throw badRequest('Thời gian trả phải sau thời gian nhận');
    let assetId = r.asset_id as string;
    let typeId = r.type_id as string;
    let rates = rateOf(r);
    if (input.assetId && input.assetId !== r.asset_id) {
      const a = ctx.db.get<Row>('SELECT * FROM assets WHERE id = ? AND store_id = ?', input.assetId, ctx.storeId());
      if (!a) throw notFound('Xe');
      requireBranch(actor, a.branch_id);
      if (a.state === 'retired') throw conflict('ASSET_RETIRED', 'Xe đã ngừng khai thác');
      const t = getType(ctx, a.type_id);
      assetId = a.id;
      if (t.id !== typeId) {
        typeId = t.id;
        rates = { rateHourMinor: t.rateHourMinor, rateDayMinor: t.rateDayMinor, rateWeekMinor: t.rateWeekMinor };
        ctx.db.run(
          'UPDATE rentals SET type_id = ?, rate_hour_minor = ?, rate_day_minor = ?, rate_week_minor = ?, km_per_day = ?, extra_km_fee_minor = ?, late_hour_fee_minor = ?, fuel_fee_per_pct_minor = ? WHERE id = ?',
          t.id,
          t.rateHourMinor,
          t.rateDayMinor,
          t.rateWeekMinor,
          t.kmPerDay,
          t.extraKmFeeMinor,
          t.lateHourFeeMinor,
          t.fuelFeePerPctMinor,
          id,
        );
      }
      changed.asset = [r.asset_id, assetId];
    }
    if (startAt !== r.start_at) changed.startAt = [r.start_at, startAt];
    if (endAt !== r.end_at) changed.endAt = [r.end_at, endAt];
    if (r.status === 'reserved' && (changed.asset || changed.startAt || changed.endAt)) moveHold(ctx, 'rental', id, assetId, startAt, endAt);
    const base = r.status === 'active' ? r.base_minor : rentalPrice(endAt - startAt, rates).totalMinor;
    let discount = r.discount_minor as number;
    let discountReason = r.discount_reason as string | null;
    let discountBy = r.discount_by as string | null;
    if (input.discountMinor !== undefined && input.discountMinor !== r.discount_minor) {
      discountBy = checkDiscount(ctx, actor, base, input.discountMinor, input.discountReason, approval);
      changed.discount = [r.discount_minor, input.discountMinor];
      discount = input.discountMinor;
      discountReason = input.discountMinor > 0 ? (input.discountReason ?? null) : null;
    } else if (discount > base) {
      throw badRequest('Giảm giá lớn hơn tiền thuê');
    }
    if (input.depositRequiredMinor !== undefined && input.depositRequiredMinor !== r.deposit_required_minor) changed.deposit = [r.deposit_required_minor, input.depositRequiredMinor];
    if (Object.keys(changed).length && r.status !== 'quote' && !input.reason?.trim()) throw badRequest('Cần nhập lý do sửa đơn');
    ctx.db.run(
      `UPDATE rentals SET asset_id = ?, start_at = ?, end_at = ?, base_minor = ?, discount_minor = ?, discount_reason = ?, discount_by = ?, deposit_required_minor = ?,
         pickup_place = ?, return_place = ?, note = ?, updated_at = ? WHERE id = ?`,
      assetId,
      startAt,
      endAt,
      base,
      discount,
      discountReason,
      discountBy,
      input.depositRequiredMinor ?? r.deposit_required_minor,
      input.pickupPlace !== undefined ? input.pickupPlace : r.pickup_place,
      input.returnPlace !== undefined ? input.returnPlace : r.return_place,
      input.note !== undefined ? input.note : r.note,
      now,
      id,
    );
    if (Object.keys(changed).length) {
      event(ctx, actor, id, 'update', `Sửa đơn: ${input.reason ?? ''}`.trim(), changed);
      ctx.audit(actor, 'rental.update', 'rental', id, { changed, reason: input.reason ?? null }, discountBy && discountBy !== actor.userId ? discountBy : null);
    }
  });
  return getRental(ctx, actor, id);
}

/** Hủy đơn chưa bàn giao. Bắt buộc lý do; đã thu cọc thì phải hoàn cọc trước (BR-16). */
export function cancelRental(ctx: AppContext, actor: Actor, id: string, reason: string, approval: Approval) {
  ctx.db.tx(() => {
    const r = loadRow(ctx, actor, id);
    requireStatus(r, 'quote', 'reserved');
    const approver = r.status === 'reserved' ? permOrApproval(ctx, actor, 'rentals.cancel', approval, 'Hủy đơn đã đặt cần quản lý duyệt') : null;
    const m = moneyOf(ctx, r);
    if (m.depositHeldMinor > 0 || m.paidMinor !== 0) throw conflict('MONEY_HELD', 'Đơn còn tiền cọc / tiền đã thu, hãy hoàn trước khi hủy');
    if (ctx.db.get('SELECT 1 FROM rental_collaterals WHERE rental_id = ? AND returned_at IS NULL', id)) throw conflict('COLLATERAL_HELD', 'Còn giấy tờ giữ của khách chưa trả');
    releaseHold(ctx, 'rental', id);
    ctx.db.run("UPDATE rentals SET status = 'cancelled', cancel_reason = ?, cancelled_at = ?, cancelled_by = ?, updated_at = ? WHERE id = ?", reason, ctx.now(), actor.userId, ctx.now(), id);
    event(ctx, actor, id, 'cancel', `Hủy đơn: ${reason}`);
    ctx.audit(actor, 'rental.cancel', 'rental', id, { reason }, approver);
    ctx.outbox('rental', id, 'rental.cancelled', { rentalId: id });
  });
  return getRental(ctx, actor, id);
}

// ---------------- bàn giao
/** Kiểm tra điều kiện bàn giao (BR-08). Trả danh sách vấn đề; rỗng = đủ điều kiện. */
export function handoverChecks(ctx: AppContext, actor: Actor, id: string) {
  const r = loadRow(ctx, actor, id);
  const problems: string[] = [];
  const a = ctx.db.get<Row>('SELECT a.*, t.kind, t.license_class FROM assets a JOIN asset_types t ON t.id = a.type_id WHERE a.id = ?', r.asset_id)!;
  if (a.state !== 'ready') problems.push(a.state === 'maintenance' ? 'Xe đang bảo dưỡng' : a.state === 'on_rent' ? 'Xe đang cho thuê ở đơn khác' : 'Xe đã ngừng khai thác');
  problems.push(...docProblems(ctx, r.asset_id, Math.max(r.end_at, ctx.now())));
  const c = getCustomer(ctx, r.customer_id);
  if (c.blacklisted) problems.push('Khách trong danh sách hạn chế');
  if (a.kind !== 'other') {
    if (!c.idNo) problems.push('Khách chưa có số CCCD / hộ chiếu');
    if (!c.licenseNo) problems.push('Khách chưa có số giấy phép lái xe');
    else if (c.licenseExpiry && c.licenseExpiry < r.end_at) problems.push('Giấy phép lái xe của khách hết hạn trước khi trả xe');
  }
  const m = moneyOf(ctx, r);
  if (m.depositHeldMinor < r.deposit_required_minor) problems.push(`Chưa thu đủ cọc (còn thiếu ${r.deposit_required_minor - m.depositHeldMinor})`);
  return { problems, depositShortMinor: Math.max(0, r.deposit_required_minor - m.depositHeldMinor) };
}

export function handover(ctx: AppContext, actor: Actor, id: string, input: z.infer<typeof HandoverInput>, approval: Approval) {
  idem(ctx, 'rental.handover', input.clientKey, () => {
    const r = loadRow(ctx, actor, id);
    requireStatus(r, 'reserved');
    if (!input.docsVerified) throw badRequest('Cần xác minh bản gốc giấy tờ của khách trước khi bàn giao');
    const now = ctx.now();
    const { problems } = handoverChecks(ctx, actor, id);
    const blocking = problems.filter((p) => p === 'Xe đang cho thuê ở đơn khác' || p === 'Xe đã ngừng khai thác');
    if (blocking.length) throw conflict('ASSET_NOT_READY', blocking.join('; '));
    let approver: string | null = null;
    if (problems.length) approver = permOrApproval(ctx, actor, 'rentals.waive', approval, `Chưa đủ điều kiện bàn giao: ${problems.join('; ')}`) ?? actor.userId;
    const a = ctx.db.get<Row>('SELECT * FROM assets WHERE id = ?', r.asset_id)!;
    if (input.odometerKm < a.odometer_km) throw badRequest(`Số km (${input.odometerKm}) nhỏ hơn km hiện tại của xe (${a.odometer_km})`);
    // Nhận sớm: dời giờ bắt đầu về hiện tại nếu lịch trống (BR-02). Nhận muộn: giữ giờ đã hẹn để tính tiền.
    let startAt = r.start_at as number;
    if (now < startAt) {
      moveHold(ctx, 'rental', id, r.asset_id, now, r.end_at);
      startAt = now;
    }
    if (now >= r.end_at) throw conflict('PAST_END', 'Đã quá thời gian trả của đơn, hãy sửa thời gian trước khi bàn giao');
    const base = rentalPrice(r.end_at - startAt, rateOf(r)).totalMinor;
    const inspId = addInspection(ctx, actor, id, r.asset_id, 'handover', input);
    ctx.db.run(
      'INSERT INTO rental_segments(id, rental_id, asset_id, start_at, start_km, start_fuel_pct, handover_id) VALUES (?,?,?,?,?,?,?)',
      uuidv7(),
      id,
      r.asset_id,
      now,
      input.odometerKm,
      input.fuelPct,
      inspId,
    );
    setOpenEnded(ctx, 'rental', id, true);
    ctx.db.run("UPDATE assets SET state = 'on_rent', odometer_km = ?, fuel_pct = ?, updated_at = ? WHERE id = ?", input.odometerKm, input.fuelPct, now, r.asset_id);
    ctx.db.run(
      "UPDATE rentals SET status = 'active', start_at = ?, actual_start_at = ?, base_minor = ?, docs_verified_at = ?, docs_verified_by = ?, updated_at = ? WHERE id = ?",
      startAt,
      now,
      base,
      now,
      actor.userId,
      now,
      id,
    );
    event(ctx, actor, id, 'handover', `Bàn giao xe: ${input.odometerKm} km, xăng ${input.fuelPct}%`, { inspectionId: inspId, waived: problems, approvedBy: approver });
    ctx.audit(actor, 'rental.handover', 'rental', id, { km: input.odometerKm, fuel: input.fuelPct, waived: problems }, approver !== actor.userId ? approver : null);
    ctx.outbox('rental', id, 'rental.handed_over', { rentalId: id });
    return { ok: true };
  });
  return getRental(ctx, actor, id);
}

// ---------------- gia hạn / đổi xe / sự cố
/** BR-10: gia hạn (hoặc rút ngắn) khi không trùng lịch; giá tính lại theo tổng thời gian. */
export function extendRental(ctx: AppContext, actor: Actor, id: string, endAt: number, reason: string | null | undefined) {
  ctx.db.tx(() => {
    const r = loadRow(ctx, actor, id);
    requireStatus(r, 'reserved', 'active');
    if (endAt <= r.start_at) throw badRequest('Thời gian trả phải sau thời gian nhận');
    if (r.status === 'active' && endAt <= ctx.now()) throw badRequest('Thời gian trả mới phải sau hiện tại');
    moveHold(ctx, 'rental', id, r.asset_id, r.start_at, endAt);
    const base = rentalPrice(endAt - r.start_at, rateOf(r)).totalMinor;
    if (r.discount_minor > base) throw badRequest('Giảm giá lớn hơn tiền thuê');
    ctx.db.run('UPDATE rentals SET end_at = ?, base_minor = ?, updated_at = ? WHERE id = ?', endAt, base, ctx.now(), id);
    event(ctx, actor, id, 'extend', `Đổi hạn trả xe${reason ? `: ${reason}` : ''}`, { from: r.end_at, to: endAt, baseFrom: r.base_minor, baseTo: base });
    ctx.audit(actor, 'rental.extend', 'rental', id, { from: r.end_at, to: endAt, reason: reason ?? null });
  });
  return getRental(ctx, actor, id);
}

function closeSegment(ctx: AppContext, actor: Actor, r: Row, input: z.infer<typeof InspectionInput>, kind: 'return'): { segment: Row; inspectionId: string } {
  const seg = ctx.db.get<Row>('SELECT * FROM rental_segments WHERE rental_id = ? AND end_at IS NULL', r.id);
  if (!seg) throw conflict('NO_SEGMENT', 'Đơn không có xe đang giao');
  if (input.odometerKm < seg.start_km) throw badRequest(`Số km nhận lại (${input.odometerKm}) nhỏ hơn km lúc giao (${seg.start_km})`);
  const inspId = addInspection(ctx, actor, r.id, seg.asset_id, kind, input);
  const now = ctx.now();
  ctx.db.run('UPDATE rental_segments SET end_at = ?, end_km = ?, end_fuel_pct = ?, return_id = ? WHERE id = ?', now, input.odometerKm, input.fuelPct, inspId, seg.id);
  return { segment: seg, inspectionId: inspId };
}

/** BR-11: đổi xe khi đang thuê. Xe mới phải sẵn sàng và trống tới hết hạn; giá giữ theo hợp đồng. */
export function swapAsset(ctx: AppContext, actor: Actor, id: string, input: z.infer<typeof SwapInput>) {
  ctx.db.tx(() => {
    const r = loadRow(ctx, actor, id);
    requireStatus(r, 'active');
    if (input.newAssetId === r.asset_id) throw badRequest('Xe mới trùng xe đang thuê');
    const na = ctx.db.get<Row>('SELECT * FROM assets WHERE id = ? AND store_id = ?', input.newAssetId, ctx.storeId());
    if (!na) throw notFound('Xe');
    requireBranch(actor, na.branch_id);
    if (na.state !== 'ready') throw conflict('ASSET_NOT_READY', 'Xe mới chưa sẵn sàng');
    if (input.newHandover.odometerKm < na.odometer_km) throw badRequest(`Số km (${input.newHandover.odometerKm}) nhỏ hơn km hiện tại của xe (${na.odometer_km})`);
    const now = ctx.now();
    const end = Math.max(r.end_at, now + 60_000);
    const conflicts = findConflicts(ctx, na.id, now, end);
    if (conflicts.length) throw conflict('SCHEDULE_CONFLICT', `Xe đã có lịch trùng: ${conflicts.map((x) => x.label).join(', ')}`, { conflicts });
    const { segment } = closeSegment(ctx, actor, r, input.oldReturn, 'return');
    ctx.db.run("UPDATE assets SET state = 'ready', odometer_km = ?, fuel_pct = ?, updated_at = ? WHERE id = ?", input.oldReturn.odometerKm, input.oldReturn.fuelPct, now, segment.asset_id);
    releaseHold(ctx, 'rental', id, now);
    placeHold(ctx, na.id, 'rental', id, now, end);
    setOpenEnded(ctx, 'rental', id, true);
    const inspId = addInspection(ctx, actor, id, na.id, 'handover', input.newHandover);
    ctx.db.run(
      'INSERT INTO rental_segments(id, rental_id, asset_id, start_at, start_km, start_fuel_pct, handover_id) VALUES (?,?,?,?,?,?,?)',
      uuidv7(),
      id,
      na.id,
      now,
      input.newHandover.odometerKm,
      input.newHandover.fuelPct,
      inspId,
    );
    ctx.db.run("UPDATE assets SET state = 'on_rent', odometer_km = ?, fuel_pct = ?, updated_at = ? WHERE id = ?", input.newHandover.odometerKm, input.newHandover.fuelPct, now, na.id);
    ctx.db.run('UPDATE rentals SET asset_id = ?, updated_at = ? WHERE id = ?', na.id, now, id);
    event(ctx, actor, id, 'swap', `Đổi xe: ${input.reason}`, { from: segment.asset_id, to: na.id });
    ctx.audit(actor, 'rental.swap', 'rental', id, { from: segment.asset_id, to: na.id, reason: input.reason });
  });
  return getRental(ctx, actor, id);
}

export function addIncident(ctx: AppContext, actor: Actor, id: string, input: z.infer<typeof IncidentInput>) {
  ctx.db.tx(() => {
    const r = loadRow(ctx, actor, id);
    requireStatus(r, 'active', 'returned');
    const labels: Record<string, string> = { accident: 'Tai nạn', breakdown: 'Hỏng xe', traffic_fine: 'Phạt nguội', other: 'Sự cố khác' };
    if (input.chargeMinor > 0) addChargeRow(ctx, actor, id, 'incident', `${labels[input.kind]}: ${input.description}`.slice(0, 255), input.chargeMinor, false, null);
    event(ctx, actor, id, 'incident', `${labels[input.kind]}: ${input.description}`, { kind: input.kind, chargeMinor: input.chargeMinor });
    ctx.audit(actor, 'rental.incident', 'rental', id, input);
  });
  return getRental(ctx, actor, id);
}

// ---------------- nhận lại
export function returnRental(ctx: AppContext, actor: Actor, id: string, input: z.infer<typeof ReturnInput>) {
  idem(ctx, 'rental.return', input.clientKey, () => {
    const r = loadRow(ctx, actor, id);
    requireStatus(r, 'active');
    const now = ctx.now();
    const { segment } = closeSegment(ctx, actor, r, input, 'return');
    ctx.db.run('UPDATE assets SET state = ?, odometer_km = ?, fuel_pct = ?, updated_at = ? WHERE id = ?', input.needsMaintenance ? 'maintenance' : 'ready', input.odometerKm, input.fuelPct, now, segment.asset_id);
    // BR-12: trả sớm giải phóng lịch từ lúc trả (+ thời gian chuẩn bị); tiền thuê giữ theo hợp đồng.
    releaseHold(ctx, 'rental', id, now);
    // Phụ phí tự tính: trễ (BR-06), vượt km (BR-05), xăng (BR-07).
    const segs = ctx.db.all<Row>('SELECT * FROM rental_segments WHERE rental_id = ?', id);
    const driven = segs.reduce((acc, s) => acc + ((s.end_km ?? s.start_km) - s.start_km), 0);
    const late = lateFee(r.end_at, now, rateOf(r), r.late_hour_fee_minor, r.grace_minutes);
    if (late.feeMinor > 0) addChargeRow(ctx, actor, id, 'late', `Trả trễ ${Math.ceil(late.lateMs / 60_000)} phút`, late.feeMinor, true, null);
    const billedDays = rentalPrice(Math.max(r.end_at, now) - r.start_at, rateOf(r)).billedDays;
    const km = extraKm(driven, r.km_per_day, billedDays);
    if (km.extraKm > 0 && r.extra_km_fee_minor > 0) addChargeRow(ctx, actor, id, 'extra_km', `Vượt ${km.extraKm} km (chạy ${driven} / cho phép ${km.allowanceKm} km)`, km.extraKm * r.extra_km_fee_minor, true, null);
    const fuel = segs.reduce((acc, s) => acc + fuelFee(s.start_fuel_pct, s.end_fuel_pct ?? s.start_fuel_pct, r.fuel_fee_per_pct_minor), 0);
    if (fuel > 0) addChargeRow(ctx, actor, id, 'fuel', 'Xăng thiếu so với lúc giao', fuel, true, null);
    if (input.damageFeeMinor > 0) addChargeRow(ctx, actor, id, 'damage', `Hư hỏng: ${input.damageNote ?? ''}`.slice(0, 255), input.damageFeeMinor, false, null);
    if (input.cleaningFeeMinor > 0) addChargeRow(ctx, actor, id, 'cleaning', 'Phí vệ sinh xe', input.cleaningFeeMinor, false, null);
    ctx.db.run("UPDATE rentals SET status = 'returned', actual_end_at = ?, updated_at = ? WHERE id = ?", now, now, id);
    event(ctx, actor, id, 'return', `Nhận lại xe: ${input.odometerKm} km, xăng ${input.fuelPct}%`, { drivenKm: driven, lateMs: late.lateMs, needsMaintenance: input.needsMaintenance });
    ctx.audit(actor, 'rental.return', 'rental', id, { km: input.odometerKm, fuel: input.fuelPct, driven, needsMaintenance: input.needsMaintenance });
    ctx.outbox('rental', id, 'rental.returned', { rentalId: id });
    return { ok: true };
  });
  return getRental(ctx, actor, id);
}

// ---------------- phụ phí
/** Thêm phụ phí / điều chỉnh. Đơn đã đóng chỉ nhận dòng điều chỉnh có lý do, mở lại để quyết toán (BR-17). */
export function addCharge(ctx: AppContext, actor: Actor, id: string, input: z.infer<typeof ChargeInput>, approval: Approval) {
  ctx.db.tx(() => {
    const r = loadRow(ctx, actor, id);
    requireStatus(r, 'reserved', 'active', 'returned', 'closed');
    let approver: string | null = null;
    if (input.amountMinor < 0 && input.kind !== 'adjust') throw badRequest('Chỉ dòng điều chỉnh mới được âm');
    if (input.kind === 'adjust' && !input.reason?.trim()) throw badRequest('Cần nhập lý do điều chỉnh');
    if (input.amountMinor < 0) approver = permOrApproval(ctx, actor, 'rentals.discount', approval, 'Giảm trừ cần quản lý duyệt');
    if (r.status === 'closed') {
      if (input.kind !== 'adjust') throw conflict('CLOSED', 'Đơn đã quyết toán: chỉ thêm chứng từ điều chỉnh');
      approver = permOrApproval(ctx, actor, 'rentals.adjust', approval, 'Điều chỉnh đơn đã quyết toán cần quản lý duyệt') ?? approver;
      ctx.db.run("UPDATE rentals SET status = 'returned', closed_at = NULL, updated_at = ? WHERE id = ?", ctx.now(), id);
      event(ctx, actor, id, 'reopen', `Mở lại đơn để điều chỉnh: ${input.reason}`);
    }
    const m = moneyOf(ctx, r);
    if (m.totalMinor + input.amountMinor < 0) throw badRequest('Tổng tiền đơn không được âm');
    const cid = addChargeRow(ctx, actor, id, input.kind, input.description, input.amountMinor, false, input.reason ?? null);
    event(ctx, actor, id, 'charge', `${input.description}: ${input.amountMinor}`, { chargeId: cid, reason: input.reason ?? null });
    ctx.audit(actor, 'rental.charge', 'rental', id, { ...input, chargeId: cid }, approver);
  });
  return getRental(ctx, actor, id);
}

export function voidCharge(ctx: AppContext, actor: Actor, id: string, chargeId: string, reason: string, approval: Approval) {
  ctx.db.tx(() => {
    const r = loadRow(ctx, actor, id);
    requireStatus(r, 'reserved', 'active', 'returned');
    const ch = ctx.db.get<Row>('SELECT * FROM rental_charges WHERE id = ? AND rental_id = ?', chargeId, id);
    if (!ch) throw notFound('Phụ phí');
    if (ch.voided_at) throw conflict('ALREADY_VOIDED', 'Phụ phí đã hủy');
    const approver = permOrApproval(ctx, actor, 'rentals.discount', approval, 'Hủy phụ phí cần quản lý duyệt');
    const m = moneyOf(ctx, r);
    if (m.totalMinor - ch.amount_minor < 0) throw badRequest('Tổng tiền đơn không được âm');
    ctx.db.run('UPDATE rental_charges SET voided_at = ?, voided_by = ?, void_reason = ? WHERE id = ?', ctx.now(), actor.userId, reason, chargeId);
    event(ctx, actor, id, 'charge_void', `Hủy phụ phí ${ch.description}: ${reason}`, { chargeId });
    ctx.audit(actor, 'rental.charge_void', 'rental', id, { chargeId, amount: ch.amount_minor, reason }, approver);
  });
  return getRental(ctx, actor, id);
}

// ---------------- cọc giấy tờ
export function addCollateral(ctx: AppContext, actor: Actor, id: string, input: z.infer<typeof CollateralInput>) {
  ctx.db.tx(() => {
    const r = loadRow(ctx, actor, id);
    requireStatus(r, 'reserved', 'active');
    const cid = uuidv7();
    ctx.db.run('INSERT INTO rental_collaterals(id, rental_id, kind, description, received_at, received_by) VALUES (?,?,?,?,?,?)', cid, id, input.kind, input.description, ctx.now(), actor.userId);
    event(ctx, actor, id, 'collateral', `Nhận giữ: ${input.description}`, { collateralId: cid });
    ctx.audit(actor, 'rental.collateral_in', 'rental', id, input);
  });
  return getRental(ctx, actor, id);
}

export function returnCollateral(ctx: AppContext, actor: Actor, id: string, collateralId: string) {
  ctx.db.tx(() => {
    const r = loadRow(ctx, actor, id);
    if (r.status === 'active') throw conflict('BAD_STATUS', 'Xe chưa được nhận lại, chưa trả giấy tờ giữ');
    const x = ctx.db.get<Row>('SELECT * FROM rental_collaterals WHERE id = ? AND rental_id = ?', collateralId, id);
    if (!x) throw notFound('Giấy tờ giữ');
    if (x.returned_at) throw conflict('ALREADY_RETURNED', 'Giấy tờ đã trả');
    ctx.db.run('UPDATE rental_collaterals SET returned_at = ?, returned_by = ? WHERE id = ?', ctx.now(), actor.userId, collateralId);
    event(ctx, actor, id, 'collateral', `Trả lại khách: ${x.description}`, { collateralId });
    ctx.audit(actor, 'rental.collateral_out', 'rental', id, { collateralId });
  });
  return getRental(ctx, actor, id);
}

// ---------------- thu chi
export function addPayment(ctx: AppContext, actor: Actor, id: string, input: z.infer<typeof RentalPaymentInput>) {
  idem(ctx, 'rental.payment', input.idempotencyKey, () => {
    const r = loadRow(ctx, actor, id);
    requireStatus(r, 'reserved', 'active', 'returned');
    requirePerm(actor, input.kind === 'deposit' || input.kind === 'payment' ? 'payments.collect' : 'payments.refund');
    const shift = requireOpenShift(ctx);
    const m = moneyOf(ctx, r);
    if (input.kind === 'deposit_refund') {
      if (r.status === 'active') throw conflict('BAD_STATUS', 'Xe đang thuê, chưa hoàn cọc được');
      if (input.amountMinor > m.depositHeldMinor) throw badRequest(`Số hoàn lớn hơn tiền cọc đang giữ (${m.depositHeldMinor})`);
    }
    if (input.kind === 'payment' && input.amountMinor > Math.max(0, m.balanceMinor)) throw badRequest(`Số thu lớn hơn số còn phải thu (${Math.max(0, m.balanceMinor)})`);
    if (input.kind === 'refund' && input.amountMinor > Math.max(0, -m.balanceMinor)) throw badRequest(`Số hoàn lớn hơn số khách trả thừa (${Math.max(0, -m.balanceMinor)})`);
    const pid = addPaymentRow(ctx, actor, id, input.kind, input.method, input.amountMinor, shift.id, input.note ?? null, input.idempotencyKey);
    event(ctx, actor, id, 'payment', `${input.kind}: ${input.amountMinor}`, { paymentId: pid, method: input.method });
    ctx.audit(actor, 'rental.payment', 'rental', id, { kind: input.kind, method: input.method, amount: input.amountMinor });
    ctx.outbox('rental', id, 'rental.payment', { rentalId: id, paymentId: pid });
    return { paymentId: pid };
  });
  return getRental(ctx, actor, id);
}

/**
 * BR-13/BR-14: quyết toán — cấn trừ cọc vào số còn nợ, hoàn phần cọc thừa, thu phần còn thiếu (hoặc ghi công nợ),
 * hoàn tiền khách trả thừa. Giấy tờ giữ phải trả hết. Xong thì đóng đơn.
 */
export function settleRental(ctx: AppContext, actor: Actor, id: string, input: z.infer<typeof SettleInput>) {
  idem(ctx, 'rental.settle', input.idempotencyKey, () => {
    const r = loadRow(ctx, actor, id);
    requireStatus(r, 'returned');
    if (ctx.db.get('SELECT 1 FROM rental_collaterals WHERE rental_id = ? AND returned_at IS NULL', id)) throw conflict('COLLATERAL_HELD', 'Còn giấy tờ giữ của khách chưa trả');
    let m = moneyOf(ctx, r);
    const key = input.idempotencyKey;
    let shiftId: string | null = null;
    const shift = () => (shiftId ??= requireOpenShift(ctx).id);
    let n = 0;
    const k = () => `${key}:${++n}`;
    const apply = Math.min(m.depositHeldMinor, Math.max(0, m.balanceMinor));
    if (apply > 0) addPaymentRow(ctx, actor, id, 'deposit_apply', 'internal', apply, null, 'Cấn trừ cọc', k());
    m = moneyOf(ctx, r);
    if (m.depositHeldMinor > 0) {
      requirePerm(actor, 'payments.refund');
      addPaymentRow(ctx, actor, id, 'deposit_refund', input.refundMethod, m.depositHeldMinor, shift(), 'Hoàn cọc', k());
    }
    if (m.balanceMinor > 0) {
      if (input.collectMethod === 'debt') {
        requirePerm(actor, 'debt.sell');
        addPaymentRow(ctx, actor, id, 'to_debt', 'internal', m.balanceMinor, null, 'Ghi công nợ', k());
        addLedger(ctx, actor, r.customer_id, 'rental_debt', 'rental', id, m.balanceMinor, null, `Đơn thuê ${r.code}`);
      } else {
        requirePerm(actor, 'payments.collect');
        addPaymentRow(ctx, actor, id, 'payment', input.collectMethod, m.balanceMinor, shift(), 'Thu tiền thuê', k());
      }
    } else if (m.balanceMinor < 0) {
      requirePerm(actor, 'payments.refund');
      addPaymentRow(ctx, actor, id, 'refund', input.refundMethod, -m.balanceMinor, shift(), 'Hoàn tiền thừa', k());
    }
    const fin = moneyOf(ctx, r);
    if (fin.balanceMinor !== 0 || fin.depositHeldMinor !== 0) throw new AppError(500, 'SETTLE_MISMATCH', 'Quyết toán không cân');
    ctx.db.run("UPDATE rentals SET status = 'closed', closed_at = ?, updated_at = ? WHERE id = ?", ctx.now(), ctx.now(), id);
    event(ctx, actor, id, 'settle', 'Quyết toán, đóng đơn', { totalMinor: fin.totalMinor });
    ctx.audit(actor, 'rental.settle', 'rental', id, { totalMinor: fin.totalMinor, collectMethod: input.collectMethod, refundMethod: input.refundMethod });
    ctx.outbox('rental', id, 'rental.closed', { rentalId: id });
    return { ok: true };
  });
  return getRental(ctx, actor, id);
}

export function assertCanRead(actor: Actor): void {
  if (!actor.permissions.has('rentals.read')) throw forbidden();
}

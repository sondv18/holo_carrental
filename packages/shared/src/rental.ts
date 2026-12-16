// SPDX-License-Identifier: GPL-3.0-or-later
// Lõi tính tiền cho thuê tài sản theo thời gian (dùng chung máy chủ + giao diện báo giá).
// Mọi số tiền là số nguyên đồng; thời gian là mili-giây.

export const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;
export const WEEK_MS = 7 * DAY_MS;

export interface RateCard {
  /** Giá giờ; null = không cho thuê theo giờ (giờ lẻ tính tròn 1 ngày). */
  rateHourMinor: number | null;
  rateDayMinor: number;
  /** Giá tuần; null = không có giá tuần. */
  rateWeekMinor: number | null;
}

export interface PriceBreakdown {
  totalMinor: number;
  /** Số giờ tính tiền (làm tròn lên, tối thiểu 1). */
  hours: number;
  weeks: number;
  days: number;
  extraHours: number;
  /** Số ngày dùng tính km cho phép (làm tròn lên). */
  billedDays: number;
}

/**
 * BR-04: Giá thuê = tuần → ngày → giờ. Thời gian làm tròn lên theo giờ, tối thiểu 1 giờ.
 * Giờ lẻ không vượt giá 1 ngày (vượt thì tính 1 ngày); phần ngày + giờ lẻ không vượt giá 1 tuần.
 */
export function rentalPrice(durationMs: number, rate: RateCard): PriceBreakdown {
  if (!(durationMs > 0)) return { totalMinor: 0, hours: 0, weeks: 0, days: 0, extraHours: 0, billedDays: 0 };
  const hours = Math.max(1, Math.ceil(durationMs / HOUR_MS));
  const billedDays = Math.max(1, Math.ceil(hours / 24));
  let weeks = rate.rateWeekMinor !== null ? Math.floor(hours / 168) : 0;
  const rem = hours - weeks * 168;
  let days = Math.floor(rem / 24);
  let extraHours = rem % 24;
  let hourCost = 0;
  if (extraHours > 0) {
    if (rate.rateHourMinor === null || extraHours * rate.rateHourMinor >= rate.rateDayMinor) {
      days += 1;
      extraHours = 0;
    } else {
      hourCost = extraHours * rate.rateHourMinor;
    }
  }
  let tail = days * rate.rateDayMinor + hourCost;
  if (rate.rateWeekMinor !== null && tail >= rate.rateWeekMinor) {
    weeks += 1;
    days = 0;
    extraHours = 0;
    tail = 0;
  }
  const totalMinor = weeks * (rate.rateWeekMinor ?? 0) + tail;
  return { totalMinor, hours, weeks, days, extraHours, billedDays };
}

/** BR-06: Phí trả trễ. Trong thời gian ân hạn thì 0; quá ân hạn tính toàn bộ thời gian trễ theo giá giờ trễ, trần theo ngày. */
export function lateFee(dueAt: number, returnedAt: number, rate: RateCard, lateHourMinor: number | null, graceMinutes: number): { lateMs: number; feeMinor: number } {
  const lateMs = Math.max(0, returnedAt - dueAt);
  if (lateMs <= graceMinutes * 60_000) return { lateMs, feeMinor: 0 };
  const p = rentalPrice(lateMs, { rateHourMinor: lateHourMinor ?? rate.rateHourMinor, rateDayMinor: rate.rateDayMinor, rateWeekMinor: null });
  return { lateMs, feeMinor: p.totalMinor };
}

/** BR-05: Km vượt = km đã chạy − km/ngày × số ngày tính tiền. kmPerDay null = không giới hạn. */
export function extraKm(drivenKm: number, kmPerDay: number | null, billedDays: number): { allowanceKm: number | null; extraKm: number } {
  if (kmPerDay === null || kmPerDay <= 0) return { allowanceKm: null, extraKm: 0 };
  const allowanceKm = kmPerDay * Math.max(1, billedDays);
  return { allowanceKm, extraKm: Math.max(0, drivenKm - allowanceKm) };
}

/** BR-07: Phí xăng thiếu (theo % bình) so với lúc giao. */
export function fuelFee(handoverPct: number, returnPct: number, feePerPctMinor: number): number {
  return Math.max(0, handoverPct - returnPct) * Math.max(0, feePerPctMinor);
}

/** BR-01: Chuẩn hóa biển số để so trùng: bỏ khoảng trắng, gạch, chấm; in hoa. */
export function normalizePlate(input: string): string {
  return input.toUpperCase().replace(/[\s.\-_/]/g, '');
}

/** BR-02: Hai khoảng [s1, e1) và [s2, e2) có giao nhau không. */
export function overlaps(s1: number, e1: number, s2: number, e2: number): boolean {
  return s1 < e2 && s2 < e1;
}

export const RENTAL_STATUSES = ['quote', 'reserved', 'active', 'returned', 'closed', 'cancelled'] as const;
export type RentalStatus = (typeof RENTAL_STATUSES)[number];
export const RENTAL_STATUS_LABELS: Record<RentalStatus, string> = {
  quote: 'Báo giá',
  reserved: 'Đã đặt',
  active: 'Đang thuê',
  returned: 'Đã nhận lại',
  closed: 'Đã quyết toán',
  cancelled: 'Đã hủy',
};

export const ASSET_STATES = ['ready', 'on_rent', 'maintenance', 'retired'] as const;
export type AssetState = (typeof ASSET_STATES)[number];
export const ASSET_STATE_LABELS: Record<AssetState, string> = {
  ready: 'Sẵn sàng',
  on_rent: 'Đang cho thuê',
  maintenance: 'Bảo dưỡng',
  retired: 'Ngừng khai thác',
};

export const ASSET_KINDS = ['car', 'motorbike', 'other'] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];
export const ASSET_KIND_LABELS: Record<AssetKind, string> = { car: 'Ô tô', motorbike: 'Xe máy', other: 'Khác' };

export const DOC_TYPES = ['registration', 'inspection', 'insurance', 'badge', 'other'] as const;
export type DocType = (typeof DOC_TYPES)[number];
export const DOC_TYPE_LABELS: Record<DocType, string> = {
  registration: 'Đăng ký xe',
  inspection: 'Đăng kiểm',
  insurance: 'Bảo hiểm',
  badge: 'Phù hiệu',
  other: 'Giấy tờ khác',
};
/** Giấy tờ xe phải còn hạn suốt thời gian thuê mới được bàn giao (BR-08). */
export const REQUIRED_DOCS: DocType[] = ['registration', 'inspection', 'insurance'];

export const CHARGE_KINDS = ['late', 'extra_km', 'fuel', 'damage', 'cleaning', 'delivery', 'incident', 'other', 'adjust'] as const;
export type ChargeKind = (typeof CHARGE_KINDS)[number];
export const CHARGE_KIND_LABELS: Record<ChargeKind, string> = {
  late: 'Phí trả trễ',
  extra_km: 'Phí vượt km',
  fuel: 'Phí xăng thiếu',
  damage: 'Phí hư hỏng',
  cleaning: 'Phí vệ sinh',
  delivery: 'Phí giao nhận xe',
  incident: 'Phí sự cố',
  other: 'Phí khác',
  adjust: 'Điều chỉnh',
};

export const PAYMENT_KINDS = ['deposit', 'deposit_refund', 'payment', 'refund', 'deposit_apply', 'to_debt'] as const;
export type PaymentKind = (typeof PAYMENT_KINDS)[number];
export const PAYMENT_KIND_LABELS: Record<PaymentKind, string> = {
  deposit: 'Thu cọc',
  deposit_refund: 'Hoàn cọc',
  payment: 'Thu tiền thuê',
  refund: 'Hoàn tiền',
  deposit_apply: 'Cấn trừ cọc',
  to_debt: 'Ghi công nợ',
};

export const COLLATERAL_KINDS = ['id_card', 'passport', 'driver_license', 'motorbike', 'household', 'other'] as const;
export type CollateralKind = (typeof COLLATERAL_KINDS)[number];
export const COLLATERAL_KIND_LABELS: Record<CollateralKind, string> = {
  id_card: 'CCCD',
  passport: 'Hộ chiếu',
  driver_license: 'Bằng lái',
  motorbike: 'Xe máy thế chấp',
  household: 'Sổ hộ khẩu / giấy tờ nhà',
  other: 'Khác',
};

export interface RentalMoney {
  baseMinor: number;
  chargesMinor: number;
  discountMinor: number;
  totalMinor: number;
  paidMinor: number;
  depositHeldMinor: number;
  balanceMinor: number;
}

/** BR-13: tổng hợp tiền của một đơn từ các dòng phụ phí và thu/chi. */
export function rentalMoney(baseMinor: number, discountMinor: number, charges: number[], payments: { kind: PaymentKind; amountMinor: number }[]): RentalMoney {
  const chargesMinor = charges.reduce((a, b) => a + b, 0);
  const sum = (k: PaymentKind) => payments.filter((p) => p.kind === k).reduce((a, p) => a + p.amountMinor, 0);
  const depositHeldMinor = sum('deposit') - sum('deposit_refund') - sum('deposit_apply');
  const paidMinor = sum('payment') + sum('deposit_apply') + sum('to_debt') - sum('refund');
  const totalMinor = baseMinor + chargesMinor - discountMinor;
  return { baseMinor, chargesMinor, discountMinor, totalMinor, paidMinor, depositHeldMinor, balanceMinor: totalMinor - paidMinor };
}

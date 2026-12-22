// SPDX-License-Identifier: GPL-3.0-or-later
// Zod schemas cho input API (dùng chung server validate + web form) và kiểu DTO trả về.
import { z } from 'zod';
import type { Permission, RoleCode, DiscountLimits } from './permissions.ts';

const id = z.string().min(1).max(64);
const money = z.number().int().min(0).max(1e13);
const text = (max = 255) => z.string().trim().max(max);
const optText = (max = 255) => z.string().trim().max(max).optional().nullable();

// ---------------- Auth / setup
export const SetupInput = z.object({
  storeName: text(120).min(1),
  storePhone: optText(30),
  storeAddress: optText(255),
  adminUsername: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9_.]+$/),
  adminFullName: text(80).min(1),
  adminPassword: z.string().min(8).max(128),
  adminPin: z.string().regex(/^\d{4,6}$/),
  sampleData: z.boolean().default(false),
  /** Chỉ chế độ máy chủ: mã khởi tạo in ra trong nhật ký máy chủ lần chạy đầu. */
  setupToken: z.string().trim().max(64).optional(),
});
export type SetupInput = z.infer<typeof SetupInput>;

export const LoginInput = z.object({ username: z.string().trim().min(1).max(40), password: z.string().min(1).max(128) });
export const ApproveInput = z.object({ username: z.string().trim().min(1).max(40), pin: z.string().regex(/^\d{4,6}$/), permission: z.string().max(60) });
export const ChangePasswordInput = z.object({ oldPassword: z.string().min(1), newPassword: z.string().min(8).max(128) });

export const UserInput = z.object({
  username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9_.]+$/),
  fullName: text(80).min(1),
  role: z.enum(['admin', 'manager', 'agent', 'technician']),
  branchId: id.nullable().optional(),
  password: z.string().min(8).max(128).optional(),
  pin: z.string().regex(/^\d{4,6}$/).optional().nullable(),
  active: z.boolean().default(true),
});

// ---------------- Chi nhánh
export const BranchInput = z.object({ name: text(120).min(1), address: optText(255), phone: optText(30), active: z.boolean().default(true) });

// ---------------- Khách hàng
export const CustomerInput = z.object({
  name: text(120).min(1),
  phone: optText(30),
  idNo: optText(30),
  idIssuedAt: z.number().int().nullable().optional(),
  licenseNo: optText(30),
  licenseClass: optText(20),
  licenseExpiry: z.number().int().nullable().optional(),
  birthYear: z.number().int().min(1900).max(2100).nullable().optional(),
  creditLimitMinor: money.nullable().optional(),
  address: optText(255),
  taxCode: optText(20),
  note: optText(500),
  blacklisted: z.boolean().default(false),
  blacklistReason: optText(255),
  openingDebtMinor: z.number().int().min(0).max(1e13).optional(),
  active: z.boolean().default(true),
});
export type CustomerInput = z.infer<typeof CustomerInput>;

// ---------------- Loại xe & xe
const rateMoney = money.max(1e11);
export const AssetTypeInput = z.object({
  name: text(120).min(1),
  kind: z.enum(['car', 'motorbike', 'other']),
  seats: z.number().int().min(0).max(100).nullable().optional(),
  transmission: z.enum(['auto', 'manual']).nullable().optional(),
  fuel: z.enum(['gasoline', 'diesel', 'electric', 'hybrid']).nullable().optional(),
  licenseClass: optText(20),
  rateHourMinor: rateMoney.nullable(),
  rateDayMinor: rateMoney.refine((v) => v > 0, 'Giá ngày phải lớn hơn 0'),
  rateWeekMinor: rateMoney.nullable(),
  depositMinor: rateMoney,
  kmPerDay: z.number().int().min(0).max(100000).nullable(),
  extraKmFeeMinor: rateMoney,
  lateHourFeeMinor: rateMoney.nullable(),
  fuelFeePerPctMinor: rateMoney,
  accessories: z.array(text(60).min(1)).max(30).default([]),
  active: z.boolean().default(true),
});
export type AssetTypeInput = z.infer<typeof AssetTypeInput>;

export const AssetInput = z.object({
  typeId: id,
  branchId: id,
  code: z.string().trim().max(30).optional().nullable(),
  plate: text(20).min(3),
  vin: optText(40),
  engineNo: optText(40),
  color: optText(30),
  year: z.number().int().min(1950).max(2100).nullable().optional(),
  odometerKm: z.number().int().min(0).max(5_000_000),
  fuelPct: z.number().int().min(0).max(100),
  purchaseCostMinor: money.nullable().optional(),
  nextServiceKm: z.number().int().min(0).max(5_000_000).nullable().optional(),
  nextServiceAt: z.number().int().nullable().optional(),
  note: optText(500),
});
export type AssetInput = z.infer<typeof AssetInput>;
export const AssetStateInput = z.object({ state: z.enum(['ready', 'retired']), reason: text(255).min(3) });

export const AssetDocInput = z.object({
  docType: z.enum(['registration', 'inspection', 'insurance', 'badge', 'other']),
  number: optText(60),
  issuedAt: z.number().int().nullable().optional(),
  expiresAt: z.number().int().nullable().optional(),
  note: optText(255),
});

// ---------------- Đơn thuê
export const RentalCreateInput = z
  .object({
    assetId: id,
    customerId: id,
    startAt: z.number().int(),
    endAt: z.number().int(),
    /** true = chỉ báo giá (không giữ lịch, BR-03) */
    quoteOnly: z.boolean().default(false),
    depositRequiredMinor: money.optional(),
    discountMinor: money.default(0),
    discountReason: optText(255),
    pickupPlace: optText(255),
    returnPlace: optText(255),
    note: optText(1000),
    clientKey: z.string().min(8).max(64),
  })
  .refine((v) => v.endAt > v.startAt, 'Thời gian trả phải sau thời gian nhận');
export type RentalCreateInput = z.infer<typeof RentalCreateInput>;

export const RentalPatchInput = z.object({
  startAt: z.number().int().optional(),
  endAt: z.number().int().optional(),
  assetId: id.optional(),
  depositRequiredMinor: money.optional(),
  discountMinor: money.optional(),
  discountReason: optText(255),
  pickupPlace: optText(255),
  returnPlace: optText(255),
  note: optText(1000),
  reason: optText(255),
});
export const ReasonInput = z.object({ reason: text(255).min(3) });
export const ExtendInput = z.object({ endAt: z.number().int(), reason: optText(255) });

const photo = z.string().max(4_000_000).regex(/^data:image\/(jpeg|png|webp);base64,/, 'Ảnh không hợp lệ');
export const InspectionInput = z.object({
  odometerKm: z.number().int().min(0).max(5_000_000),
  fuelPct: z.number().int().min(0).max(100),
  accessories: z.array(text(60)).max(30).default([]),
  damageNote: optText(1000),
  note: optText(1000),
  photos: z.array(photo).max(8).default([]),
  signedBy: optText(120),
});
export type InspectionInput = z.infer<typeof InspectionInput>;

export const HandoverInput = InspectionInput.extend({
  docsVerified: z.boolean(),
  clientKey: z.string().min(8).max(64),
});
export const ReturnInput = InspectionInput.extend({
  /** Phí hư hỏng phát hiện khi nhận lại (BR-09) */
  damageFeeMinor: money.default(0),
  cleaningFeeMinor: money.default(0),
  /** Xe cần bảo dưỡng / sửa sau khi nhận lại: khóa xe (BR-18) */
  needsMaintenance: z.boolean().default(false),
  clientKey: z.string().min(8).max(64),
});
export const SwapInput = z.object({
  newAssetId: id,
  oldReturn: InspectionInput,
  newHandover: InspectionInput,
  reason: text(255).min(3),
});

export const ChargeInput = z.object({
  kind: z.enum(['damage', 'cleaning', 'delivery', 'incident', 'other', 'adjust']),
  description: text(255).min(1),
  amountMinor: z.number().int().min(-1e11).max(1e11).refine((v) => v !== 0, 'Số tiền phải khác 0'),
  reason: optText(255),
});
export const IncidentInput = z.object({
  kind: z.enum(['accident', 'breakdown', 'traffic_fine', 'other']),
  description: text(1000).min(3),
  chargeMinor: money.default(0),
});

export const PaymentMethod = z.enum(['cash', 'bank_transfer', 'card']);
export type PaymentMethod = z.infer<typeof PaymentMethod>;
export const RentalPaymentInput = z.object({
  kind: z.enum(['deposit', 'deposit_refund', 'payment', 'refund']),
  method: PaymentMethod,
  amountMinor: money.refine((v) => v > 0, 'Số tiền phải lớn hơn 0'),
  note: optText(255),
  idempotencyKey: z.string().min(8).max(64),
});
export const SettleInput = z.object({
  /** Cách thu phần còn thiếu sau khi cấn trừ cọc */
  collectMethod: z.union([PaymentMethod, z.literal('debt')]).default('cash'),
  /** Cách hoàn phần cọc / tiền thừa */
  refundMethod: PaymentMethod.default('cash'),
  idempotencyKey: z.string().min(8).max(64),
});
export const CollateralInput = z.object({
  kind: z.enum(['id_card', 'passport', 'driver_license', 'motorbike', 'household', 'other']),
  description: text(255).min(1),
});

// ---------------- Bảo dưỡng
export const MaintenanceInput = z
  .object({
    assetId: id,
    kind: z.enum(['scheduled', 'repair', 'inspection', 'other']),
    title: text(255).min(1),
    startAt: z.number().int(),
    endAt: z.number().int(),
    vendor: optText(120),
    estimatedCostMinor: money.default(0),
    note: optText(1000),
  })
  .refine((v) => v.endAt > v.startAt, 'Thời gian kết thúc phải sau thời gian bắt đầu');
export const MaintenanceDoneInput = z.object({
  costMinor: money,
  odometerKm: z.number().int().min(0).max(5_000_000).nullable().optional(),
  nextServiceKm: z.number().int().min(0).max(5_000_000).nullable().optional(),
  nextServiceAt: z.number().int().nullable().optional(),
  note: optText(1000),
});

// ---------------- Ca
export const ShiftOpenInput = z.object({ openingCashMinor: money });
export const ShiftCloseInput = z.object({ countedCashMinor: money, note: optText(500) });
export const DebtPaymentInput = z.object({ amountMinor: money.refine((v) => v > 0), method: z.enum(['cash', 'bank_transfer']), note: optText(500) });

// ---------------- Settings
export const StoreSettingsInput = z.object({
  name: text(120).min(1),
  phone: optText(30),
  address: optText(255),
  taxCode: optText(20),
  receiptFooter: optText(300),
  contractTerms: optText(5000),
  paperWidth: z.enum(['58', '80', 'A4']),
  kioskPrinting: z.boolean(),
  turnaroundMinutes: z.number().int().min(0).max(7 * 24 * 60),
  graceMinutes: z.number().int().min(0).max(24 * 60),
  bankBin: z.string().regex(/^\d{6}$/).nullable().optional(),
  bankAccountNo: z.string().regex(/^[0-9A-Za-z]{1,19}$/).nullable().optional(),
  bankAccountName: optText(80),
  showQrOnReceipt: z.boolean(),
  backupExternalDir: optText(400),
  backupPasswordEnabled: z.boolean().optional(),
  backupOrdersExcel: z.boolean().optional(),
  updateCheckEnabled: z.boolean(),
  sessionIdleHours: z.number().int().min(1).max(72),
});
export type StoreSettingsInput = z.infer<typeof StoreSettingsInput>;

// ---------------- DTOs
export interface MeDto {
  user: { id: string; username: string; fullName: string; role: RoleCode; branchId: string | null; branchName: string | null };
  permissions: Permission[];
  csrfToken: string;
  store: { id: string; name: string; timezone: string };
}

export interface DiscountLimitsDto {
  limits: DiscountLimits;
}

export interface ApiErrorDto {
  code: string;
  message: string;
  details?: unknown;
  requestId?: string;
}

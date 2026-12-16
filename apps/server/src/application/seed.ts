// SPDX-License-Identifier: GPL-3.0-or-later
// Dữ liệu mẫu để dùng thử (chọn trong màn Thiết lập lần đầu). Tên khách / giấy tờ đều là dữ liệu giả, có chữ "(mẫu)".
import type { Row } from '../db/database.ts';
import type { AppContext } from '../core/context.ts';
import { DAY_MS, HOUR_MS } from '@carrental/shared';
import { loadActor } from './auth.ts';
import { saveAsset, saveAssetDoc, saveBranch, saveType } from './assets.ts';
import { createMaintenance } from './maintenance.ts';
import { saveCustomer } from './partners.ts';
import { addCollateral, addPayment, createRental, handover, returnRental, settleRental } from './rentals.ts';
import { openShift } from './shifts.ts';

/** Chạy fn như thể đồng hồ đang ở thời điểm `at` (để dựng lịch sử mẫu). */
function at<T>(ctx: AppContext, t: number, fn: () => T): T {
  const old = ctx.opts.now;
  (ctx.opts as { now?: () => number }).now = () => t;
  try {
    return fn();
  } finally {
    (ctx.opts as { now?: () => number }).now = old;
  }
}

export function seedSampleData(ctx: AppContext, adminId: string): void {
  const actor = loadActor(ctx, adminId, 'seed')!;
  const now = ctx.now();
  const hourStart = now - (now % HOUR_MS);
  const main = ctx.db.get<Row>('SELECT id FROM branches WHERE store_id = ? ORDER BY code LIMIT 1', ctx.storeId())!.id as string;
  const b2 = saveBranch(ctx, actor, null, { name: 'Chi nhánh sân bay (mẫu)', address: null, phone: null, active: true });

  const T = (name: string, kind: 'car' | 'motorbike', o: Partial<Parameters<typeof saveType>[3]>) =>
    saveType(ctx, actor, null, {
      name,
      kind,
      seats: null,
      transmission: 'auto',
      fuel: 'gasoline',
      licenseClass: kind === 'car' ? 'B' : 'A1',
      rateHourMinor: null,
      rateDayMinor: 100_000,
      rateWeekMinor: null,
      depositMinor: 0,
      kmPerDay: null,
      extraKmFeeMinor: 0,
      lateHourFeeMinor: null,
      fuelFeePerPctMinor: 0,
      accessories: [],
      active: true,
      ...o,
    });
  const carAcc = ['Chìa khóa', 'Lốp dự phòng', 'Bộ dụng cụ', 'Bình chữa cháy', 'Thảm sàn'];
  const vios = T('Toyota Vios 2023 số tự động (mẫu)', 'car', { seats: 5, rateHourMinor: 120_000, rateDayMinor: 800_000, rateWeekMinor: 5_000_000, depositMinor: 5_000_000, kmPerDay: 300, extraKmFeeMinor: 5_000, lateHourFeeMinor: 150_000, fuelFeePerPctMinor: 12_000, accessories: carAcc });
  const xpander = T('Mitsubishi Xpander 7 chỗ (mẫu)', 'car', { seats: 7, rateHourMinor: 150_000, rateDayMinor: 1_000_000, rateWeekMinor: 6_300_000, depositMinor: 7_000_000, kmPerDay: 300, extraKmFeeMinor: 6_000, lateHourFeeMinor: 180_000, fuelFeePerPctMinor: 14_000, accessories: carAcc });
  const vision = T('Honda Vision (mẫu)', 'motorbike', { transmission: 'auto', rateDayMinor: 150_000, rateWeekMinor: 900_000, depositMinor: 2_000_000, fuelFeePerPctMinor: 1_000, accessories: ['Chìa khóa', 'Mũ bảo hiểm x2', 'Áo mưa'] });
  const airblade = T('Honda Air Blade 125 (mẫu)', 'motorbike', { rateDayMinor: 200_000, rateWeekMinor: 1_200_000, depositMinor: 3_000_000, fuelFeePerPctMinor: 1_200, accessories: ['Chìa khóa', 'Mũ bảo hiểm x2', 'Áo mưa'] });

  const A = (typeId: string, plate: string, km: number, branchId = main, color = 'Trắng') =>
    saveAsset(ctx, actor, null, { typeId, branchId, plate, odometerKm: km, fuelPct: 100, color, year: 2023, nextServiceKm: km + 5000, note: 'Xe mẫu' });
  const yearMs = 365 * DAY_MS;
  const docs = (assetId: string, inspectionExpiry = now + 200 * DAY_MS) => {
    saveAssetDoc(ctx, actor, assetId, null, { docType: 'registration', number: 'DEMO-DK', issuedAt: now - yearMs, expiresAt: null, note: null });
    saveAssetDoc(ctx, actor, assetId, null, { docType: 'inspection', number: 'DEMO-KD', issuedAt: now - 160 * DAY_MS, expiresAt: inspectionExpiry, note: null });
    saveAssetDoc(ctx, actor, assetId, null, { docType: 'insurance', number: 'DEMO-BH', issuedAt: now - 100 * DAY_MS, expiresAt: now + 265 * DAY_MS, note: null });
  };
  const car1 = A(vios, '51K-000.01', 18_200);
  const car2 = A(vios, '51K-000.02', 25_400, main, 'Bạc');
  const car3 = A(xpander, '51K-000.03', 9_000, main, 'Đen');
  const car4 = A(xpander, '51K-000.04', 31_000, b2, 'Xám');
  const bike1 = A(vision, '59X1-000.01', 6_100, main, 'Đỏ');
  const bike2 = A(vision, '59X1-000.02', 7_300, main, 'Trắng');
  const bike3 = A(airblade, '59X1-000.03', 4_200, b2, 'Đen');
  for (const id of [car1, car2, car3, car4, bike1, bike2, bike3]) docs(id);
  // Một xe sắp hết hạn đăng kiểm để thấy cảnh báo
  ctx.db.run("UPDATE asset_documents SET expires_at = ? WHERE asset_id = ? AND doc_type = 'inspection'", now + 12 * DAY_MS, car2);
  // Một xe đến hạn bảo dưỡng
  ctx.db.run('UPDATE assets SET next_service_km = ? WHERE id = ?', 25_600, car2);

  const C = (name: string, phone: string, n: string) =>
    saveCustomer(ctx, actor, null, {
      name,
      phone,
      idNo: `DEMO${n}`,
      licenseNo: `GPLX-DEMO${n}`,
      licenseClass: 'B',
      licenseExpiry: now + 3 * yearMs,
      birthYear: 1990,
      address: null,
      note: 'Khách mẫu',
      blacklisted: false,
      active: true,
    });
  const kh1 = C('Anh Minh (mẫu)', '0900000001', '0001');
  const kh2 = C('Chị Lan (mẫu)', '0900000002', '0002');
  const kh3 = C('Anh Tuấn (mẫu)', '0900000003', '0003');

  const insp = (km: number, fuel: number) => ({ odometerKm: km, fuelPct: fuel, accessories: carAcc, damageNote: null, note: null, photos: [], signedBy: null });
  // Lịch sử: đơn đã thuê và quyết toán tuần trước
  const t0 = hourStart - 8 * DAY_MS;
  at(ctx, t0 - HOUR_MS, () => openShift(ctx, actor, 0));
  const r1 = at(ctx, t0 - HOUR_MS, () => createRental(ctx, actor, { assetId: car3, customerId: kh2, startAt: t0, endAt: t0 + 3 * DAY_MS, quoteOnly: false, discountMinor: 0, clientKey: 'seed-r1-create' }, null)).id;
  at(ctx, t0 - HOUR_MS / 2, () => addPayment(ctx, actor, r1, { kind: 'deposit', method: 'cash', amountMinor: 7_000_000, idempotencyKey: 'seed-r1-dep' }));
  at(ctx, t0, () => handover(ctx, actor, r1, { ...insp(9_000, 100), docsVerified: true, clientKey: 'seed-r1-ho' }, null));
  at(ctx, t0 + 3 * DAY_MS + 2 * HOUR_MS, () =>
    returnRental(ctx, actor, r1, { ...insp(9_800, 80), damageFeeMinor: 0, cleaningFeeMinor: 0, needsMaintenance: false, clientKey: 'seed-r1-ret' }),
  );
  at(ctx, t0 + 3 * DAY_MS + 3 * HOUR_MS, () => settleRental(ctx, actor, r1, { collectMethod: 'cash', refundMethod: 'cash', idempotencyKey: 'seed-r1-settle' }));
  ctx.db.run("UPDATE shifts SET status = 'closed', closed_at = ?, expected_cash_minor = 0, counted_cash_minor = 0, diff_minor = 0 WHERE store_id = ? AND status = 'open'", t0 + 3 * DAY_MS + 4 * HOUR_MS, ctx.storeId());

  // Ca hiện tại
  openShift(ctx, actor, 2_000_000);
  // Đang thuê: nhận từ hôm qua, trả ngày mai
  const s2 = hourStart - DAY_MS;
  const r2 = at(ctx, s2 - HOUR_MS, () => createRental(ctx, actor, { assetId: car1, customerId: kh1, startAt: s2, endAt: s2 + 2 * DAY_MS, quoteOnly: false, discountMinor: 0, clientKey: 'seed-r2-create' }, null)).id;
  at(ctx, s2 - HOUR_MS / 2, () => addPayment(ctx, actor, r2, { kind: 'deposit', method: 'bank_transfer', amountMinor: 5_000_000, idempotencyKey: 'seed-r2-dep' }));
  at(ctx, s2 - HOUR_MS / 2, () => addCollateral(ctx, actor, r2, { kind: 'motorbike', description: 'Xe máy Wave biển 59X2-DEMO (mẫu)' }));
  at(ctx, s2, () => handover(ctx, actor, r2, { ...insp(18_200, 100), docsVerified: true, clientKey: 'seed-r2-ho' }, null));
  // Xe máy đang thuê quá hạn
  const s3 = hourStart - 3 * DAY_MS;
  const r3 = at(ctx, s3, () => createRental(ctx, actor, { assetId: bike1, customerId: kh3, startAt: s3, endAt: hourStart - 2 * HOUR_MS, quoteOnly: false, discountMinor: 0, clientKey: 'seed-r3-create' }, null)).id;
  at(ctx, s3, () => addPayment(ctx, actor, r3, { kind: 'deposit', method: 'cash', amountMinor: 2_000_000, idempotencyKey: 'seed-r3-dep' }));
  at(ctx, s3, () => handover(ctx, actor, r3, { ...insp(6_100, 100), accessories: ['Chìa khóa', 'Mũ bảo hiểm x2'], docsVerified: true, clientKey: 'seed-r3-ho' }, null));
  // Đặt trước: nhận chiều nay và tuần sau
  createRental(ctx, actor, { assetId: car3, customerId: kh3, startAt: hourStart + 4 * HOUR_MS, endAt: hourStart + 4 * HOUR_MS + 2 * DAY_MS, quoteOnly: false, discountMinor: 0, pickupPlace: 'Giao tận nhà', clientKey: 'seed-r4-create' }, null);
  createRental(ctx, actor, { assetId: bike2, customerId: kh2, startAt: hourStart + 5 * DAY_MS, endAt: hourStart + 12 * DAY_MS, quoteOnly: false, discountMinor: 0, clientKey: 'seed-r5-create' }, null);
  createRental(ctx, actor, { assetId: car4, customerId: kh1, startAt: hourStart + 2 * DAY_MS, endAt: hourStart + 4 * DAY_MS, quoteOnly: true, discountMinor: 0, clientKey: 'seed-r6-create' }, null);
  // Lịch bảo dưỡng
  createMaintenance(ctx, actor, { assetId: car2, kind: 'scheduled', title: 'Bảo dưỡng 25.000 km (mẫu)', startAt: hourStart + 3 * DAY_MS, endAt: hourStart + 3 * DAY_MS + 6 * HOUR_MS, vendor: 'Gara mẫu', estimatedCostMinor: 1_500_000 });
}

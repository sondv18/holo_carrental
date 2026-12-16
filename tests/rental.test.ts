// SPDX-License-Identifier: GPL-3.0-or-later
// Nghiệm thu lõi LỊCH TÀI SẢN + đơn thuê, đặt tên theo mã quy tắc trong docs/02-dac-ta.md.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Client, DAY, HOUR, book, createCar, createCarType, createCustomer, idem, inspection, makeEnv, openShift, type TestEnv } from './helpers.ts';

let env: TestEnv;
let admin: Client;
let T0: number;
let typeId: string;
let car: any;
let kh: any;

beforeEach(async () => {
  env = await makeEnv();
  admin = await Client.login(env);
  T0 = env.clock.now;
  typeId = (await createCarType(admin)).id;
  car = await createCar(admin, typeId, '51A-111.11');
  kh = await createCustomer(admin, 'Anh Test');
});
afterEach(async () => {
  await env.close();
});

async function rented(start = T0, end = T0 + 2 * DAY) {
  const r = (await book(admin, car.id, kh.id, start, end)).json();
  await openShift(admin);
  await admin.ok('POST', `/rentals/${r.id}/payments`, { kind: 'deposit', method: 'cash', amountMinor: 5_000_000, idempotencyKey: idem() });
  return admin.ok<any>('POST', `/rentals/${r.id}/handover`, { ...inspection(10_000, 100), docsVerified: true, clientKey: idem() });
}

describe('BR-01 tài sản từng chiếc', () => {
  it('BR-01 biển số trùng (khác cách viết) bị từ chối', async () => {
    const r = await admin.post('/assets', { typeId, branchId: car.branchId, plate: '51a 11111', odometerKm: 0, fuelPct: 100 });
    expect(r.statusCode).toBe(409);
    expect(r.json().code).toBe('DUPLICATE_PLATE');
  });
});

describe('BR-02/03 lịch xe chống trùng', () => {
  it('BR-02 đặt trùng khoảng bị từ chối, liền kề sau thời gian chuẩn bị thì được', async () => {
    expect((await book(admin, car.id, kh.id, T0 + DAY, T0 + 3 * DAY)).statusCode).toBe(200);
    const dup = await book(admin, car.id, kh.id, T0 + 2 * DAY, T0 + 4 * DAY);
    expect(dup.statusCode).toBe(409);
    expect(dup.json().code).toBe('SCHEDULE_CONFLICT');
    // Thời gian chuẩn bị mặc định 60 phút
    expect((await book(admin, car.id, kh.id, T0 + 3 * DAY + 30 * 60_000, T0 + 4 * DAY)).statusCode).toBe(409);
    expect((await book(admin, car.id, kh.id, T0 + 3 * DAY + HOUR, T0 + 4 * DAY)).statusCode).toBe(200);
    expect((await book(admin, car.id, kh.id, T0, T0 + DAY - HOUR)).statusCode).toBe(200);
  });

  it('BR-02 gửi song song hai đơn cùng khoảng: chỉ một đơn được giữ lịch', async () => {
    const rs = await Promise.all([1, 2, 3].map(() => book(admin, car.id, kh.id, T0 + DAY, T0 + 2 * DAY)));
    expect(rs.filter((r) => r.statusCode === 200)).toHaveLength(1);
  });

  it('BR-03 báo giá không giữ lịch; xác nhận mới giữ và kiểm tra trùng', async () => {
    const q = (await book(admin, car.id, kh.id, T0 + DAY, T0 + 2 * DAY, { quoteOnly: true })).json();
    expect(q.status).toBe('quote');
    expect((await book(admin, car.id, kh.id, T0 + DAY, T0 + 2 * DAY)).statusCode).toBe(200);
    const c = await admin.post(`/rentals/${q.id}/confirm`);
    expect(c.statusCode).toBe(409);
  });

  it('BR-02 lịch xe và tìm xe trống kèm báo giá', async () => {
    await book(admin, car.id, kh.id, T0 + DAY, T0 + 2 * DAY);
    const car2 = await createCar(admin, typeId, '51A-222.22');
    const av = await admin.ok<any[]>('GET', `/availability?startAt=${T0 + DAY}&endAt=${T0 + 2 * DAY}`);
    expect(av.find((x) => x.asset.id === car.id).available).toBe(false);
    const free = av.find((x) => x.asset.id === car2.id);
    expect(free.available).toBe(true);
    expect(free.quote.totalMinor).toBe(800_000);
    const cal = await admin.ok<any>('GET', `/calendar?startAt=${T0}&endAt=${T0 + 7 * DAY}`);
    expect(cal.holds.filter((h: any) => h.assetId === car.id)).toHaveLength(1);
  });

  it('BR-02 xe trả trễ vẫn chiếm lịch tới khi nhận lại', async () => {
    await rented(T0, T0 + DAY);
    env.clock.now = T0 + DAY + 5 * HOUR;
    const r = await book(admin, car.id, kh.id, T0 + DAY + 5 * HOUR + 30 * 60_000, T0 + 2 * DAY);
    expect(r.statusCode).toBe(409);
  });
});

describe('BR-04 giá chốt vào đơn', () => {
  it('BR-04 tính giá theo bảng giá; đổi bảng giá sau không ảnh hưởng đơn đã tạo', async () => {
    const r = (await book(admin, car.id, kh.id, T0, T0 + DAY + 3 * HOUR)).json();
    expect(r.money.baseMinor).toBe(1_100_000);
    await admin.ok('PUT', `/asset-types/${typeId}`, { name: 'Vios', kind: 'car', rateHourMinor: 1, rateDayMinor: 1, rateWeekMinor: null, depositMinor: 0, kmPerDay: null, extraKmFeeMinor: 0, lateHourFeeMinor: null, fuelFeePerPctMinor: 0 });
    const again = await admin.ok<any>('GET', `/rentals/${r.id}`);
    expect(again.money.baseMinor).toBe(1_100_000);
    expect(again.rates.rateDayMinor).toBe(800_000);
  });
});

describe('BR-08 điều kiện bàn giao', () => {
  it('BR-08 thiếu cọc / giấy tờ xe cần quản lý duyệt; đủ thì bàn giao được', async () => {
    const r = (await book(admin, car.id, kh.id, T0, T0 + DAY)).json();
    // Nhân viên không có quyền bỏ qua
    await admin.ok('POST', '/admin/users', { username: 'nv1', fullName: 'Nhân viên', role: 'agent', password: 'nhanvien123', branchId: car.branchId });
    const nv = await Client.login(env, 'nv1', 'nhanvien123');
    const chk = await nv.ok<any>('GET', `/rentals/${r.id}/handover-checks`);
    expect(chk.problems.join(' ')).toContain('Chưa thu đủ cọc');
    const h = await nv.post(`/rentals/${r.id}/handover`, { ...inspection(10_000), docsVerified: true, clientKey: idem() });
    expect(h.statusCode).toBe(428);
    expect(h.json().details.permission).toBe('rentals.waive');
    const noVerify = await nv.post(`/rentals/${r.id}/handover`, { ...inspection(10_000), docsVerified: false, clientKey: idem() });
    expect(noVerify.statusCode).toBe(422);
    await openShift(nv);
    await nv.ok('POST', `/rentals/${r.id}/payments`, { kind: 'deposit', method: 'cash', amountMinor: 5_000_000, idempotencyKey: idem() });
    const ok = await nv.ok<any>('POST', `/rentals/${r.id}/handover`, { ...inspection(10_050, 90), docsVerified: true, clientKey: idem() });
    expect(ok.status).toBe('active');
    expect(ok.asset.state).toBe('on_rent');
  });

  it('BR-08 giấy tờ xe hết hạn trước khi trả xe được báo', async () => {
    const car2 = await createCar(admin, typeId, '51A-333.33', { docs: false });
    await admin.ok('POST', `/assets/${car2.id}/documents`, { docType: 'inspection', expiresAt: T0 + 12 * HOUR });
    const r = (await book(admin, car2.id, kh.id, T0, T0 + DAY)).json();
    const chk = await admin.ok<any>('GET', `/rentals/${r.id}/handover-checks`);
    expect(chk.problems).toContain('Đăng kiểm hết hạn trước khi trả xe');
    expect(chk.problems).toContain('Thiếu giấy tờ: Bảo hiểm');
  });

  it('BR-08 xe đang bảo dưỡng không bàn giao được', async () => {
    const m = await admin.ok<any>('POST', '/maintenance', { assetId: car.id, kind: 'repair', title: 'Thay lốp', startAt: T0, endAt: T0 + 2 * HOUR });
    await admin.ok('POST', `/maintenance/${m.id}/start`);
    const chk = (await admin.ok<any>('GET', `/assets/${car.id}`)).state;
    expect(chk).toBe('maintenance');
  });
});

describe('BR-09 biên bản bàn giao / nhận lại', () => {
  it('BR-09 ghi km, xăng, phụ kiện, ảnh; km nhận lại không nhỏ hơn km giao', async () => {
    const r = (await book(admin, car.id, kh.id, T0, T0 + DAY)).json();
    await openShift(admin);
    await admin.ok('POST', `/rentals/${r.id}/payments`, { kind: 'deposit', method: 'cash', amountMinor: 5_000_000, idempotencyKey: idem() });
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const a = await admin.ok<any>('POST', `/rentals/${r.id}/handover`, { ...inspection(10_000, 80, { accessories: ['Chìa khóa'], photos: [png] }), docsVerified: true, clientKey: idem() });
    const ho = a.inspections[0];
    expect(ho.kind).toBe('handover');
    expect(ho.accessories).toEqual(['Chìa khóa']);
    expect(ho.photoIds).toHaveLength(1);
    const img = await admin.get(`/photos/${ho.photoIds[0]}`);
    expect(img.headers['content-type']).toBe('image/png');
    const less = await admin.post(`/rentals/${r.id}/return`, { ...inspection(9_999), clientKey: idem() });
    expect(less.statusCode).toBe(422);
  });

  it('BR-15 bàn giao gửi lại cùng khóa không tạo biên bản thứ hai', async () => {
    const r = (await book(admin, car.id, kh.id, T0, T0 + DAY)).json();
    await openShift(admin);
    await admin.ok('POST', `/rentals/${r.id}/payments`, { kind: 'deposit', method: 'cash', amountMinor: 5_000_000, idempotencyKey: idem() });
    const key = idem();
    const body = { ...inspection(10_000), docsVerified: true, clientKey: key };
    await admin.ok('POST', `/rentals/${r.id}/handover`, body);
    const again = await admin.ok<any>('POST', `/rentals/${r.id}/handover`, body);
    expect(again.inspections).toHaveLength(1);
  });
});

describe('BR-05/06/07/12/13 nhận lại và quyết toán', () => {
  it('BR-06 BR-05 BR-07 phụ phí tự tính khi nhận lại trễ, vượt km, thiếu xăng; BR-13 quyết toán cấn trừ cọc', async () => {
    const r = await rented(T0, T0 + 2 * DAY); // tiền thuê 1.600.000
    env.clock.now = T0 + 2 * DAY + 3 * HOUR; // trễ 3 giờ (ân hạn 60 phút) → 300.000
    const ret = await admin.ok<any>('POST', `/rentals/${r.id}/return`, { ...inspection(10_700, 70), damageFeeMinor: 200_000, damageNote: 'Trầy cản', clientKey: idem() });
    const by = (k: string) => ret.charges.find((c: any) => c.kind === k)?.amountMinor;
    expect(by('late')).toBe(300_000);
    // 3 ngày tính km (2 ngày 3 giờ) × 300 = 900 km cho phép; chạy 700 → không vượt
    expect(by('extra_km')).toBeUndefined();
    expect(by('fuel')).toBe(300_000);
    expect(by('damage')).toBe(200_000);
    expect(ret.status).toBe('returned');
    expect(ret.asset.state).toBe('ready');
    expect(ret.money.totalMinor).toBe(1_600_000 + 300_000 + 300_000 + 200_000);
    const s = await admin.ok<any>('POST', `/rentals/${r.id}/settle`, { refundMethod: 'cash', idempotencyKey: idem() });
    expect(s.status).toBe('closed');
    expect(s.money.balanceMinor).toBe(0);
    expect(s.money.depositHeldMinor).toBe(0);
    const refund = s.payments.find((p: any) => p.kind === 'deposit_refund');
    expect(refund.amountMinor).toBe(5_000_000 - 2_400_000);
  });

  it('BR-05 vượt km tính phí', async () => {
    const r = await rented(T0, T0 + DAY);
    env.clock.now = T0 + DAY - HOUR;
    const ret = await admin.ok<any>('POST', `/rentals/${r.id}/return`, { ...inspection(10_350), clientKey: idem() });
    expect(ret.charges.find((c: any) => c.kind === 'extra_km').amountMinor).toBe(50 * 5_000);
  });

  it('BR-12 trả sớm giải phóng lịch; tiền thuê giữ theo hợp đồng', async () => {
    const r = await rented(T0, T0 + 3 * DAY);
    env.clock.now = T0 + DAY;
    const ret = await admin.ok<any>('POST', `/rentals/${r.id}/return`, { ...inspection(10_100), clientKey: idem() });
    expect(ret.money.baseMinor).toBe(2_400_000);
    expect((await book(admin, car.id, kh.id, T0 + DAY + 30 * 60_000, T0 + 2 * DAY)).statusCode).toBe(409); // còn thời gian chuẩn bị
    expect((await book(admin, car.id, kh.id, T0 + DAY + HOUR, T0 + 2 * DAY)).statusCode).toBe(200);
  });

  it('BR-13 thiếu tiền sau cấn trừ cọc: thu thêm hoặc ghi công nợ (cần quyền)', async () => {
    const r = await rented(T0, T0 + 7 * DAY); // 5.000.000 = đúng cọc
    env.clock.now = T0 + 7 * DAY;
    await admin.ok('POST', `/rentals/${r.id}/return`, { ...inspection(10_100), damageFeeMinor: 1_000_000, clientKey: idem() });
    const s = await admin.ok<any>('POST', `/rentals/${r.id}/settle`, { collectMethod: 'debt', idempotencyKey: idem() });
    expect(s.status).toBe('closed');
    expect(s.payments.find((p: any) => p.kind === 'to_debt').amountMinor).toBe(1_000_000);
    expect((await admin.ok<any>('GET', `/customers/${kh.id}`)).debtBalanceMinor).toBe(1_000_000);
  });
});

describe('BR-10/11 gia hạn, đổi xe', () => {
  it('BR-10 gia hạn khi trống, trùng lịch thì từ chối; giá tính lại', async () => {
    const r = await rented(T0, T0 + DAY);
    const other = await createCustomer(admin, 'Khách khác');
    await book(admin, car.id, other.id, T0 + 3 * DAY, T0 + 4 * DAY);
    const e1 = await admin.ok<any>('POST', `/rentals/${r.id}/extend`, { endAt: T0 + 2 * DAY });
    expect(e1.money.baseMinor).toBe(1_600_000);
    const e2 = await admin.post(`/rentals/${r.id}/extend`, { endAt: T0 + 3 * DAY + HOUR });
    expect(e2.statusCode).toBe(409);
  });

  it('BR-11 đổi xe: biên bản trả xe cũ + giao xe mới, km vượt tính trên tổng các xe', async () => {
    const r = await rented(T0, T0 + DAY);
    const car2 = await createCar(admin, typeId, '51A-444.44', { km: 20_000 });
    env.clock.now = T0 + 6 * HOUR;
    const sw = await admin.ok<any>('POST', `/rentals/${r.id}/swap`, { newAssetId: car2.id, oldReturn: inspection(10_200, 90), newHandover: inspection(20_000, 100), reason: 'Xe cũ báo lỗi động cơ' });
    expect(sw.asset.id).toBe(car2.id);
    expect(sw.segments).toHaveLength(2);
    expect((await admin.ok<any>('GET', `/assets/${car.id}`)).state).toBe('ready');
    env.clock.now = T0 + DAY - HOUR;
    const ret = await admin.ok<any>('POST', `/rentals/${r.id}/return`, { ...inspection(20_150, 100), clientKey: idem() });
    // 200 + 150 = 350 km, cho phép 300 → vượt 50; xăng thiếu 10% ở xe cũ
    expect(ret.charges.find((c: any) => c.kind === 'extra_km').amountMinor).toBe(250_000);
    expect(ret.charges.find((c: any) => c.kind === 'fuel').amountMinor).toBe(100_000);
  });
});

describe('BR-14/16/17 kiểm soát', () => {
  it('BR-14 còn giấy tờ giữ thì chưa quyết toán được', async () => {
    const r = await rented(T0, T0 + DAY);
    const w = await admin.ok<any>('POST', `/rentals/${r.id}/collaterals`, { kind: 'id_card', description: 'CCCD bản gốc' });
    env.clock.now = T0 + DAY;
    await admin.ok('POST', `/rentals/${r.id}/return`, { ...inspection(10_100), clientKey: idem() });
    const s1 = await admin.post(`/rentals/${r.id}/settle`, { idempotencyKey: idem() });
    expect(s1.json().code).toBe('COLLATERAL_HELD');
    await admin.ok('POST', `/rentals/${r.id}/collaterals/${w.collaterals[0].id}/return`);
    expect((await admin.ok<any>('POST', `/rentals/${r.id}/settle`, { idempotencyKey: idem() })).status).toBe('closed');
  });

  it('BR-16 hủy đơn cần lý do; còn cọc thì phải hoàn trước; giảm giá vượt hạn mức cần duyệt', async () => {
    await admin.ok('POST', '/admin/users', { username: 'nv2', fullName: 'NV', role: 'agent', password: 'nhanvien123', branchId: car.branchId });
    const nv = await Client.login(env, 'nv2', 'nhanvien123');
    const over = await book(nv, car.id, kh.id, T0, T0 + DAY, { discountMinor: 100_000, discountReason: 'Khách quen' });
    expect(over.statusCode).toBe(428); // 100k > 5% của 800k
    const noReason = await book(nv, car.id, kh.id, T0, T0 + DAY, { discountMinor: 40_000 });
    expect(noReason.statusCode).toBe(422);
    const r = (await book(nv, car.id, kh.id, T0, T0 + DAY, { discountMinor: 40_000, discountReason: 'Khách quen' })).json();
    expect(r.money.totalMinor).toBe(760_000);
    await openShift(admin);
    await admin.ok('POST', `/rentals/${r.id}/payments`, { kind: 'deposit', method: 'cash', amountMinor: 1_000_000, idempotencyKey: idem() });
    expect((await admin.post(`/rentals/${r.id}/cancel`, { reason: 'x' })).statusCode).toBe(422);
    expect((await admin.post(`/rentals/${r.id}/cancel`, { reason: 'Khách đổi ý' })).json().code).toBe('MONEY_HELD');
    await admin.ok('POST', `/rentals/${r.id}/payments`, { kind: 'deposit_refund', method: 'cash', amountMinor: 1_000_000, idempotencyKey: idem() });
    const c = await admin.ok<any>('POST', `/rentals/${r.id}/cancel`, { reason: 'Khách đổi ý' });
    expect(c.status).toBe('cancelled');
    // Hủy thì lịch trống lại
    expect((await book(admin, car.id, kh.id, T0, T0 + DAY)).statusCode).toBe(200);
    const audit = env.ctx.db.get<any>("SELECT metadata_json FROM audit_logs WHERE action = 'rental.cancel'");
    expect(JSON.parse(audit.metadata_json).reason).toBe('Khách đổi ý');
  });

  it('BR-17 đơn đã quyết toán chỉ điều chỉnh bằng chứng từ liên kết, mở lại để quyết toán', async () => {
    const r = await rented(T0, T0 + DAY);
    env.clock.now = T0 + DAY;
    await admin.ok('POST', `/rentals/${r.id}/return`, { ...inspection(10_100), clientKey: idem() });
    await admin.ok('POST', `/rentals/${r.id}/settle`, { idempotencyKey: idem() });
    const bad = await admin.post(`/rentals/${r.id}/charges`, { kind: 'damage', description: 'Phạt', amountMinor: 100_000 });
    expect(bad.json().code).toBe('CLOSED');
    const adj = await admin.ok<any>('POST', `/rentals/${r.id}/charges`, { kind: 'adjust', description: 'Phạt nguội camera', amountMinor: 1_000_000, reason: 'Thông báo phạt nguội' });
    expect(adj.status).toBe('returned');
    expect(adj.money.balanceMinor).toBe(1_000_000);
    const closed = await admin.ok<any>('POST', `/rentals/${r.id}/settle`, { collectMethod: 'cash', idempotencyKey: idem() });
    expect(closed.status).toBe('closed');
  });
});

describe('BR-18 bảo dưỡng khóa xe', () => {
  it('BR-18 phiếu bảo dưỡng giữ lịch; hoàn tất trả xe về sẵn sàng và ghi chi phí', async () => {
    const m = await admin.ok<any>('POST', '/maintenance', { assetId: car.id, kind: 'scheduled', title: 'Bảo dưỡng 10.000 km', startAt: T0 + DAY, endAt: T0 + DAY + 4 * HOUR });
    expect((await book(admin, car.id, kh.id, T0 + DAY + HOUR, T0 + 2 * DAY)).statusCode).toBe(409);
    const done = await admin.ok<any>('POST', `/maintenance/${m.id}/complete`, { costMinor: 1_200_000, odometerKm: 10_010, nextServiceKm: 20_000 });
    expect(done.status).toBe('done');
    const a = await admin.ok<any>('GET', `/assets/${car.id}`);
    expect(a.state).toBe('ready');
    expect(a.nextServiceKm).toBe(20_000);
    expect((await book(admin, car.id, kh.id, T0 + DAY + HOUR, T0 + 2 * DAY)).statusCode).toBe(200);
  });

  it('BR-18 nhận lại xe cần sửa thì khóa xe', async () => {
    const r = await rented(T0, T0 + DAY);
    env.clock.now = T0 + DAY;
    const ret = await admin.ok<any>('POST', `/rentals/${r.id}/return`, { ...inspection(10_100), needsMaintenance: true, clientKey: idem() });
    expect(ret.asset.state).toBe('maintenance');
  });
});

describe('BR-19 chi nhánh', () => {
  it('BR-19 nhân viên chi nhánh khác không thấy / không thao tác xe và đơn', async () => {
    const b2 = (await admin.ok<any>('POST', '/branches', { name: 'CN2' })).id;
    await admin.ok('POST', '/admin/users', { username: 'nvb2', fullName: 'NV CN2', role: 'agent', password: 'nhanvien123', branchId: b2 });
    const nv = await Client.login(env, 'nvb2', 'nhanvien123');
    expect(await nv.ok<any[]>('GET', '/assets')).toHaveLength(0);
    expect((await nv.get(`/assets/${car.id}`)).statusCode).toBe(403);
    expect((await book(nv, car.id, kh.id, T0, T0 + DAY)).statusCode).toBe(403);
    const r = (await book(admin, car.id, kh.id, T0, T0 + DAY)).json();
    expect((await nv.get(`/rentals/${r.id}`)).statusCode).toBe(403);
    expect((await nv.ok<any>('GET', '/rentals')).total).toBe(0);
  });
});

describe('BR-20/22 ca và báo cáo', () => {
  it('BR-20 đối soát ca: tiền mặt dự kiến gồm cọc, tiền thuê, trừ hoàn cọc', async () => {
    const r = await rented(T0, T0 + DAY); // mở ca 500.000, thu cọc 5.000.000 tiền mặt
    env.clock.now = T0 + DAY;
    await admin.ok('POST', `/rentals/${r.id}/return`, { ...inspection(10_100), clientKey: idem() });
    await admin.ok('POST', `/rentals/${r.id}/settle`, { refundMethod: 'cash', idempotencyKey: idem() });
    const cur = await admin.ok<any>('GET', '/shifts/current');
    expect(cur.depositCashMinor).toBe(5_000_000);
    expect(cur.depositRefundCashMinor).toBe(4_200_000);
    expect(cur.expectedCashMinor).toBe(500_000 + 5_000_000 - 4_200_000);
    const bad = await admin.post(`/shifts/${cur.id}/close`, { countedCashMinor: 1_000_000 });
    expect(bad.statusCode).toBe(422);
    const ok = await admin.ok<any>('POST', `/shifts/${cur.id}/close`, { countedCashMinor: 1_300_000 });
    expect(ok.diffMinor).toBe(0);
  });

  it('BR-22 công suất và lợi nhuận từng xe; xuất Excel', async () => {
    const r = await rented(T0, T0 + DAY);
    env.clock.now = T0 + DAY;
    await admin.ok('POST', `/rentals/${r.id}/return`, { ...inspection(10_100), clientKey: idem() });
    const m = await admin.ok<any>('POST', '/maintenance', { assetId: car.id, kind: 'repair', title: 'Rửa xe', startAt: T0 + DAY + 2 * HOUR, endAt: T0 + DAY + 3 * HOUR });
    env.clock.now = T0 + DAY + 3 * HOUR;
    await admin.ok('POST', `/maintenance/${m.id}/complete`, { costMinor: 100_000 });
    const rows = await admin.ok<any[]>('GET', `/reports/assets?from=2026-12-14&to=2026-12-15`);
    const x = rows.find((a) => a.assetId === car.id);
    expect(x.revenueMinor).toBe(800_000);
    expect(x.profitMinor).toBe(700_000);
    expect(x.rentedHours).toBe(24);
    expect(x.utilizationBp).toBeGreaterThan(0);
    const xl = await admin.get('/reports/assets?from=2026-12-14&to=2026-12-15&format=xlsx');
    expect(xl.statusCode).toBe(200);
    expect(String(xl.headers['content-type'])).toContain('spreadsheet');
    const list = await admin.get('/rentals?format=xlsx');
    expect(list.statusCode).toBe(200);
  });
});

describe('Dữ liệu mẫu', () => {
  it('thiết lập kèm dữ liệu mẫu chạy được và có đủ các trạng thái', async () => {
    const e2 = await makeEnv({ sample: true });
    try {
      const c = await Client.login(e2);
      const list = await c.ok<any>('GET', '/rentals');
      const st = new Set(list.items.map((i: any) => i.status));
      for (const s of ['closed', 'active', 'reserved', 'quote']) expect(st.has(s)).toBe(true);
      const dash = await c.ok<any>('GET', '/reports/dashboard');
      expect(dash.overdue.length).toBe(1);
      expect(dash.docs.length).toBeGreaterThan(0);
    } finally {
      await e2.close();
    }
  });
});

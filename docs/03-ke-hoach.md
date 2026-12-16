# 03 · Kế hoạch xây dựng — HOLO CarRental

Nguyên tắc:
- **Dựng từ khuôn HOLO POS** (`D:/ai_code/pos_local`, chỉ đọc): giữ đăng nhập, phân quyền + PIN duyệt,
  i18n, giao diện sáng / tối & màu, khách hàng & công nợ, ca, thanh toán / VietQR, sao lưu, launcher
  Windows, bộ cài, Docker, CI; bỏ hàng hóa, kho, bán hàng; thêm **lõi lịch tài sản cho thuê**.
- Lõi (`assets`, `asset_types`, `asset_holds`, `rentals`, `rental_segments`, `rental_inspections`,
  `rental_charges`, `rental_payments`, `rental_collaterals`, `maintenance_orders`) viết **không phụ thuộc
  ngành xe** ngoài vài trường (biển số, km, xăng) để làm khuôn cho Costume / Equipment / Event / Library.
- Mỗi giai đoạn kết thúc bằng một bản dùng được. Quy tắc theo mã `BR-xx` ở `02-dac-ta.md`; test đặt tên
  theo mã.
- Giấy phép & miễn trừ bắt buộc: `MIEN-TRU-TRACH-NHIEM.md`, `DIEU-KHOAN-BO-SUNG.md`, `SECURITY.md`,
  ô đồng ý ở màn Thiết lập lần đầu.

## Tên

| | Giá trị |
|---|---|
| Tên hiển thị | HOLO CarRental |
| Tên kỹ thuật (exe, thư mục dữ liệu, registry, mutex) | `CarRentalHoloAI` |
| Repo | GitHub `sondv18/holo_carrental` (thư mục máy `D:/ai_code/holo_carrental`) |
| Thư mục dữ liệu Windows | `%LOCALAPPDATA%\CarRentalHoloAI\data` |
| Tiền tố biến môi trường | `CR_` (`CR_DATA_DIR`, `CR_WEB_DIR`, `CR_PORT`, `CR_MODE`, `CR_ALLOW_LAN`, `CR_PUBLIC_HOSTS`) |
| Khóa localStorage | `cr.` (`cr.lang`, `cr.theme`, `cr.accent`, `cr.menu`, `cr.nav`) |
| Gói | `@carrental/shared`, `@carrental/web`, `@carrental/server` |
| Cổng mặc định | 48000 |
| Cookie phiên | `crsid`; tệp sao lưu `.crbak`; CSDL `carrental.db` |

> Đã phát hành thì **không đổi tên kỹ thuật** — máy đã cài sẽ mất dữ liệu. Chỉ đổi tên hiển thị.

## Giai đoạn 0 — Dựng khung ✅
- Sao chép khung HOLO POS, đổi tên theo bảng trên, bỏ phần bán lẻ (sản phẩm, kho, bán hàng, tem mã vạch).
- Vai trò chủ / quản lý / nhân viên cho thuê / kỹ thuật; chi nhánh gắn người dùng.
- Migration 0001 mới cho lõi cho thuê.

**Xong khi:** typecheck, lint, test, build qua; đăng nhập được.

## Giai đoạn 1 — Lõi lịch tài sản → bản 0.1 ✅

| STT | Màn hình | Quy tắc |
|---|---|---|
| 1 | Tổng quan: giao / nhận hôm nay, quá hạn, chờ quyết toán, đơn bị ảnh hưởng, giấy tờ sắp hết hạn, đến hạn bảo dưỡng | BR-02, BR-08, BR-18 |
| 2 | Lịch xe (dòng thời gian theo xe, bấm ô trống để đặt) | BR-02 |
| 3 | Tạo đơn: chọn giờ → xe trống kèm báo giá → khách → báo giá / đặt xe | BR-02, BR-03, BR-04, BR-15, BR-16 |
| 4 | Chi tiết đơn: xác nhận, sửa, hủy, thu cọc, giấy tờ giữ, giao xe, gia hạn, đổi xe, sự cố, nhận lại, phụ phí, quyết toán, điều chỉnh | BR-05…BR-17 |
| 5 | In hợp đồng / báo giá, biên bản giao, biên bản nhận (A4) | BR-09 |
| 6 | Xe & giấy tờ; loại xe & bảng giá | BR-01, BR-04, BR-08 |
| 7 | Bảo dưỡng | BR-18 |
| 8 | Khách hàng (CCCD, GPLX, danh sách hạn chế) & công nợ | BR-13 |
| 9 | Ca làm việc & đối soát | BR-20 |
| 10 | Báo cáo hiệu quả từng xe, doanh thu theo ngày, dòng tiền, công nợ; xuất Excel / CSV | BR-22 |
| 11 | Chi nhánh, người dùng (vai trò + chi nhánh), cài đặt (thời gian chuẩn bị, ân hạn, điều khoản hợp đồng, hạn mức giảm giá) | BR-16, BR-19 |
| 12 | Dữ liệu mẫu khi thiết lập lần đầu | — |

**Xong khi:** một ngày làm việc chạy trọn: báo giá → đặt → thu cọc → giao → nhận trễ / vượt km → quyết
toán cấn cọc; hai người đặt cùng xe cùng lúc chỉ một người được; số liệu ca và báo cáo khớp. Có test
theo mã BR (`tests/rental.test.ts`, `packages/shared/src/rental.test.ts`).

## Giai đoạn 2 → bản 0.2
1. Ca theo chi nhánh (hiện một ca chung cho cả cửa hàng).
2. Chữ ký khách trên điện thoại / máy tính bảng ở biên bản; gửi hợp đồng PDF qua Zalo / email.
3. Link báo giá / đặt xe cho khách; nhắc giờ nhận / trả xe.
4. Chi phí khác theo xe (xăng, rửa, phí đường, khấu hao) vào báo cáo lợi nhuận.
5. Lịch bảo dưỡng định kỳ tự sinh theo km / ngày; cảnh báo giấy tờ qua thông báo.
6. Ảnh lưu ra thư mục riêng (giảm dung lượng CSDL) và sao lưu kèm.

## Giai đoạn 3 → bản 1.0
- Thuê kèm tài xế, giao nhận tận nơi, hợp đồng dài hạn theo tháng.
- Tích hợp GPS / định vị, cổng thanh toán.
- Tách lõi lịch tài sản thành gói dùng chung cho HOLO Costume / Equipment / Event / Library.
- Kiểm thử ở cửa hàng thật ≥ 1 tuần; phát hành Setup.exe, portable.zip, Docker.

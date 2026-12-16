# 02 · Đặc tả nghiệp vụ và kỹ thuật — HOLO CarRental

Tiền lưu **số nguyên đồng**. Thời gian lưu **mili-giây UTC**; hiển thị và nhập theo múi giờ cửa hàng.
Khoảng thời gian là **nửa mở** `[bắt đầu, kết thúc)`: trả 10:00 và nhận 10:00 không trùng.
Máy chủ luôn tự tính lại tiền; giá được **chốt vào đơn** khi tạo.

Mã quy tắc `BR-xx` dùng trong tên test (`tests/rental.test.ts`, `packages/shared/src/rental.test.ts`).

---

## 1. Dữ liệu chính
| Bảng | Nội dung |
|---|---|
| `branches` | Chi nhánh (mã CN01…, địa chỉ, điện thoại). `users.branch_id` null = mọi chi nhánh |
| `asset_types` | Loại xe + bảng giá: giá giờ / ngày / tuần, cọc, km miễn phí mỗi ngày, phí km vượt, phí trễ / giờ, phí xăng mỗi 1%, phụ kiện kèm xe |
| `assets` | Từng chiếc xe: mã, biển số (`plate_normalized` duy nhất), số khung, số máy, km, xăng %, trạng thái `ready` / `on_rent` / `maintenance` / `retired`, hạn bảo dưỡng |
| `asset_documents` | Giấy tờ xe: đăng ký, đăng kiểm, bảo hiểm, phù hiệu, khác; số, ngày cấp, ngày hết hạn |
| `asset_holds` | Khoảng giữ lịch của xe (nguồn: đơn thuê / bảo dưỡng), `buffer_ms` chuẩn bị, `open_ended` khi xe đang ở chỗ khách |
| `rentals` | Đơn thuê: trạng thái, khách, xe, thời gian hợp đồng & thực tế, bảng giá chốt, tiền thuê, giảm giá (lý do, người duyệt), cọc yêu cầu, nơi giao / nhận, `client_key` |
| `rental_segments` | Từng chặng xe của đơn (đổi xe giữa chừng tạo chặng mới): km & xăng đầu / cuối |
| `rental_inspections` + `photos` | Biên bản giao / nhận: km, xăng, phụ kiện, hư hỏng, người ký, ảnh (JPEG thu nhỏ, lưu trong CSDL) |
| `rental_charges` | Phụ phí: trễ, vượt km, xăng, hư hỏng, vệ sinh, giao nhận, sự cố, khác, điều chỉnh; hủy có lý do |
| `rental_payments` | Phiếu thu / chi: thu cọc, hoàn cọc, thu tiền, hoàn tiền, cấn trừ cọc, ghi công nợ; số phiếu PT / PC / CT |
| `rental_collaterals` | Giấy tờ / tài sản giữ của khách, lúc nhận, lúc trả |
| `rental_events` | Nhật ký đơn: ai, lúc nào, làm gì, lý do |
| `maintenance_orders` | Phiếu bảo dưỡng / sửa chữa: lịch, chi phí dự kiến / thực tế, km |
| `customers` (+ sổ công nợ) | CCCD / hộ chiếu, GPLX + hạng + hạn, năm sinh, danh sách hạn chế |
| `shifts` | Ca tiền mặt (một ca mở cho cả cửa hàng ở bản 0.1) |
| `audit_logs`, `idempotency_keys` | Nhật ký hệ thống, khóa chống gửi trùng |

## 2. Trạng thái đơn thuê
`quote` báo giá → `reserved` đã đặt → `active` đang thuê → `returned` đã nhận lại → `closed` đã quyết
toán. `cancelled` từ báo giá hoặc đã đặt. Đơn `closed` có điều chỉnh sẽ mở lại `returned` (BR-17).
"Quá hạn trả" = `active` và quá giờ trả hợp đồng (không phải trạng thái riêng).

## 3. Quy tắc nghiệp vụ

| Mã | Quy tắc |
|---|---|
| **BR-01** | Mỗi xe là một tài sản riêng. Biển số chuẩn hóa (bỏ khoảng trắng, gạch, chấm; in hoa) **không trùng** trong cửa hàng. Mã xe tự sinh `XE0001` nếu bỏ trống. |
| **BR-02** | **Chống trùng lịch.** Xe bận trong `[start, max(end, now nếu đang ở chỗ khách)) + thời gian chuẩn bị`. Kiểm tra và ghi giữ lịch **trong cùng một giao dịch ghi** (`BEGIN IMMEDIATE`) nên hai người đặt cùng lúc chỉ một người được. Xe trả trễ vẫn chiếm lịch tới khi nhận lại; đơn sau bị ảnh hưởng hiện cảnh báo ở Tổng quan. |
| **BR-03** | **Báo giá không giữ lịch.** Xác nhận báo giá mới giữ lịch và kiểm tra trùng tại thời điểm xác nhận. |
| **BR-04** | **Giá thuê** = tuần → ngày → giờ. Làm tròn lên theo giờ, tối thiểu 1 giờ. Giờ lẻ không vượt giá 1 ngày (vượt thì tính 1 ngày); phần ngày + giờ lẻ không vượt giá 1 tuần. Không có giá giờ thì giờ lẻ tính tròn ngày. Bảng giá **chốt vào đơn**: đổi bảng giá sau không ảnh hưởng đơn đã tạo. Giao xe sớm / sửa giờ / gia hạn thì tính lại theo giá đã chốt. |
| **BR-05** | **Km vượt** = tổng km đã chạy (mọi chặng) − km miễn phí/ngày × số ngày tính tiền (làm tròn lên). Không đặt km/ngày = không giới hạn. |
| **BR-06** | **Phí trễ**: trễ trong thời gian ân hạn (mặc định 60 phút) không tính; quá ân hạn tính toàn bộ thời gian trễ theo giá giờ trễ (hoặc giá giờ), trần theo giá ngày. |
| **BR-07** | **Phí xăng** = (% lúc giao − % lúc nhận) × phí mỗi 1%, tính theo từng chặng. |
| **BR-08** | **Điều kiện giao xe**: đã kiểm tra bản gốc giấy tờ khách (bắt buộc tích); giấy tờ xe bắt buộc (đăng ký, đăng kiểm, bảo hiểm) **còn hạn tới hết giờ trả**; đủ cọc yêu cầu; GPLX khách còn hạn. Thiếu điều kiện cần quyền `rentals.waive` hoặc PIN quản lý. Xe đang bảo dưỡng / ngừng khai thác không giao được. |
| **BR-09** | **Biên bản giao / nhận** ghi km, xăng, phụ kiện, tình trạng, người ký, ảnh (tối đa 8). Km nhận lại không nhỏ hơn km giao. Xe cập nhật km, xăng theo biên bản. |
| **BR-10** | **Gia hạn** chỉ khi lịch phía sau còn trống (cả thời gian chuẩn bị); tiền thuê tính lại theo giá chốt. |
| **BR-11** | **Đổi xe giữa chừng**: lập biên bản nhận xe cũ + giao xe mới, tạo chặng mới, chuyển giữ lịch; km vượt và xăng tính trên tổng các chặng. Xe mới phải trống tới hết hạn đơn. |
| **BR-12** | **Trả sớm** giải phóng lịch từ lúc trả (+ thời gian chuẩn bị); tiền thuê giữ theo hợp đồng. |
| **BR-13** | **Quyết toán**: tổng = tiền thuê + phụ phí − giảm giá. Cấn trừ cọc vào phần còn thiếu, hoàn phần cọc dư; thiếu thì thu thêm hoặc **ghi công nợ** (quyền `debt.sell`); thừa thì hoàn. Sau quyết toán còn phải thu = 0 và cọc đang giữ = 0. |
| **BR-14** | **Giấy tờ giữ** của khách phải trả hết trước khi quyết toán đóng đơn. |
| **BR-15** | **Chống gửi trùng**: tạo đơn (`client_key`), giao xe, nhận xe, thu chi, quyết toán (khóa idempotency) — gửi lại cùng khóa trả kết quả cũ, không tạo bản ghi thứ hai. |
| **BR-16** | **Lý do & hạn mức**: sửa đơn đã đặt, hủy đơn, hủy phụ phí, điều chỉnh đều bắt buộc lý do. Giảm giá luôn cần lý do; vượt hạn mức theo vai trò cần PIN. Hủy đơn đã đặt cần `rentals.cancel`; còn cọc phải hoàn trước. Mọi thao tác ghi người + thời điểm. |
| **BR-17** | Đơn **đã quyết toán không sửa trực tiếp**: chỉ thêm chứng từ điều chỉnh (quyền `rentals.adjust`, có lý do); đơn mở lại `returned` để thu / hoàn phần chênh rồi quyết toán lại. |
| **BR-18** | **Bảo dưỡng khóa xe**: phiếu bảo dưỡng giữ lịch (không đặt trùng); bắt đầu → xe `maintenance`; hoàn tất → ghi chi phí, km, hạn kế tiếp, xe `ready`. Nhận lại xe đánh dấu cần sửa → xe `maintenance`. |
| **BR-19** | **Chi nhánh**: người dùng gắn chi nhánh chỉ thấy và thao tác xe, đơn, lịch, báo cáo của chi nhánh đó. |
| **BR-20** | **Đối soát ca**: tiền mặt dự kiến = đầu ca + thu cọc TM + thu tiền thuê TM + thu nợ TM − hoàn cọc TM − hoàn tiền TM. Thu chi tiền phải có ca đang mở. |
| **BR-21** | Tiền số nguyên đồng; thời gian ms UTC; nhập / hiển thị theo múi giờ cửa hàng. |
| **BR-22** | **Báo cáo từng xe**: công suất = giờ xe ở chỗ khách trong kỳ / giờ của kỳ; doanh thu ghi nhận khi nhận lại xe, chia theo thời lượng từng chặng nếu đổi xe; lợi nhuận = doanh thu − chi phí bảo dưỡng trong kỳ. |

## 4. Vai trò & quyền
| Quyền | Chủ | Quản lý | Nhân viên cho thuê | Kỹ thuật |
|---|---|---|---|---|
| Xem xe, lịch, đơn | ✓ | ✓ | ✓ | ✓ |
| Sửa xe, loại xe, bảng giá, giấy tờ | ✓ | ✓ | | |
| Tạo / sửa đơn, gia hạn | ✓ | ✓ | ✓ | |
| Giao xe / nhận lại xe | ✓ | ✓ | ✓ | nhận lại |
| Thu / hoàn tiền | ✓ | ✓ | ✓ | |
| Giảm giá vượt hạn mức, hủy đơn đã đặt, giao khi thiếu điều kiện, điều chỉnh sau quyết toán | ✓ | ✓ | PIN | |
| Ghi công nợ | ✓ | ✓ | | |
| Bảo dưỡng | ✓ | ✓ | xem | ✓ |
| Báo cáo, xem mọi ca | ✓ | ✓ | | |
| Người dùng, cài đặt, chi nhánh, khôi phục | ✓ | | | |

Hạn mức giảm giá mặc định: nhân viên 5% tiền thuê; kỹ thuật 0; quản lý, chủ không giới hạn (Cài đặt).

## 5. Màn hình (bản 0.1)
Tổng quan · Lịch xe · Đơn thuê · Tạo đơn thuê · Chi tiết đơn (giao, nhận, gia hạn, đổi xe, sự cố, phụ
phí, thu chi, giấy tờ giữ, quyết toán, in) · Xe & giấy tờ · Loại xe & bảng giá · Bảo dưỡng · Khách hàng &
công nợ · Ca làm việc · Báo cáo · Chi nhánh · Người dùng · Cài đặt · Sao lưu · Giới thiệu. In A4: hợp
đồng / báo giá, biên bản giao, biên bản nhận lại; phiếu kết ca, phiếu thu nợ.

## 6. API chính (`/api/v1`)
`/branches`, `/asset-types`, `/assets` (+ `/state`, `/documents`), `/availability?startAt&endAt`,
`/calendar?startAt&endAt`, `/rentals` (+ `/confirm`, `/cancel`, `/handover-checks`, `/handover`,
`/extend`, `/swap`, `/incidents`, `/return`, `/charges`, `/charges/:id/void`, `/collaterals`,
`/payments`, `/settle`, `/vietqr`), `/maintenance` (+ `/start`, `/complete`, `/cancel`), `/photos/:id`,
`/customers`, `/shifts`, `/reports/dashboard|summary|assets|revenue|debts` (`format=xlsx|csv`).
Lỗi dạng `{code, message, details}`; 428 `APPROVAL_REQUIRED` ⇒ client hỏi PIN rồi gửi lại kèm
`X-Approval-Token`.

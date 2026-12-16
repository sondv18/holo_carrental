# 01 · Mô tả sản phẩm — HOLO CarRental

**HOLO CarRental** — phần mềm quản lý cửa hàng **cho thuê ô tô, xe máy**: từ báo giá, đặt xe, giữ lịch,
nhận cọc và giấy tờ, ký hợp đồng, giao xe có biên bản, gia hạn / đổi xe giữa chừng, nhận lại xe, tính phụ
phí (trễ, vượt km, xăng, hư hỏng), cấn trừ cọc và hoàn cọc, tới bảo dưỡng và báo cáo hiệu quả từng xe.

Thuộc bộ sản phẩm HOLO (dựng từ khuôn HOLO POS): chạy **offline trên một máy Windows** hoặc **trên VPS**
(nhiều máy / điện thoại qua mạng), giao diện Việt / Anh, sáng / tối, mã nguồn mở GPL-3.0-or-later.

## Lõi dùng chung: lịch tài sản cho thuê
Phần lõi được thiết kế để tái dùng cho các ngành cho thuê khác (trang phục, thiết bị, sự kiện, thư viện):

| Khái niệm lõi | Ở ngành xe | Ở ngành khác (ví dụ) |
|---|---|---|
| **Tài sản riêng lẻ** (`assets`) có mã, định danh duy nhất, trạng thái | Chiếc xe, biển số | Bộ váy cưới, máy chiếu số seri |
| **Loại tài sản + bảng giá** (`asset_types`) giờ / ngày / tuần, cọc | Loại xe | Mẫu trang phục, loại thiết bị |
| **Giấy tờ có hạn** (`asset_documents`) | Đăng ký, đăng kiểm, bảo hiểm | Kiểm định, bảo hành |
| **Giữ lịch chống trùng** (`asset_holds`) + thời gian chuẩn bị | Rửa xe giữa hai đơn | Giặt ủi, kiểm tra thiết bị |
| **Đơn thuê** báo giá → đặt → đang thuê → đã nhận lại → quyết toán | Hợp đồng thuê xe | Phiếu thuê |
| **Biên bản giao / nhận** có chỉ số, phụ kiện, ảnh | Km, xăng, trầy xước | Số giờ máy, phụ kiện |
| **Tiền cọc + giấy tờ giữ** | CCCD, cà vẹt xe máy | CCCD |
| **Phụ phí** trễ / vượt mức / hư hỏng | Trễ giờ, vượt km, xăng | Trễ ngày, hư hỏng |
| **Bảo dưỡng khóa tài sản** | Thay dầu, sửa xe | Sửa chữa, vệ sinh |

## Quy trình một đơn thuê
1. **Báo giá** (không giữ xe) → hoặc **Đặt xe** (giữ lịch, kiểm tra trùng ngay khi lưu).
2. **Thu cọc**, nhận **giấy tờ giữ** (CCCD, hộ chiếu, xe máy thế chấp…), in **hợp đồng**.
3. **Giao xe**: kiểm tra giấy tờ khách, giấy tờ xe còn hạn, đủ cọc; lập **biên bản giao** (km, xăng,
   phụ kiện, tình trạng, ảnh). Thiếu điều kiện thì cần quản lý duyệt bằng PIN.
4. Trong lúc thuê: **gia hạn** (nếu lịch còn trống), **đổi xe** (biên bản trả xe cũ + giao xe mới),
   **báo sự cố** (tai nạn, hỏng xe, phạt nguội).
5. **Nhận lại xe**: lập biên bản nhận; hệ thống tự tính phí trễ, vượt km, xăng thiếu; nhập phí hư hỏng,
   vệ sinh; đánh dấu xe cần sửa thì khóa xe.
6. **Quyết toán**: cấn trừ cọc, hoàn phần cọc dư hoặc thu thêm / ghi công nợ, trả giấy tờ, đóng đơn.
7. Sau khi đóng đơn chỉ **điều chỉnh bằng chứng từ liên kết** (có lý do, có quyền).

## Kiểm soát chung
- Phân quyền theo **vai trò** (chủ, quản lý, nhân viên cho thuê, kỹ thuật) và **chi nhánh**.
- Sửa / hủy / giảm giá / điều chỉnh đều ghi **ai, lúc nào, lý do** (nhật ký đơn + nhật ký hệ thống).
- Chống bấm trùng (mạng chập chờn, bấm hai lần): khóa idempotency cho tạo đơn, giao, nhận, thu chi.
- Tìm kiếm, lọc, **xuất Excel / CSV**; **sao lưu** tự động + ra USB; **đối soát cuối ca** tiền mặt.

## Phạm vi theo giai đoạn
- **0.1 (bản này):** xe & giấy tờ, loại xe & bảng giá, lịch xe chống trùng, báo giá / đặt / giao / nhận /
  gia hạn / đổi xe / sự cố, phụ phí tự tính, cọc + giấy tờ giữ + quyết toán, hợp đồng & biên bản in A4,
  bảo dưỡng, khách hàng & công nợ, ca & đối soát, báo cáo công suất / doanh thu / lợi nhuận từng xe,
  chi nhánh, người dùng, sao lưu, Việt / Anh, sáng / tối.
- **0.2:** đặt xe online / link báo giá cho khách, chữ ký điện tử trên điện thoại, nhắc lịch qua Zalo /
  SMS, ca theo chi nhánh, chi phí khác của xe (xăng, rửa, phí đường), lịch bảo dưỡng định kỳ tự sinh.
- **1.0:** giao xe tận nơi có tài xế, thuê xe kèm tài xế, hợp đồng dài hạn theo tháng, tích hợp định vị
  GPS, cổng thanh toán, phát hành bộ cài / Docker.

Chi tiết đặc tả ở [02-dac-ta.md](02-dac-ta.md); kế hoạch & màn hình ở [03-ke-hoach.md](03-ke-hoach.md).

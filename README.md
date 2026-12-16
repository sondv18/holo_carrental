# HOLO CarRental

Phần mềm quản lý cửa hàng **cho thuê ô tô, xe máy**, dùng theo một trong hai cách:

- **Cài trên một máy Windows** tại quầy: không cần Internet, dữ liệu nằm trên máy của bạn.
- **Cài lên máy chủ (VPS)**: chủ và nhân viên vào bằng trình duyệt từ bất cứ đâu, kể cả điện thoại.

Phần mềm tự do, giấy phép **GPL-3.0-or-later**, dùng miễn phí, phi thương mại.

## Tính năng chính (bản 0.1)

- **Lịch xe** dạng dòng thời gian; bấm ô trống để đặt. Chống trùng lịch ngay khi lưu (kể cả hai người đặt cùng lúc), có thời gian chuẩn bị giữa hai đơn; xe trả trễ vẫn giữ lịch và cảnh báo đơn sau.
- **Báo giá / đặt xe**: chọn giờ, hệ thống hiện xe trống kèm giá tính sẵn (tuần → ngày → giờ), giấy tờ xe sắp hết hạn.
- **Giao xe / nhận lại xe** có biên bản: km, xăng, phụ kiện, tình trạng, ảnh. Tự tính phí trễ giờ, vượt km, xăng thiếu; thêm phí hư hỏng, vệ sinh.
- **Gia hạn, đổi xe giữa chừng, báo sự cố** (tai nạn, hỏng, phạt nguội).
- **Tiền cọc + giấy tờ giữ**, cấn trừ cọc khi quyết toán, hoàn cọc, ghi công nợ; điều chỉnh sau quyết toán bằng chứng từ.
- **In A4**: hợp đồng / báo giá, biên bản giao xe, biên bản nhận lại xe (điều khoản sửa được trong Cài đặt).
- **Xe & giấy tờ** (đăng ký, đăng kiểm, bảo hiểm có hạn), **loại xe & bảng giá**, **bảo dưỡng** khóa xe.
- **Báo cáo**: công suất, doanh thu, chi phí bảo dưỡng, lợi nhuận từng xe; doanh thu theo ngày; dòng tiền; công nợ. Xuất Excel / CSV.
- Nhiều **chi nhánh**; vai trò Chủ / Quản lý / Nhân viên cho thuê / Kỹ thuật; hạn mức giảm giá; duyệt bằng PIN quản lý; nhật ký ai làm gì, lúc nào, lý do.
- Ca làm việc và đối soát tiền mặt; sao lưu tự động, ra USB, mã hóa tùy chọn.
- Tiếng Việt / English, giao diện sáng / tối.

## Cài đặt (người dùng)

Tải tại [trang Releases](https://github.com/sondv18/holo_carrental/releases): `CarRentalHoloAI-<phiên bản>-Setup.exe` (cài cho người dùng hiện tại, không cần quyền Administrator) hoặc bản `portable.zip` (giải nén và chạy `CarRentalHoloAI.exe`). Yêu cầu Windows 10/11 64-bit có Microsoft Edge. Xem [hướng dẫn nhanh](docs/user-guide/HUONG-DAN-NHANH.txt).

## Cài lên máy chủ (VPS)

Một lệnh trên VPS Ubuntu/Debian (Docker + HTTPS tự động):

```bash
curl -fsSL https://raw.githubusercontent.com/sondv18/holo_carrental/main/deploy/install.sh -o install.sh
sudo bash install.sh
```

Chi tiết: [Cài HOLO CarRental lên máy chủ](docs/user-guide/cai-dat-may-chu-vps.md). Image: `ghcr.io/sondv18/holo_carrental`.

## Phát triển

Mã nguồn: https://github.com/sondv18/holo_carrental


Yêu cầu: Node.js ≥ 26 (dùng `node:sqlite`), pnpm 10, Windows để build launcher.

```powershell
pnpm install
pnpm test            # kiểm thử (vitest), đặt tên theo mã quy tắc BR-xx
pnpm typecheck
pnpm build           # build web (Vite) + bundle server (esbuild)
pnpm package         # đóng gói release/ (launcher C#, runtime Node, portable zip, Setup.exe nếu có NSIS)
```

Chạy thử khi phát triển: `pnpm --filter @carrental/server dev` (cổng 48000, dữ liệu theo `CR_DATA_DIR`) và `pnpm --filter @carrental/web dev` (Vite proxy `/api`).

Cấu trúc:

| Thư mục | Nội dung |
|---|---|
| `apps/server` | Fastify + node:sqlite, nghiệp vụ trong `src/application`, HTTP trong `src/http` |
| `apps/web` | React + Vite + Tailwind; lịch xe `src/pages/Calendar.tsx`, đơn thuê `src/pages/Rental*.tsx` |
| `packages/shared` | Tiền tệ số nguyên, tính giá thuê, VietQR, phân quyền, i18n, schema zod dùng chung |
| `launcher` | Launcher C# .NET Framework 4.8 (khay hệ thống, chạy server ẩn, mở Edge `--app`) |
| `installer` | Script NSIS |
| `docs` | Mô tả sản phẩm, đặc tả (BR-xx), kế hoạch, kiến trúc, ADR, hướng dẫn |

## Giấy phép

Copyright © HOLO CarRental contributors. Phát hành theo [GNU GPL v3 hoặc mới hơn](LICENSE). Phần mềm cung cấp "nguyên trạng", không bảo hành. Các thành phần bên thứ ba giữ giấy phép riêng (xem `THIRD_PARTY_LICENSES.txt` trong bản phát hành).

## Miễn trừ trách nhiệm, điều khoản bổ sung, bảo mật

HOLO CarRental được cung cấp **nguyên trạng, không có bảo hành**. Tác giả chỉ chịu trách nhiệm về bản phát hành chính thức tại kho mã này; **bản do người khác sửa đổi, đóng gói lại hoặc tải từ nguồn khác thuộc trách nhiệm của người sửa đổi, phân phối**, kể cả lỗi bảo mật do họ gây ra.

- [MIEN-TRU-TRACH-NHIEM.md](MIEN-TRU-TRACH-NHIEM.md): miễn trừ trách nhiệm (tiếng Việt, có tóm tắt tiếng Anh).
- [DIEU-KHOAN-BO-SUNG.md](DIEU-KHOAN-BO-SUNG.md): điều khoản bổ sung theo Điều 7 GPL-3 (bản sửa đổi phải ghi rõ, không dùng tên và thương hiệu HOLO, bồi hoàn).
- [SECURITY.md](SECURITY.md): cơ chế bảo mật và cách báo lỗ hổng (báo riêng, không mở issue công khai).

The additional terms under GPLv3 section 7 in `DIEU-KHOAN-BO-SUNG.md` apply to this program and all modified versions.

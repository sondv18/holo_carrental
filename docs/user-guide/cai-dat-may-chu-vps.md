# Cài HOLO CarRental lên máy chủ (VPS)

Dùng khi bạn muốn **nhân viên và chủ cửa hàng vào phần mềm bằng trình duyệt Chrome từ bất cứ đâu**, kể cả bằng mạng 4G trên điện thoại. Nếu chỉ dùng trên một máy tại quầy, dùng bản cài Windows (`Setup.exe`) là đủ, không cần làm theo tài liệu này.

> **Lưu ý quan trọng:** khi chạy trên máy chủ, quầy **cần Internet** để giao, nhận xe. Mất mạng tại cửa hàng thì không vào được phần mềm. Nên có mạng dự phòng (phát 4G từ điện thoại).

## 1. Chuẩn bị

| Cần có | Ghi chú |
|---|---|
| Một VPS Ubuntu 22.04/24.04 (hoặc Debian 12) | 1 CPU, 1 GB RAM, 20 GB ổ là đủ cho một cửa hàng. Khoảng 100–200 nghìn đồng/tháng. **Hosting PHP thông thường (cPanel) không chạy được** |
| Một tên miền | Ví dụ `thuexe.cuahang.vn`. Tạo **bản ghi A** trỏ về IP của VPS |
| Cổng 80 và 443 mở | Để tự cấp chứng chỉ HTTPS |

## 2. Cài đặt (một lệnh)

Đăng nhập VPS bằng SSH rồi chạy:

```bash
curl -fsSL https://raw.githubusercontent.com/sondv18/holo_carrental/main/deploy/install.sh -o install.sh
sudo bash install.sh
```

Script sẽ:
1. Cài Docker (nếu máy chưa có).
2. Hỏi tên miền, tạo thư mục `/opt/carrental-holoai`.
3. Tải và chạy HOLO CarRental cùng Caddy (tự cấp HTTPS).
4. In ra **mã khởi tạo cửa hàng lần đầu**.

Mở `https://<tên miền của bạn>`, nhập **mã khởi tạo**, tên cửa hàng và tài khoản chủ cửa hàng. Mã khởi tạo chống người lạ chiếm cửa hàng trong khoảng thời gian bạn chưa thiết lập; sau khi thiết lập xong, mã tự hết hiệu lực.

Quên mã khởi tạo thì xem lại bằng:

```bash
cd /opt/carrental-holoai && docker compose logs carrental | grep "Mã khởi tạo"
```

## 3. Cài như ứng dụng trên điện thoại

Mở địa chỉ POS bằng Chrome trên điện thoại, bấm menu ⋮ rồi chọn **Thêm vào màn hình chính** (iPhone: Safari, nút Chia sẻ, **Thêm vào MH chính**). Biểu tượng HOLO CarRental xuất hiện như một ứng dụng.

Trên điện thoại có thanh điều hướng dưới đáy: **Tổng quan, Lịch xe, Đơn thuê, Báo cáo** và nút **Thêm** để mở toàn bộ menu.

## 4. In hợp đồng, biên bản từ Chrome

Bản trên máy chủ in qua hộp thoại in của Chrome. Muốn máy tại quầy **in thẳng không cần bấm**, tạo shortcut Chrome trên máy đó với tham số:

```
"C:\Program Files\Google\Chrome\Application\chrome.exe" --kiosk-printing --app=https://thuexe.cuahang.vn
```

Máy in (A4 cho hợp đồng, biên bản) phải đặt là **máy in mặc định** của Windows.

## 5. Sao lưu

- Phần mềm tự sao lưu mỗi ngày, khi kết ca và khi tắt máy chủ, vào `/opt/carrental-holoai/data/backups`.
- **Bản sao lưu nằm cùng máy chủ sẽ mất nếu VPS hỏng.** Hãy chọn ít nhất một cách sau:
  - Định kỳ vào **Sao lưu & khôi phục** trên trình duyệt, bấm **Tải về** bản mới nhất để cất về máy tính.
  - Hoặc đồng bộ thư mục `/opt/carrental-holoai/backup-ext` lên Google Drive bằng [rclone](https://rclone.org/drive/). Mỗi bản sao lưu đều được chép thêm vào thư mục này. Ví dụ, sau khi `rclone config` tạo kết nối tên `gdrive`, thêm vào `crontab -e`:

    ```
    30 * * * * rclone copy /opt/carrental-holoai/backup-ext gdrive:SaoLuuPOS
    ```

- Nên bật **Mã hóa bản sao lưu** trong màn Sao lưu khi cất bản sao lưu lên đám mây.

## 6. Cập nhật phiên bản mới

```bash
cd /opt/carrental-holoai
docker compose pull
docker compose up -d
```

Phần mềm tự sao lưu trước khi nâng cấp dữ liệu.

## 7. Chuyển dữ liệu từ máy tính lên máy chủ

1. Trên bản cài Windows: **Sao lưu & khôi phục**, bấm **Sao lưu ngay**, rồi **Tải về** file `.crbak`.
2. Trên máy chủ: thiết lập cửa hàng lần đầu (tạm thời, sẽ bị thay), vào **Sao lưu & khôi phục**, chọn **Khôi phục từ file**, chọn file `.crbak` vừa tải.

Làm ngược lại để chuyển từ máy chủ về máy tính.

## 8. Bảo mật

- Chỉ truy cập qua **HTTPS**. Cookie đăng nhập chỉ gửi qua HTTPS.
- Phần mềm chỉ nhận truy cập qua tên miền đã khai báo.
- Đăng nhập sai nhiều lần bị khóa tạm (theo tài khoản và theo địa chỉ IP). Nhật ký ghi lại cả lần đăng nhập thành công và thất bại kèm IP.
- Đặt mật khẩu mạnh cho tài khoản chủ cửa hàng; mỗi nhân viên một tài khoản riêng với vai trò phù hợp.
- Giữ VPS được cập nhật bảo mật (`sudo apt update && sudo apt upgrade`).

## Cấu hình nâng cao (biến môi trường)

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `CR_MODE` | `server` (trong image) | Bật chế độ máy chủ |
| `CR_PUBLIC_HOSTS` | (bắt buộc) | Tên miền được phép, cách nhau dấu phẩy |
| `CR_PORT` | `48000` | Cổng lắng nghe |
| `CR_SECURE_COOKIE` | `1` | Đặt `0` chỉ khi thử trong mạng LAN bằng http |
| `CR_TRUST_PROXY` | `loopback,uniquelocal` | Proxy tin cậy để lấy IP thật của người dùng |
| `CR_SETUP_TOKEN` | tự sinh | Mã khởi tạo lần đầu |
| `CR_EXTERNAL_BACKUP_DIR` | `/backup-ext` | Thư mục chép thêm mỗi bản sao lưu |

## Quên mật khẩu chủ hoặc quản trị

Trên máy chủ, vào thư mục cài đặt rồi chạy:

```bash
docker compose exec carrental node server/main.cjs reset-password
```

Lệnh in ra mật khẩu tạm. Đăng nhập bằng mật khẩu này rồi đổi ngay. Có nhiều tài khoản thì thêm tên đăng nhập ở cuối lệnh. Dữ liệu giữ nguyên.

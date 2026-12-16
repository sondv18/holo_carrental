# HOLO CarRental — ghi chú cho Claude

- Phần mềm quản lý cửa hàng **cho thuê ô tô, xe máy**. **Bản 0.1 = Giai đoạn 1** (`docs/release-notes/v0.1.0.md`);
  đặc tả ở `docs/01-mo-ta-san-pham.md`, `docs/02-dac-ta.md` (quy tắc `BR-xx`), `docs/03-ke-hoach.md`.
- Lõi = **lịch tài sản cho thuê**, sẽ làm khuôn cho Costume / Equipment / Event / Library — giữ nó không
  phụ thuộc ngành xe: `assets`, `asset_types` (bảng giá), `asset_holds` (giữ lịch), `rentals` +
  `rental_segments` (chặng, đổi xe), `rental_inspections`, `rental_charges`, `rental_payments`,
  `rental_collaterals`, `maintenance_orders`. Mã: `apps/server/src/application/{holds,assets,rentals,maintenance,reports}.ts`,
  tính giá thuần ở `packages/shared/src/rental.ts`.
- **Chống trùng lịch (BR-02)**: kiểm tra + ghi `asset_holds` trong **cùng** `db.tx` (`BEGIN IMMEDIATE`);
  khoảng nửa mở `[start, end)` + `buffer_ms`; hold `open_ended` khi xe đang ở chỗ khách. Đừng tách hai
  bước ra hai giao dịch.
- Giá chốt vào đơn (`rentals.rate_json`); máy chủ tự tính lại tiền. Thao tác ghi có idempotency
  (`client_key` / `Idempotency-Key`). Sửa / hủy / giảm giá / điều chỉnh bắt buộc lý do; đơn `closed`
  chỉ điều chỉnh bằng chứng từ (BR-17).
- Dựng từ khuôn HOLO POS (`D:/ai_code/pos_local`, **chỉ đọc**). Monorepo pnpm: `apps/server` (Fastify 5 +
  node:sqlite), `apps/web` (React 19 + Vite + Tailwind 4 + TanStack Query), `packages/shared`
  (`@carrental/shared`: zod, quyền, i18n, tính giá), `launcher` (C#), `installer` (NSIS).
- Tên kỹ thuật `CarRentalHoloAI`; tiền tố biến `CR_`; cổng 48000; localStorage `cr.`; repo `sondv18/holo_carrental`.
- Node portable: `export PATH="/d/ai_code/pos_local/.tools/node:$PATH"`.
- Trước khi commit: `pnpm typecheck && pnpm lint && pnpm test && pnpm build`. Test đặt tên theo mã BR
  (`tests/rental.test.ts`, `packages/shared/src/rental.test.ts`).
- i18n: khóa là câu tiếng Việt trong `t('...')`; `node scripts/i18n.mjs missing` liệt kê câu thiếu,
  `merge <file.json> <nhóm>` thêm bản dịch vào `packages/shared/src/i18n/en/rental.ts`. `tests/i18n-coverage.test.ts`
  chặn câu thiếu (cả nhãn gián tiếp: menu, trạng thái).
- Tiền số nguyên đồng; thời gian ms UTC, nhập / hiển thị theo múi giờ cửa hàng (`DateTimeInput`).
  Migration chỉ thêm mới. Lỗi API `{code,message,details}`; 428 ⇒ client hỏi PIN, gửi lại `X-Approval-Token`.
- Giao diện: không `font-weight` 800 (dùng 700); tiếng Việt không bọc dấu nháy.
- Giấy phép & miễn trừ bắt buộc: `MIEN-TRU-TRACH-NHIEM.md`, `DIEU-KHOAN-BO-SUNG.md`, `SECURITY.md`, ô đồng ý
  ở Thiết lập lần đầu. Không nhúng khóa / mật khẩu mặc định. Dữ liệu thử ở `.devdata/` (gitignore).

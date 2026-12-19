# Hướng dẫn trong ứng dụng (Product Tour / Onboarding)

Module `apps/web/src/onboarding/` chỉ người dùng từng bước ngay trên màn hình: hành trình hướng dẫn đầy đủ
qua các màn theo thứ tự nghiệp vụ cho thuê xe, checklist người mới, tour theo từng màn, trang **Hướng dẫn**
để xem lại, khung **Có gì mới** theo số phiên bản. Module chép từ HOLO POS (`D:/ai_code/pos_local`,
`docs/onboarding.md`), phần lõi giữ nguyên, phần riêng của CarRental nằm ở `adapter.ts`, `tours/index.ts`,
`facts.ts`, `i18n.en.ts`, `Provider.tsx` › `routeEvent`.

## Nguyên tắc

- **Không đụng luồng nghiệp vụ**: không sửa server, API, service, DB. Trong giao diện chỉ thêm thuộc tính
  `data-tour="..."` (hoặc thuộc tính `tour="..."` của `Card` / `Table` / `Modal`), bọc `OnboardingProvider`
  một lần ở `App.tsx`, thêm mục menu **Hướng dẫn**, nút ❓, thẻ bật/tắt trong Cài đặt và checklist ở Tổng quan.
- **Lỗi không lan ra app**: mọi thành phần của module nằm trong ranh giới lỗi riêng (`Boundary.tsx`),
  bộ chạy tour bọc `try/catch`. Không tìm thấy phần tử của một bước (sau khi chờ tối đa 5 giây, bước có
  điều kiện 1,2 giây) thì bỏ qua bước đó; màn lỗi thì bỏ qua màn đó. App vẫn chạy bình thường.
- **Chạy offline**: Driver.js (MIT) cài qua npm, đóng gói cùng app, không dùng CDN.
- **Lưu trên máy**: trạng thái (đã xem, sự kiện, checklist thu gọn/ẩn, công tắc, phiên bản đã thấy, chỗ dừng)
  lưu `localStorage`, khóa `holo.onb.v1:carrental:<storeId>:<userId>`. Không lưu gì trên server.
- **Lọc theo quyền**: tour khai báo `perms` giống quyền của menu. Mỗi vai trò chỉ thấy màn mình được dùng (bảng
  dưới). Checklist chỉ hiện cho người có `settings.manage` (chủ cửa hàng). Màn Thiết lập lần đầu và Đăng nhập
  nằm ngoài Provider nên không bao giờ có tour.
- **Tắt được**: Cài đặt > Hướng dẫn (hoặc trang Hướng dẫn) có công tắc, lưu theo tài khoản trên máy đó.
  Tắt hẳn khi build: `VITE_HOLO_ONBOARDING=off pnpm build` (trang Hướng dẫn vẫn còn phần chữ).

## Hành trình theo vai trò

Hành trình `journey-full` "Hướng dẫn đầy đủ", tự hiện lần đầu cho chủ cửa hàng (`autoStartRoles: ['admin']`):

| Vai trò | Các màn (bỏ màn không có quyền) |
| --- | --- |
| Chủ cửa hàng (`admin`) | Tổng quan → Cài đặt cửa hàng → Loại xe & giá thuê → Xe & giấy tờ → Khách hàng → Lịch xe → Tạo đơn thuê → Giao / nhận xe → Ca & tiền mặt → Báo cáo |
| Quản lý (`manager`) | như trên, bỏ Cài đặt cửa hàng |
| Nhân viên cho thuê (`agent`) | Tổng quan → Khách hàng → Lịch xe → Tạo đơn thuê → Giao / nhận xe → Ca & tiền mặt |
| Kỹ thuật (`technician`) | Tổng quan → Lịch xe → Giao / nhận xe |

| Tour (`id`) | Màn / quyền | Nội dung |
| --- | --- | --- |
| `welcome` | `/` | Chào mừng, menu, nút Tạo đơn thuê (máy tính), số liệu, checklist, nút ❓ |
| `store-info` | `/settings`, `settings.manage` | Thông tin cửa hàng, mẫu hợp đồng, tài khoản ngân hàng, Lưu |
| `asset-types` | `/asset-types`, `assets.write` | Bảng giá theo loại xe, form loại xe |
| `assets` | `/assets`, `assets.write` | Thêm xe, form xe, lọc, danh sách |
| `customers` | `/customers`, `customers.write` | Thêm khách, form khách, tìm / lọc khách nợ |
| `calendar` | `/calendar`, `rentals.read` | Lọc, chú giải (máy tính), lịch xe |
| `rental-new` | `/rentals/new`, `rentals.create` | Thời gian, chọn xe, khách, cọc / giảm giá, Lưu báo giá / Đặt xe |
| `handover` | `/rentals` (cả `/rentals/<id>`), `rentals.read` | Tìm đơn, mở một đơn; khi đơn mở ra tự đi tiếp: nút Giao / Nhận lại xe, Thu cọc / Thu tiền |
| `shifts` | `/shifts`, `shifts.open_close` | Ca hiện tại, lịch sử ca |
| `reports` | `/reports`, `reports.view` | Lọc, số liệu, các bảng báo cáo, Xuất Excel |
| `printing` | không thuộc hành trình, `settings.manage` | Mẫu hợp đồng ở Cài đặt, In hợp đồng từ đơn |

Chưa có tour "Có gì mới" (0.1.0 là bản đầu tiên).

## Thành phần

| File | Vai trò |
| --- | --- |
| `adapter.ts` | **Chỗ nối duy nhất với app**: `APP_ID = 'carrental'`, tên, số phiên bản, tài khoản đang đăng nhập (`useAccount`), gọi API (`apiGet`), ngôn ngữ, màn không hiện gì (`/print/`), màn có nút ❓ đặt sẵn (không có), đường dẫn trang Hướng dẫn, văn bản `docs/user-guide/HUONG-DAN-NHANH.txt`. |
| `tours/index.ts` | **Nội dung**: danh sách tour (`TOURS`), hành trình (`JOURNEYS`), checklist (`CHECKLIST`), quyền thấy checklist. Chỉ là dữ liệu. |
| `facts.ts` | Dữ kiện cho checklist, đọc từ API GET có sẵn. |
| `i18n.en.ts`, `i18n.ts` | Bản dịch tiếng Anh của module (khóa = câu tiếng Việt gốc, như i18n của app); thiếu thì dùng từ điển chung, cuối cùng giữ tiếng Việt. |
| `types.ts` | Kiểu `TourDef`, `TourStep`, `JourneyDef`, `ResumePoint`, `ChecklistItemDef`, `OnbState`. |
| `storage.ts` | Đọc/ghi localStorage, chịu được dữ liệu hỏng, hết dung lượng. |
| `registry.ts` | Hàm thuần: lọc vai trò/quyền, tour của màn, tour/hành trình tự hiện, tính checklist, bước theo thiết bị; logic hành trình (màn theo quyền, bước kế/trước qua màn, bắt đầu từ màn hiện tại, tiếp tục từ chỗ dừng, bộ đếm bước). |
| `version.ts` | So sánh phiên bản, chọn tour "Có gì mới" cần hiện. |
| `dom.ts` | Tìm phần tử `data-tour` **đang hiện** (bỏ phần tử bị ẩn theo bố cục), chờ phần tử render. |
| `engine.ts` | Bộ chạy trên Driver.js, chạy một tour hoặc một chuỗi màn: chuyển màn khi bước có `route`, chờ phần tử, bỏ bước thiếu / bỏ cả màn lỗi, tự sang bước khi người dùng làm xong (`advanceWhen`), nút "Tiếp: <màn> →", "Bỏ qua", bộ đếm "Màn x/y · Bước a/b". |
| `Provider.tsx` | Tự hiện hành trình đầy đủ / Có gì mới, lưu chỗ dừng, theo dõi đổi màn cho checklist (`routeEvent`: `print:rental`, `visit:/reports`), nút ❓ nổi. |
| `components.tsx` | Nút ❓, checklist, thẻ bật/tắt trong Cài đặt, trang Hướng dẫn. |
| `Boundary.tsx`, `context.ts`, `index.ts`, `onboarding.css` | Ranh giới lỗi, context (dùng ngoài Provider vẫn an toàn), API công khai, giao diện popover theo màu chủ đạo + chế độ tối. |
| `onboarding.test.ts` | Unit test + kiểm tra tĩnh mọi `data-tour` / `tour` của tour có trong mã nguồn. |
| `scripts/tour-e2e.ts` | Playwright: kiểm tra selector trên màn hình thật (máy tính + điện thoại), chạy hết từng tour, chạy hành trình từ đầu / từ màn giữa / tiếp tục từ chỗ dừng, chụp ảnh. |

### Khác bản gốc POS

- `engine.ts`: khi **vào một màn mới** của hành trình mà đường dẫn hiện tại thuộc màn khác thì vẫn chuyển trang.
  Lý do: đường dẫn khớp theo tiền tố, `/rentals` (Giao / nhận xe) khớp cả `/rentals/new` (Tạo đơn thuê, màn
  đứng trước), nên bản gốc không chuyển trang và bỏ qua cả màn Giao / nhận xe. Nên đưa sửa này về bản gốc.
- `components/ui.tsx`: `Card`, `Table`, `Modal` nhận thuộc tính `tour` (gắn `data-tour` vào khung ngoài, với `Table`
  gắn cả bố cục điện thoại lẫn máy tính) để không phải bọc thêm `<div>`.

## Hoạt động

- **Hành trình liền mạch**: mỗi tour là một "màn"; tour vẫn chạy lẻ được.
  - Bước cuối của mỗi màn có nút **"Tiếp: <màn kế> →"** (chuyển màn, chờ vẽ xong rồi chạy tiếp); **"Trước"** ở bước
    đầu màn quay về bước cuối màn trước; **"Bỏ qua"** hoặc ✕ dừng cả hành trình.
  - Bộ đếm **"Màn 3/10 · Bước 2/4"**. Bước bị bỏ (form chưa mở, đơn chưa mở) **không tính** vào bộ đếm, và nút ở
    bước trước nó ghi đúng "Tiếp: <màn kế> →" / "Xong".
  - Màn Giao / nhận xe: bước "Mở một đơn" chờ người dùng bấm vào một đơn; đơn mở ra thì hướng dẫn tự đi tiếp tới
    nút Giao xe / Nhận lại xe và phần Thu cọc / Thu tiền. Bấm Tiếp mà không mở đơn thì sang màn kế.
  - Tự hiện ~1 giây sau khi chủ cửa hàng đăng nhập lần đầu. Đóng giữa chừng cũng tính là đã xem (không tự hiện lại)
    nhưng **lưu chỗ dừng** (màn + bước).
  - Trang Hướng dẫn: **"Xem toàn bộ từ đầu"** và **"Tiếp tục từ chỗ dừng"** (hiện khi có chỗ dừng). Bước đã lưu
    không còn trên thiết bị này (vd. chú giải lịch chỉ có trên máy tính) thì tiếp ở bước sau đó; màn không còn quyền
    thì chạy từ đầu.
- **Nút ❓** (nổi góc dưới phải) trên màn thuộc hành trình mở menu: **"Từ màn này đến hết"**, **"Chỉ màn này"**,
  "Tất cả hướng dẫn". Màn không thuộc hành trình mà có tour thì chạy tour đó; không có tour thì mở trang Hướng dẫn.
- **Checklist 6 việc** (Tổng quan + trang Hướng dẫn, chỉ chủ cửa hàng), **tính từ dữ liệu thật**:
  - Thông tin cửa hàng: đã có SĐT hoặc địa chỉ (`GET /settings`).
  - Xe đầu tiên: `GET /assets` có xe.
  - Đơn thuê đầu tiên: `GET /rentals?limit=1` có đơn.
  - Giao xe đầu tiên: `GET /rentals?status=active,returned,closed&limit=1` có đơn.
  - *In hợp đồng*: xong khi đã xem tour In hợp đồng hoặc đã mở trang in `/print/rental/...`.
  - *Xem báo cáo*: xem tour Báo cáo hoặc đã mở màn `/reports`.
  Đọc lại khi đổi màn (tối đa 4 giây/lần) và khi quay lại cửa sổ. Bấm một việc chạy tour của việc đó.
- **Xem lại**: nút ❓; trang **Hướng dẫn** (menu Quản trị, cạnh Giới thiệu); bấm việc trong checklist.
- **Có gì mới**: tour có `whatsNewVersion`. Lần đầu mở app sau khi số phiên bản (`package.json`) tăng qua mốc đó,
  tour hiện một lần. Người dùng mới không thấy (họ xem hành trình đầy đủ).
- **Chuyển bước theo thao tác**: `advanceWhen: { appear: 'asset-form' }` (phần tử xuất hiện) hoặc
  `{ route: '/assets' }` (đã sang màn). Bộ chạy tự kiểm tra mỗi 300 ms, không chèn lệnh vào hàm nghiệp vụ.

## Thêm một tour

1. Gắn `data-tour="ten-moi"` vào phần tử trong JSX, hoặc `tour="ten-moi"` cho `Card` / `Table` / `Modal`. Cùng tên
   có thể gắn ở cả bố cục máy tính và điện thoại: bộ chạy lấy phần tử **đang hiện** đầu tiên. `target` cũng nhận
   mảng tên để dự phòng (vd. `['nav-main', 'nav-mobile-menu']`).
2. Thêm `TourDef` vào `tours/index.ts`:

   ```ts
   const maintenance: TourDef = {
     id: 'maintenance',
     title: 'Bảo dưỡng xe',
     screen: 'Bảo dưỡng',             // tên ngắn ở nút "Tiếp: <màn> →"
     summary: 'Lập lệnh bảo dưỡng, khóa lịch xe khi đang sửa.',
     routes: ['/maintenance'],         // nút ❓ ở màn này chạy tour
     perms: ['maintenance.write'],     // ai được thấy
     steps: [
       { target: 'maintenance-add', route: '/maintenance', title: 'Lập lệnh', body: '...', side: 'bottom' },
       { target: 'maintenance-form', optional: true, title: '...', body: '...' },
     ],
   };
   ```

   Trường của bước: `target`, `route`, `title`, `body`, `side`, `optional` (bước có điều kiện, thiếu không báo lỗi),
   `device: 'desktop' | 'mobile'`, `advanceWhen`. Sửa nội dung lớn: tăng `version` của tour để người đã xem thấy
   nhãn "Có cập nhật".
3. Thêm bản dịch tiếng Anh cho mọi câu vào `i18n.en.ts` (test báo câu thiếu).
4. Muốn tour nằm trong hành trình: thêm `id` vào `FULL_JOURNEY.tourIds` đúng vị trí theo thứ tự nghiệp vụ; bước đầu
   của tour nên có `route`.
5. `TZ=UTC pnpm test` (kiểm tra tĩnh selector + bản dịch), rồi chạy `scripts/tour-e2e.ts` trên app đang chạy.

**Tour Có gì mới** cho bản mới: thêm `TourDef` với `whatsNewVersion: 'x.y.z'` (bằng số phiên bản sẽ phát hành),
bước đầu không có `target` (hộp giữa màn hình), các bước sau chỉ vào tính năng mới.

## Kiểm thử

```bash
TZ=UTC pnpm test        # gồm apps/web/src/onboarding/onboarding.test.ts
pnpm typecheck && pnpm lint && pnpm build

# Trên app đang chạy (Edge hoặc Chrome có sẵn trên máy; tài khoản thử, không dùng dữ liệu thật):
CR_E2E_URL=http://127.0.0.1:48000 CR_E2E_USER=<chủ> CR_E2E_PASS=<mk> \
CR_E2E_USER2=<nhân viên> CR_E2E_PASS2=<mk> CR_E2E_SHOTS=./tour-shots node scripts/tour-e2e.ts
# Trình duyệt khác: CR_E2E_BROWSER=chrome hoặc đường dẫn file exe.
```

Kịch bản e2e báo lỗi (thoát mã 1) nếu phần tử của một bước không có trên màn hình tương ứng (trừ bước `optional`),
nếu tour không hiện popover, hoặc còn lớp phủ sau bước cuối. Với hành trình, nó báo lỗi nếu thứ tự màn khác
`journeySegments` theo quyền, số "Màn x/y" sai, bộ đếm bước vượt tổng, "Trước" ở đầu màn 2 không về cuối màn 1,
"Bỏ qua" không dừng, "Tiếp tục từ chỗ dừng" mở sai bước, hoặc ❓ > "Từ màn này đến hết" ở màn giữa không đi tới hết.
Nó mở ca nếu tài khoản có quyền và chưa mở ca. Các bước trong một đơn thuê (Giao / nhận xe, Thu tiền) là bước có
điều kiện: e2e ghi "lưu ý", không tính lỗi.

## Giới hạn hiện tại

- Trạng thái lưu theo máy: đổi máy/trình duyệt thì hành trình hiện lại và mất chỗ dừng (chấp nhận được, không sửa server).
- Việc "In hợp đồng" chỉ đánh dấu khi xem tour hoặc mở trang in trong app.
- Hướng dẫn dạng chữ chỉ có tiếng Việt.
- Màn Bảo dưỡng, Công nợ, Chi nhánh, Nhân viên chưa có tour riêng (nút ❓ ở đó mở trang Hướng dẫn).

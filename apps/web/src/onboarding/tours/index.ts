// SPDX-License-Identifier: GPL-3.0-or-later
// Nội dung các tour của HOLO CarRental. Chỉ là dữ liệu: câu tiếng Việt gốc (dịch ở ../i18n.en.ts) + tên data-tour.
// Thêm tour mới: viết một TourDef, thêm vào TOURS, gắn data-tour="..." vào JSX của màn tương ứng,
// thêm bản dịch tiếng Anh vào ../i18n.en.ts. onboarding.test.ts tự kiểm tra selector có trong mã nguồn.
import type { ChecklistItemDef, JourneyDef, TourDef } from '../types.ts';

const welcome: TourDef = {
  id: 'welcome',
  title: 'Chào mừng đến HOLO CarRental',
  screen: 'Tổng quan',
  summary: 'Làm quen menu, nút tạo đơn thuê và danh sách việc cần làm.',
  routes: ['/'],
  steps: [
    {
      route: '/',
      title: 'Chào mừng đến HOLO CarRental',
      body: 'Hướng dẫn sẽ đi lần lượt qua các màn chính, từ chuẩn bị cửa hàng, đội xe tới cho thuê và báo cáo. Bấm "Tiếp" để xem, "Bỏ qua" để dừng; mở lại và tiếp tục bất cứ lúc nào ở mục Hướng dẫn.',
    },
    {
      target: ['nav-main', 'nav-mobile-menu'],
      title: 'Menu chính',
      body: 'Các màn được chia theo nhóm: Cho thuê, Đội xe, Quản trị. Bạn chỉ thấy các màn mà tài khoản được phép dùng.',
      side: 'bottom',
    },
    {
      target: 'nav-new-rental',
      device: 'desktop',
      optional: true,
      title: 'Tạo đơn thuê (F1)',
      body: 'Bấm đây hoặc phím F1 ở bất kỳ đâu để báo giá, đặt xe cho khách.',
      side: 'bottom',
    },
    {
      target: 'dashboard-stats',
      optional: true,
      title: 'Hôm nay có gì',
      body: 'Số xe đang cho thuê, xe sẵn sàng, đơn quá hạn trả và doanh thu hôm nay. Bên dưới là xe cần giao, xe sắp về, giấy tờ sắp hết hạn.',
      side: 'bottom',
    },
    {
      target: 'onb-checklist',
      optional: true,
      title: 'Việc cần làm để bắt đầu',
      body: 'Danh sách 6 việc tự đánh dấu khi bạn làm xong (tính từ dữ liệu cửa hàng). Bấm một việc để được hướng dẫn từng bước.',
      side: 'bottom',
    },
    {
      target: 'onb-help',
      title: 'Cần trợ giúp?',
      body: 'Nút ❓ ở góc màn hình mở hướng dẫn từ màn đang xem đến hết, hoặc chỉ màn đó. Trang Hướng dẫn trong menu cho xem lại toàn bộ hoặc tiếp tục từ chỗ dừng.',
      side: 'left',
    },
  ],
};

const storeInfo: TourDef = {
  id: 'store-info',
  title: 'Thông tin cửa hàng và hợp đồng',
  screen: 'Cài đặt cửa hàng',
  summary: 'Tên, số điện thoại, địa chỉ, điều khoản in trên hợp đồng.',
  routes: ['/settings'],
  perms: ['settings.manage'],
  steps: [
    {
      target: 'settings-store',
      route: '/settings',
      title: 'Thông tin cửa hàng',
      body: 'Điền số điện thoại, địa chỉ, mã số thuế. Các thông tin này được in trên hợp đồng và biên bản giao nhận.',
      side: 'bottom',
    },
    {
      target: 'settings-contract',
      title: 'Điều khoản hợp đồng',
      body: 'Mỗi dòng một điều khoản, in trong hợp đồng thuê xe. Để trống sẽ dùng điều khoản mẫu; hãy tự rà soát cho phù hợp với cửa hàng.',
      side: 'top',
    },
    {
      target: 'settings-bank',
      optional: true,
      title: 'Nhận chuyển khoản VietQR',
      body: 'Nhập ngân hàng và số tài khoản để hiện mã VietQR khi thu tiền và trên hợp đồng.',
      side: 'top',
    },
    {
      target: 'settings-save',
      title: 'Lưu cài đặt',
      body: 'Bấm "Lưu cài đặt" sau khi sửa. Việc này trong danh sách tự đánh dấu xong khi đã có số điện thoại hoặc địa chỉ.',
      side: 'bottom',
    },
  ],
};

const assetTypes: TourDef = {
  id: 'asset-types',
  title: 'Loại xe và bảng giá thuê',
  screen: 'Loại xe & giá thuê',
  summary: 'Giá theo giờ, ngày, tuần; tiền cọc, km miễn phí, phí vượt km, trả trễ.',
  routes: ['/asset-types'],
  perms: ['assets.write'],
  steps: [
    {
      target: 'asset-types-list',
      route: '/asset-types',
      title: 'Bảng giá theo loại xe',
      body: 'Mỗi loại xe (Vios, Xpander, Vision...) có một bảng giá: giờ, ngày, tuần, tiền cọc, km miễn phí. Giá tính theo tuần → ngày → giờ, giờ lẻ không vượt giá một ngày.',
      side: 'top',
    },
    {
      target: 'asset-types-add',
      optional: true,
      title: 'Thêm loại xe',
      body: 'Bấm "Thêm loại xe" để mở form. Hướng dẫn sẽ tự đi tiếp khi form hiện ra.',
      side: 'bottom',
      advanceWhen: { appear: 'asset-type-form' },
    },
    {
      target: 'asset-type-form',
      optional: true,
      title: 'Giá thuê và phụ phí',
      body: 'Nhập giá giờ / ngày / tuần, tiền cọc, km miễn phí mỗi ngày, phí mỗi km vượt, thời gian ân hạn trả trễ và phí xăng thiếu. Bấm Lưu khi xong.',
      side: 'top',
    },
  ],
};

const assets: TourDef = {
  id: 'assets',
  title: 'Xe và giấy tờ',
  screen: 'Xe & giấy tờ',
  summary: 'Thêm xe, biển số, đăng ký, đăng kiểm, bảo hiểm có hạn.',
  routes: ['/assets'],
  perms: ['assets.write'],
  steps: [
    {
      target: 'assets-add',
      route: '/assets',
      title: 'Thêm xe',
      body: 'Bấm "Thêm xe" để mở form: biển số, loại xe, chi nhánh, số km hiện tại. Hướng dẫn sẽ tự đi tiếp khi form hiện ra.',
      side: 'bottom',
      advanceWhen: { appear: 'asset-form' },
    },
    {
      target: 'asset-form',
      optional: true,
      title: 'Thông tin xe',
      body: 'Nhập biển số, chọn loại xe (bảng giá), chi nhánh và số km. Bấm Lưu khi xong.',
      side: 'top',
    },
    {
      target: 'assets-filter',
      title: 'Tìm và lọc xe',
      body: 'Tìm theo biển số, mã xe, số khung; lọc theo trạng thái, loại xe, chi nhánh.',
      side: 'bottom',
    },
    {
      target: 'assets-list',
      title: 'Giấy tờ và cảnh báo',
      body: 'Cột Cảnh báo báo giấy tờ sắp / đã hết hạn và xe đến hạn bảo dưỡng. Bấm một xe để thêm đăng ký, đăng kiểm, bảo hiểm có ngày hết hạn.',
      side: 'top',
    },
  ],
};

const customers: TourDef = {
  id: 'customers',
  title: 'Khách hàng và công nợ',
  screen: 'Khách hàng',
  summary: 'Thêm khách, CCCD, GPLX, xem công nợ, thu nợ.',
  routes: ['/customers'],
  perms: ['customers.write'],
  steps: [
    {
      target: 'customers-add',
      route: '/customers',
      title: 'Thêm khách',
      body: 'Bấm "Thêm khách" để mở form. Có thể thêm khách ngay khi tạo đơn thuê. Hướng dẫn sẽ tự đi tiếp khi form hiện ra.',
      side: 'bottom',
      advanceWhen: { appear: 'customer-form' },
    },
    {
      target: 'customer-form',
      optional: true,
      title: 'Giấy tờ của khách',
      body: 'Nhập họ tên, số điện thoại, CCCD / hộ chiếu, giấy phép lái xe và hạng. Thiếu giấy tờ thì khi giao xe cần quản lý nhập PIN.',
      side: 'top',
    },
    {
      target: 'customers-search',
      title: 'Tìm khách và công nợ',
      body: 'Tìm theo tên, SĐT, CCCD, GPLX. Đánh dấu "Chỉ khách đang nợ" để xem ai đang nợ; bấm một khách để xem lịch sử thuê và thu nợ.',
      side: 'bottom',
    },
  ],
};

const calendar: TourDef = {
  id: 'calendar',
  title: 'Lịch xe',
  screen: 'Lịch xe',
  summary: 'Xem xe nào trống, xe nào đang ở chỗ khách; bấm ô trống để đặt xe.',
  routes: ['/calendar'],
  perms: ['rentals.read'],
  steps: [
    {
      target: 'calendar-filter',
      route: '/calendar',
      title: 'Chọn khoảng ngày',
      body: 'Lùi / tới, về hôm nay; xem 7, 14 hoặc 31 ngày; lọc theo loại xe và chi nhánh.',
      side: 'bottom',
    },
    {
      target: 'calendar-legend',
      device: 'desktop',
      optional: true,
      title: 'Màu theo trạng thái',
      body: 'Đã đặt, đang thuê, quá hạn trả, đã nhận lại và bảo dưỡng. Vạch đỏ là giờ hiện tại.',
      side: 'left',
    },
    {
      target: 'calendar-grid',
      title: 'Mỗi xe một dòng',
      body: 'Bấm ô trống để tạo đơn với xe và ngày đó; bấm một thanh để mở đơn. Hệ thống không cho đặt trùng lịch, kể cả khi hai người đặt cùng lúc.',
      side: 'top',
    },
  ],
};

const rentalNew: TourDef = {
  id: 'rental-new',
  title: 'Báo giá và đặt xe',
  screen: 'Tạo đơn thuê',
  summary: 'Chọn thời gian, xe còn trống, khách hàng, tiền cọc; lưu báo giá hoặc đặt xe.',
  routes: ['/rentals/new'],
  perms: ['rentals.create'],
  steps: [
    {
      target: 'rental-new-time',
      route: '/rentals/new',
      title: '1. Thời gian thuê',
      body: 'Chọn giờ nhận và giờ trả xe. Có thể lọc ô tô / xe máy và chi nhánh.',
      side: 'bottom',
    },
    {
      target: 'rental-new-assets',
      title: '2. Chọn xe còn trống',
      body: 'Chỉ xe còn trống trong khoảng đó mới chọn được. Mỗi xe hiện giá đã tính sẵn, tiền cọc và cảnh báo giấy tờ hết hạn trước ngày trả.',
      side: 'top',
    },
    {
      target: 'rental-new-customer',
      title: '3. Khách hàng',
      body: 'Tìm khách theo tên, SĐT, CCCD hoặc thêm khách mới ngay tại đây.',
      side: 'top',
    },
    {
      target: 'rental-new-terms',
      title: '4. Tiền cọc, giảm giá, giao nhận',
      body: 'Sửa tiền cọc, giảm giá (ghi lý do; vượt hạn mức cần PIN quản lý), nơi giao và nhận lại xe.',
      side: 'top',
    },
    {
      target: 'rental-new-submit',
      title: 'Lưu báo giá hoặc đặt xe',
      body: '"Lưu báo giá" không giữ xe. "Đặt xe (giữ lịch)" giữ lịch ngay và mở đơn để in hợp đồng, thu cọc, giao xe.',
      side: 'top',
    },
  ],
};

const handover: TourDef = {
  id: 'handover',
  title: 'Giao xe, nhận lại xe, thu tiền',
  screen: 'Giao / nhận xe',
  summary: 'Mở đơn thuê để in hợp đồng, thu cọc, giao xe, nhận lại xe và quyết toán.',
  routes: ['/rentals'],
  perms: ['rentals.read'],
  steps: [
    {
      target: 'rentals-filter',
      route: '/rentals',
      title: 'Tìm đơn thuê',
      body: 'Tìm theo số hợp đồng, tên khách, SĐT, biển số; lọc theo trạng thái (có cả Quá hạn trả), chi nhánh, ngày.',
      side: 'bottom',
    },
    {
      target: 'rentals-list',
      title: 'Mở một đơn',
      body: 'Bấm vào một đơn để mở. Mọi việc với khách (in hợp đồng, thu tiền, giao xe, nhận lại xe) làm trong đơn. Hướng dẫn sẽ tự đi tiếp khi đơn mở ra.',
      side: 'top',
      advanceWhen: { appear: 'rental-actions' },
    },
    {
      target: 'rental-actions',
      optional: true,
      title: 'Giao xe, nhận lại xe',
      body: 'Nút đổi theo trạng thái đơn: Giao xe (ghi km, xăng, phụ kiện, ảnh, giấy tờ giữ) → Nhận lại xe (tự tính phí trễ, vượt km, xăng) → Quyết toán & đóng đơn. Có cả Gia hạn, Đổi xe, Báo sự cố và In hợp đồng.',
      side: 'bottom',
    },
    {
      target: 'rental-payments',
      optional: true,
      title: 'Thu tiền và cọc',
      body: 'Thu cọc, thu tiền thuê bằng tiền mặt, chuyển khoản VietQR hoặc thẻ. Khi quyết toán, phụ phí được cấn trừ vào cọc, phần dư hoàn lại hoặc ghi công nợ.',
      side: 'top',
    },
  ],
};

const maintenance: TourDef = {
  id: 'maintenance',
  title: 'Bảo dưỡng xe',
  screen: 'Bảo dưỡng',
  summary: 'Lên lịch bảo dưỡng, sửa chữa, đăng kiểm; xe đang làm bị khóa; hoàn tất ghi chi phí và hạn kế tiếp.',
  routes: ['/maintenance'],
  perms: ['maintenance.read'],
  steps: [
    {
      target: 'maint-add',
      route: '/maintenance',
      optional: true, // chỉ hiện với tài khoản được ghi phiếu bảo dưỡng
      title: 'Lên lịch bảo dưỡng',
      body: 'Chọn xe, loại việc (định kỳ, sửa chữa, đăng kiểm), thời gian bắt đầu và dự kiến xong, gara và chi phí dự kiến. Khoảng thời gian này được giữ trên lịch xe nên không ai đặt trùng được.',
      side: 'bottom',
    },
    {
      target: 'maint-filter',
      route: '/maintenance',
      title: 'Lọc phiếu',
      body: 'Mặc định chỉ hiện phiếu chưa xong (đã lên lịch, đang làm). Chọn Hoàn tất hoặc Đã hủy để xem lại lịch sử bảo dưỡng.',
      side: 'bottom',
    },
    {
      target: 'maint-list',
      optional: true, // chỉ có khi đã có phiếu
      title: 'Bắt đầu và theo dõi',
      body: 'Mỗi phiếu ghi xe, nội dung, thời gian và chi phí. Bấm Bắt đầu khi đưa xe đi làm: xe bị khóa, không đặt hay giao cho khách được. Phiếu không làm nữa thì Hủy kèm lý do.',
      side: 'top',
    },
    {
      title: 'Hoàn tất phiếu',
      body: 'Làm xong bấm Hoàn tất, nhập chi phí thực tế, số km lúc xong và hạn bảo dưỡng tiếp theo (theo km hoặc ngày). Xe sẵn sàng cho thuê lại, và cột Cảnh báo ở màn Xe sẽ nhắc khi đến hạn.',
    },
  ],
};

const shifts: TourDef = {
  id: 'shifts',
  title: 'Ca làm việc và tiền mặt',
  screen: 'Ca & tiền mặt',
  summary: 'Mở ca, kết ca, đối soát tiền mặt thu trong ca.',
  routes: ['/shifts'],
  perms: ['shifts.open_close'],
  steps: [
    {
      target: 'shifts-current',
      route: '/shifts',
      title: 'Ca hiện tại',
      body: 'Mở ca với số tiền mặt đầu ca. Mọi khoản thu, chi tiền mặt của đơn thuê được tính vào ca đang mở.',
      side: 'bottom',
    },
    {
      target: 'shifts-history',
      optional: true,
      title: 'Lịch sử ca',
      body: 'Cuối ca đếm tiền và bấm Kết ca: lệch so với dự kiến thì phải ghi chú. Bấm một ca để xem, in phiếu ca.',
      side: 'top',
    },
  ],
};

const reports: TourDef = {
  id: 'reports',
  title: 'Báo cáo',
  screen: 'Báo cáo',
  summary: 'Doanh thu, lợi nhuận, công suất từng xe, công nợ; xuất Excel.',
  routes: ['/reports'],
  perms: ['reports.view'],
  steps: [
    {
      target: 'reports-filter',
      route: '/reports',
      title: 'Khoảng ngày và chi nhánh',
      body: 'Chọn hôm nay, 7 ngày, tháng này hoặc khoảng tùy ý; lọc theo chi nhánh.',
      side: 'bottom',
    },
    {
      target: 'reports-stats',
      optional: true,
      title: 'Số liệu tổng',
      body: 'Doanh thu ghi nhận khi nhận lại xe (tiền thuê + phụ phí − giảm giá), chi phí bảo dưỡng và lợi nhuận.',
      side: 'bottom',
    },
    {
      target: 'reports-tabs',
      title: 'Các loại báo cáo',
      body: 'Hiệu quả từng xe (số lượt, giờ thuê, công suất, lợi nhuận), doanh thu theo ngày, công nợ khách hàng.',
      side: 'bottom',
    },
    {
      target: 'reports-export',
      title: 'Xuất Excel / CSV',
      body: 'Tải báo cáo về máy để gửi kế toán hoặc lưu trữ.',
      side: 'left',
    },
  ],
};

const printing: TourDef = {
  id: 'printing',
  title: 'In hợp đồng',
  summary: 'Khổ giấy, điều khoản, in hợp đồng và biên bản từ đơn thuê.',
  perms: ['settings.manage'],
  steps: [
    {
      target: 'settings-contract',
      route: '/settings',
      title: 'Điều khoản và khổ giấy',
      body: 'Sửa điều khoản in trong hợp đồng, chọn khổ giấy A4. Bật "In im lặng" để in thẳng ra máy in mặc định.',
      side: 'top',
    },
    {
      target: 'rentals-list',
      route: '/rentals',
      title: 'In từ đơn thuê',
      body: 'Mở một đơn rồi bấm "In hợp đồng" (hoặc "In báo giá"). Biên bản giao xe, nhận lại xe in từ cùng nút đó sau khi giao / nhận.',
      side: 'top',
    },
  ],
};

export const TOURS: TourDef[] = [welcome, storeInfo, assetTypes, assets, customers, calendar, rentalNew, handover, maintenance, shifts, reports, printing];

/**
 * Hành trình đầy đủ: đi liền mạch qua các màn theo thứ tự nghiệp vụ cho thuê xe
 * (cài đặt → loại xe / giá thuê → xe → khách → lịch xe → hợp đồng thuê → giao / nhận xe → bảo dưỡng → thu tiền, ca → báo cáo).
 * Màn người dùng không có quyền thì tự bỏ qua (nhân viên cho thuê: Tổng quan → Khách hàng → Lịch xe → Tạo đơn thuê →
 * Giao / nhận xe → Bảo dưỡng → Ca & tiền mặt).
 */
export const FULL_JOURNEY: JourneyDef = {
  id: 'journey-full',
  title: 'Hướng dẫn đầy đủ',
  summary: 'Đi lần lượt qua các màn chính, từ chuẩn bị cửa hàng, đội xe tới cho thuê, giao nhận xe và xem báo cáo.',
  tourIds: ['welcome', 'store-info', 'asset-types', 'assets', 'customers', 'calendar', 'rental-new', 'handover', 'maintenance', 'shifts', 'reports'],
  autoStartRoles: ['admin'],
};
export const JOURNEYS: JourneyDef[] = [FULL_JOURNEY];

/** Checklist người mới (chỉ hiện cho chủ cửa hàng, xem CHECKLIST_PERM). */
export const CHECKLIST: ChecklistItemDef[] = [
  { id: 'store-info', title: 'Điền thông tin cửa hàng', tourId: 'store-info', fact: 'storeInfo' },
  { id: 'first-asset', title: 'Thêm xe đầu tiên', tourId: 'assets', fact: 'hasAsset' },
  { id: 'first-rental', title: 'Tạo đơn thuê đầu tiên', tourId: 'rental-new', fact: 'hasRental' },
  { id: 'handover', title: 'Giao xe cho khách', tourId: 'handover', fact: 'hasHandover' },
  { id: 'print', title: 'In hợp đồng', tourId: 'printing', events: ['print:rental'] },
  { id: 'reports', title: 'Xem báo cáo', tourId: 'reports', events: ['visit:/reports'] },
];

/** Quyền cần có để thấy checklist người mới (chủ cửa hàng). */
export const CHECKLIST_PERM = 'settings.manage';

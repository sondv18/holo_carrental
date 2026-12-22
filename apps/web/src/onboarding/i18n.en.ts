// SPDX-License-Identifier: GPL-3.0-or-later
// Bản dịch tiếng Anh của module Hướng dẫn. Khóa = câu tiếng Việt gốc (như packages/shared/src/i18n/en).
// Để riêng trong module để chép sang app HOLO khác chỉ cần chép cả thư mục onboarding/.
const en: Record<string, string> = {
  // Giao diện chung
  'Hướng dẫn': 'Guide',
  'Hướng dẫn màn này': 'Guide for this screen',
  'Tiếp': 'Next',
  'Trước': 'Back',
  'Xong': 'Done',
  'Đóng': 'Close',
  'Bước {current}/{total}': 'Step {current}/{total}',
  'Xem': 'Start',
  'Xem lại': 'Replay',
  'Đã xem': 'Viewed',
  'Có cập nhật': 'Updated',
  'Mới': 'New',
  'Tất cả hướng dẫn': 'All guides',
  'Hướng dẫn từng bước': 'Step-by-step guides',
  'Bấm "Xem" để được chỉ từng bước ngay trên màn hình. Chỉ liệt kê các màn tài khoản của bạn được dùng.':
    'Click "Start" for an on-screen walkthrough. Only screens your account can use are listed.',
  'Hiện lại hướng dẫn cho người mới': 'Show beginner guides again',
  'Đã bật lại hướng dẫn cho người mới.': 'Beginner guides are back on.',
  'Bật hướng dẫn và mẹo trên màn hình': 'Show on-screen guides and tips',
  'Tắt thì không tự hiện hướng dẫn, ẩn nút ❓ và danh sách việc cần làm. Lưu riêng trên máy này cho tài khoản của bạn.':
    'When off, guides no longer start on their own and the ❓ button and to-do list are hidden. Saved on this device for your account.',
  'Hướng dẫn đang tắt. Bật lại để dùng nút ❓ và danh sách việc cần làm.': 'Guides are turned off. Turn them on to use the ❓ button and the to-do list.',
  'Hướng dẫn đã bị tắt khi đóng gói phần mềm.': 'Guides were disabled when this build was made.',
  'Hướng dẫn nhanh (văn bản)': 'Quick guide (text)',
  'Bản hướng dẫn dạng chữ hiện có bằng tiếng Việt.': 'The text guide is currently available in Vietnamese only.',
  'Không mở được hướng dẫn trên màn này.': 'Could not open the guide on this screen.',
  'Màn này chưa có hướng dẫn từng bước. Xem tất cả hướng dẫn?': 'This screen has no walkthrough yet. See all guides?',
  // Checklist
  'Việc cần làm để bắt đầu': 'Getting started',
  'Bấm một việc để được hướng dẫn từng bước.': 'Click a task for a step-by-step walkthrough.',
  '{done}/{total} việc': '{done}/{total} tasks',
  'Thu gọn': 'Collapse',
  'Mở rộng': 'Expand',
  'Ẩn': 'Hide',
  'Hiện danh sách việc cần làm': 'Show the to-do list',
  'Đã ẩn danh sách việc cần làm. Mở lại ở trang Hướng dẫn.': 'To-do list hidden. Reopen it from the Guide page.',
  'Tuyệt vời! Bạn đã hoàn thành các bước bắt đầu.': 'Great! You have finished getting started.',
  'Điền thông tin cửa hàng': 'Fill in store details',
  'Thêm xe đầu tiên': 'Add your first vehicle',
  'Tạo đơn thuê đầu tiên': 'Create your first rental',
  'Giao xe cho khách': 'Hand over a vehicle',
  'In hợp đồng': 'Print a contract',
  'Xem báo cáo': 'View reports',
  // Tour: Chào mừng
  'Chào mừng đến HOLO CarRental': 'Welcome to HOLO CarRental',
  'Làm quen menu, nút tạo đơn thuê và danh sách việc cần làm.': 'Get to know the menu, the new-rental button and the to-do list.',
  'Hướng dẫn sẽ đi lần lượt qua các màn chính, từ chuẩn bị cửa hàng, đội xe tới cho thuê và báo cáo. Bấm "Tiếp" để xem, "Bỏ qua" để dừng; mở lại và tiếp tục bất cứ lúc nào ở mục Hướng dẫn.':
    'The guide walks you through the main screens in order, from setting up your store and fleet to renting and reports. Click "Next" to continue or "Skip" to stop; reopen it and continue any time from the Guide page.',
  'Menu chính': 'Main menu',
  'Các màn được chia theo nhóm: Cho thuê, Đội xe, Quản trị. Bạn chỉ thấy các màn mà tài khoản được phép dùng.':
    'Screens are grouped into Rentals, Fleet and Administration. You only see the screens your account may use.',
  'Tạo đơn thuê (F1)': 'New rental (F1)',
  'Bấm đây hoặc phím F1 ở bất kỳ đâu để báo giá, đặt xe cho khách.': 'Click here or press F1 anywhere to quote or book a vehicle for a customer.',
  'Hôm nay có gì': 'Today at a glance',
  'Số xe đang cho thuê, xe sẵn sàng, đơn quá hạn trả và doanh thu hôm nay. Bên dưới là xe cần giao, xe sắp về, giấy tờ sắp hết hạn.':
    "Vehicles on rent, vehicles ready, overdue returns and today's revenue. Below are vehicles to hand over, vehicles due back and expiring documents.",
  'Danh sách 6 việc tự đánh dấu khi bạn làm xong (tính từ dữ liệu cửa hàng). Bấm một việc để được hướng dẫn từng bước.':
    'Six tasks that tick themselves off as you complete them (based on your store data). Click a task for a step-by-step walkthrough.',
  'Cần trợ giúp?': 'Need help?',
  'Nút ❓ ở góc màn hình mở hướng dẫn từ màn đang xem đến hết, hoặc chỉ màn đó. Trang Hướng dẫn trong menu cho xem lại toàn bộ hoặc tiếp tục từ chỗ dừng.':
    'The ❓ button in the corner runs the guide from the current screen to the end, or just this screen. The Guide page in the menu replays everything or continues where you left off.',
  // Tour: Cài đặt cửa hàng
  'Thông tin cửa hàng và hợp đồng': 'Store details and contract',
  'Tên, số điện thoại, địa chỉ, điều khoản in trên hợp đồng.': 'Name, phone, address and the terms printed on contracts.',
  'Thông tin cửa hàng': 'Store details',
  'Điền số điện thoại, địa chỉ, mã số thuế. Các thông tin này được in trên hợp đồng và biên bản giao nhận.':
    'Fill in the phone number, address and tax code. They are printed on contracts and handover records.',
  'Điều khoản hợp đồng': 'Contract terms',
  'Mỗi dòng một điều khoản, in trong hợp đồng thuê xe. Để trống sẽ dùng điều khoản mẫu; hãy tự rà soát cho phù hợp với cửa hàng.':
    'One term per line, printed in the rental contract. Leave empty to use the sample terms; review them to fit your business.',
  'Nhận chuyển khoản VietQR': 'Receive VietQR transfers',
  'Nhập ngân hàng và số tài khoản để hiện mã VietQR khi thu tiền và trên hợp đồng.': 'Enter the bank and account number to show a VietQR code when collecting payments and on contracts.',
  'Lưu cài đặt': 'Save settings',
  'Bấm "Lưu cài đặt" sau khi sửa. Việc này trong danh sách tự đánh dấu xong khi đã có số điện thoại hoặc địa chỉ.':
    'Click "Save settings" after editing. This task ticks itself off once a phone number or address is saved.',
  // Tour: Loại xe & giá thuê
  'Loại xe và bảng giá thuê': 'Vehicle types and rates',
  'Giá theo giờ, ngày, tuần; tiền cọc, km miễn phí, phí vượt km, trả trễ.': 'Hourly, daily and weekly rates; deposit, free km, extra-km and late-return fees.',
  'Bảng giá theo loại xe': 'Rates per vehicle type',
  'Mỗi loại xe (Vios, Xpander, Vision...) có một bảng giá: giờ, ngày, tuần, tiền cọc, km miễn phí. Giá tính theo tuần → ngày → giờ, giờ lẻ không vượt giá một ngày.':
    'Each vehicle type (Vios, Xpander, Vision...) has its own rates: hour, day, week, deposit and free km. Prices are worked out week → day → hour, and leftover hours never cost more than a day.',
  'Thêm loại xe': 'Add vehicle type',
  'Bấm "Thêm loại xe" để mở form. Hướng dẫn sẽ tự đi tiếp khi form hiện ra.': 'Click "Add vehicle type" to open the form. The guide continues once the form appears.',
  'Giá thuê và phụ phí': 'Rates and extra fees',
  'Nhập giá giờ / ngày / tuần, tiền cọc, km miễn phí mỗi ngày, phí mỗi km vượt, thời gian ân hạn trả trễ và phí xăng thiếu. Bấm Lưu khi xong.':
    'Enter hourly / daily / weekly rates, deposit, free km per day, fee per extra km, late-return grace period and fuel fee. Click Save when done.',
  // Tour: Xe & giấy tờ
  'Xe và giấy tờ': 'Vehicles and documents',
  'Thêm xe, biển số, đăng ký, đăng kiểm, bảo hiểm có hạn.': 'Add vehicles, plates, registration, inspection and insurance with expiry dates.',
  'Thêm xe': 'Add vehicle',
  'Bấm "Thêm xe" để mở form: biển số, loại xe, chi nhánh, số km hiện tại. Hướng dẫn sẽ tự đi tiếp khi form hiện ra.':
    'Click "Add vehicle" to open the form: plate, vehicle type, branch, current odometer. The guide continues once the form appears.',
  'Thông tin xe': 'Vehicle details',
  'Nhập biển số, chọn loại xe (bảng giá), chi nhánh và số km. Bấm Lưu khi xong.': 'Enter the plate, choose the vehicle type (rates), branch and odometer. Click Save when done.',
  'Tìm và lọc xe': 'Search and filter vehicles',
  'Tìm theo biển số, mã xe, số khung; lọc theo trạng thái, loại xe, chi nhánh.': 'Search by plate, vehicle code or chassis number; filter by status, type and branch.',
  'Giấy tờ và cảnh báo': 'Documents and warnings',
  'Cột Cảnh báo báo giấy tờ sắp / đã hết hạn và xe đến hạn bảo dưỡng. Bấm một xe để thêm đăng ký, đăng kiểm, bảo hiểm có ngày hết hạn.':
    'The Warnings column flags documents that are expiring or expired and vehicles due for service. Click a vehicle to add registration, inspection and insurance with expiry dates.',
  // Tour: Khách hàng
  'Khách hàng và công nợ': 'Customers and debts',
  'Thêm khách, CCCD, GPLX, xem công nợ, thu nợ.': 'Add customers with ID and driving licence, see and collect debts.',
  'Thêm khách': 'Add customer',
  'Bấm "Thêm khách" để mở form. Có thể thêm khách ngay khi tạo đơn thuê. Hướng dẫn sẽ tự đi tiếp khi form hiện ra.':
    'Click "Add customer" to open the form. You can also add customers while creating a rental. The guide continues once the form appears.',
  'Giấy tờ của khách': "Customer's documents",
  'Nhập họ tên, số điện thoại, CCCD / hộ chiếu, giấy phép lái xe và hạng. Thiếu giấy tờ thì khi giao xe cần quản lý nhập PIN.':
    'Enter the full name, phone, ID card / passport, driving licence and class. Missing documents mean a manager PIN is needed at handover.',
  'Tìm khách và công nợ': 'Find customers and debts',
  'Tìm theo tên, SĐT, CCCD, GPLX. Đánh dấu "Chỉ khách đang nợ" để xem ai đang nợ; bấm một khách để xem lịch sử thuê và thu nợ.':
    'Search by name, phone, ID or licence. Tick "Only customers with debt" to see who owes money; click a customer to see rental history and collect debt.',
  // Tour: Lịch xe
  'Lịch xe': 'Vehicle calendar',
  'Xem xe nào trống, xe nào đang ở chỗ khách; bấm ô trống để đặt xe.': 'See which vehicles are free or out with customers; click an empty cell to book.',
  'Chọn khoảng ngày': 'Choose the date range',
  'Lùi / tới, về hôm nay; xem 7, 14 hoặc 31 ngày; lọc theo loại xe và chi nhánh.': 'Go back / forward or to today; show 7, 14 or 31 days; filter by vehicle type and branch.',
  'Màu theo trạng thái': 'Colours by status',
  'Đã đặt, đang thuê, quá hạn trả, đã nhận lại và bảo dưỡng. Vạch đỏ là giờ hiện tại.': 'Booked, on rent, overdue, returned and maintenance. The red line is the current time.',
  'Mỗi xe một dòng': 'One row per vehicle',
  'Bấm ô trống để tạo đơn với xe và ngày đó; bấm một thanh để mở đơn. Hệ thống không cho đặt trùng lịch, kể cả khi hai người đặt cùng lúc.':
    'Click an empty cell to create a rental for that vehicle and day; click a bar to open the rental. Double booking is impossible, even when two people book at the same moment.',
  // Tour: Tạo đơn thuê
  'Báo giá và đặt xe': 'Quotes and bookings',
  'Chọn thời gian, xe còn trống, khách hàng, tiền cọc; lưu báo giá hoặc đặt xe.': 'Pick the time, a free vehicle, the customer and deposit; save a quote or book.',
  '1. Thời gian thuê': '1. Rental period',
  'Chọn giờ nhận và giờ trả xe. Có thể lọc ô tô / xe máy và chi nhánh.': 'Choose the pick-up and return times. You can filter cars / motorbikes and branch.',
  '2. Chọn xe còn trống': '2. Choose a free vehicle',
  'Chỉ xe còn trống trong khoảng đó mới chọn được. Mỗi xe hiện giá đã tính sẵn, tiền cọc và cảnh báo giấy tờ hết hạn trước ngày trả.':
    'Only vehicles free for that period can be chosen. Each shows the calculated price, the deposit and a warning if documents expire before the return date.',
  '3. Khách hàng': '3. Customer',
  'Tìm khách theo tên, SĐT, CCCD hoặc thêm khách mới ngay tại đây.': 'Find the customer by name, phone or ID, or add a new one right here.',
  '4. Tiền cọc, giảm giá, giao nhận': '4. Deposit, discount, delivery',
  'Sửa tiền cọc, giảm giá (ghi lý do; vượt hạn mức cần PIN quản lý), nơi giao và nhận lại xe.': 'Adjust the deposit and discount (with a reason; over the limit needs a manager PIN), and the delivery and return places.',
  'Lưu báo giá hoặc đặt xe': 'Save a quote or book',
  '"Lưu báo giá" không giữ xe. "Đặt xe (giữ lịch)" giữ lịch ngay và mở đơn để in hợp đồng, thu cọc, giao xe.':
    '"Save quote" does not hold the vehicle. "Book (hold)" holds the slot right away and opens the rental to print the contract, take the deposit and hand over.',
  // Tour: Giao / nhận xe
  'Giao xe, nhận lại xe, thu tiền': 'Handover, return and payment',
  'Mở đơn thuê để in hợp đồng, thu cọc, giao xe, nhận lại xe và quyết toán.': 'Open a rental to print the contract, take the deposit, hand over, take back and settle.',
  'Tìm đơn thuê': 'Find a rental',
  'Tìm theo số hợp đồng, tên khách, SĐT, biển số; lọc theo trạng thái (có cả Quá hạn trả), chi nhánh, ngày.':
    'Search by contract number, customer, phone or plate; filter by status (including Overdue), branch and date.',
  'Mở một đơn': 'Open a rental',
  'Bấm vào một đơn để mở. Mọi việc với khách (in hợp đồng, thu tiền, giao xe, nhận lại xe) làm trong đơn. Hướng dẫn sẽ tự đi tiếp khi đơn mở ra.':
    'Click a rental to open it. Everything with the customer (printing the contract, payments, handover, return) happens inside the rental. The guide continues once it opens.',
  'Giao xe, nhận lại xe': 'Handover and return',
  'Nút đổi theo trạng thái đơn: Giao xe (ghi km, xăng, phụ kiện, ảnh, giấy tờ giữ) → Nhận lại xe (tự tính phí trễ, vượt km, xăng) → Quyết toán & đóng đơn. Có cả Gia hạn, Đổi xe, Báo sự cố và In hợp đồng.':
    'The buttons follow the rental status: Hand over (odometer, fuel, accessories, photos, documents held) → Take back (late, extra-km and fuel fees worked out for you) → Settle & close. Extend, Swap vehicle, Report incident and Print contract are here too.',
  'Thu tiền và cọc': 'Payments and deposit',
  'Thu cọc, thu tiền thuê bằng tiền mặt, chuyển khoản VietQR hoặc thẻ. Khi quyết toán, phụ phí được cấn trừ vào cọc, phần dư hoàn lại hoặc ghi công nợ.':
    'Take the deposit and rent in cash, VietQR transfer or card. On settlement, extra fees are offset against the deposit and the rest is refunded or recorded as debt.',
  // Tour: Bảo dưỡng
  'Bảo dưỡng xe': 'Vehicle maintenance',
  'Bảo dưỡng': 'Maintenance',
  'Lên lịch bảo dưỡng, sửa chữa, đăng kiểm; xe đang làm bị khóa; hoàn tất ghi chi phí và hạn kế tiếp.':
    'Schedule servicing, repairs and inspections; vehicles in the workshop are locked; on completion record the cost and the next due date.',
  'Lên lịch bảo dưỡng': 'Schedule maintenance',
  'Chọn xe, loại việc (định kỳ, sửa chữa, đăng kiểm), thời gian bắt đầu và dự kiến xong, gara và chi phí dự kiến. Khoảng thời gian này được giữ trên lịch xe nên không ai đặt trùng được.':
    'Pick the vehicle, the type of work (routine service, repair, inspection), start and expected finish, the garage and the estimated cost. That time is held on the vehicle calendar so nobody can book over it.',
  'Lọc phiếu': 'Filter work orders',
  'Mặc định chỉ hiện phiếu chưa xong (đã lên lịch, đang làm). Chọn Hoàn tất hoặc Đã hủy để xem lại lịch sử bảo dưỡng.':
    'By default only unfinished work orders show (scheduled, in progress). Choose Completed or Cancelled to review the maintenance history.',
  'Bắt đầu và theo dõi': 'Start and track',
  'Mỗi phiếu ghi xe, nội dung, thời gian và chi phí. Bấm Bắt đầu khi đưa xe đi làm: xe bị khóa, không đặt hay giao cho khách được. Phiếu không làm nữa thì Hủy kèm lý do.':
    'Each work order shows the vehicle, the work, the time and the cost. Click Start when the vehicle goes in: it is locked and cannot be booked or handed over. Cancel a work order you no longer need, with a reason.',
  'Hoàn tất phiếu': 'Complete the work order',
  'Làm xong bấm Hoàn tất, nhập chi phí thực tế, số km lúc xong và hạn bảo dưỡng tiếp theo (theo km hoặc ngày). Xe sẵn sàng cho thuê lại, và cột Cảnh báo ở màn Xe sẽ nhắc khi đến hạn.':
    'When done, click Complete and enter the actual cost, the odometer reading and the next service (by km or date). The vehicle is available again, and the Warnings column on the Vehicles screen reminds you when it is due.',
  // Tour: Ca & tiền mặt
  'Ca làm việc và tiền mặt': 'Shifts and cash',
  'Mở ca, kết ca, đối soát tiền mặt thu trong ca.': 'Open and close shifts and reconcile the cash taken in each shift.',
  'Ca hiện tại': 'Current shift',
  'Mở ca với số tiền mặt đầu ca. Mọi khoản thu, chi tiền mặt của đơn thuê được tính vào ca đang mở.': 'Open a shift with the starting cash. Every cash payment or refund on rentals counts towards the open shift.',
  'Lịch sử ca': 'Shift history',
  'Cuối ca đếm tiền và bấm Kết ca: lệch so với dự kiến thì phải ghi chú. Bấm một ca để xem, in phiếu ca.': 'At the end, count the cash and click Close shift; any difference needs a note. Click a shift to view or print it.',
  // Tour: Báo cáo
  'Báo cáo': 'Reports',
  'Doanh thu, lợi nhuận, công suất từng xe, công nợ; xuất Excel.': 'Revenue, profit, utilisation per vehicle, debts; Excel export.',
  'Khoảng ngày và chi nhánh': 'Date range and branch',
  'Chọn hôm nay, 7 ngày, tháng này hoặc khoảng tùy ý; lọc theo chi nhánh.': 'Pick today, 7 days, this month or a custom range; filter by branch.',
  'Số liệu tổng': 'Totals',
  'Doanh thu ghi nhận khi nhận lại xe (tiền thuê + phụ phí − giảm giá), chi phí bảo dưỡng và lợi nhuận.': 'Revenue recognised on return (rent + extra fees − discounts), maintenance costs and profit.',
  'Các loại báo cáo': 'Report types',
  'Hiệu quả từng xe (số lượt, giờ thuê, công suất, lợi nhuận), doanh thu theo ngày, công nợ khách hàng.': 'Per-vehicle performance (rentals, hours, utilisation, profit), revenue by day, customer debts.',
  'Xuất Excel / CSV': 'Export Excel / CSV',
  'Tải báo cáo về máy để gửi kế toán hoặc lưu trữ.': 'Download the report to send to your accountant or keep.',
  // Tour: In hợp đồng
  'Khổ giấy, điều khoản, in hợp đồng và biên bản từ đơn thuê.': 'Paper size, terms, printing contracts and records from a rental.',
  'Điều khoản và khổ giấy': 'Terms and paper size',
  'Sửa điều khoản in trong hợp đồng, chọn khổ giấy A4. Bật "In im lặng" để in thẳng ra máy in mặc định.': 'Edit the contract terms and choose A4 paper. Turn on silent printing to print straight to the default printer.',
  'In từ đơn thuê': 'Print from a rental',
  'Mở một đơn rồi bấm "In hợp đồng" (hoặc "In báo giá"). Biên bản giao xe, nhận lại xe in từ cùng nút đó sau khi giao / nhận.':
    'Open a rental and click "Print contract" (or "Print quote"). Handover and return records print from the same button after handover / return.',
  'Có gì mới': "What's new",
  // Hành trình
  'Hướng dẫn đầy đủ': 'Complete walkthrough',
  'Đi lần lượt qua các màn chính, từ chuẩn bị cửa hàng, đội xe tới cho thuê, giao nhận xe và xem báo cáo.':
    'Goes through the main screens in order, from setting up your store and fleet to renting, handover and reports.',
  'Tổng quan': 'Overview',
  'Cài đặt cửa hàng': 'Store settings',
  'Loại xe & giá thuê': 'Types & rates',
  'Xe & giấy tờ': 'Vehicles & documents',
  'Khách hàng': 'Customers',
  'Tạo đơn thuê': 'New rental',
  'Giao / nhận xe': 'Handover / return',
  'Ca & tiền mặt': 'Shifts & cash',
  'Tiếp: {screen} →': 'Next: {screen} →',
  'Màn {screen}/{screens} · Bước {current}/{total}': 'Screen {screen}/{screens} · Step {current}/{total}',
  'Bỏ qua': 'Skip',
  'Dừng hướng dẫn': 'Stop the guide',
  'Xem toàn bộ từ đầu': 'Start from the beginning',
  'Tiếp tục từ chỗ dừng': 'Continue where you left off',
  'Đang dừng ở: {screen}': 'Stopped at: {screen}',
  'Từ màn này đến hết': 'From this screen to the end',
  'Chỉ màn này': 'This screen only',
  'Hướng dẫn theo từng màn': 'Guides by screen',
  'Xem lại một màn riêng lẻ.': 'Replay a single screen.',
  'Chạy liền mạch qua {n} màn; màn tài khoản của bạn không dùng sẽ tự bỏ qua.': 'Runs through {n} screens in one go; screens your account cannot use are skipped.',
};

export default en;

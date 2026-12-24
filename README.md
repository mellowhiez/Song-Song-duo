# Song-Song-duo

**Song song** hiển thị lịch của hai người trên một dòng thời gian theo giờ Việt Nam. Cả hai xem được mọi hoạt động. Mỗi người sửa lịch riêng của mình và cả hai cùng sửa lịch chung.

**[Đọc cách Song song mã hóa chat và cách giữ mã khi đổi máy](chat/README.md)**

## Cài Song song lên điện thoại

Từ trang đăng nhập, chọn **Cài ứng dụng**. Nếu đã đăng nhập, vào **Cài đặt → Cài Song song**. Khi dùng ứng dụng từ biểu tượng đã cài, mục này sẽ ẩn.

- **iPhone** · Mở [Song song](https://mellowhiez.github.io/Song-Song-duo/) trong Safari, chọn **Chia sẻ → Thêm vào Màn hình chính**. Bật **Mở dưới dạng ứng dụng web** nếu có. Giữ tên **Song song** và chạm **Thêm**. Xem [hướng dẫn của Apple](https://support.apple.com/vi-vn/guide/iphone/iphea86e5236/ios).
- **Android** · Trong Chrome, bấm **Cài ứng dụng** khi có lời mời. Bạn cũng có thể mở menu Chrome và chọn cài đặt hoặc thêm vào Màn hình chính. Xem [hướng dẫn của Google](https://support.google.com/chrome/answer/9658361?hl=vi&co=GENIE.Platform%3DAndroid).

Khi mở từ biểu tượng mới, có thể bạn cần đăng nhập, nhập lại mã ghép đôi và bật thông báo riêng cho ứng dụng. Hãy lưu mã trước khi đổi trình duyệt. Ứng dụng cần kết nối mạng để xem dữ liệu đồng bộ.

## Bật trang web

1. Mở [Settings → Pages](https://github.com/mellowhiez/Song-Song-duo/settings/pages) bằng tài khoản chủ repo.
2. Trong **Build and deployment**, đặt **Source** thành **Deploy from a branch**. Chọn nhánh **main**, thư mục **/docs**, rồi nhấn **Save**.
3. Đợi GitHub báo trang đã được xuất bản. Mở [Song song](https://mellowhiez.github.io/Song-Song-duo/). Nếu trang hiện **Đang chờ kết nối**, bạn đã hoàn thành bước GitHub Pages.

Mã nguồn và giao diện công khai. Lịch thật nằm trong cơ sở dữ liệu. Chỉ truy cập đường dẫn Pages từ tài khoản GitHub kiểm soát được tất cả trang cùng tên miền. Không ghi tên, địa chỉ email cá nhân, lịch thật, mật khẩu hoặc khóa bí mật vào repo.

## Đăng nhập bằng mật khẩu của lịch

Lần đầu, mở [Kích hoạt](https://mellowhiez.github.io/Song-Song-duo/#activate) trong Safari hoặc Chrome. Dán mã trên thẻ cá nhân, nhập Gmail được mời và tự đặt mật khẩu riêng, tối thiểu 10 ký tự và tối đa 72 byte. Lần sau chọn **Đăng nhập** và dùng Gmail cùng mật khẩu vừa đặt. Lưu mật khẩu vào trình quản lý mật khẩu của thiết bị. Trang này không yêu cầu mật khẩu Google.

Mã kích hoạt là bằng chứng nhận lời mời. Bất kỳ ai có cả mã còn hiệu lực và địa chỉ tương ứng đều có thể kích hoạt tài khoản đó. Gửi riêng từng thẻ, không đưa mã vào đường dẫn. Nếu lộ mã chưa dùng, chủ dự án cần thay mã và đổi `account_id` trước khi kích hoạt. Ứng dụng không gửi email xác minh hay đặt lại mật khẩu tự động.

## Đổi hoặc đặt lại mật khẩu

Mở [Quản lý mật khẩu](https://mellowhiez.github.io/Song-Song-duo/#password) trên thiết bị thường dùng. Nếu đã cài Song song trên điện thoại, có thể mở ứng dụng từ màn hình chính.

- **Vẫn vào được lịch** — Trong **Cài đặt → Đổi mật khẩu**, nhập mật khẩu mới hai lần rồi lưu. Ứng dụng dùng phiên Supabase hiện tại. Nếu Supabase yêu cầu xác minh lại, giữ phiên này và dùng quy trình khôi phục trên trình duyệt khác.
- **Chuẩn bị mã dự phòng** — Vào **Cài đặt → Mã khôi phục → Tạo mã khôi phục**. Lưu ngay vào trình quản lý mật khẩu. Mỗi người có một mã riêng, hiện một lần và dùng một lần trong 90 ngày. Tạo mã mới, hủy mã hoặc đổi mật khẩu sẽ vô hiệu hóa mã cũ.
- **Đã đăng xuất** — Chọn **Quên mật khẩu?**. Nhập Gmail của tài khoản, mã khôi phục và mật khẩu mới hai lần. Đăng nhập lại sau khi đặt thành công. Mã mời và mã ghép đôi chat có mục đích riêng. Nếu máy mới yêu cầu mở khóa chat, dùng lại mã ghép đôi đã lưu.
- **Mất cả mã và phiên đăng nhập** — Chủ dự án đã đăng nhập Supabase có thể cấp mã tạm thời trong SQL Editor bằng `select duo_private.issue_reset('a');` cho Anh hoặc `select duo_private.issue_reset('b');` cho Em. Chỉ cấp khi đã xác minh đúng người yêu cầu. Mã mới thay mã cũ và hết hạn sau 15 phút. Giữ kín kết quả. Không đưa mã vào đường dẫn, ảnh chụp hoặc mã nguồn.

Ứng dụng lưu bản băm SHA-256 của mã ngẫu nhiên trong bảng riêng. Khi khôi phục, máy chủ kiểm tra đúng tài khoản và dùng hết mã trong một thao tác trước khi gọi Supabase Auth. Nếu bước đổi mật khẩu thất bại sau đó, cần cấp mã mới. Việc đổi mật khẩu giữ nguyên tài khoản, lịch, chuỗi ngày và dữ liệu chat.

## Cấu hình cho một dự án Supabase riêng

Các bước dưới đây chỉ dành cho quản trị viên cài đặt một bản mới. Dùng dự án dành riêng cho hai lịch vì trigger sẽ từ chối tạo mọi tài khoản khác.

1. Chạy [backend/supabase.sql](backend/supabase.sql) trong **SQL Editor**. Bật **Email** và giữ xác nhận email. Tắt đăng nhập ẩn danh. Bật **Authentication → Hooks → Before User Created** với hàm `public.invited_only`. Đặt Site URL và Redirect URLs theo địa chỉ chính xác của trang Pages.
2. Triển khai [calendar-activate](backend/functions/calendar-activate/index.ts) dưới tên `calendar-activate`. Hàm xác thực lời mời trước khi có phiên nên dùng `verify_jwt = false` riêng cho hàm này. Đổi hằng `origin` nếu tên miền Pages thay đổi. Khóa máy chủ chỉ lấy từ môi trường Supabase. Hàm dùng Auth Admin để tạo đúng tài khoản đã dành sẵn sau khi xác thực mã mời.
3. Tạo hai mã ngẫu nhiên độc lập, mỗi mã 24 ký tự từ bảng chữ `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` bằng bộ sinh số ngẫu nhiên an toàn. Tính SHA-256 của từng mã viết hoa, bỏ khoảng trắng và gạch nối, dùng UTF-8. Lưu riêng từng bản mã gốc cho đúng người. Trong `duo_private.members`, thêm hai bản ghi có `slot` là `a` (Anh) và `b` (Em), `email` viết thường, `code_hash` là chuỗi hex thường 64 ký tự và `expires_at` là hạn dùng mã. Để hệ thống tự sinh `account_id`. Để trống `activated_at`. Chỉ nhập các giá trị thật trong dự án riêng.
4. Điền Project URL và Publishable key công khai vào `url` và `publishableKey` trong [docs/supabase.json](docs/supabase.json). Kiểm tra bảng `public.duo_books` có trong publication `supabase_realtime`. Không đưa khóa quản trị hoặc thông tin mời lên GitHub.
5. Chạy [backend/recovery.sql](backend/recovery.sql) một lần sau khi tạo bảng thành viên. Triển khai [calendar-recover](backend/functions/calendar-recover/index.ts) với đúng `origin`. Riêng hàm này sử dụng `verify_jwt = false` để nhận yêu cầu trước đăng nhập và tự xác minh mã một lần. Chỉ hàm máy chủ có quyền đổi mã lấy ID tài khoản. Không bật quyền gọi các hàm quản trị cho trình duyệt.

Khi tạo tài khoản, cơ sở dữ liệu xóa giá trị băm của mã và ghi thời điểm kích hoạt trong cùng giao dịch. Mã hết hạn không làm hết hạn tài khoản đã kích hoạt. Cơ sở dữ liệu kiểm tra ID người dùng, địa chỉ và quyền trên từng lịch. Để thu hồi quyền, quản trị viên gỡ bản ghi thành viên và thu hồi phiên trong Authentication. Thiết bị có thể vẫn hiển thị nội dung cũ cho đến khi kết nối lại.

[Tài khoản do máy chủ tạo](https://supabase.com/docs/reference/javascript/auth-admin-createuser) · [Giới hạn đăng ký](https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook) · [Phân quyền](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Giá và điều kiện tạm dừng](https://supabase.com/pricing)

## Nhật ký hằng ngày

Mở **Nhật ký** trên thanh thao tác và dùng mã ghép đôi của chat nếu máy hỏi. Chọn **Bài của tôi** để viết hoặc chọn tên người kia để đọc. Cả hai đọc được bài ngay khi bài tự lưu. Chỉ tác giả được sửa hoặc xóa bài của mình và nhận coin. Mỗi tài khoản có một bài mỗi ngày theo giờ Việt Nam. Dấu chấm nhắc bạn chưa viết, dấu tích cho biết bài đã được lưu. Chọn ngày hoặc chuyển tuần để đọc lại bài cũ. Chỉ bài hôm nay có thể sửa hoặc xóa. Nhật ký và điểm danh nuôi Mochi là hai việc độc lập.

Với bài hôm nay, ứng dụng tự lưu sau khi bạn ngừng gõ khoảng một giây. Có thể bấm **Lưu ngay**. Hãy đợi **Đã lưu** trước khi đóng trình duyệt. Nếu mất mạng, giữ cửa sổ mở để thử lại. Khi hai thiết bị sửa cùng một bài, bạn được chọn bản muốn giữ. Bản nháp chưa gửi chỉ nằm trong bộ nhớ của trang.

| Ký tự tính thưởng | Coin trong ngày |
| --- | ---: |
| Chưa viết | 0 |
| 1–199 | 1 |
| 200–399 | 2 |
| 400–599 | 3 |
| 600–799 | 4 |
| Từ 800 | 5 |

Thiết bị của người viết chuẩn hóa chữ theo Unicode NFC rồi đếm mã ký tự, bỏ khoảng trắng, ngắt dòng và các dấu phân cách vô hình. Khi sửa, mức thưởng mới thay thế mức cũ. Xóa bài sẽ trừ phần thưởng của bài đó. Ví cộng tổng số coin nhật ký của tài khoản với số coin theo giờ.

### Viết bù bằng coin

Trong **Nhật ký → Bài của tôi**, chọn một ngày đã qua còn trống. Bấm **Viết bù** để soạn, sau đó bấm **Xem lại**. Kiểm tra ngày, số dư và mức phí rồi xác nhận **Trừ … coin và lưu**. Bản nháp viết bù không tự lưu. Mở bài, gõ thử hoặc quay lại trước khi xác nhận đều miễn phí.

Lần đầu tốn 5 coin, lần hai 10 coin, lần ba 15 coin. Mỗi lần tiếp theo tăng thêm 5 coin. Giá tính riêng từng tài khoản và tiếp tục qua các tháng. Máy chủ kiểm tra lại số dư, ngày trống và giá đã xác nhận rồi ghi phí cùng bài mã hóa trong một giao dịch. Nếu giá thay đổi, bạn cần xác nhận lại. Gửi lại bài cho cùng một ngày không bị trừ phí lần hai.

Bài viết bù được đánh dấu trong tuần, cả hai cùng đọc được và không thể sửa hoặc xóa sau khi lưu. Bài không nhận thêm coin và không khôi phục chuỗi điểm danh. Ví hiển thị riêng tổng coin đã dùng và phí lần tiếp theo. Nếu sửa lịch hoặc bài hôm nay làm giảm số coin đã kiếm xuống dưới số đã dùng, số dư khả dụng là 0 cho đến khi tích lũy đủ phần chênh lệch.

### Mã hóa và chia sẻ nhật ký

Trình duyệt dùng cùng khóa AES-GCM 256 bit của chat. Mỗi lần lưu tạo IV ngẫu nhiên 96 bit mới. Dữ liệu xác thực bổ sung gồm tên ứng dụng, loại nội dung nhật ký, phiên bản, dấu vân tay của phòng, vị trí người viết, ngày và số phiên bản bài. Trình duyệt kiểm tra khi mở và báo lỗi nếu không thể xác thực bản mã. Ứng dụng không gửi bài dạng chữ thường hay mã ghép đôi cho máy chủ.

Máy chủ biết tác giả, ngày, số lần sửa, độ dài bản mã và mức coin. Máy chủ giới hạn mức thưởng và kiểm tra quyền ghi. Vì thiết bị tính độ dài, máy chủ không thể tự kiểm đếm đầy đủ nội dung. Nhật ký dùng chung khóa với chat. Khi khóa lại trong chat, cả hai tính năng cùng khóa trên thiết bị. Hãy giữ mã ghép đôi ở nơi an toàn. Nếu mất mã và không còn thiết bị mở khóa, máy chủ không thể khôi phục bài.

## Chi tiêu hằng ngày

1. Mở **Chi tiêu** bằng mã ghép đôi của chat nếu được hỏi. Chọn **Sổ của tôi → Nhập số dư**. Dùng số tiền hiện có bằng đồng Việt Nam, có thể bắt đầu từ 0 ₫.
2. Chọn **+ Khoản chi** hoặc **+ Khoản thu**. Nhập tiền, danh mục chi và ghi chú tùy ý. Khoản chi trừ tiền, khoản thu cộng tiền. Nếu số dư bạn vừa nhập đã bao gồm giao dịch này, chọn **Đã tính trong số dư hiện tại** để chỉ ghi vào lịch sử và tổng ngày.
3. Bấm ngày để chọn ngày cũ hoặc dùng mũi tên để đổi ngày. Số dư trên cùng luôn là số hiện tại. Các tổng thu và chi phía dưới thuộc ngày đang xem. Bấm một giao dịch để sửa hoặc xóa.
4. **Cập nhật số dư** ghi nhận mốc mới. Các giao dịch trước mốc này chỉ thay đổi lịch sử và tổng ngày khi sửa hoặc xóa. Ghi nhận số dư không tính vào tổng thu hay tổng chi.

### Chia sẻ sổ chi tiêu

Mỗi sổ mặc định tắt chia sẻ. Sau khi có số dư, vào **Sổ của tôi**, bật **Cho Em xem sổ** hoặc **Cho Anh xem sổ** rồi chọn **Cho phép xem**. Người kia chọn tab mang tên bạn để xem số dư hiện tại, mọi giao dịch cũ và mới, tổng theo ngày và ghi chú. Chỉ chủ sổ được thay đổi số dư, thêm, sửa, xóa hoặc cấp quyền. Chia sẻ một chiều không tự bật chiều ngược lại.

Muốn thu hồi quyền, tắt cùng công tắc rồi chọn **Dừng chia sẻ**. Máy chủ chặn các lượt đọc mới sau khi lưu. Nếu sổ đang mở, ứng dụng kiểm tra lại sau khoảng 6 giây khi có mạng và khi trở về ứng dụng. Những gì người kia đã xem, chụp hoặc lưu trước đó không thể thu hồi.

### Mã hóa và sổ cũ

- Trình duyệt tính số dư, mã hóa số dư và từng ngày giao dịch riêng bằng Web Crypto với khóa AES-GCM 256 bit của chat. Mỗi gói có IV ngẫu nhiên 96 bit và thẻ xác thực 128 bit. Dữ liệu xác thực bổ sung gồm định danh sổ chi tiêu, phiên bản, dấu nhận dạng phòng, chủ sổ, phần số dư hoặc ngày và số lần cập nhật.
- Máy chủ kiểm tra danh tính, chủ sổ, quyền xem và phiên bản khi lưu. Máy chủ thấy chủ sổ, ngày, trạng thái chia sẻ, kích thước gói và phiên bản. Số tiền, ghi chú, giờ giao dịch, danh mục và loại giao dịch nằm trong bản mã. Hai người dùng cùng khóa ghép đôi. Quyền riêng tư khi tắt chia sẻ dựa vào việc máy chủ không cấp bản mã cho người kia. Người đã có cả khóa và bản mã có thể đọc bản đã lưu.
- Với sổ cũ, chủ sổ cần lưu mã ghép đôi rồi chọn **Mã hóa sổ của tôi** một lần. Trước khi chuyển đổi, dữ liệu cũ đang lưu theo cơ chế cũ chỉ cấp cho chủ sổ. Thiết bị mã hóa và giải mã kiểm tra lại toàn bộ lịch sử trước khi gửi. Máy chủ kiểm tra phiên bản và đủ ngày, sau đó thay dữ liệu cũ bằng bản mã trong cùng một giao dịch. Việc này không xóa các bản sao lưu cũ của máy chủ. Chia sẻ vẫn tắt sau khi chuyển đổi.
- Mất cả mã và mọi thiết bị đã mở khóa có thể khiến bạn không đọc được sổ. Chỉ nhớ khóa trên thiết bị riêng. Không nhập số thẻ, mật khẩu hay mã xác thực vào ghi chú.

## Trạng thái Deep Focus

Lịch chung hiển thị tên người đang tập trung hoặc **Cả hai**. Chat hiển thị khi người kia đang tập trung. Trạng thái tắt khi tạm dừng, dừng, hết giờ hay bước vào quãng nghỉ. Đóng trang không dừng đồng hồ. Máy chủ chỉ phát thay đổi của vị trí thành viên và hạn kết thúc phiên cho hai tài khoản. Ứng dụng tự ẩn trạng thái khi tới hạn, đồng bộ khi mở lại trang hoặc có mạng và kiểm tra dự phòng mỗi 25 giây khi đang xem.

### Cài đặt dữ liệu

Khi cài mới, chạy [backend/daily.sql](backend/daily.sql) sau [backend/focus.sql](backend/focus.sql). Sau khi đã có phòng chat trong cơ sở dữ liệu, chạy [backend/shared-journal-cash.sql](backend/shared-journal-cash.sql) một lần trong một giao dịch duy nhất trước khi phát hành giao diện. Bản nâng cấp vô hiệu hóa API nhật ký cũ và dừng nếu có bài riêng dạng văn bản chưa được chuyển đổi. Không xóa bài cũ để bỏ qua bước kiểm tra này.

Sau bước trên, chạy [backend/journal-makeup.sql](backend/journal-makeup.sql) một lần. Các bài đã có được giữ nguyên với phí 0 coin. Kiểm tra phần viết bù bằng `node tests/makeup-db.mjs` với PGlite.

Chạy [backend/encrypted-cash.sql](backend/encrypted-cash.sql) một lần sau [backend/shared-journal-cash.sql](backend/shared-journal-cash.sql) cùng đợt cập nhật giao diện. Tệp này khóa API thu chi cũ và tạo kho lưu bản mã. Từng chủ sổ tự xác nhận chuyển đổi trên thiết bị.

Chạy `npm test` để kiểm tra ứng dụng. Khi đã cài `@electric-sql/pglite`, dùng `node tests/shared-cash-db.mjs` để thử quyền truy cập, phiên bản bài, số dư, khoản thu chi và các tình huống gửi lại bằng dữ liệu giả lập trong bộ nhớ.

## Ví coin

Bấm **biểu tượng đồng xu** trên lịch để xem số dư của tài khoản đang đăng nhập. Số này luôn hiển thị kể cả khi đang dùng Focus. Dòng **Đi làm** cho biết số coin từ công việc. Các dòng **Học tập** và **Deep Focus** cho biết số coin từ những khoảng thời gian còn lại. Khi trùng giờ, mỗi phút chỉ được tính một lần theo thứ tự Đi làm, Học tập, Deep Focus.

Mỗi nguồn hiển thị số coin từ các giờ trọn vẹn. Nếu cộng các phút lẻ từ nhiều nguồn được thêm coin, ví sẽ hiện dòng **Gộp phút lẻ**. Ví dụ, làm việc 1 giờ 40 phút và học 30 phút được tổng cộng 2 coin, còn dư 10 phút.

## Deep Focus và coin

Mở **Focus** ở thanh dưới trên điện thoại hoặc **Deep Focus** ở thanh trên máy tính. Trong **Phiên đơn**, chọn 25, 50, 60, 90 phút hoặc chạm bút chì để đặt từ 1 đến 180 phút. Mỗi người có một ví và một đồng hồ riêng. Bạn có thể đóng ứng dụng sau khi bắt đầu. Khi mở lại, đồng hồ đồng bộ với máy chủ. **Tạm dừng** ngừng tính thời gian Focus. **Kết thúc và lưu** giữ lại phần đã tập trung.

**Pomodoro 25/5** tự chuyển từ 25 phút tập trung sang 5 phút nghỉ. Mochi gõ máy khi bạn làm việc và chợp mắt khi nghỉ. Bấm **Vòng tiếp theo** để bắt đầu thêm 25 phút hoặc **Xong** để trở lại màn hình chọn giờ. Hết giờ nghỉ, đồng hồ sẽ chờ bạn. Phút nghỉ không được cộng vào Deep Focus. Các lịch Đi làm và Học tập vẫn tính theo lịch đã đặt.

Chạm **Lo-fi** để bật nhạc và kéo thanh âm lượng. Nhạc tạm dừng cùng đồng hồ và khi nghỉ. **Chuông** mặc định bật, báo bằng hai nốt đi lên khi hết giờ tập trung và hai nốt đi xuống khi hết giờ nghỉ. Bạn có thể tắt riêng từng loại âm thanh. Lựa chọn lưu theo tài khoản trên thiết bị này. Ứng dụng tự tạo nhạc và chuông, không cần dịch vụ nghe nhạc bên ngoài.

Bạn có thể thu gọn bảng Focus. Để nghe chuông đúng giờ, giữ trang mở và thiết bị phát được âm thanh. Khi khóa màn hình, đóng ứng dụng hoặc trình duyệt tạm ngưng phát âm thanh, bạn có thể bỏ lỡ chuông. Khi tải lại trang giữa phiên, chạm **Focus** để bật lại âm thanh.

- Cứ đủ **60 phút hữu ích** được **1 coin**. Phút lẻ cộng dồn qua các phiên và sang ngày tiếp theo.
- Lịch chỉ tính phần thời gian đã qua của **Đi làm** và **Học tập**. Loại hoạt động do bạn chọn ở nút biểu tượng, kể cả khi bạn đổi tên. Lịch chung loại này tính cho cả hai. Ăn uống, giải trí, ngủ và các loại lịch khác không có thưởng.
- Deep Focus cũng tính vào thời gian hữu ích. Các khoảng trùng nhau chỉ tính một lần. Ví dụ, làm việc từ 08:00 đến 09:00 và bật Focus từ 08:30 đến 09:30 được 1 coin và dư 30 phút.
- Ví bắt đầu từ đầu ngày bật tính năng theo giờ Việt Nam. Sửa lịch hôm nay có thể tăng hoặc giảm số dư. Ví giữ thời gian hôm nay và hôm qua để xử lý ca qua nửa đêm. Các ngày trước đó được chốt khi đồng bộ. Phần đã chốt trước khi cập nhật được giữ nguyên.

Khi cài máy chủ mới, chạy [backend/focus.sql](backend/focus.sql) sau [backend/supabase.sql](backend/supabase.sql). Nếu đã có ví coin phiên bản trước, chạy lại riêng [backend/focus.sql](backend/focus.sql) để bổ sung Pomodoro và chi tiết nguồn coin. Số dư đã chốt từ trước khi phân loại được giữ nguyên. Chạy `npm test` để kiểm tra bộ đếm. Để thử quy tắc thưởng và phân quyền trên cơ sở dữ liệu tạm, cài `@electric-sql/pglite` cục bộ rồi chạy `node tests/focus-db.mjs`.

### Trạng thái và hủy từng buổi

- Chạm vào một hoạt động rồi chọn **Hủy buổi này → Xác nhận hủy**. Với lịch lặp, chỉ lần đang xem bị hủy. Lịch **Cả hai** sẽ hủy cho cả hai người. Với lịch riêng, chỉ chủ lịch có quyền hủy.
- Buổi đã hủy có dấu × và tên gạch ngang. Buổi đó được tính là giờ rảnh và ngừng nhắc. Có thể chọn **Hoàn tác** ngay sau khi hủy hoặc mở lại buổi đó và chọn **Khôi phục**. Bạn có thể hủy hoặc khôi phục đến hết ngày buổi đó kết thúc theo giờ Việt Nam.
- Khi hết giờ, hoạt động chưa hủy tự hiện dấu ✓. Với lịch qua đêm, cả hai phần cùng hoàn thành khi buổi đó thực sự kết thúc.
- Hủy một buổi sẽ loại bỏ toàn bộ thời gian của buổi đó khỏi phần thưởng. Ví dụ, hủy ca 13h–17h lúc 15h sẽ thu hồi 2 coin nếu không có hoạt động hữu ích nào khác trùng giờ. Thời gian Deep Focus và các buổi hợp lệ khác vẫn được tính. Phút lẻ của buổi hủy cũng bị loại. Khôi phục sẽ tính lại theo thời gian đã qua.

Nếu nâng cấp từ bản đã có nhắc lịch, chạy lại [backend/focus.sql](backend/focus.sql) và chỉ chạy phần `create or replace function duo_private.due_activities` trong [backend/event-reminders.sql](backend/event-reminders.sql). Các bảng và lịch chạy hiện có được giữ nguyên.

## Sử dụng

- **Lịch chung** gộp các hoạt động của hai người vào một lịch. Chỉ những buổi trùng giờ mới xếp cạnh nhau. Chạm **Lịch chung** để xem các hoạt động đang diễn ra và sắp tới trong hôm nay.
- Khi tạo lịch, **Người tham gia** mặc định là **Cả hai**. Chọn **Chỉ mình** để ghi lịch cho riêng bạn. Người kia vẫn xem được hoạt động. Với lịch Đi làm hoặc Học tập, chỉ người tham gia nhận coin.
- Chọn **Ngày**, **Tuần** hoặc **Tháng** để thay đổi cách xem. Song song giữ ngày đang chọn khi đổi chế độ và ghi nhớ chế độ xem trên thiết bị. Nếu chưa chọn lần nào, điện thoại mở theo ngày và máy tính mở theo tuần.
- Hai mũi tên chuyển một ngày, một tuần hoặc một tháng theo chế độ đang xem. Ở chế độ Ngày, bấm sang phải từ Chủ nhật sẽ đến thứ Hai. Khi xem Tuần, lịch giữ nguyên thứ đã chọn. Nếu tháng kế tiếp ngắn hơn, ngày 31 sẽ tạm chuyển về ngày cuối tháng. Bấm nút giữa hai mũi tên để về hôm nay.
- **Tuần** trên điện thoại hiển thị bảy cột với các khối màu từ 0 đến 24 giờ. Ở chế độ **Tháng**, chấm màu trên điện thoại cho biết hôm đó có lịch của ai. Trên máy tính, ô ngày hiển thị giờ và tên hoạt động. Chọn ngày để xem đủ danh sách, bấm một hoạt động để mở hoặc chọn **Xem ngày** để chuyển sang lịch theo giờ. Trên điện thoại có thể vuốt ngang trên lưới để đổi tuần hoặc tháng.
- **Thêm lịch** hoặc chọn khung trống. Chạm nút biểu tượng ngay cạnh **Tên hoạt động** để mở danh sách, chẳng hạn chọn hình giường cho **Ngủ**. Có thể đặt tên riêng cho buổi đó. Chọn giờ bắt đầu và kết thúc. Chọn 00:00 ở giờ kết thúc nếu muốn đến hết ngày.
- **Qua nửa đêm** · Nhập 23:00 đến 07:00 một lần. Khi giờ kết thúc sớm hơn giờ bắt đầu, Song song tự tính sang ngày hôm sau. Hai phần trên lịch thuộc cùng một buổi. Mở phần nào cũng sửa hoặc xóa được cả buổi. Ký hiệu **+1** chỉ ngày hôm sau.
- **Lặp ca đêm** · Bật **Lặp hằng tuần**, chọn các tối bắt đầu hoặc nhấn **Mỗi ngày**. Ví dụ, chọn T2 – T6 thì buổi tối thứ Sáu vẫn kéo dài đến sáng thứ Bảy. Giới hạn ngày áp dụng cho ngày bắt đầu của buổi cuối. Khi chọn **Chỉ lần này**, cả phần tối và phần sáng của lần đó cùng thay đổi.
- **Lặp hằng tuần** cho phép chọn T2 đến T6, T2/T4/T6, cuối tuần hay tổ hợp bất kỳ. Ngày bắt đầu là mốc sớm nhất. Chỉ các thứ đã chọn mới có buổi.
- Khi sửa hay xóa một lịch lặp, chọn **Chỉ lần này**, **Từ lần này trở đi** hoặc **Cả chuỗi**. Buổi sửa riêng được tách khỏi chuỗi. Lịch đã qua vẫn giữ nguyên khi đổi từ lần này trở đi.
- Bấm hoặc kéo khối giờ trên máy tính. Trên điện thoại, chạm để sửa, nhấn giữ rồi kéo để di chuyển, vuốt ngang để đổi ngày. Kéo mép dưới để thay giờ kết thúc. Xem lại rồi bấm lưu. Nút hoàn tác xuất hiện ngay sau khi lưu.
- **Tìm giờ rảnh** đối chiếu cả hai lịch và lịch chung theo ngày, tuần hoặc tháng đang xem. Có thể đổi phạm vi tìm ngay trong hộp thoại. Chọn một khoảng còn trống để điền trước một cuộc hẹn. Tình trạng rảnh chỉ dựa trên dữ liệu đã nhập.
- Mở **Cài đặt** để thay tên, biểu tượng, màu lịch và sao chép tuần trước. Chọn biểu tượng mặt trăng để đổi giao diện. Trên iPhone có thể mở đường dẫn Pages bằng Safari, bấm Chia sẻ rồi chọn Thêm vào Màn hình chính.
- Lịch thật cần mạng. Nếu không lưu được, giữ bảng chỉnh sửa mở và thử lại sau khi kết nối. Đăng xuất khi dùng máy chung. Mẫu hoạt động là tùy chọn được lưu riêng trên thiết bị.

## Điểm danh và nuôi Mochi

Chạm vào mèo trên thanh công cụ rồi bấm **Điểm danh hôm nay**. Mỗi người chỉ ghi được lượt của chính mình trong ngày hiện tại. Cả hai phải điểm danh trước 0h giờ Việt Nam để tăng chuỗi. Trong lúc chờ lượt thứ hai, ứng dụng giữ chuỗi đến hết ngày. Nếu bỏ lỡ, chuỗi về 0 và Mochi nhỏ lại. Kỷ lục vẫn còn. Các trái tim đánh dấu ngày đủ hai lượt, ký hiệu ½ là ngày có một lượt.

Cứ đủ 10 ngày liên tiếp, Mochi tròn thêm một chút. Chạm vào mèo để vuốt ve. **Xem lúc lớn** cho xem các mốc, không sửa dữ liệu. Ngày điểm danh và thành viên được kiểm soát bởi cơ sở dữ liệu, độc lập với ngày đang xem trong lịch.

## Tin nhắn giữa hai người

Xem [README về mã hóa chat](chat/README.md) để biết máy chủ lưu gì, cách mở khóa trên máy mới và những giới hạn của khóa chung.

1. Một người bấm biểu tượng tin nhắn và **Tạo mã ghép đôi**. Sao chép mã vào trình quản lý mật khẩu, xác nhận đã lưu rồi bấm **Bắt đầu trò chuyện**.
2. Gửi riêng mã qua một kênh tin cậy cho người kia. Người kia đăng nhập vào lịch, mở tin nhắn và dán mã. Mã này khác mã mời dùng một lần để kích hoạt tài khoản.
3. Cả hai giữ bản sao mã để chuyển máy. Chỉ bật ghi nhớ trên máy riêng. Bấm **Mã hóa đầu cuối → Khóa lại và quên khóa** trong cửa sổ chat để khóa lại và xóa khóa được lưu trên thiết bị. Khi đăng xuất cũng cần nhập lại mã. Nếu mất mã và không còn thiết bị mở được chat, máy chủ không thể khôi phục nội dung.
4. Nhấn Enter trên máy tính để gửi, Shift + Enter để xuống dòng. Mỗi tin tối đa 2.000 đơn vị UTF-16. Tin cũ được tải theo lô 40 tin. Dấu chấm xanh báo tin chưa đọc trên thiết bị hiện tại.

Tin được mã hóa và xác thực trong trình duyệt bằng [Web Crypto AES-GCM](https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams) với khóa ngẫu nhiên 256 bit, IV ngẫu nhiên 96 bit riêng cho từng tin và mã xác thực 128 bit. ID tin, người gửi, phiên bản và dấu vân tay của phòng nằm trong dữ liệu xác thực bổ sung. Máy chủ lưu dấu vân tay SHA-256 của khóa, bản mã, IV và thông tin như người gửi, số thứ tự, thời gian và độ dài. Khóa ghi nhớ là CryptoKey không cho xuất, lưu trong IndexedDB riêng cho tài khoản. Mã ghép đôi không được gửi qua API hoặc đưa vào URL.

Đây là một khóa chung cho hai người. Ai có khóa và bản mã có thể đọc lịch sử. Không có cơ chế thay khóa theo từng tin hay bảo mật chuyển tiếp. Phải tin cậy thiết bị, trình duyệt và mã JavaScript do trang cung cấp. Không lưu mã vào ghi chú lịch. Lịch và lượt điểm danh dùng quyền truy cập của cơ sở dữ liệu, không được mã hóa bằng khóa chat.

Khi cài một dự án mới, chạy [backend/together.sql](backend/together.sql) đúng một lần sau khi hoàn tất [backend/supabase.sql](backend/supabase.sql). Các bảng mới dùng lại `my_calendar_slot()` và chỉ cho phép thêm đúng cột. [Supabase Realtime](https://supabase.com/docs/guides/realtime/postgres-changes) báo khi có lượt mới. Giao diện cũng tải lại khi trở về tab, khi kết nối lại và định kỳ khi đang mở.

## Thông báo trên điện thoại

Mỗi người bật riêng trên từng thiết bị sau khi đăng nhập. Chỉ bật trên máy riêng. Khi đã cho phép thông báo, điện thoại có thể nhận tin ngay cả khi web đang đóng.

1. Trên iPhone từ iOS 16.4, mở liên kết bằng Safari. Chọn **Chia sẻ → Thêm vào Màn hình chính**, bật **Mở dưới dạng ứng dụng web** nếu có, rồi chọn **Thêm**. Mở Song song từ biểu tượng vừa tạo. Trên Android, có thể dùng Chrome.
2. Đăng nhập vào lịch, vào **Cài đặt → Thông báo**. Bật riêng **Tin nhắn mới**, **Nhắc hoạt động** và **Nhắc điểm danh** tùy nhu cầu. Nếu bật nhắc điểm danh, chọn giờ theo giờ Việt Nam, mặc định 21 giờ.
3. Bấm **Bật trên máy này**, chọn **Cho phép**, rồi bấm **Gửi thông báo thử**. Kiểm tra Trung tâm thông báo. Khi đổi giờ hoặc loại thông báo, bấm **Lưu thay đổi**. Để ngừng nhận, gạt tắt cả ba và xác nhận tắt hoặc đăng xuất.

Khi tạo hoặc sửa lịch, bật **Nhắc trước hoạt động** dưới phần thời gian, chọn **5, 10, 15, 30 phút** hoặc **1 giờ** rồi lưu lịch. Mặc định mỗi hoạt động chưa bật nhắc. Khi bật lần đầu, mốc gợi ý là 10 phút. Nếu máy chưa đăng ký, bạn có thể bấm **Bật trên máy này** ngay tại đây. Để hủy nhắc một buổi, sửa buổi đó, tắt công tắc và lưu thay đổi.

Lịch **Chỉ mình** nhắc chủ lịch. Lịch **Cả hai** nhắc cả hai người trên những thiết bị đã bật **Nhắc hoạt động**. Lịch lặp nhắc theo từng buổi. Hoạt động qua đêm chỉ nhắc trước giờ bắt đầu. Ví dụ, lịch 00:05 đặt nhắc trước 10 phút sẽ nhắc lúc 23:55 hôm trước theo giờ Việt Nam. Màn hình khóa chỉ hiện giờ bắt đầu, ẩn tên và ghi chú. Chạm thông báo để mở lịch đúng ngày và khung giờ.

Thông báo trò chuyện chỉ hiện “Bạn có tin nhắn mới.” Chạm để mở chat. Nội dung và khóa chat không được đưa vào thông báo. Chạm lời nhắc để mở Mochi và tự điểm danh. Mỗi thiết bị đã bật sẽ được nhắc theo giờ đã chọn nếu chủ tài khoản còn thiếu lượt trong ngày. Nếu cả hai chưa điểm danh, mỗi người nhận theo cài đặt của mình. Mốc đổi ngày là nửa đêm ở Việt Nam. Thông báo có thể bị trễ hoặc không hiển thị khi mất mạng, máy bật chế độ Tập trung, phiên đăng nhập hết hạn hoặc dịch vụ tạm ngừng.

### Khi cài máy chủ mới

Sau khi cài phần chat, triển khai [duo-push](backend/functions/duo-push/index.ts) trên Supabase Edge Functions với `subject` là địa chỉ web của dự án. Đặt `verify_jwt = false` riêng cho hàm này vì nó nhận vé dùng một lần do cơ sở dữ liệu cấp và xác minh khi nhận việc. Không nhận địa chỉ thiết bị hoặc nội dung từ người gọi. Thay `__PROJECT_REF__` trong [backend/notifications.sql](backend/notifications.sql) bằng mã dự án, chạy một lần. Hàm khởi tạo khóa VAPID, lưu phần bí mật trong Vault. Không chép khóa riêng hay quyền máy chủ vào mã giao diện.

Tiếp theo, chạy [backend/event-reminders.sql](backend/event-reminders.sql) một lần để thêm nhắc hoạt động vào lịch kiểm tra mỗi phút. Với dự án đã có thông báo, cập nhật hàm `duo-push` rồi chạy riêng tệp này. Các máy đã đăng ký cần bật thêm **Nhắc hoạt động**.

Cơ sở dữ liệu lưu thông tin đăng ký nhận thông báo, tùy chọn và phiên đăng nhập gắn với máy. Chỉ công việc đang chờ mới gọi hàm gửi. Máy chủ kiểm tra lịch nhắc mỗi phút và kiểm tra lại trạng thái hoạt động hoặc lượt điểm danh trước khi gửi. Một lần gửi được dịch vụ Web Push chấp nhận chưa đảm bảo máy đã hiển thị. Khi kiểm tra, thử đóng web ở máy nhận rồi gửi một tin từ máy kia. Để thử nhắc, chọn giờ sắp tới trước khi điểm danh.

Chạy `npm test` để kiểm tra nội dung và điều hướng của thông báo, `node tests/permissions.mjs` để thử phân quyền và lịch nhắc với PGlite, và `deno run --allow-env --allow-read tests/push-edge.mjs` để thử tạo yêu cầu gửi với đường truyền mô phỏng.

## Kiểm tra khi triển khai

Mở trang bằng hai tài khoản trên hai thiết bị, thử Wi-Fi và 4G/5G. Thêm một lịch của người thứ nhất rồi kiểm tra người thứ hai xem được nhưng không sửa được. Thêm một lịch chung và kiểm tra cả hai sửa được. Dùng cửa sổ riêng tư kiểm tra người chưa đăng nhập chỉ thấy màn hình đăng nhập và tài khoản thứ ba không đọc được lịch. Kiểm tra cả việc tải lại sau khi xóa riêng một buổi lặp. GitHub Pages cung cấp giao diện công khai. Quyền xem lịch do dịch vụ dữ liệu kiểm tra. Không dùng tên đường dẫn bí mật làm cơ chế bảo mật.

Có ba bản ghi lịch cho hai người và lịch chung. Mỗi lần lưu kiểm tra phiên bản của bản ghi để tránh ghi đè thay đổi mới. Mỗi lịch hỗ trợ tối đa 2.000 mục hoặc 820.000 byte JSON trước khi tính các lần lặp. Bản thử không phải bản sao lưu dữ liệu thật.

## Phát triển và cập nhật

Dùng Node.js 24. Trong thư mục chứa package.json, chạy lần lượt các lệnh dưới đây.

```sh
npm ci
npm run dev
```

Mở địa chỉ Vite in ra. Nếu chưa đặt thông số, ứng dụng mở lịch mẫu. Bản thử cho phép sửa cả hai lịch và lưu trong trình duyệt hiện tại. Mở Cài đặt để xóa hoặc khôi phục mẫu. Lịch thử và mẫu hoạt động lưu trên máy không tự chuyển thành dữ liệu dùng chung.

Để cập nhật phiên bản trên GitHub Pages, chạy các lệnh dưới đây, kiểm tra thay đổi rồi đưa cả mã nguồn và thư mục `docs/` lên nhánh `main`.

```sh
npm test
npm run pages
```

Lệnh `npm run pages` tạo bản Supabase và giữ nguyên cấu hình công khai hợp lệ trong `docs/supabase.json`. Lệnh `npm run build` tạo bản riêng trong `dist/`, mặc định dùng dữ liệu thử. Không dùng bản thử làm lịch chung. Xem [giấy phép các thư viện](docs/third-party.txt).

Nếu cần kiểm tra phân quyền mẫu bằng PostgreSQL trong bộ nhớ, cài tạm `npm install --no-save --package-lock=false @electric-sql/pglite` rồi chạy `node tests/permissions.mjs`. Đây là kiểm thử với danh tính mô phỏng. Để thử kết nối trên máy, chép .env.example thành .env.local và đặt thông số công khai của phương án đã chọn. 

<details>
<summary>Tuỳ chọn dành cho người phát triển</summary>

Bản đang dùng được phục vụ trực tiếp từ thư mục `docs/`. Nếu muốn chuyển sang quy trình tự động, có thể đưa `backend/pages.yml.example` vào `.github/workflows/pages.yml` rồi chọn **GitHub Actions** trong phần Pages. Khi đó, khai báo các biến công khai tại **Settings → Secrets and variables → Actions → Variables**. Với Supabase, dùng `VITE_PROVIDER=supabase`, `VITE_SUPABASE_URL` và `VITE_SUPABASE_PUBLISHABLE_KEY`. Quy trình tự động dùng các biến này, bỏ qua `docs/supabase.json`.

### Firebase Spark và Cloud Firestore

1. Trong [Firebase Console](https://console.firebase.google.com/), tạo project và đăng ký một Web App. Bật Google trong **Authentication → Sign-in method**. Thêm mellowhiez.github.io vào **Authentication → Settings → Authorized domains**. Thêm localhost nếu cần kiểm tra trên máy.
2. Tạo Cloud Firestore Standard, cơ sở dữ liệu (default), chế độ Production. Tại Rules dán toàn bộ **backend/firestore.rules** rồi chọn Publish. Không bật chế độ mở quyền truy cập.
3. Tại Data, tạo collection **access**, document ID **pair**, thêm đúng hai trường kiểu string **a** và **b**. Điền hai địa chỉ Gmail chính xác, viết thường và khác nhau. Chỉ hai người được đọc tài liệu này. Không đặt email trong mã GitHub. Lịch trống tự khởi tạo khi lưu lần đầu.
4. Lấy thông số Web App từ Project settings và tạo các biến công khai sau.

| Biến | Nội dung |
| --- | --- |
| VITE_PROVIDER | firebase |
| VITE_FIREBASE_PROJECT_ID | projectId |
| VITE_FIREBASE_APP_ID | appId |
| VITE_FIREBASE_API_KEY | apiKey của Web App |

Firebase có thể hoàn tất bước nhận diện Google cho tài khoản ngoài danh sách. Firestore Rules từ chối truy cập lịch ngay sau đó. Để thu hồi quyền, đổi địa chỉ trong access/pair và vô hiệu hóa tài khoản cũ trong Authentication. Firebase dùng cửa sổ đăng nhập, nên mở trang trong Safari hoặc Chrome và cho phép cửa sổ bật lên nếu cần.

[Đăng nhập Firebase](https://firebase.google.com/docs/auth/web/google-signin) · [Quy tắc dữ liệu](https://firebase.google.com/docs/firestore/security/rules-conditions) · [Hạn mức miễn phí](https://firebase.google.com/docs/firestore/quotas)

Để kiểm tra Firestore, cài tạm `npm install --no-save --package-lock=false firebase-tools @firebase/rules-unit-testing` và dùng Java tương thích với Firebase CLI. Chạy `npx firebase emulators:exec --only firestore --project demo-song-song "node tests/firestore.mjs"`. Kiểm thử này chỉ dùng máy chủ mô phỏng cục bộ.

</details>

# Song song mã hóa tin nhắn như thế nào?

[Quay lại hướng dẫn sử dụng](../README.md) · [Mở Song song](https://mellowhiez.github.io/Song-Song-duo/)

Khi bạn gửi “Tối nay mình đi ăn nhé?”, điện thoại của bạn mã hóa câu này trước khi gửi đến Supabase. Điện thoại người nhận tải bản mã, kiểm tra tính toàn vẹn rồi giải mã để hiển thị. Trong luồng hoạt động này, máy chủ không nhận nội dung gốc hay mã ghép đôi.

**Hãy giữ một bản sao mã ghép đôi trước khi đổi máy, đăng xuất hoặc xóa dữ liệu trang.** Mật khẩu lịch cho phép đăng nhập. Muốn đọc lại tin nhắn trên thiết bị mới, bạn còn cần mã ghép đôi.

## Thiết lập lần đầu

1. Một trong hai người mở **Tin nhắn → Tạo mã ghép đôi**. Ứng dụng tạo một mã bắt đầu bằng `ss1.` ngay trong trình duyệt.
2. Lưu mã trong trình quản lý mật khẩu, xác nhận đã lưu rồi chọn **Bắt đầu trò chuyện**. Chuyển mã cho người kia qua kênh riêng đáng tin cậy, chẳng hạn cho xem trực tiếp khi gặp nhau.
3. Người kia đăng nhập bằng tài khoản của mình, mở **Tin nhắn**, dán mã và chọn **Mở khóa**. Cả hai cùng giữ bản sao mã. Chỉ chọn **Nhớ khóa trên máy này** trên thiết bị riêng.

Mã mời kích hoạt tài khoản dùng một lần. Mã ghép đôi chứa khóa chung của cuộc trò chuyện. Đừng gửi mã vào ghi chú lịch, đưa vào đường dẫn, ảnh chụp màn hình công khai hay kho mã GitHub.

## Một tin nhắn đi từ máy này sang máy kia

| Bước | Song song làm gì |
| --- | --- |
| Ghép đôi | Trình duyệt tạo ngẫu nhiên 32 byte bằng `crypto.getRandomValues`. Mã ghép đôi gồm tiền tố `ss1.` và 43 ký tự Base64url biểu diễn các byte này. |
| Kiểm tra mã | Hai máy tính SHA-256 của 32 byte để có dấu vân tay của khóa. Máy tạo phòng lưu dấu vân tay vào bảng `duo_chat_room`. Máy kia tự tính và đối chiếu trước khi mở chat. |
| Mã hóa | Trình duyệt chuyển văn bản thành UTF-8, tạo một UUID và một giá trị khởi tạo (IV) ngẫu nhiên 96 bit mới cho từng tin. [Web Crypto](https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams) dùng AES-GCM với khóa 256 bit và thẻ xác thực 128 bit. |
| Gửi | Trình duyệt gửi bốn trường `id`, `sender`, `nonce` (IV) và `sealed` (bản mã kèm thẻ xác thực). Supabase cấp số thứ tự và thời gian. Khi gửi lại vì mất phản hồi, ứng dụng có thể dùng lại nguyên gói đã mã hóa để tránh tạo tin trùng. |
| Nhận | Thiết bị người nhận dùng khóa đã ghép đôi để xác minh và giải mã. Nếu sai khóa hoặc kiểm tra thất bại, ứng dụng không hiển thị dữ liệu đó như văn bản hợp lệ. |

AES-GCM còn xác thực chuỗi dữ liệu bổ sung `song-song:v1:<dấu vân tay>:<ID tin>:<người gửi>`. Nếu ID hoặc vai trò người gửi bị thay đổi trong một gói đã lưu, bước kiểm tra sẽ thất bại. Số thứ tự và thời gian do máy chủ cấp nằm ngoài chuỗi này. Base64url chỉ chuyển dữ liệu nhị phân thành chuỗi để lưu và truyền.

## Máy chủ và điện thoại biết những gì?

- **Supabase** lưu bản mã, dấu vân tay của phòng, vai trò người gửi, thời điểm, thứ tự, ID tin và IV. Từ kích thước bản mã có thể ước lượng độ dài tin. Các chính sách truy cập cơ sở dữ liệu giới hạn quyền đọc cho hai thành viên đã được xác nhận và chỉ cho mỗi người gửi dưới vai trò của mình.
- **Thông báo** chỉ mang tín hiệu có tin mới. Thiết bị tự hiển thị “Bạn có tin nhắn mới.” Người nhìn màn hình khóa vẫn có thể biết vừa có tin đến.
- **Trình duyệt** giữ khóa trong bộ nhớ khi chat đang mở khóa. Nếu bật ghi nhớ, ứng dụng lưu khóa dạng `CryptoKey` không cho xuất qua Web Crypto trong IndexedDB, theo dự án, đường dẫn và tài khoản. Ứng dụng không lưu chuỗi mã ghép đôi vào đó. Mã từng sao chép vẫn có thể còn trong bảng nhớ tạm của thiết bị.
- **Lịch, ghi chú và lượt điểm danh** được bảo vệ bằng đăng nhập và phân quyền. Chúng không được mã hóa bằng khóa chat.

## Khi đổi máy hoặc mất mã

| Tình huống | Cách xử lý |
| --- | --- |
| Cài Song song lên Màn hình chính hoặc đổi trình duyệt | Đăng nhập lại nếu được hỏi. Nếu cửa sổ chat yêu cầu mã, dùng đúng mã đã lưu khi tạo phòng. |
| Muốn xóa khóa ghi nhớ trên máy | Trong chat, chọn **Mã hóa đầu cuối → Khóa lại và quên khóa**. Khi đăng xuất, ứng dụng cũng yêu cầu xóa khóa đã lưu. Việc này giữ nguyên lịch sử đã mã hóa trên máy chủ. |
| Mất mã nhưng người kia còn bản sao | Xin lại mã qua kênh riêng. Không cần thay mật khẩu lịch. |
| Cả hai mất mã | Nếu còn một máy mở được chat, hãy bảo toàn máy đó và lưu riêng nội dung cần giữ trước khi đăng xuất. Ứng dụng không xuất lại mã từ khóa ghi nhớ. Nếu không còn máy mở được chat và không còn bản sao mã, không thể khôi phục nội dung từ Supabase. |

## Giới hạn cần biết

Hai người dùng chung một khóa cho cả lịch sử. Ứng dụng chưa tự đổi khóa theo từng tin và chưa có bảo mật chuyển tiếp. Ai có được mã ghép đôi cùng bản mã tương ứng có thể đọc cả tin cũ. Đổi mật khẩu đăng nhập không thay khóa chat.

Một thiết bị đang mở khóa, tiện ích trình duyệt độc hại hoặc mã web bị thay đổi có thể đọc tin khi hiển thị. Cần bảo vệ thiết bị và quyền cập nhật trang GitHub Pages. Cơ chế mã hóa tin nhắn không ngăn việc chụp màn hình hay sao chép sau khi giải mã.

## Đối chiếu với mã nguồn

- [Tạo mã, mã hóa, giải mã và lưu khóa](../src/chatCrypto.ts)
- [Ghép đôi và hiển thị tin](../src/Chat.tsx) · [Quản lý khóa trên thiết bị](../src/Together.tsx)
- [Các trường gửi qua API](../src/together.ts) · [Quyền dữ liệu](../backend/together.sql)
- [Gửi thông báo](../backend/functions/duo-push/index.ts) · [Hiển thị thông báo](../public/notify-sw.js)
- [Kiểm thử chat](../tests/chat.test.mjs) dùng khóa và tin nhắn mẫu tạo khi chạy. Sau khi cài các thư viện, chạy `npm test` với Node.js 24 để kiểm tra hai máy cùng mã, sai khóa, thay đổi ID hoặc người gửi và nội dung gói gửi đi.

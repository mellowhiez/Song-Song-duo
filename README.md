# Song-Song-duo

**Song song** là lịch tuần dành cho hai người, theo giờ Việt Nam. Cả hai xem được lịch của nhau. Mỗi người sửa lịch riêng của mình và cả hai cùng sửa lịch chung.

## Bật trang web

1. Mở [Settings → Pages](https://github.com/mellowhiez/Song-Song-duo/settings/pages) bằng tài khoản chủ repo.
2. Trong **Build and deployment**, đặt **Source** thành **Deploy from a branch**. Chọn nhánh **main**, thư mục **/docs**, rồi nhấn **Save**.
3. Đợi GitHub báo trang đã được xuất bản. Mở [Song song](https://mellowhiez.github.io/Song-Song-duo/). Nếu trang hiện **Đang chờ kết nối**, bạn đã hoàn thành bước GitHub Pages.

Mã nguồn và giao diện công khai. Lịch thật nằm trong cơ sở dữ liệu. Chỉ truy cập đường dẫn Pages từ tài khoản GitHub kiểm soát được tất cả trang cùng tên miền. Không ghi tên, địa chỉ email cá nhân, lịch thật, mật khẩu hoặc khóa bí mật vào repo.

## Kết nối Supabase và Google

Dùng một dự án Supabase riêng cho hai người. Chỉ thực hiện các mục chưa hoàn tất.

1. Trong [Supabase](https://supabase.com/dashboard), tạo một project. Tại **SQL Editor**, chạy toàn bộ tệp [backend/supabase.sql](backend/supabase.sql). Chạy tiếp đoạn dưới trong SQL Editor sau khi thay hai địa chỉ mẫu bằng hai Gmail thật khác nhau. Địa chỉ thứ nhất thuộc lịch Anh, địa chỉ thứ hai thuộc lịch Em. Đây là dữ liệu riêng, chỉ nhập trong bảng điều khiển Supabase.

```sql
insert into duo_private.members (slot,email) values
 ('a', lower('GMAIL_THU_NHAT@gmail.com')),
 ('b', lower('GMAIL_THU_HAI@gmail.com'));
```

2. Trong **Authentication → Providers**, tắt email, số điện thoại, đăng nhập ẩn danh và các nhà cung cấp khác. Bật **Google**. Trong Google Cloud, tạo OAuth client loại Web application với Authorized JavaScript origin là `https://mellowhiez.github.io` và Authorized redirect URI là callback hiển thị trong bảng Google của Supabase, thường có dạng https://PROJECT.supabase.co/auth/v1/callback. Chỉ yêu cầu thông tin tài khoản cơ bản. Nếu Google đang ở chế độ thử nghiệm, thêm hai Gmail vào Test users. Điền Client ID và Client secret vào bảng Google **trên Supabase**.
3. Trong **Authentication → URL Configuration**, đặt Site URL và thêm đúng địa chỉ `https://mellowhiez.github.io/Song-Song-duo/` vào Redirect URLs. Nếu thử trên máy cá nhân, thêm riêng URL Vite đang dùng. Tránh dùng ký tự đại diện.
4. Trong **Authentication → Hooks → Before User Created** chọn PostgreSQL function **public.invited_only** và bật hook. Cần cho phép tạo người dùng mới khi hai bạn đăng nhập lần đầu. Hook giới hạn danh sách này. Lớp phân quyền cơ sở dữ liệu vẫn kiểm tra danh tính Google cho từng lần truy cập.
5. Kiểm tra bảng **public.duo_books** có trong publication **supabase_realtime**. Tệp SQL tự thêm bảng khi publication có sẵn.
6. Lấy **Project URL** và **Publishable key** trong mục **Connect** hoặc **Settings → API Keys** của dự án. Mở [docs/supabase.json](docs/supabase.json) rồi điền hai giá trị công khai vào `url` và `publishableKey`. Lưu vào `main` để trang được cập nhật. Tệp chỉ chấp nhận URL dạng `https://PROJECT.supabase.co` và khóa công khai bắt đầu bằng `sb_publishable_`.

Không dùng khóa `sb_secret_`, `service_role`, mật khẩu cơ sở dữ liệu hoặc Google Client secret trong GitHub. Để thu hồi quyền, xóa địa chỉ trong `duo_private.members` và thu hồi phiên trong Authentication. Các dữ liệu đã xem trước đó có thể vẫn nằm trên màn hình đến lúc ứng dụng kết nối lại.

[Tài liệu Google OAuth](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [Giới hạn đăng ký](https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook) · [Phân quyền](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Giá và điều kiện tạm dừng](https://supabase.com/pricing)

## Sử dụng

- **Thêm lịch** hoặc chọn khung trống. Chọn người, tên hoạt động, giờ bắt đầu và kết thúc. Chọn 00:00 ở giờ kết thúc nếu muốn đến hết ngày. Chia ca qua đêm thành hai khối.
- **Lặp hằng tuần** cho phép chọn T2 đến T6, T2/T4/T6, cuối tuần hay tổ hợp bất kỳ. Ngày bắt đầu là mốc sớm nhất. Chỉ các thứ đã chọn mới có buổi.
- Khi sửa hay xóa một lịch lặp, chọn **Chỉ lần này**, **Từ lần này trở đi** hoặc **Cả chuỗi**. Buổi sửa riêng được tách khỏi chuỗi. Lịch đã qua vẫn giữ nguyên khi đổi từ lần này trở đi.
- Bấm hoặc kéo khối giờ trên máy tính. Trên điện thoại, chạm để sửa, nhấn giữ rồi kéo để di chuyển, vuốt ngang để đổi ngày. Kéo mép dưới để thay giờ kết thúc. Xem lại rồi bấm lưu. Nút hoàn tác xuất hiện ngay sau khi lưu.
- **Tìm giờ rảnh** đối chiếu cả hai lịch và lịch chung. Chọn một khoảng còn trống để điền trước một cuộc hẹn. Tình trạng rảnh chỉ dựa trên dữ liệu đã nhập.
- Mở **Cài đặt** để thay tên, biểu tượng, màu lịch và sao chép tuần trước. Chọn biểu tượng mặt trăng để đổi giao diện. Trên iPhone có thể mở đường dẫn Pages bằng Safari, bấm Chia sẻ rồi chọn Thêm vào Màn hình chính.
- Lịch thật cần mạng. Nếu không lưu được, giữ bảng chỉnh sửa mở và thử lại sau khi kết nối. Đăng xuất khi dùng máy chung. Mẫu hoạt động là tùy chọn được lưu riêng trên thiết bị.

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

# Kế hoạch kiểm thử Pet Care AI

## 1. Mục tiêu

Xác minh các chức năng người nuôi, Admin, AI, dữ liệu và tích hợp được liệt kê trong báo cáo `báo-cáo-DDDNT.docx`, cùng các tính năng được bổ sung sau báo cáo:

- Tài khoản, hồ sơ thú cưng, tiêm chủng, lịch nhắc và nhật ký sức khỏe.
- Nhận diện giống trên thiết bị/FastAPI, dinh dưỡng và trợ lý Gemini/Smart Fallback.
- Bài viết, sản phẩm, hồ sơ cá nhân, giao diện sáng/tối.
- Pet ID QR, báo tìm thú cưng và phản hồi Admin.
- Dashboard/quản trị và đồng bộ offline-first.
- Backend API, xác thực, phân quyền, RLS và xử lý lỗi mạng.

Tài liệu này là kế hoạch kiểm thử, không phải kết quả kiểm thử đã thực hiện. Ghi lại trạng thái và bằng chứng trong `TEST_CASES.md` sau mỗi lần chạy.

## 2. Phạm vi và cấp độ kiểm thử

| Cấp độ | Phạm vi | Cách thực hiện |
|---|---|---|
| Unit/repository | Kiểm tra logic, ánh xạ dữ liệu, quyền truy cập và xử lý lỗi | Jest; mock Supabase cho các trường hợp đơn vị |
| Chức năng hộp đen | Kiểm tra luồng người dùng qua giao diện | Chạy ứng dụng web hoặc thiết bị/emulator, thực hiện các bước trong `TEST_CASES.md` |
| Tích hợp | Kiểm tra SQLite, Supabase, RPC, RLS và migration | Môi trường Supabase staging với migration đã áp dụng |
| Mạng và phục hồi | Offline, lỗi kết nối, timeout, phiên hết hạn và thử lại | DevTools/network throttling hoặc tắt/bật mạng trên thiết bị thử nghiệm |

## 3. Kế hoạch theo nhóm

### Kiểm thử chức năng (Functional Testing)

- Kiểm tra đăng ký/đăng nhập/khôi phục mật khẩu; CRUD hồ sơ thú cưng, tiêm chủng và lịch nhắc.
- Kiểm tra nhận diện ảnh ở hai chế độ, gợi ý dinh dưỡng, hỏi đáp AI và cơ chế Smart Fallback.
- Kiểm tra nhật ký cân nặng/sức khỏe, Pet ID QR, luồng báo tìm thấy và biểu mẫu phản hồi.
- Kiểm tra người dùng đọc bài viết/sản phẩm; Admin quản lý dashboard, người dùng, thú cưng, tiêm chủng, bài viết, sản phẩm và phản hồi.
- Kiểm tra phân quyền cả ở giao diện lẫn dữ liệu phía máy chủ; không coi việc ẩn nút trên giao diện là đủ.

### Kiểm thử tính toán và biểu đồ (Data & Analytics Testing)

- Kiểm tra danh sách cân nặng theo thứ tự thời gian và giá trị cân nặng gần nhất.
- Kiểm tra trạng thái không có dữ liệu, một bản ghi và nhiều bản ghi.
- Với biểu đồ giới hạn 7 lần cân gần nhất, xác minh đúng 7 điểm được chọn và thứ tự hiển thị.
- Thêm dữ liệu mới rồi xác minh thẻ cân nặng, lịch sử và biểu đồ cùng cập nhật.
- Kiểm tra dữ liệu thuộc đúng thú cưng; không trộn lịch sử giữa các thú cưng hoặc tài khoản.
- Kiểm tra dashboard và thống kê Admin bằng bộ dữ liệu staging biết trước: tổng người dùng, thú cưng, tỷ lệ chó/mèo và cảnh báo vaccine.
- Đối chiếu đầu ra RER/MER, khẩu phần, lượng nước và số bữa với công thức/hồ sơ giống đã cấu hình; đây là kiểm tra tính toán, không phải thẩm định thú y.

### Kiểm thử mạng (Network Testing)

- Chạy luồng cần Supabase khi online, offline, timeout và sau khi khôi phục kết nối.
- Xác minh lỗi cấu hình Supabase hoặc migration chưa áp dụng được trình bày rõ ràng.
- Khi gửi thất bại, không hiển thị thành công giả; thử lại không tạo dữ liệu trùng.
- Kiểm tra người dùng chưa đăng nhập/hết phiên và người dùng không phải Admin không thể thực hiện thao tác cần quyền.
- Với cân nặng offline, xác minh dữ liệu cục bộ còn nguyên và đồng bộ theo cơ chế hiện có khi mạng trở lại.
- Kiểm tra hàng đợi Outbox theo FIFO, thử lại sau lỗi, xung đột LWW có bảo vệ, soft delete và cập nhật Realtime trên ít nhất hai tài khoản/thiết bị thử nghiệm.
- Kiểm tra nhận diện on-device không cần Internet; chế độ FastAPI chỉ chạy khi điện thoại truy cập được máy chủ trong mạng phù hợp; Gemini cần Internet/API key và có thể chuyển sang Smart Fallback.

## 4. Ma trận phạm vi

| Nhóm chức năng | Nội dung cần có test case |
|---|---|
| Tài khoản và hồ sơ | Đăng ký, đăng nhập, khôi phục phiên/mật khẩu, đăng xuất, hồ sơ người dùng và cách ly dữ liệu |
| Thú cưng và chăm sóc | CRUD hồ sơ, tiêm chủng, nhắc việc, lịch sử cân nặng và nhật ký sức khỏe |
| AI và dinh dưỡng | On-device, FastAPI, Top 3, 37 lớp giống, RER/MER, hồ sơ giống, Gemini và Smart Fallback |
| Nội dung | Duyệt bài viết/sản phẩm; Admin tạo, sửa và quản lý nội dung |
| Pet ID và phản hồi | Công khai đúng trường đã chọn, báo tìm thấy, gửi phản hồi, trạng thái và quyền Admin |
| Quản trị | KPI, danh sách người dùng/thú cưng/tiêm chủng, RBAC, chống tự hạ quyền, quản lý bài viết/sản phẩm/phản hồi |
| Dữ liệu và mạng | SQLite, Outbox FIFO, retry, LWW/conflict, soft delete, Realtime, RLS và các lỗi kết nối |
| Nền tảng/phi chức năng | Giao diện sáng/tối, quyền camera/ảnh, Android/web; hiệu năng cần đo trên thiết bị thật |

Test case được viết để bao phủ yêu cầu trong báo cáo, không khẳng định mọi chức năng đã được kiểm chứng hoặc sẵn sàng phát hành. Nếu màn hình/API chưa có, dịch vụ staging chưa sẵn sàng hoặc tính năng chỉ được mô tả trong tài liệu, ghi **Chặn/Cần xác nhận** và nêu nguyên nhân thay vì đánh dấu đạt. Nhận diện on-device trong báo cáo hiện giới hạn Android; không xem kiểm thử iOS là đạt nếu chưa có triển khai tương ứng.

## 5. Môi trường và dữ liệu thử nghiệm

- Dùng môi trường phát triển và Supabase staging; không dùng dữ liệu thật hoặc thông tin cá nhân thật.
- Áp dụng `supabase/migrations/20261210000010_pet_identity_and_feedback.sql` trên staging trước khi kiểm thử tích hợp Pet ID và phản hồi.
- Cấu hình `EXPO_PUBLIC_SUPABASE_URL` và `EXPO_PUBLIC_SUPABASE_ANON_KEY` bằng giá trị của staging.
- Chuẩn bị tài khoản chủ thú cưng A, chủ thú cưng B, Admin và người dùng thường; tạo ít nhất hai thú cưng.
- Chuẩn bị dữ liệu cân nặng rỗng, một bản ghi và hơn 7 bản ghi có thời điểm khác nhau.
- Chuẩn bị bộ dữ liệu seed có số lượng chó/mèo, người dùng, vaccine quá hạn/sắp đến hạn, bài viết và sản phẩm đã biết để đối chiếu dashboard.
- Ghi lại nền tảng, phiên bản build, môi trường backend, ngày chạy, kết quả và ảnh chụp màn hình/log lỗi cần thiết; che token và thông tin nhạy cảm.

## 6. Điều kiện bắt đầu và hoàn tất

**Bắt đầu khi:**

- Build có thể mở được trên nền tảng sẽ kiểm thử.
- Tài khoản và dữ liệu thử nghiệm đã sẵn sàng.
- Migration đã áp dụng nếu cần kiểm thử tích hợp.

**Hoàn tất khi:**

- Tất cả test case trong phạm vi đã có kết quả và bằng chứng phù hợp.
- Không còn lỗi nghiêm trọng/cao về mất dữ liệu, lộ thông tin riêng tư hoặc vượt quyền.
- Lỗi còn lại được ghi nhận kèm mức độ, người xử lý và kế hoạch chạy lại.

## 7. Kiểm thử tự động và giới hạn bao phủ

Jest hiện kiểm thử các dịch vụ nghiệp vụ (nhận diện, hồ sơ giống, dinh dưỡng, trợ lý, nhắc việc), use cases xác thực, đồng bộ và các repository của thú cưng, tiêm chủng, nhật ký sức khỏe, Pet ID, phản hồi, bài viết, sản phẩm và Admin. Python unittest kiểm thử quy tắc dinh dưỡng và validation backend.

Các test repository dùng mock để kiểm tra payload, ánh xạ, phân quyền phía client và xử lý lỗi. Chúng **không** chứng minh RLS thật, đăng nhập với Supabase, Gemini/FastAPI thật, hành vi camera/native trên thiết bị hoặc giao diện đầu-cuối. Các test case giao diện/tích hợp trong `TEST_CASES.md` vẫn cần chạy riêng và ghi bằng chứng; không tự đổi thành Đạt chỉ vì unit test liên quan đã đạt.

## 8. Lệnh kiểm tra tự động

```powershell
npm run test:all
npm run typecheck
npm run lint
```

`test:all` cần môi trường Python backend đã cài các dependency kiểm thử trong `backend/requirements.txt`. Các lệnh tự động không thay thế kiểm thử giao diện trên thiết bị, FastAPI/Gemini thật hoặc tích hợp với Supabase staging. Báo cáo DOCX ghi số liệu kiểm thử lịch sử; không dùng các số liệu đó làm kết quả của lần chạy hiện tại.

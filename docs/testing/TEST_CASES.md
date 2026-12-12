# Test cases PawCare AI

## Cách ghi nhận

Các trường hợp dưới đây bao phủ tính năng trong báo cáo `báo-cáo-DDDNT.docx` và các tính năng được bổ sung sau đó. **Trạng thái mặc định là Chưa chạy**; với test case giao diện/tích hợp, trạng thái này chỉ được đổi sau khi chạy luồng thực tế. Unit test có liên quan không tự xác nhận rằng luồng UI hoặc dịch vụ thật đã đạt.

Sau khi chạy, cập nhật trạng thái thành **Đạt**, **Không đạt** hoặc **Chặn/Cần xác nhận**, đồng thời ghi ngày chạy, build, nền tảng, môi trường và bằng chứng/lỗi. Chỉ kiểm thử dữ liệu giả trên staging; không dùng thao tác xóa tài khoản, dữ liệu thật hoặc thông tin cá nhân thật trên production.

Ưu tiên: **P0** = bảo mật/toàn vẹn dữ liệu; **P1** = luồng chính; **P2** = tình huống biên/hiệu năng.

Các test code Jest/Python hiện có kiểm tra logic nghiệp vụ và repository ở mức đơn vị/mock. Kiểm thử RLS thật, UI đầu-cuối, native AI trên Android, FastAPI/Gemini thật và hiệu năng thiết bị vẫn cần môi trường riêng; xem [TESTING_STRATEGY.md](./TESTING_STRATEGY.md).

## 1. Tài khoản và phiên đăng nhập

| ID | Ưu tiên | Tiền điều kiện và bước kiểm thử | Kết quả mong đợi | Trạng thái |
|---|---|---|---|---|
| AUTH-01 | P1 | Đăng ký bằng email mới và mật khẩu hợp lệ | Tài khoản được tạo; nếu bật xác minh email, giao diện thông báo yêu cầu xác minh | Chưa chạy |
| AUTH-02 | P1 | Đăng ký với email sai định dạng, mật khẩu không đạt yêu cầu hoặc email đã tồn tại | Báo lỗi phù hợp; không tạo tài khoản trùng | Chưa chạy |
| AUTH-03 | P1 | Đăng nhập bằng thông tin hợp lệ, sau đó thử mật khẩu sai | Đăng nhập đúng tài khoản khi hợp lệ; thông tin sai bị từ chối, không lộ chi tiết nhạy cảm | Chưa chạy |
| AUTH-04 | P1 | Gửi yêu cầu quên mật khẩu với email đã đăng ký và email không hợp lệ | Hiển thị kết quả gửi hướng dẫn hoặc lỗi phù hợp; không tiết lộ mật khẩu | Chưa chạy |
| AUTH-05 | P1 | Đóng/mở lại ứng dụng khi đã đăng nhập, sau đó đăng xuất | Phiên được khôi phục đúng; sau đăng xuất không còn vào được màn hình yêu cầu xác thực | Chưa chạy |

## 2. Hồ sơ thú cưng

| ID | Ưu tiên | Tiền điều kiện và bước kiểm thử | Kết quả mong đợi | Trạng thái |
|---|---|---|---|---|
| PET-01 | P1 | Tạo hồ sơ chó và mèo với thông tin hợp lệ | Hồ sơ xuất hiện trong danh sách và gắn với đúng tài khoản | Chưa chạy |
| PET-02 | P1 | Thử lưu hồ sơ thiếu trường bắt buộc hoặc giá trị không hợp lệ | Hiển thị lỗi; không tạo hồ sơ không hợp lệ | Chưa chạy |
| PET-03 | P1 | Sửa tên, giống hoặc thông tin khác rồi tải lại hồ sơ | Giá trị mới được lưu và hiển thị nhất quán | Chưa chạy |
| PET-04 | P0 | Xóa mềm một thú cưng trên dữ liệu staging | Hồ sơ bị ẩn khỏi danh sách thông thường; bản ghi/hồ sơ lịch sử không bị xóa ngoài ý muốn | Chưa chạy |
| PET-05 | P0 | Đăng nhập tài khoản B và thử truy cập hồ sơ của tài khoản A | B không thể đọc hoặc sửa thú cưng của A | Chưa chạy |

## 3. Nhận diện giống chó/mèo

| ID | Ưu tiên | Tiền điều kiện và bước kiểm thử | Kết quả mong đợi | Trạng thái |
|---|---|---|---|---|
| AI-ID-01 | P1 | Chọn ảnh từ thư viện và chụp ảnh; thử từ chối quyền camera/thư viện | Ảnh hợp lệ được chọn; khi từ chối quyền, ứng dụng giải thích và không crash | Chưa chạy |
| AI-ID-02 | P1 | Bật chế độ máy bay, chạy nhận diện On-device trên Android hỗ trợ module native | Trả về tối đa 3 dự đoán giống và hồ sơ liên quan mà không cần Internet | Chưa chạy |
| AI-ID-03 | P1 | Kiểm tra danh sách dự đoán và độ tin cậy với ảnh thử nghiệm | Tên giống thuộc danh mục hỗ trợ; xác suất là số hữu hạn trong phạm vi hợp lệ và xếp hạng giảm dần | Chưa chạy |
| AI-ID-04 | P1 | Chọn chế độ FastAPI khi điện thoại truy cập được máy chủ trong mạng thử nghiệm | Ảnh được gửi đúng endpoint; kết quả Top 3 hiển thị | Chưa chạy |
| AI-ID-05 | P1 | Chọn FastAPI khi máy chủ dừng hoặc không truy cập được | Hiển thị lỗi kết nối rõ ràng, không treo/crash; chỉ kỳ vọng fallback nếu build có triển khai fallback đó | Chưa chạy |
| AI-ID-06 | P2 | Gửi ảnh hỏng/không hỗ trợ hoặc payload Base64 sai đến API | Backend từ chối an toàn bằng lỗi phù hợp; không trả kết quả dự đoán giả | Chưa chạy |

## 4. Dinh dưỡng và tính toán

| ID | Ưu tiên | Tiền điều kiện và bước kiểm thử | Kết quả mong đợi | Trạng thái |
|---|---|---|---|---|
| NUT-01 | P1 | Tính RER cho thú cưng có cân nặng biết trước; đối chiếu `70 × cân nặng^0.75` | Kết quả khớp công thức trong sai số làm tròn giao diện | Chưa chạy |
| NUT-02 | P1 | Thử hồ sơ khác loài, giai đoạn sống, triệt sản và mức vận động | MER dùng hệ số tương ứng cấu hình hiện tại; không dùng nhầm hệ số chó cho mèo hoặc ngược lại | Chưa chạy |
| NUT-03 | P1 | Nhập cân nặng bằng 0, âm, trống hoặc không phải số | Báo lỗi; không hiển thị kết quả dinh dưỡng như hợp lệ | Chưa chạy |
| NUT-04 | P1 | Dùng giống Beagle, Sphynx và Chihuahua trong bộ dữ liệu thử | Áp dụng đúng điều chỉnh/khuyến nghị giống đã cấu hình | Chưa chạy |
| NUT-05 | P1 | Xem khuyến nghị khẩu phần cho hồ sơ hợp lệ | Hiển thị đúng đơn vị và các trường được hỗ trợ: thức ăn khô/ướt, nước và số bữa | Chưa chạy |
| NUT-06 | P2 | Tắt mạng rồi mở chức năng tính dinh dưỡng | Tính toán cục bộ hoạt động; không phụ thuộc Supabase/FastAPI | Chưa chạy |

## 5. Tiêm chủng và lịch nhắc chăm sóc

| ID | Ưu tiên | Tiền điều kiện và bước kiểm thử | Kết quả mong đợi | Trạng thái |
|---|---|---|---|---|
| CARE-01 | P1 | Thêm hồ sơ tiêm với loại vaccine, ngày tiêm và ngày nhắc tiếp theo | Hồ sơ được lưu cho đúng thú cưng và xuất hiện trong lịch sử | Chưa chạy |
| CARE-02 | P1 | Tạo mũi tiêm còn hạn trong 14 ngày và một mũi ngoài khoảng đó | Trạng thái sắp đến hạn chỉ áp dụng đúng khoảng thời gian cấu hình | Chưa chạy |
| CARE-03 | P1 | Tạo mũi tiêm có ngày quá hạn | Hiển thị cảnh báo quá hạn; không phân loại nhầm thành sắp đến hạn | Chưa chạy |
| CARE-04 | P1 | Tạo lịch nhắc chăm sóc có chu kỳ, đánh dấu hoàn thành rồi mở lại | Trạng thái hoàn thành và lần nhắc kế tiếp tuân theo cấu hình chu kỳ | Chưa chạy |
| CARE-05 | P2 | Tạo/sửa hồ sơ tiêm hoặc lịch nhắc khi offline, sau đó bật mạng | Dữ liệu cục bộ không mất và đồng bộ theo cơ chế hiện có, không tạo bản ghi trùng | Chưa chạy |

## 6. Nhật ký sức khỏe và cân nặng

| ID | Ưu tiên | Tiền điều kiện và bước kiểm thử | Kết quả mong đợi | Trạng thái |
|---|---|---|---|---|
| HD-01 | P1 | Chọn thú cưng A, ghi cân nặng hợp lệ và lưu | Cân nặng gắn với A; thẻ cân nặng mới nhất, lịch sử và biểu đồ cập nhật | Chưa chạy |
| HD-02 | P1 | Thử lưu cân nặng trống, không phải số hoặc không dương | Hiển thị lỗi; không tạo bản ghi sai | Chưa chạy |
| HD-03 | P2 | Mở biểu đồ với 0, 1 và hơn 7 bản ghi có thời điểm khác nhau | Trạng thái rỗng không lỗi; một điểm hiển thị đúng; nhiều điểm lấy 7 lần gần nhất theo đúng thứ tự | Chưa chạy |
| HD-04 | P1 | Thêm các mục triệu chứng, khám, thuốc, bữa ăn và ghi chú | Mục lưu đúng loại, tiêu đề, mô tả, ngày và thú cưng; lịch sử sắp xếp nhất quán | Chưa chạy |
| HD-05 | P0 | Có dữ liệu riêng của thú cưng A/B và chuyển qua lại giữa hồ sơ | Không trộn dữ liệu giữa hai thú cưng hoặc tài khoản | Chưa chạy |

## 7. Trợ lý Gemini và Smart Fallback

| ID | Ưu tiên | Tiền điều kiện và bước kiểm thử | Kết quả mong đợi | Trạng thái |
|---|---|---|---|---|
| CHAT-01 | P0 | Chọn thú cưng A rồi hỏi câu cần ngữ cảnh; kiểm tra yêu cầu gửi đi bằng môi trường giả lập an toàn | Chỉ ngữ cảnh được phép của A được dùng; không lẫn dữ liệu thú cưng khác hoặc thông tin riêng tư không cần thiết | Chưa chạy |
| CHAT-02 | P1 | Có mạng và cấu hình Gemini hợp lệ, gửi câu hỏi chăm sóc thông thường | Phản hồi hiển thị; trạng thái tải kết thúc; lỗi dịch vụ được báo rõ | Chưa chạy |
| CHAT-03 | P1 | Gỡ API key hoặc tắt mạng rồi gửi câu hỏi phù hợp quy tắc dự phòng | Smart Fallback được dùng theo thiết kế; ứng dụng không giả vờ rằng câu trả lời đến từ Gemini | Chưa chạy |
| CHAT-04 | P0 | Gửi câu hỏi y tế khẩn cấp hoặc mô phỏng mọi nhà cung cấp AI lỗi | Không đưa ra chẩn đoán chắc chắn/kê đơn; hướng dẫn an toàn và giới hạn tư vấn được thể hiện rõ | Chưa chạy |

## 8. Bài viết, sản phẩm, hồ sơ và giao diện

| ID | Ưu tiên | Tiền điều kiện và bước kiểm thử | Kết quả mong đợi | Trạng thái |
|---|---|---|---|---|
| CONTENT-01 | P1 | Người dùng mở danh sách bài viết và trang chi tiết | Nội dung, hình ảnh và bài được mở khớp dữ liệu đã xuất bản | Chưa chạy |
| CONTENT-02 | P1 | Người dùng mở danh sách sản phẩm và liên kết tiếp thị | Thông tin sản phẩm chính xác; liên kết mở đúng đích và báo lỗi nếu URL không hợp lệ | Chưa chạy |
| PROFILE-01 | P1 | Cập nhật thông tin hồ sơ/cài đặt người dùng rồi tải lại | Thông tin được lưu và chỉ tài khoản đó truy cập được | Chưa chạy |
| PROFILE-02 | P2 | Chuyển sáng/tối, điều hướng qua các màn hình và khởi động lại ứng dụng | Theme nhất quán trên màn hình; lựa chọn được giữ theo thiết kế hiện tại | Chưa chạy |

## 9. Pet ID QR và báo tìm thấy

| ID | Ưu tiên | Tiền điều kiện và bước kiểm thử | Kết quả mong đợi | Trạng thái |
|---|---|---|---|---|
| PID-01 | P0 | Chỉ bật một số trường công khai, lưu hồ sơ rồi mở trang từ QR | Chỉ trường được chọn hiển thị; không lộ địa chỉ nhà, số điện thoại chủ nuôi hoặc ghi chú sức khỏe | Chưa chạy |
| PID-02 | P1 | Tạo Pet ID rồi quét QR bằng thiết bị khác/trình quét phù hợp | Mở đúng liên kết công khai; hoạt động theo URL web hoặc scheme được cấu hình | Chưa chạy |
| PID-03 | P1 | Chủ nuôi tắt Pet ID rồi mở liên kết cũ | Hồ sơ không còn công khai; có thông báo không khả dụng phù hợp | Chưa chạy |
| PID-04 | P0 | Gửi tin báo tìm thấy bằng token hợp lệ rồi đăng nhập chủ A và chủ B | Báo cáo lưu được và chỉ chủ sở hữu A đọc được | Chưa chạy |
| PID-05 | P2 | Dùng token không hợp lệ hoặc mở trang khi offline | Không hiện thông tin thú cưng khác; trang báo không tìm thấy/lỗi kết nối rõ ràng | Chưa chạy |

## 10. Phản hồi người dùng và Admin

| ID | Ưu tiên | Tiền điều kiện và bước kiểm thử | Kết quả mong đợi | Trạng thái |
|---|---|---|---|---|
| FB-01 | P1 | Người dùng gửi góp ý, báo lỗi và đánh giá với số sao hợp lệ | Lưu đúng loại/nội dung/số sao; phản hồi xuất hiện trong lịch sử người gửi | Chưa chạy |
| FB-02 | P0 | Tài khoản A và B cùng gửi phản hồi, sau đó xem lịch sử riêng | Mỗi tài khoản chỉ xem phản hồi của mình | Chưa chạy |
| FB-03 | P1 | Admin lọc theo trạng thái và chuyển phản hồi giữa mới/đang xử lý/đã giải quyết | Bộ lọc và trạng thái sau lưu nhất quán | Chưa chạy |
| FB-04 | P0 | Người dùng thường thử tải toàn bộ hoặc sửa trạng thái phản hồi qua giao diện/API | Backend từ chối; không đọc/sửa dữ liệu trái quyền | Chưa chạy |

## 11. Đồng bộ offline-first, Outbox và Realtime

| ID | Ưu tiên | Tiền điều kiện và bước kiểm thử | Kết quả mong đợi | Trạng thái |
|---|---|---|---|---|
| SYNC-01 | P1 | Offline tạo nhiều hồ sơ/thay đổi theo thứ tự đã biết; bật mạng | Outbox đẩy theo FIFO; mỗi thao tác được áp dụng đúng một lần | Chưa chạy |
| SYNC-02 | P1 | Offline tạo rồi sửa/xóa cùng một bản ghi trước khi đồng bộ | Thứ tự lệnh cho kết quả cuối đúng; không tạo dữ liệu mồ côi | Chưa chạy |
| SYNC-03 | P1 | Làm Supabase từ chối tạm thời một lệnh rồi phục hồi kết nối | Lệnh còn trong hàng đợi/được thử lại theo chính sách; lỗi được ghi nhận, không báo thành công sớm | Chưa chạy |
| SYNC-04 | P1 | Có bản ghi cục bộ đã đồng bộ và bản server mới hơn, sau đó pull | Quy tắc LWW áp dụng đúng như thiết kế; trạng thái đồng bộ cập nhật đúng | Chưa chạy |
| SYNC-05 | P0 | Sửa cùng bản ghi trên server và thiết bị khi thay đổi cục bộ còn pending, sau đó pull | Bản cục bộ chưa đồng bộ không bị ghi đè âm thầm; xung đột được đánh dấu | Chưa chạy |
| SYNC-06 | P0 | Xóa mềm trên thiết bị A, đồng bộ rồi pull trên thiết bị B | B ẩn bản ghi theo chính sách; lịch sử cần lưu không bị xóa vật lý ngoài ý muốn | Chưa chạy |
| SYNC-07 | P2 | Thay đổi dữ liệu từ tài khoản/thiết bị khác khi Realtime đang bật; ngắt rồi nối lại | Thiết bị online nhận thay đổi; sau khi nối lại pull bù dữ liệu bị lỡ | Chưa chạy |

## 12. Cổng quản trị

| ID | Ưu tiên | Tiền điều kiện và bước kiểm thử | Kết quả mong đợi | Trạng thái |
|---|---|---|---|---|
| ADM-01 | P1 | Dùng bộ seed staging đã biết, mở dashboard | Tổng người dùng/thú cưng và cơ cấu chó/mèo khớp dữ liệu seed | Chưa chạy |
| ADM-02 | P1 | Tạo vaccine quá hạn và sắp đến hạn trong seed | KPI/cảnh báo vaccine phản ánh đúng trạng thái và không đếm trùng | Chưa chạy |
| ADM-03 | P1 | Admin mở danh sách tài khoản, tra cứu một người dùng | Hiển thị đúng dữ liệu quản trị được phép; người dùng thường không truy cập danh sách này | Chưa chạy |
| ADM-04 | P0 | Admin đổi vai trò tài khoản thử nghiệm; người dùng thường thử gọi cùng thao tác | Chỉ Admin được cấp quyền; quyền mới áp dụng đúng và không thể tự nâng quyền | Chưa chạy |
| ADM-05 | P0 | Admin thử tự hạ vai trò của chính mình | Hành vi tuân theo bảo vệ self-demotion; không khóa nhầm tài khoản Admin cuối cùng | Chưa chạy |
| ADM-06 | P0 | Trên staging, Admin xóa tài khoản thử nghiệm theo luồng xác nhận | Chỉ đúng tài khoản mục tiêu bị xử lý; quyền và dữ liệu liên quan tuân theo chính sách; không chạy trên production | Chưa chạy |
| ADM-07 | P1 | Admin mở danh sách thú cưng và tra cứu hồ sơ | Thông tin thú cưng/chủ sở hữu hiển thị đúng phạm vi Admin | Chưa chạy |
| ADM-08 | P1 | Admin mở sổ tiêm và lọc hồ sơ theo thú cưng/trạng thái | Hồ sơ và ngày hạn hiển thị đúng; dữ liệu không bị sửa ngoài ý muốn khi chỉ xem | Chưa chạy |
| ADM-09 | P1 | Admin tạo/sửa/ẩn bài viết rồi xem từ tài khoản người nuôi | Thay đổi được lưu; chỉ nội dung xuất bản hiển thị cho người dùng | Chưa chạy |
| ADM-10 | P1 | Admin tạo/sửa sản phẩm và liên kết tiếp thị | Sản phẩm được lưu với trường hợp lệ và hiển thị đúng ở phía người dùng | Chưa chạy |
| ADM-11 | P1 | Admin xử lý phản hồi và người dùng mở lại lịch sử | Trạng thái mới được lưu, lọc và hiển thị nhất quán | Chưa chạy |

## 13. Backend, bảo mật và mạng

| ID | Ưu tiên | Tiền điều kiện và bước kiểm thử | Kết quả mong đợi | Trạng thái |
|---|---|---|---|---|
| SYS-01 | P1 | Chạy ứng dụng không có cấu hình Supabase rồi mở chức năng phụ thuộc Supabase | Hiển thị thông báo cấu hình cần thiết; không crash hoặc giả báo thành công | Chưa chạy |
| SYS-02 | P1 | Staging chưa áp dụng migration Pet ID/feedback; thử thao tác cần RPC mới | Có thông báo chỉ rõ migration cần áp dụng; sau khi áp dụng, thao tác chạy được | Chưa chạy |
| SYS-03 | P0 | Dùng hai tài khoản thử nghiệm truy vấn hồ sơ, phản hồi và báo cáo Pet ID của nhau | RLS/backend ngăn đọc/ghi chéo dù gọi trực tiếp repository/API | Chưa chạy |
| SYS-04 | P0 | Hết hạn phiên rồi gọi thao tác cần xác thực/Admin | Thao tác bị từ chối hoặc yêu cầu đăng nhập lại; không cấp quyền dựa trên trạng thái UI cũ | Chưa chạy |
| SYS-05 | P1 | Tắt mạng và kiểm tra hồ sơ, dinh dưỡng, on-device, FastAPI, Gemini | Chức năng cục bộ tiếp tục hoạt động; FastAPI/Gemini báo phụ thuộc kết nối hoặc dùng fallback đã triển khai | Chưa chạy |
| API-01 | P2 | Gọi `GET /` và `GET /health` trên FastAPI đang chạy | Endpoint trả trạng thái dịch vụ đúng theo hợp đồng hiện tại | Chưa chạy |
| API-02 | P1 | Gọi `POST /pet/predict-base64` với ảnh Base64 hợp lệ | Trả kết quả theo schema, có các dự đoán hợp lệ; client hiển thị được | Chưa chạy |
| API-03 | P1 | Gửi thiếu trường, Base64 hỏng hoặc payload sai kiểu tới backend | Validation từ chối rõ ràng; server không crash và không trả kết quả mặc định giả | Chưa chạy |
| NET-01 | P1 | Ngắt mạng giữa thao tác ghi Supabase/feedback/tin báo; kết nối lại và thử lại | Có thông báo lỗi phù hợp; retry an toàn, không tạo bản ghi trùng | Chưa chạy |

## 14. Hiệu năng và tương thích

| ID | Ưu tiên | Tiền điều kiện và bước kiểm thử | Kết quả mong đợi | Trạng thái |
|---|---|---|---|---|
| PERF-01 | P2 | Đo thời gian nhận diện on-device trên Android mục tiêu, ghi rõ thiết bị, ảnh và số lần chạy | Ghi nhận median/p95 riêng; so sánh với số tham khảo trong báo cáo (~65–85 ms) nhưng không coi số lịch sử là kết quả lần chạy này | Chưa chạy |
| PERF-02 | P2 | Đo thời gian FastAPI gồm truyền ảnh và trả kết quả trên mạng cục bộ | Ghi nhận thời gian, kích thước ảnh và điều kiện mạng; lỗi máy chủ không làm treo UI | Chưa chạy |
| PERF-03 | P2 | Kiểm tra ứng dụng trên Android và web với các luồng cốt lõi, xoay/kích thước màn hình phù hợp | Không vỡ bố cục hoặc crash; ghi riêng khác biệt nền tảng. On-device iOS là ngoài phạm vi hiện được báo cáo | Chưa chạy |

## Thông tin lần chạy

| Ngày | Build/commit | Nền tảng | Backend (dev/staging) | Người chạy | Ghi chú/bằng chứng |
|---|---|---|---|---|---|
| Chưa chạy | — | — | — | — | Điền sau lần kiểm thử đầu tiên |

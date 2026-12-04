# Hướng dẫn cấu hình API Key, Cloudinary & Email SMTP (`server/.env`)

Tài liệu này hướng dẫn từng bước cách lấy các khóa miễn phí để bật đầy đủ tính năng nâng cao cho **Hệ thống Hỗ trợ Học tập & Kiểm tra Trực tuyến THPT**:

1. **Google Gemini API (`GEMINI_API_KEY`)**: Nhập đề thi thông minh bằng AI từ file Word / PDF / văn bản có bố cục tự do.
2. **Cloudinary (`CLOUDINARY_*`)**: Lưu trữ ảnh minh họa câu hỏi, file âm thanh nghe (audio), ảnh bài làm tự luận và tài liệu học tập trên đám mây (miễn phí 25 GB, không cần thẻ tín dụng).
3. **Gmail App Password (`SMTP_*`)**: Gửi email thật cho tính năng **Quên mật khẩu** và **Thông báo hệ thống**.

> **Lưu ý:** Tất cả các khóa dưới đây đều **tùy chọn** khi chạy thử trên máy cá nhân. Hệ thống đã tích hợp sẵn cơ chế dự phòng (fallback) để bạn vẫn chạy mượt ngay cả khi chưa điền API key.

---

## Chuẩn bị file `server/.env`

Trước khi bắt đầu, hãy kiểm tra trong thư mục `d:\DoAn\server` xem đã có file `.env` chưa:

- Nếu **chưa có**, hãy sao chép file mẫu `server/.env.example` thành `server/.env`.
- Đảm bảo 4 biến nền tảng đã được cấu hình đúng:

```env
PORT=5000
MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/he_thong_thi?retryWrites=true&w=majority
JWT_SECRET=chuoi_bi_mat_dai_va_kho_doan
CLIENT_URL=http://localhost:5173
```

> **Bảo mật:** Không bao giờ chia sẻ hoặc đẩy file `server/.env` lên GitHub / kho mã nguồn công khai.

---

## Phần 1: Cách lấy `GEMINI_API_KEY` miễn phí tại Google AI Studio

### Khi nào cần?
Khi giáo viên sử dụng tính năng **Nhập đề từ tài liệu** với các file có bố cục tự do, hệ thống sẽ ưu tiên dùng **Google Gemini** (`gemini-3.8-flash` và tự động dự phòng sang các bản Flash khả dụng như `gemini-3.5-flash-lite`) để trích xuất câu hỏi và đáp án chính xác hơn. Nếu chưa điền `GEMINI_API_KEY`, hệ thống vẫn phân tích bình thường bằng bộ tách câu hỏi quy tắc có sẵn.

### Các bước thực hiện
1. Mở trình duyệt và truy cập trang Google AI Studio:
   👉 **[https://aistudio.google.com/apikey](https://aistudio.google.com/apikey)**
2. Đăng nhập bằng tài khoản **Google (Gmail)** cá nhân của bạn.
3. Nếu đây là lần đầu sử dụng, tích chọn đồng ý **Điều khoản dịch vụ (Terms of Service)** và nhấn **Continue**.
4. Nhấn nút **Create API key** (nút màu xanh).
5. Chọn một Google Cloud Project có sẵn hoặc chọn **Create API key in new project**.
6. Khi cửa sổ hiện ra chuỗi khóa (thường bắt đầu bằng `AIzaSy...`), nhấn nút **Copy** để sao chép.
7. Mở file `server/.env`, thêm hoặc cập nhật dòng sau:

```env
GEMINI_API_KEY=AIzaSyxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

*(Không thêm dấu ngoặc kép, không để khoảng trắng ở đầu hoặc cuối khóa).*

---

## Phần 2: Cách tạo tài khoản Cloudinary miễn phí (25 GB, không cần thẻ tín dụng)

### Chế độ Fallback lưu cục bộ (khi chưa điền Cloudinary)
- Nếu bạn **chưa điền** `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` trong `server/.env`:
  - Hệ thống **tự động kích hoạt chế độ lưu cục bộ (Local Storage Fallback)**.
  - Toàn bộ ảnh/audio/tệp đính kèm sẽ được lưu trực tiếp vào thư mục `d:\DoAn\server\uploads\<folder>\` trên máy tính của bạn và hiển thị qua đường dẫn `/api/uploads/local/<folder>/<tên_file>`.
- Khi bạn **đã điền** đủ 3 khóa Cloudinary:
  - File sẽ được đẩy thẳng lên máy chủ đám mây Cloudinary (CDN nhanh, bảo toàn file ngay cả khi deploy lên Render / Railway / VPS).

### Các bước đăng ký & lấy 3 giá trị trên Cloudinary
1. Truy cập trang chủ Cloudinary:
   👉 **[https://cloudinary.com/](https://cloudinary.com/)**
2. Nhấn nút **Sign Up For Free** (hoặc **Get Started**).
3. Đăng ký bằng email hoặc chọn đăng nhập nhanh với **Google / GitHub** (gói miễn phí **Free Plan** tặng 25 Credits/25 GB mỗi tháng và **không yêu cầu thẻ tín dụng**).
4. Mở hộp thư email vừa đăng ký để nhấn link **xác nhận tài khoản** (Verify your email) nếu được yêu cầu.
5. Ở màn hình khảo sát chào mừng, chọn mục đích bất kỳ (ví dụ: *Developer* -> *Programmable Media*) để vào trang quản trị **Dashboard**.
6. Tại màn hình **Dashboard** (mục **Product Environment Credentials**), bạn sẽ thấy 3 thông số quan trọng:
   - **Cloud Name**: Ví dụ `dxyz123abc` *(Lưu ý: đây là tên môi trường ngẫu nhiên trên Dashboard, KHÔNG phải chữ `Root` trong mục Media Library/Folders)*.
   - **API Key**: Ví dụ `123456789012345`
   - **API Secret**: Nhấn biểu tượng con mắt 👁️ hoặc nút **Copy** để hiện và sao chép chuỗi bí mật.
7. Mở file `server/.env` và điền đúng 3 giá trị vừa lấy:

```env
CLOUDINARY_CLOUD_NAME=dxyz123abc
CLOUDINARY_API_KEY=123456789012345
CLOUDINARY_API_SECRET=AbCdEfGhIjKlMnOpQrStUvWxYz
```

---

## Phần 3: Cấu hình Email Gmail SMTP (`SMTP_*`) để gửi email Quên mật khẩu & Thông báo

### Chế độ xem trước khi chưa cấu hình SMTP
- Nếu bạn **chưa điền** `SMTP_USER` và `SMTP_PASS`:
  - Hệ thống không gửi email qua mạng (`previewMode: true`) và **không gây lỗi server**.
  - Riêng ở môi trường phát triển (`NODE_ENV !== 'production'`), khi dùng chức năng **Quên mật khẩu?**, giao diện sẽ hiển thị trực tiếp một liên kết đặt lại mật khẩu tạm thời (`devResetUrl`) để bạn kiểm thử ngay mà không cần mở hộp thư.
- Để gửi email thật tới hộp thư người dùng, bạn cần tạo **Mật khẩu ứng dụng (App Password)** của Google.

> **Quan trọng:** Không dùng mật khẩu đăng nhập Gmail thông thường cho `SMTP_PASS` vì Google đã chặn đăng nhập SMTP bằng mật khẩu chính. Bắt buộc phải dùng **App Password (16 ký tự)**.

### Bước A: Bật Xác minh 2 bước (2-Step Verification)
1. Truy cập trang quản lý tài khoản Google:
   👉 **[https://myaccount.google.com/security](https://myaccount.google.com/security)**
2. Cuộn xuống mục **Cách bạn đăng nhập vào Google (How you sign in to Google)**.
3. Nhấn vào **Xác minh 2 bước (2-Step Verification)** -> chọn **Bắt đầu (Get started)**.
4. Làm theo hướng dẫn để xác nhận bằng số điện thoại hoặc ứng dụng Google trên điện thoại cho đến khi trạng thái chuyển thành **Đang bật (On)**.

### Bước B: Tạo Mật khẩu ứng dụng (App Password)
1. Sau khi đã bật Xác minh 2 bước, truy cập trực tiếp đường dẫn:
   👉 **[https://myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords)**
   *(Nếu không thấy trang, hãy vào lại `myaccount.google.com` và gõ từ khóa `Mật khẩu ứng dụng` hoặc `App passwords` vào ô tìm kiếm ở trên cùng).*
2. Tại ô **Tên ứng dụng (App name)**, nhập tên gợi nhớ bất kỳ, ví dụ: `He thong thi THPT`.
3. Nhấn nút **Tạo (Create)**.
4. Google sẽ hiển thị một khung màu vàng/xanh chứa **mã 16 ký tự** dạng 4 nhóm (ví dụ: `abcd efgh ijkl mnop`).
5. Sao chép 16 ký tự này (có thể xóa khoảng trắng thành `abcdefghijklmnop`).
6. Mở file `server/.env` và điền các biến SMTP như sau:

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=email_cua_ban@gmail.com
SMTP_PASS=abcdefghijklmnop
SMTP_FROM="Hệ thống Học tập THPT <email_cua_ban@gmail.com>"
```

*(Thay `email_cua_ban@gmail.com` bằng đúng địa chỉ Gmail bạn vừa dùng để tạo App Password).*

---

## Phần 4: Mẫu file `server/.env` đầy đủ tham khảo

```env
# Cấu hình máy chủ & cơ sở dữ liệu
PORT=5000
MONGO_URI=mongodb+srv://user:password@cluster.mongodb.net/he_thong_thi?retryWrites=true&w=majority
JWT_SECRET=thay_doi_chuoi_bi_mat_nay_trong_moi_truong_that
CLIENT_URL=http://localhost:5173

# 1. Google Gemini AI (Nhập đề tự động)
GEMINI_API_KEY=AIzaSyxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx

# 2. Cloudinary (Lưu trữ ảnh, audio, tài liệu - bỏ trống để dùng lưu cục bộ server/uploads)
CLOUDINARY_CLOUD_NAME=dxyz123abc
CLOUDINARY_API_KEY=123456789012345
CLOUDINARY_API_SECRET=AbCdEfGhIjKlMnOpQrStUvWxYz

# 3. Email SMTP Gmail (Quên mật khẩu & Thông báo)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=email_cua_ban@gmail.com
SMTP_PASS=abcdefghijklmnop
SMTP_FROM="Hệ thống Học tập THPT <email_cua_ban@gmail.com>"
```

---

## Phần 5: Checklist kiểm tra và chạy lại server (`npm run dev`)

Sau khi lưu file `server/.env`, bạn **bắt buộc phải tắt và khởi động lại** backend để Express nạp các biến môi trường mới:

```powershell
# Trong cửa sổ terminal đang chạy server, nhấn Ctrl + C để dừng nếu đang chạy
cd d:\DoAn\server
npm run dev
```

Hãy rà soát theo danh sách kiểm tra bên dưới:

- [ ] **1. Server khởi động không lỗi:** Terminal hiện dòng `Kết nối MongoDB Atlas thành công.` và `Server đang chạy tại http://localhost:5000`.
- [ ] **2. Kiểm tra Health Endpoint:** Mở trình duyệt vào `http://localhost:5000/api/health` thấy trả về JSON trạng thái hoạt động bình thường.
- [ ] **3. Kiểm tra Gemini AI (nếu đã điền `GEMINI_API_KEY`):**
  - Đăng nhập tài khoản Giáo viên (`giaovientoan@thpt.edu.vn` / `123456`).
  - Vào **Đề của tôi** -> **Tạo đề mới** -> **Nhập đề từ tài liệu**, thử tải hoặc dán đoạn đề thi tự do và kiểm tra tính năng trích xuất hoạt động trơn tru.
- [ ] **4. Kiểm tra Upload ảnh / audio & Cloudinary:**
  - Trong trình soạn câu hỏi, thử tải lên 1 ảnh (`.png`, `.jpg`) hoặc file nghe (`.mp3`).
  - Nếu đã cấu hình Cloudinary: ảnh hiển thị ngay và link trả về bắt đầu bằng `https://res.cloudinary.com/...`.
  - Nếu chưa cấu hình Cloudinary: ảnh vẫn hiển thị bình thường với link `/api/uploads/local/...` và file được lưu trong `d:\DoAn\server\uploads\`.
- [ ] **5. Kiểm tra Email Quên mật khẩu (`SMTP_*`):**
  - Đăng xuất và bấm **Quên mật khẩu?** tại màn hình đăng nhập.
  - Nhập email một tài khoản có thật trong hệ thống (hoặc tài khoản thử nghiệm của bạn) và nhấn gửi.
  - Nếu đã cấu hình Gmail App Password: kiểm tra hộp thư đến (và mục *Thư rác / Spam*) xem đã nhận được email chứa nút/link đặt lại mật khẩu chưa.
  - Nếu chưa cấu hình SMTP: kiểm tra màn hình hiển thị link đặt lại mật khẩu dùng thử (`devResetUrl`) ở chế độ dev.

### Khắc phục sự cố nhanh
| Hiện tượng | Nguyên nhân phổ biến | Cách xử lý |
|---|---|---|
| Lỗi `Invalid login: 535-5.7.8` khi gửi mail | Dùng mật khẩu Gmail thường thay vì App Password, hoặc copy sai 16 ký tự | Tạo lại **App Password** tại `myaccount.google.com/apppasswords` và dán vào `SMTP_PASS` |
| Đã điền `.env` nhưng hệ thống vẫn báo chưa cấu hình | Quên lưu file `.env` hoặc chưa restart server | Lưu `server/.env`, nhấn `Ctrl + C` và chạy lại `npm run dev` |
| Upload Cloudinary báo lỗi xác thực `401` | Điền nhầm `Cloud Name`, `API Key` hoặc `API Secret` | Đối chiếu lại 3 dòng trong Cloudinary Dashboard -> *Product Environment Credentials* |
| Lỗi `Gemini API HTTP 400 / 403` | `GEMINI_API_KEY` bị copy thừa dấu cách hoặc bị vô hiệu hóa | Tạo key mới tại `aistudio.google.com/apikey` và kiểm tra không có khoảng trắng |

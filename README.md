# Hệ thống Hỗ trợ Học tập & Kiểm tra Trực tuyến THPT

Ứng dụng web full-stack (MERN: **React + Vite + Tailwind CSS + Node.js Express + MongoDB Atlas**) hỗ trợ dạy học, chia sẻ tài liệu ôn tập, kiểm duyệt ngân hàng đề và tổ chức kiểm tra trực tuyến chuẩn chương trình **Trung học Phổ thông (THPT)** theo cấu trúc thi **THPT 2025** (Lớp 10, Lớp 11, Lớp 12 và Ôn thi Tốt nghiệp THPT).

## Tính năng nổi bật

- **4 dạng câu hỏi chuẩn THPT 2025 & Đính kèm Media:**
  - Hỗ trợ đầy đủ: **Trắc nghiệm 4 chọn (`mcq`)**, **Đúng/Sai 4 ý (`true_false`)** chấm điểm bậc thang chính thức (`1 ý = 10%`, `2 ý = 25%`, `3 ý = 50%`, `4 ý = 100%`), **Trả lời ngắn (`short_answer`)** chuẩn hóa dấu phẩy/chấm (`2,5 == 2.5`) và **Tự luận (`essay`)** hỗ trợ nhập văn bản + tải ảnh bài làm viết tay để giáo viên chấm thủ công kèm nhận xét.
  - Hỗ trợ đính kèm hình ảnh (`.png/.jpg/.webp/.gif`) và âm thanh nghe (`.mp3/.wav/.ogg/.m4a`) qua **Cloudinary** (hoặc tự động fallback lưu cục bộ tại `server/uploads/`).
- **Thống kê phổ điểm & Phân tích câu hay sai:**
  - Màn hình kết quả giáo viên hiển thị biểu đồ phân bố điểm (`0-4.9`, `5.0-6.4`, `6.5-7.9`, `8.0-8.9`, `9.0-10`), danh sách các câu hỏi có tỷ lệ làm đúng thấp nhất và hàng chờ chấm bài tự luận (`pending_manual`).
- **Phân tách không gian Giáo viên (`Đề của tôi` & `Ngân hàng đề`):**
  - **Đề của tôi (`/teacher/exams`):** Lưu trữ đề riêng tư, nhập đề từ tài liệu, giao cho lớp học, kiểm tra trùng lặp câu hỏi và gửi đề đóng góp lên **Ngân hàng đề**.
  - **Ngân hàng đề (`/teacher/question-bank`):** Kho đề thi công khai đã được Quản trị viên kiểm duyệt kèm kho 360+ câu hỏi theo ma trận 4 mức độ nhận thức.
- **Không gian Quản trị viên (`admin`):**
  - **Tổng quan (`/admin/dashboard`):** Thống kê người dùng, lớp học, tài liệu, đề thi theo trạng thái và lượt nộp bài.
  - **Kiểm duyệt đề (`/admin/pending`, `/admin/exams/:id`, `/admin/bank`):** Thẩm định nội dung, đối chiếu cảnh báo trùng lặp, phê duyệt hoặc từ chối kèm lý do.
  - **Quản lý người dùng & lớp học (`/admin/users`, `/admin/classes`):** Tìm kiếm, khóa/mở khóa tài khoản, đổi vai trò (`teacher <-> student`), đặt lại mật khẩu và quản lý danh sách lớp học toàn hệ thống.
- **Quên mật khẩu & Trung tâm Thông báo:**
  - Hỗ trợ **Quên mật khẩu / Đặt lại mật khẩu** qua Email SMTP Gmail (hoặc hiển thị liên kết đặt lại tạm ở chế độ dev khi chưa cấu hình SMTP).
  - Chuông thông báo thời gian thực trên thanh điều hướng (giao đề mới, tài liệu mới, kết quả duyệt đề, chấm điểm tự luận).
- **Nhập đề thông minh & Bảo mật thi trực tuyến:**
  - Hỗ trợ `.docx` (`mammoth` + `jszip`), `.xlsx`/`.csv` (`exceljs`), `.pdf` (`pdf-parse`), `.txt`/`.md`, `.json` và AI Gemini (`GEMINI_API_KEY`); hiển thị công thức KaTeX, chấm điểm tại Backend, khóa 1 phiên đăng nhập (Single Session), toàn màn hình và giám sát chuyển tab/cửa sổ.

## Chạy trực tiếp khi tải về máy khác (Không cần cài MongoDB hay `.env`)

Chỉ cần máy đã cài **Node.js (>= 18)**:

- **Windows:** Nháy đúp chuột vào file `start-local.bat` (hoặc mở Terminal tại thư mục gốc và chạy `npm start`).
- **macOS / Linux:** Chạy `./start-local.sh` hoặc `npm start`.

Lần đầu chạy, hệ thống sẽ tự động cài `node_modules`, tạo `server/.env` mặc định nếu chưa có, khởi tạo MongoDB nhúng cục bộ (nếu máy chưa có MongoDB hoặc `MONGO_URI`), nạp sẵn dữ liệu mẫu 9 môn THPT và mở tại `http://localhost:5173`. Các tệp tải lên lưu cục bộ trong `server/uploads/`.

## Cấu hình API Key, Cloudinary & Email SMTP

Xem hướng dẫn chi tiết từng bước cho người mới bắt đầu tại:
👉 **[HUONG_DAN_CAU_HINH_API_VA_CLOUD.md](./HUONG_DAN_CAU_HINH_API_VA_CLOUD.md)**

## Tài khoản dùng thử (mật khẩu chung `123456`)

### Quản trị viên (`admin`)
- `admin@thpt.edu.vn` / `123456`

### Giáo viên bộ môn (`teacher`)
- Toán học: `giaovientoan@thpt.edu.vn`
- Vật lý: `giaovienly@thpt.edu.vn`
- Hóa học: `giaovienhoa@thpt.edu.vn`
- Tiếng Anh: `giaovienanh@thpt.edu.vn`
- Lịch sử & Địa lý: `giaoviensu@thpt.edu.vn`

### Học sinh THPT (`student`)
- Từ `hocsinh1@thpt.edu.vn` đến `hocsinh20@thpt.edu.vn` (thuộc 6 lớp: `LP10A1`, `LP10A2`, `LP11A1`, `LP11B2`, `THPT12`, `KH12D1`).

## Lệnh chạy dự án

```bash
# 1. Backend & Seed dữ liệu THPT 2025 mẫu
cd server
npm install
node seed.js
npm run dev

# 2. Frontend
cd client
npm install
npm run dev

# 3. Kiểm thử Unit + Integration Backend & Build Frontend
cd server && npm test
cd client && npm run build

# 4. Kiểm thử E2E trên trình duyệt thật (Playwright + Microsoft Edge)
cd e2e
npm install
npm test
```

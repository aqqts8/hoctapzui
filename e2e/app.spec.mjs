import { test, expect } from '@playwright/test';

const API_URL =
  process.env.E2E_API_URL || `http://localhost:${process.env.E2E_API_PORT || 5000}/api`;

async function loginViaUi(page, { email, password }) {
  await page.goto('/login');
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
}

test.describe.serial('hoctapzui - E2E Flows', () => {
  const uniqueSuffix = Date.now();
  const createdExamTitle = `Đề E2E THPT 2025 (${uniqueSuffix})`;
  let createdExamId = '';

  test('1. Luồng Quên mật khẩu & Đặt lại mật khẩu ở chế độ dev', async ({ page, request }) => {
    const tempEmail = `e2e.reset.${uniqueSuffix}@thpt.edu.vn`;
    const regRes = await request.post(`${API_URL}/auth/register`, {
      data: {
        fullName: 'Học sinh Quên Mật Khẩu E2E',
        email: tempEmail,
        password: 'OldPass@123',
        role: 'student',
      },
    });
    expect(regRes.ok()).toBeTruthy();

    await page.goto('/login');
    await page.getByRole('link', { name: 'Quên mật khẩu?' }).click();
    await expect(page).toHaveURL(/\/forgot-password/);

    await page.locator('input[type="email"]').fill(tempEmail);
    await page.getByRole('button', { name: /Gửi|Đặt lại|Tiếp tục/i }).click();

    await expect(page.getByText('Chế độ phát triển')).toBeVisible();
    const devLink = page.getByRole('link', { name: /Mở trang đặt lại mật khẩu/i });
    await expect(devLink).toBeVisible();
    await devLink.click();

    await expect(page).toHaveURL(/\/reset-password\?token=/);
    await expect(page.locator('#reset-token')).not.toHaveValue('');

    const passwordInputs = page.locator('input[type="password"]');
    await passwordInputs.nth(0).fill('NewPass@2025');
    await passwordInputs.nth(1).fill('NewPass@2025');
    await page.getByRole('button', { name: /Đặt lại mật khẩu|Xác nhận/i }).click();

    await expect(page.getByRole('link', { name: /Đăng nhập ngay/i })).toBeVisible();
    await page.getByRole('link', { name: /Đăng nhập ngay/i }).click();

    await loginViaUi(page, { email: tempEmail, password: 'NewPass@2025' });
    await expect(page).toHaveURL(/\/student\/classes/);
  });

  test('2. Admin đăng nhập: Tổng quan, Người dùng, Lớp học & Thẩm định đề chờ duyệt', async ({ page }) => {
    await loginViaUi(page, { email: 'admin@thpt.edu.vn', password: '123456' });
    await expect(page).toHaveURL(/\/admin\/dashboard/);
    await expect(page.getByRole('heading', { name: 'Tổng quan hệ thống' })).toBeVisible();
    await expect(page.getByText('Đề chờ duyệt').first()).toBeVisible();

    // Quản lý người dùng
    await page.getByRole('link', { name: 'Người dùng' }).first().click();
    await expect(page).toHaveURL(/\/admin\/users/);
    await expect(page.getByText('hocsinh1@thpt.edu.vn')).toBeVisible();

    // Quản lý lớp học
    await page.getByRole('link', { name: 'Lớp học' }).first().click();
    await expect(page).toHaveURL(/\/admin\/classes/);
    await expect(page.getByText('LP10A1')).toBeVisible();

    // Kiểm duyệt đề chờ duyệt
    await page.getByRole('link', { name: 'Đề chờ duyệt' }).first().click();
    await expect(page).toHaveURL(/\/admin\/pending/);
    const reviewLink = page.getByRole('link', { name: /Thẩm định đề/i }).first();
    await expect(reviewLink).toBeVisible();
    await reviewLink.click();

    await expect(page).toHaveURL(/\/admin\/exams\//);
    await expect(page.getByRole('button', { name: /Phê duyệt lên Ngân hàng đề/i })).toBeVisible();
  });

  test('3. Giáo viên: Thông báo, Ngân hàng đề & Tạo đề THPT 2025 đủ 4 dạng câu hỏi', async ({ page }) => {
    await loginViaUi(page, { email: 'giaovientoan@thpt.edu.vn', password: '123456' });
    await expect(page).toHaveURL(/\/teacher\/classes/);

    // Kiểm tra chuông thông báo
    const notifBtn = page.getByRole('button', { name: 'Thông báo', exact: true });
    await expect(notifBtn).toBeVisible();
    await notifBtn.click();
    await expect(page.getByRole('dialog', { name: 'Danh sách thông báo' })).toBeVisible();
    await page.keyboard.press('Escape');

    // Kiểm tra Ngân hàng đề công khai
    await page.getByRole('link', { name: 'Ngân hàng đề' }).first().click();
    await expect(page).toHaveURL(/\/teacher\/question-bank/);
    await expect(page.getByText('Đề minh họa THPT 2025 - Toán (Hỗn hợp 4 dạng)')).toBeVisible();

    // Tạo đề mới đủ 4 dạng câu hỏi
    await page.goto('/teacher/exams/new');
    await page.locator('#exam-title').fill(createdExamTitle);
    await page.locator('#exam-grade').selectOption('Ôn thi Tốt nghiệp THPT');
    await page.locator('#exam-subject').selectOption('Toán học');

    // Giao cho lớp 12A1 - Luyện thi THPT
    const classCheckbox = page.locator('label', { hasText: '12A1 - Luyện thi THPT' }).locator('input[type="checkbox"]');
    await classCheckbox.check();

    // Tắt đảo câu hỏi & fullscreen bắt buộc để test tuần tự ổn định
    const shuffleQCheckbox = page.locator('label', { hasText: 'Đảo thứ tự câu hỏi cho mỗi học sinh' }).locator('input[type="checkbox"]');
    if (await shuffleQCheckbox.isChecked()) await shuffleQCheckbox.uncheck();
    const fullscreenCheckbox = page.locator('label', { hasText: 'Yêu cầu làm bài ở chế độ Toàn màn hình' }).locator('input[type="checkbox"]');
    if (await fullscreenCheckbox.isChecked()) await fullscreenCheckbox.uncheck();

    // Câu 1: MCQ (mặc định)
    await page.locator('#q-content-0').fill('Giá trị của $2^4$ bằng bao nhiêu?');
    await page.locator('input[aria-label="Nội dung đáp án A câu 1"]').fill('16');
    await page.locator('input[aria-label="Nội dung đáp án B câu 1"]').fill('8');
    await page.locator('input[aria-label="Nội dung đáp án C câu 1"]').fill('12');
    await page.locator('input[aria-label="Nội dung đáp án D câu 1"]').fill('32');

    // Câu 2: Đúng/Sai 4 ý (THPT 2025)
    await page.getByRole('button', { name: 'Đúng/Sai 4 ý' }).click();
    await page.locator('#q-content-1').fill('Xét tính đúng sai của các mệnh đề Toán học sau:');
    await page.locator('input[aria-label="Nội dung ý a câu 2"]').fill('$\\sqrt{9} = 3$');
    await page.locator('input[aria-label="Nội dung ý b câu 2"]').fill('$1 + 1 = 3$');
    await page.locator('input[aria-label="Nội dung ý c câu 2"]').fill('$0! = 1$');
    await page.locator('input[aria-label="Nội dung ý d câu 2"]').fill('$\\pi < 3$');
    const q2Card = page.locator('#exam-q-card-1');
    // Set a=Đúng, b=Sai, c=Đúng, d=Sai
    const trueBtns = q2Card.getByRole('button', { name: 'Đúng', exact: true });
    await trueBtns.nth(0).click();
    await trueBtns.nth(2).click();

    // Câu 3: Trả lời ngắn
    await page.getByRole('button', { name: 'Trả lời ngắn' }).click();
    await page.locator('#q-content-2').fill('Tính $5 \\div 2$ viết dưới dạng số thập phân:');
    await page.locator('#q-short-correct-2').fill('2.5');

    // Câu 4: Tự luận
    await page.getByRole('button', { name: 'Tự luận' }).click();
    await page.locator('#q-content-3').fill('Trình bày ngắn gọn định nghĩa đạo hàm tại điểm $x_0$.');
    await page.locator('#q-sample-answer-3').fill('Giới hạn hữu hạn $\\lim_{x\\to x_0} \\frac{f(x)-f(x_0)}{x-x_0}$.');

    // Lưu đề
    await page.getByRole('button', { name: 'Lưu vào Đề của tôi' }).click();
    await expect(page).toHaveURL(/\/teacher\/exams$/);

    const examRow = page.locator('tr', { hasText: createdExamTitle });
    await expect(examRow).toBeVisible();
    const resultsHref = await examRow.locator('a[href$="/results"]').getAttribute('href');
    const match = resultsHref?.match(/\/teacher\/exams\/([^/]+)\/results/);
    expect(match?.[1]).toBeTruthy();
    createdExamId = match[1];
  });

  test('4. Học sinh: Làm bài thi hỗn hợp 4 dạng THPT 2025 & Xem kết quả chờ chấm tự luận', async ({ page }) => {
    expect(createdExamId).toBeTruthy();

    await loginViaUi(page, { email: 'hocsinh1@thpt.edu.vn', password: '123456' });
    await expect(page).toHaveURL(/\/student\/classes/);

    await page.getByRole('link', { name: 'Bài kiểm tra' }).first().click();
    await expect(page).toHaveURL(/\/student\/exams/);

    const takeLink = page.locator(`a[href="/student/exams/${createdExamId}/take"]`);
    await expect(takeLink).toBeVisible();
    await takeLink.click();

    await expect(page).toHaveURL(new RegExp(`/student/exams/${createdExamId}/take`));

    // Handle fullscreen gate if active
    const enterFsBtn = page.getByRole('button', { name: /Bật Toàn màn hình/i });
    if (await enterFsBtn.isVisible().catch(() => false)) {
      await enterFsBtn.click();
    }

    // Toàn bộ 4 câu hiển thị cùng lúc để kéo xem
    await expect(page.getByText('Câu 1 / 4')).toBeVisible();
    await expect(page.getByText('Câu 4 / 4')).toBeVisible();

    // Câu 1: MCQ - chọn đáp án A (16)
    const q1Section = page.locator('section[aria-label="Câu hỏi 1"]');
    await q1Section.locator('div[role="radiogroup"] button[role="radio"]').first().click();

    // Câu 2: Đúng/Sai 4 ý
    const q2Section = page.locator('section[aria-label="Câu hỏi 2"]');
    const dungBtns = q2Section.getByRole('button', { name: 'Đúng', exact: true });
    const saiBtns = q2Section.getByRole('button', { name: 'Sai', exact: true });
    await dungBtns.nth(0).click();
    await saiBtns.nth(1).click();
    await dungBtns.nth(2).click();
    await saiBtns.nth(3).click();

    // Câu 3: Trả lời ngắn (nhập 2,5 để test chuẩn hóa 2,5 == 2.5)
    await page.locator('input[id^="short-ans-"]').fill('2,5');

    // Bấm vào ô câu 4 trên bảng bên phải để nhảy tới câu 4
    await page.locator('aside[aria-label="Danh sách câu hỏi"]').getByRole('button', { name: /^Câu 4:/ }).click();
    const q4Section = page.locator('section[aria-label="Câu hỏi 4"]');
    await expect(q4Section).toBeInViewport();
    await page.locator('textarea[id^="essay-ans-"]').fill('Đạo hàm tại x0 là giới hạn của tỉ số gia khi delta x tiến về 0.');

    // Nộp bài
    await page.locator('header').getByRole('button', { name: 'Nộp bài' }).click();
    const confirmDialog = page.getByRole('dialog');
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: 'Nộp bài' }).click();

    await expect(page).toHaveURL(/\/student\/attempts\/[^/]+\/result/);
    await expect(page.getByText(/Chờ giáo viên chấm|Chờ chấm tự luận/i).first()).toBeVisible();
  });

  test('5. Giáo viên: Xem phổ điểm, phân tích câu hỏi & Chấm điểm tự luận cho học sinh', async ({ page, request }) => {
    expect(createdExamId).toBeTruthy();

    await loginViaUi(page, { email: 'giaovientoan@thpt.edu.vn', password: '123456' });
    await expect(page).toHaveURL(/\/teacher\/classes/);

    await page.goto(`/teacher/exams/${createdExamId}/results`);
    await expect(page.getByRole('heading', { name: /Phổ điểm & Phân tích câu hay sai/i })).toBeVisible();

    const studentRow = page.locator('tr', { hasText: 'hocsinh1@thpt.edu.vn' });
    await expect(studentRow).toBeVisible();
    await studentRow.getByRole('button', { name: /Chấm \(1\)/i }).click();

    const modal = page.getByRole('dialog');
    await expect(modal).toBeVisible();
    await modal.locator('input[id^="grade-pts-"]').fill('1');
    await modal.locator('input[id^="grade-fb-"]').fill('Trình bày đúng trọng tâm.');
    await modal.getByRole('button', { name: 'Lưu điểm tự luận' }).click();

    await expect(studentRow.getByText('Đã chấm')).toBeVisible();

    // Cleanup temporary E2E exam so seeded dataset remains tidy
    const token = await page.evaluate(() => localStorage.getItem('token'));
    if (token && createdExamId) {
      await request.delete(`${API_URL}/exams/${createdExamId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
    }
  });

  test('6. Giáo viên tạo Link/QR lớp học & Học sinh mở link tự động vào lớp sau đăng nhập', async ({ page }) => {
    await loginViaUi(page, { email: 'giaovientoan@thpt.edu.vn', password: '123456' });
    await expect(page).toHaveURL(/\/teacher\/classes/);

    await page.getByRole('button', { name: 'Link và QR vào lớp 10A1' }).click();
    const qrDialog = page.getByRole('dialog');
    await expect(qrDialog).toBeVisible();
    await expect(qrDialog.locator('img[alt*="10A1"]')).toHaveAttribute('src', /^data:image\/png;base64,/);
    await expect(qrDialog.locator('input[readonly]')).toHaveValue(/\/student\/classes\?join=LP10A1$/);
    await qrDialog.getByRole('button', { name: 'Đóng hộp thoại' }).click();

    // Mở link mời lớp khi chưa đăng nhập -> đăng ký học sinh mới -> tự quay lại và tự động vào lớp KH12D1
    await page.evaluate(() => localStorage.clear());
    await page.goto('/student/classes?join=KH12D1');
    await expect(page).toHaveURL(/\/login/);

    await page.getByRole('link', { name: 'Đăng ký tài khoản' }).click();
    await expect(page).toHaveURL(/\/register/);

    await page.locator('#reg-name').fill('Học sinh QR Test');
    await page.locator('#reg-email').fill(`e2e.qr.${uniqueSuffix}@thpt.edu.vn`);
    await page.locator('#reg-password').fill('123456');
    await page.locator('#reg-confirm').fill('123456');
    await page.getByRole('button', { name: 'Tạo tài khoản' }).click();

    await expect(page).toHaveURL(/\/student\/classes$/);
    await expect(page.getByRole('link', { name: '12D1 - Khối D' })).toBeVisible();
  });

  test('7. Đề kiểm tra công khai: Học sinh chưa đăng nhập điền Họ tên, Lớp, Trường để làm bài & Giáo viên xem kết quả', async ({ page, request }) => {
    // Giáo viên tạo nhanh 1 đề công khai không cần giao lớp riêng
    await loginViaUi(page, { email: 'giaovientoan@thpt.edu.vn', password: '123456' });
    await expect(page).toHaveURL(/\/teacher\/classes/);
    const teacherToken = await page.evaluate(() => localStorage.getItem('token'));

    const pubTitle = `E2E Công khai ${uniqueSuffix}`;
    const createRes = await request.post(`${API_URL}/exams`, {
      headers: { Authorization: `Bearer ${teacherToken}` },
      data: {
        title: pubTitle,
        subject: 'Toán học',
        grade: 'Lớp 12',
        durationMinutes: 15,
        isPublic: true,
        requireFullscreen: false,
        classIds: [],
        questions: [
          {
            questionType: 'mcq',
            points: 10,
            content: '2 + 2 bằng bao nhiêu?',
            options: [
              { key: 'A', text: '3' },
              { key: 'B', text: '4' },
              { key: 'C', text: '5' },
              { key: 'D', text: '6' },
            ],
            correctAnswer: 'B',
          },
        ],
      },
    });
    expect(createRes.ok()).toBeTruthy();
    const pubExamJson = await createRes.json();
    const pubExamId = pubExamJson.exam._id;

    try {
      // Đăng xuất và truy cập trang Đề công khai với tư cách thí sinh tự do
      await page.evaluate(() => {
        localStorage.clear();
        sessionStorage.clear();
      });
      await page.goto('/login');
      await page.getByRole('link', { name: /Làm bài kiểm tra công khai/i }).click();
      await expect(page).toHaveURL(/\/public-exams$/);
      await expect(page.getByText(pubTitle)).toBeVisible();

      await page.locator(`a[href="/exams/${pubExamId}/take"]`).click();
      await expect(page).toHaveURL(new RegExp(`/exams/${pubExamId}/take$`));

      await page.locator('#guest-fullName').fill('Nguyễn Văn Tự Do');
      await page.locator('#guest-className').fill('12A5');
      await page.locator('#guest-school').fill('THPT Lê Quý Đôn');
      await page.getByRole('button', { name: 'Bắt đầu làm bài' }).click();

      await expect(page.getByText('2 + 2 bằng bao nhiêu?')).toBeVisible();
      await page.locator('div[role="radiogroup"] button[role="radio"]').nth(1).click();
      await page.locator('header').getByRole('button', { name: 'Nộp bài' }).click();
      const confirmDialog = page.getByRole('dialog');
      await expect(confirmDialog).toBeVisible();
      await confirmDialog.getByRole('button', { name: 'Nộp bài' }).click();

      await expect(page).toHaveURL(/\/attempts\/[^/]+\/result$/);
      await expect(page.getByText('Nguyễn Văn Tự Do').first()).toBeVisible();
      await expect(page.getByText('1 / 1').first()).toBeVisible();

      // Giáo viên đăng nhập lại kiểm tra bảng điểm chứa thí sinh tự do
      await loginViaUi(page, { email: 'giaovientoan@thpt.edu.vn', password: '123456' });
      await expect(page).toHaveURL(/\/teacher\/classes/);
      await page.goto(`/teacher/exams/${pubExamId}/results`);
      const guestRow = page.locator('tr', { hasText: 'Nguyễn Văn Tự Do' });
      await expect(guestRow).toBeVisible();
      await expect(guestRow.getByText('12A5')).toBeVisible();
      await expect(guestRow.getByText('THPT Lê Quý Đôn')).toBeVisible();
    } finally {
      await request.delete(`${API_URL}/exams/${pubExamId}`, {
        headers: { Authorization: `Bearer ${teacherToken}` },
      });
    }
  });

  test('8. Đăng nhập Google: Nút Google & màn hình bắt nhập Họ tên, Lớp, Trường (không tự lưu tên Google)', async ({ page }) => {
    await page.addInitScript(() => {
      window.google = {
        accounts: {
          oauth2: {
            initTokenClient: ({ callback }) => ({
              requestAccessToken: () => callback({ access_token: 'e2e-mock-access-token' }),
            }),
          },
        },
      };
    });

    await page.route('**/api/auth/google/config', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          enabled: true,
          clientId: 'e2e-client.apps.googleusercontent.com',
        }),
      });
    });

    await page.route('**/api/auth/google', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          requiresProfileCompletion: true,
          onboardingToken: 'e2e-onboarding-token',
          email: `google.e2e.${uniqueSuffix}@gmail.com`,
        }),
      });
    });

    let capturedCompletePayload = null;
    const mockGoogleUser = {
      _id: '000000000000000000000099',
      email: `google.e2e.${uniqueSuffix}@gmail.com`,
      role: 'student',
      authProvider: 'google',
      hasPassword: false,
    };

    await page.route('**/api/auth/google/complete', async (route) => {
      capturedCompletePayload = route.request().postDataJSON();
      Object.assign(mockGoogleUser, {
        fullName: capturedCompletePayload.fullName,
        role: capturedCompletePayload.role,
        className: capturedCompletePayload.className,
        school: capturedCompletePayload.school,
      });
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          token: 'e2e-mock-jwt',
          user: mockGoogleUser,
        }),
      });
    });

    await page.route('**/api/auth/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ user: mockGoogleUser }),
      });
    });

    await page.route('**/api/classes', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ classes: [] }),
      });
    });

    await page.route('**/api/notifications*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ notifications: [], unreadCount: 0 }),
      });
    });

    await page.goto('/login');
    await page.getByRole('button', { name: 'Đăng nhập với tài khoản google' }).click();
    await expect(page).toHaveURL(/\/complete-profile$/);

    // Đảm bảo ô Họ tên, Lớp, Trường khởi tạo trống (không lấy tên hiển thị từ Google)
    await expect(page.locator('#google-fullName')).toHaveValue('');
    await expect(page.locator('#google-className')).toHaveValue('');
    await expect(page.locator('#google-school')).toHaveValue('');

    // Kiểm tra bắt buộc nhập đủ Họ tên, Lớp, Trường
    await page.getByRole('button', { name: /Hoàn tất/i }).click();
    await expect(page.getByText(/Vui lòng nhập họ và tên thật/i)).toBeVisible();

    await page.locator('#google-fullName').fill('Phạm Minh Tuấn');
    await page.locator('#google-className').fill('12A3');
    await page.locator('#google-school').fill('THPT Trần Phú');
    await page.getByRole('button', { name: /Hoàn tất/i }).click();

    expect(capturedCompletePayload).toMatchObject({
      onboardingToken: 'e2e-onboarding-token',
      fullName: 'Phạm Minh Tuấn',
      className: '12A3',
      school: 'THPT Trần Phú',
      role: 'student',
    });
    await expect(page).toHaveURL(/\/student\/classes$/);
  });

  test('9. Trang chủ /: Hiển thị thương hiệu hoctapzui, bài kiểm tra công khai & nút Đăng nhập góc phải trên (bỏ các khối cũ)', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/$/);
    await expect(page).toHaveTitle(/hoctapzui/);
    await expect(page.locator('header').getByText('hoctapzui', { exact: true })).toBeVisible();
    await expect(page.getByText('Cổng học tập & thi thử trực tuyến chuẩn THPT 2025')).toHaveCount(0);
    await expect(page.getByText('Thi thử không cần đăng nhập trước')).toHaveCount(0);
    await expect(page.getByText('Thiết kế tối ưu cho học sinh và giáo viên THPT')).toHaveCount(0);
    await expect(page.getByText('Truy cập nhanh')).toHaveCount(0);
    await expect(
      page.getByRole('heading', { name: /Luyện đề thông minh, bứt phá điểm số mỗi ngày/i })
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Các bài kiểm tra công khai' })).toBeVisible();

    const headerLoginBtn = page.locator('header').getByRole('link', { name: 'Đăng nhập' });
    await expect(headerLoginBtn).toBeVisible();
    await headerLoginBtn.click();
    await expect(page).toHaveURL(/\/login$/);
  });
});

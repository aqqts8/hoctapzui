import 'dotenv/config';
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { Class } from '../src/models/Class.js';
import { Exam } from '../src/models/Exam.js';
import { Submission } from '../src/models/Submission.js';
import { Notification } from '../src/models/Notification.js';
import { signAuthToken } from '../src/middleware/auth.js';
import { gradeSubmission } from '../src/services/examEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getTestMongoUri() {
  const baseUri = process.env.MONGO_URI;
  if (!baseUri) throw new Error('MONGO_URI is required for integration tests');
  const url = new URL(baseUri);
  url.pathname = '/he_thong_thi_2025_test';
  return url.toString();
}

async function apiFetch(baseUrl, path, { method = 'GET', token, body, formData } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (formData) {
    payload = formData;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${baseUrl}${path}`, { method, headers, body: payload });
  const bytes = new Uint8Array(await res.arrayBuffer());
  const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
  let json = null;
  try { json = JSON.parse(text); } catch { json = null; }
  return { status: res.status, headers: res.headers, bytes, text, json };
}

describe('Features 2025 Integration Tests (Real Atlas Test DB)', () => {
  let server, baseUrl;
  let adminToken, teacherToken, studentToken, student2Token;
  let adminId, teacherId, studentId, student2Id;
  let classId, joinCode;

  before(async () => {
    process.env.BCRYPT_ROUNDS = '6';
    process.env.DISABLE_RATE_LIMIT = 'true';
    delete process.env.CLOUDINARY_CLOUD_NAME;
    delete process.env.CLOUDINARY_API_KEY;
    delete process.env.CLOUDINARY_API_SECRET;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
    delete process.env.GEMINI_API_KEY;
    mongoose.set('strictQuery', true);
    await mongoose.connect(getTestMongoUri());
    await Promise.all([
      Submission.deleteMany({}),
      Exam.deleteMany({}),
      Notification.deleteMany({}),
      Class.deleteMany({}),
      User.deleteMany({}),
    ]);

    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}/api`;

    // Create admin directly
    const passHash = await bcrypt.hash('Password@123', 6);
    const adminUser = await User.create({
      fullName: 'Admin 2025 Test',
      email: 'admin-2025@test.vn',
      passwordHash: passHash,
      role: 'admin',
      activeSessionId: 'admin-2025-sess',
    });
    adminToken = signAuthToken(adminUser, 'admin-2025-sess');
    adminId = String(adminUser._id);

    // Register teacher
    const tRes = await apiFetch(baseUrl, '/auth/register', {
      method: 'POST',
      body: { fullName: 'GV Test 2025', email: 'gv2025@test.vn', password: 'Password@123', role: 'teacher' },
    });
    assert.equal(tRes.status, 201);
    teacherToken = tRes.json.token;
    teacherId = tRes.json.user._id;

    // Register students
    const s1 = await apiFetch(baseUrl, '/auth/register', {
      method: 'POST',
      body: { fullName: 'HS1 2025', email: 'hs1-2025@test.vn', password: 'Password@123', role: 'student' },
    });
    studentToken = s1.json.token;
    studentId = s1.json.user._id;

    const s2 = await apiFetch(baseUrl, '/auth/register', {
      method: 'POST',
      body: { fullName: 'HS2 2025', email: 'hs2-2025@test.vn', password: 'Password@123', role: 'student' },
    });
    student2Token = s2.json.token;
    student2Id = s2.json.user._id;

    // Create class and join students
    const clsRes = await apiFetch(baseUrl, '/classes', {
      method: 'POST', token: teacherToken,
      body: { name: 'Test2025', grade: 'Lớp 12', subject: 'Toán học' },
    });
    classId = clsRes.json.class._id;
    joinCode = clsRes.json.class.joinCode;

    await apiFetch(baseUrl, '/classes/join', { method: 'POST', token: studentToken, body: { joinCode } });
    await apiFetch(baseUrl, '/classes/join', { method: 'POST', token: student2Token, body: { joinCode } });
  });

  after(async () => {
    await Promise.all([
      Submission.deleteMany({}),
      Exam.deleteMany({}),
      Notification.deleteMany({}),
      Class.deleteMany({}),
      User.deleteMany({}),
    ]);
    await mongoose.disconnect();
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  // === Forgot / Reset Password ===
  it('forgot-password returns devResetToken in dev mode and reset-password works', async () => {
    const forgotRes = await apiFetch(baseUrl, '/auth/forgot-password', {
      method: 'POST', body: { email: 'hs1-2025@test.vn' },
    });
    assert.equal(forgotRes.status, 200);
    assert.ok(forgotRes.json.devResetToken, 'dev mode should return devResetToken');
    assert.ok(forgotRes.json.devResetUrl, 'dev mode should return devResetUrl');

    // Reset with valid token
    const resetRes = await apiFetch(baseUrl, '/auth/reset-password', {
      method: 'POST', body: { token: forgotRes.json.devResetToken, newPassword: 'NewPass@456' },
    });
    assert.equal(resetRes.status, 200);

    // Can login with new password
    const loginRes = await apiFetch(baseUrl, '/auth/login', {
      method: 'POST', body: { email: 'hs1-2025@test.vn', password: 'NewPass@456' },
    });
    assert.equal(loginRes.status, 200);
    studentToken = loginRes.json.token;

    // Reset password back
    const forgot2 = await apiFetch(baseUrl, '/auth/forgot-password', {
      method: 'POST', body: { email: 'hs1-2025@test.vn' },
    });
    await apiFetch(baseUrl, '/auth/reset-password', {
      method: 'POST', body: { token: forgot2.json.devResetToken, newPassword: 'Password@123' },
    });
    const loginBack = await apiFetch(baseUrl, '/auth/login', {
      method: 'POST', body: { email: 'hs1-2025@test.vn', password: 'Password@123' },
    });
    studentToken = loginBack.json.token;
  });

  it('forgot-password with invalid token returns 400', async () => {
    const res = await apiFetch(baseUrl, '/auth/reset-password', {
      method: 'POST', body: { token: 'invalid', newPassword: 'Password@123' },
    });
    assert.equal(res.status, 400);
    assert.equal(res.json.code, 'INVALID_RESET_TOKEN');
  });

  // === Blocked User 403 ===
  it('blocked user gets 403 on login and authenticate', async () => {
    // Give student2 a valid active token BEFORE blocking
    const preBlockLogin = await apiFetch(baseUrl, '/auth/login', {
      method: 'POST', body: { email: 'hs2-2025@test.vn', password: 'Password@123' },
    });
    assert.equal(preBlockLogin.status, 200);
    const activeTokenBeforeBlock = preBlockLogin.json.token;

    // Admin blocks student2
    const blockRes = await apiFetch(baseUrl, `/admin/users/${student2Id}`, {
      method: 'PATCH', token: adminToken, body: { isBlocked: true },
    });
    assert.equal(blockRes.status, 200);
    assert.equal(blockRes.json.user.isBlocked, true);

    // Existing token on authenticate (/auth/me) should also return 403 ACCOUNT_BLOCKED
    const meBlocked = await apiFetch(baseUrl, '/auth/me', { token: activeTokenBeforeBlock });
    assert.equal(meBlocked.status, 403);
    assert.equal(meBlocked.json.code, 'ACCOUNT_BLOCKED');

    // Student2 login should 403
    const loginRes = await apiFetch(baseUrl, '/auth/login', {
      method: 'POST', body: { email: 'hs2-2025@test.vn', password: 'Password@123' },
    });
    assert.equal(loginRes.status, 403);
    assert.equal(loginRes.json.code, 'ACCOUNT_BLOCKED');

    // Unblock
    const unblock = await apiFetch(baseUrl, `/admin/users/${student2Id}`, {
      method: 'PATCH', token: adminToken, body: { isBlocked: false },
    });
    assert.equal(unblock.status, 200);
    assert.equal(unblock.json.user.isBlocked, false);

    // Login should work again
    const loginOk = await apiFetch(baseUrl, '/auth/login', {
      method: 'POST', body: { email: 'hs2-2025@test.vn', password: 'Password@123' },
    });
    assert.equal(loginOk.status, 200);
    student2Token = loginOk.json.token;
  });

  // === Notifications ===
  let notifId;
  it('notifications CRUD works (create via admin action, read, mark read)', async () => {
    // Trigger a notification by admin approving/rejecting (we'll create directly for speed)
    await Notification.create({
      userId: teacherId,
      type: 'exam_approved',
      title: 'Đề test đã duyệt',
      message: 'Thông báo test cho GV.',
      link: '/teacher/question-bank',
      isRead: false,
    });

    const listRes = await apiFetch(baseUrl, '/notifications', { token: teacherToken });
    assert.equal(listRes.status, 200);
    assert.ok(listRes.json.notifications.length >= 1);
    assert.ok(typeof listRes.json.unreadCount === 'number');
    notifId = listRes.json.notifications[0]._id;

    // Mark single read
    const markRes = await apiFetch(baseUrl, `/notifications/${notifId}/read`, {
      method: 'PATCH', token: teacherToken,
    });
    assert.equal(markRes.status, 200);
    assert.equal(markRes.json.notification.isRead, true);

    // Create another and mark all read
    await Notification.create({
      userId: teacherId, type: 'info', title: 'Test 2', message: '', isRead: false,
    });
    const markAllRes = await apiFetch(baseUrl, '/notifications/read-all', {
      method: 'PATCH', token: teacherToken,
    });
    assert.equal(markAllRes.status, 200);
    assert.equal(markAllRes.json.unreadCount, 0);
  });

  // === Local Media Upload ===
  it('uploads an image file locally and serves it back', async () => {
    // Create a minimal 1x1 PNG
    const pngHeader = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
      0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
      0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde, 0x00, 0x00, 0x00,
      0x0c, 0x49, 0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
      0x00, 0x00, 0x02, 0x00, 0x01, 0xe2, 0x21, 0xbc, 0x33, 0x00, 0x00, 0x00,
      0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
    ]);

    const boundary = '----TestBoundary' + Date.now();
    const parts = [
      `--${boundary}\r\n`,
      `Content-Disposition: form-data; name="file"; filename="test.png"\r\n`,
      `Content-Type: image/png\r\n\r\n`,
    ];
    const bodyParts = [Buffer.from(parts.join('')), pngHeader, Buffer.from(`\r\n--${boundary}--\r\n`)];
    const bodyBuffer = Buffer.concat(bodyParts);

    const uploadRes = await fetch(`${baseUrl}/uploads/media`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${teacherToken}`,
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
      },
      body: bodyBuffer,
    });
    const uploadJson = await uploadRes.json();
    assert.equal(uploadRes.status, 201);
    assert.equal(uploadJson.media.type, 'image');
    assert.ok(uploadJson.media.url);
    assert.equal(uploadJson.media.storage, 'local');

    // Fetch it back
    if (uploadJson.media.url.startsWith('/api/')) {
      const getUrl = `http://127.0.0.1:${server.address().port}${uploadJson.media.url}`;
      const getRes = await fetch(getUrl);
      assert.equal(getRes.status, 200);
      assert.ok(getRes.headers.get('content-type')?.includes('image/png'));
      assert.equal(getRes.headers.get('cross-origin-resource-policy'), 'cross-origin');
    }
  });

  // === 4-Type Exam Creation & THPT 2025 Grading ===
  let examId, attemptId;
  it('creates a mixed 4-type THPT 2025 exam', async () => {
    const createRes = await apiFetch(baseUrl, '/exams', {
      method: 'POST', token: teacherToken,
      body: {
        title: 'Đề kiểm tra hỗn hợp 2025',
        subject: 'Toán học',
        grade: 'Lớp 12',
        durationMinutes: 45,
        classIds: [classId],
        maxAttempts: 3,
        maxTabSwitches: 5,
        shuffleQuestions: false,
        shuffleOptions: false,
        allowReview: true,
        requireFullscreen: false,
        questions: [
          {
            questionType: 'mcq',
            points: 1,
            content: 'Giá trị $2^3$ bằng:',
            options: [
              { key: 'A', text: '6' },
              { key: 'B', text: '8' },
              { key: 'C', text: '9' },
              { key: 'D', text: '16' },
            ],
            correctAnswer: 'B',
          },
          {
            questionType: 'true_false',
            points: 1,
            content: 'Xét tính đúng/sai:',
            subQuestions: [
              { key: 'a', text: '$1 + 1 = 2$', isTrue: true },
              { key: 'b', text: '$2 \\times 3 = 5$', isTrue: false },
              { key: 'c', text: '$\\sqrt{4} = 2$', isTrue: true },
              { key: 'd', text: '$0! = 1$', isTrue: true },
            ],
          },
          {
            questionType: 'short_answer',
            points: 1,
            content: 'Tính $5 \\times 0,5 = ?$',
            correctText: '2.5',
            acceptedAnswers: ['2,5', '5/2'],
          },
          {
            questionType: 'essay',
            points: 2,
            content: 'Trình bày cách tính đạo hàm của $f(x) = x^2 + 3x$.',
            sampleAnswer: "$f'(x) = 2x + 3$",
          },
        ],
      },
    });
    assert.equal(createRes.status, 201);
    assert.ok(createRes.json.exam._id);
    examId = createRes.json.exam._id;
  });

  it('student starts attempt, submits with all 4 types, gets pending_manual', async () => {
    // Start attempt
    const startRes = await apiFetch(baseUrl, `/exams/${examId}/start`, {
      method: 'POST', token: studentToken, body: { classId },
    });
    assert.equal(startRes.status, 200);
    attemptId = startRes.json.attempt._id;
    const questions = startRes.json.questions;
    assert.equal(questions.length, 4);

    // Ensure attempt payload never leaks answer keys or rubrics
    for (const q of questions) {
      assert.equal(Object.hasOwn(q, 'correctAnswer'), false);
      assert.equal(Object.hasOwn(q, 'correctText'), false);
      assert.equal(Object.hasOwn(q, 'acceptedAnswers'), false);
      assert.equal(Object.hasOwn(q, 'sampleAnswer'), false);
      assert.equal(Object.hasOwn(q, 'explanation'), false);
      if (q.questionType === 'true_false') {
        for (const sq of q.subQuestions || []) {
          assert.equal(Object.hasOwn(sq, 'isTrue'), false);
        }
      }
    }

    // Build answers map
    const answers = {};
    for (const q of questions) {
      if (q.questionType === 'mcq') answers[q._id] = 'B';
      else if (q.questionType === 'true_false') answers[q._id] = { a: true, b: false, c: true, d: true };
      else if (q.questionType === 'short_answer') answers[q._id] = '2,5'; // comma variant
      else if (q.questionType === 'essay') answers[q._id] = { text: 'f\'(x) = 2x + 3', imageUrl: '' };
    }

    // Submit
    const submitRes = await apiFetch(baseUrl, `/attempts/${attemptId}/submit`, {
      method: 'POST', token: studentToken, body: { answers },
    });
    assert.equal(submitRes.status, 200);
    assert.equal(submitRes.json.attempt.status, 'submitted');
    assert.equal(submitRes.json.attempt.gradingStatus, 'pending_manual');
  });

  it('grading: true_false THPT 2025 weights (0.1/0.25/0.5/1.0) work correctly', async () => {
    // Verify all 5 THPT 2025 sub-question match thresholds: 0=0, 1=0.1, 2=0.25, 3=0.5, 4=1.0
    const tfQuestion = [
      {
        _id: '65f000000000000000009001',
        questionType: 'true_false',
        points: 1,
        subQuestions: [
          { key: 'a', text: 'a', isTrue: true },
          { key: 'b', text: 'b', isTrue: false },
          { key: 'c', text: 'c', isTrue: true },
          { key: 'd', text: 'd', isTrue: false },
        ],
      },
    ];
    const tfCases = [
      { ans: { a: false, b: true, c: false, d: true }, expectedScore: 0 },     // 0/4 -> 0%
      { ans: { a: true, b: true, c: false, d: true }, expectedScore: 1 },      // 1/4 -> 10% (0.1/1 * 10 = 1.0)
      { ans: { a: true, b: false, c: false, d: true }, expectedScore: 2.5 },   // 2/4 -> 25% (0.25/1 * 10 = 2.5)
      { ans: { a: true, b: false, c: true, d: true }, expectedScore: 5 },      // 3/4 -> 50% (0.5/1 * 10 = 5.0)
      { ans: { a: true, b: false, c: true, d: false }, expectedScore: 10 },    // 4/4 -> 100% (1.0/1 * 10 = 10.0)
    ];
    for (const tc of tfCases) {
      const g = gradeSubmission(tfQuestion, { '65f000000000000000009001': tc.ans });
      assert.equal(g.score, tc.expectedScore);
    }

    // The student got 4/4 correct on true_false in HTTP attempt -> 100% = 1 point
    const resultRes = await apiFetch(baseUrl, `/attempts/${attemptId}/result`, {
      token: studentToken,
    });
    assert.equal(resultRes.status, 200);
    const tfDetail = resultRes.json.details.find((d) => d.questionType === 'true_false');
    assert.ok(tfDetail, 'true_false detail should exist');
    assert.equal(tfDetail.earnedPoints, 1); // 4/4 = 100%
    assert.equal(tfDetail.isCorrect, true);
    assert.equal(tfDetail.matchCount, 4);
  });

  it('grading: short_answer normalizes 2,5 == 2.5', async () => {
    const resultRes = await apiFetch(baseUrl, `/attempts/${attemptId}/result`, {
      token: studentToken,
    });
    const saDetail = resultRes.json.details.find((d) => d.questionType === 'short_answer');
    assert.ok(saDetail, 'short_answer detail should exist');
    assert.equal(saDetail.earnedPoints, 1);
    assert.equal(saDetail.isCorrect, true);
  });

  it('essay starts with 0 earned, teacher manual grades it', async () => {
    const resultRes = await apiFetch(baseUrl, `/attempts/${attemptId}/result`, {
      token: studentToken,
    });
    const essayDetail = resultRes.json.details.find((d) => d.questionType === 'essay');
    assert.ok(essayDetail, 'essay detail should exist');
    assert.equal(essayDetail.earnedPoints, 0); // not graded yet
    assert.equal(essayDetail.isManuallyGraded, false);

    // Teacher manually grades
    const gradeRes = await apiFetch(baseUrl, `/attempts/${attemptId}/manual-grade`, {
      method: 'PATCH', token: teacherToken,
      body: {
        grades: {
          [essayDetail._id]: { earnedPoints: 1.5, feedback: 'Khá tốt, thiếu giải thích chi tiết.' },
        },
      },
    });
    assert.equal(gradeRes.status, 200);
    assert.equal(gradeRes.json.attempt.gradingStatus, 'graded');
    assert.ok(gradeRes.json.attempt.score > 0);

    // Student can see the feedback
    const afterRes = await apiFetch(baseUrl, `/attempts/${attemptId}/result`, {
      token: studentToken,
    });
    const gradedEssay = afterRes.json.details.find((d) => d.questionType === 'essay');
    assert.equal(gradedEssay.earnedPoints, 1.5);
    assert.equal(gradedEssay.isManuallyGraded, true);
    assert.ok(gradedEssay.manualFeedback.includes('Khá tốt'));
  });

  // === Score histogram & question analytics ===
  it('exam results include scoreDistribution and questionAnalytics', async () => {
    const resRes = await apiFetch(baseUrl, `/exams/${examId}/results`, {
      token: teacherToken,
    });
    assert.equal(resRes.status, 200);
    assert.ok(Array.isArray(resRes.json.scoreDistribution));
    assert.equal(resRes.json.scoreDistribution.length, 5);
    assert.ok(Array.isArray(resRes.json.questionAnalytics));
    assert.ok(resRes.json.questionAnalytics.length >= 4);
    for (const qa of resRes.json.questionAnalytics) {
      assert.ok(qa.questionType);
      assert.ok(typeof qa.correctRate === 'number');
    }
  });

  // === Admin overview / users / classes ===
  it('admin overview returns comprehensive stats', async () => {
    const ovRes = await apiFetch(baseUrl, '/admin/overview', { token: adminToken });
    assert.equal(ovRes.status, 200);
    assert.ok(ovRes.json.users.total >= 4);
    assert.ok(typeof ovRes.json.classesCount === 'number');
    assert.ok(typeof ovRes.json.submissionsCount === 'number');
    assert.ok(ovRes.json.exams);
    assert.ok(typeof ovRes.json.exams.total === 'number');
  });

  it('admin users endpoint works with filters', async () => {
    const allRes = await apiFetch(baseUrl, '/admin/users', { token: adminToken });
    assert.equal(allRes.status, 200);
    assert.ok(allRes.json.users.length >= 4);

    const teacherFilter = await apiFetch(baseUrl, '/admin/users?role=teacher', { token: adminToken });
    assert.equal(teacherFilter.status, 200);
    for (const u of teacherFilter.json.users) {
      assert.equal(u.role, 'teacher');
    }

    const searchRes = await apiFetch(baseUrl, '/admin/users?search=hs1-2025', { token: adminToken });
    assert.equal(searchRes.status, 200);
    assert.ok(searchRes.json.users.length >= 1);
  });

  it('admin classes endpoint lists classes and delete pulls classId from exams', async () => {
    const clsRes = await apiFetch(baseUrl, '/admin/classes', { token: adminToken });
    assert.equal(clsRes.status, 200);
    assert.ok(clsRes.json.classes.length >= 1);
    const cls = clsRes.json.classes.find((c) => c.name === 'Test2025');
    assert.ok(cls);
    assert.ok(typeof cls.studentsCount === 'number');
    assert.ok(cls.teacher);

    const delRes = await apiFetch(baseUrl, `/admin/classes/${cls._id}`, {
      method: 'DELETE',
      token: adminToken,
    });
    assert.equal(delRes.status, 200);

    const updatedExam = await Exam.findById(examId).lean();
    assert.equal(updatedExam.classIds.map(String).includes(String(cls._id)), false);
  });
});

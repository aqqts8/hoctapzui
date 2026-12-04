import 'dotenv/config';
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { Class } from '../src/models/Class.js';
import { Exam } from '../src/models/Exam.js';
import { Question } from '../src/models/Question.js';
import { Submission } from '../src/models/Submission.js';
import { signAuthToken } from '../src/middleware/auth.js';

function getIsolatedAdminTestMongoUri() {
  const baseUri = process.env.MONGO_URI;
  if (!baseUri) {
    throw new Error('MONGO_URI is required for integration tests');
  }
  const url = new URL(baseUri);
  url.pathname = '/he_thong_thi_admin_test';
  return url.toString();
}

async function apiFetch(baseUrl, path, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${baseUrl}${path}`, { method, headers, body: payload });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text };
}

describe('Admin Approval Workflow, Ngân hàng đề & Duplicate Detection Integration Tests', () => {
  let server;
  let baseUrl;
  let adminToken;
  let teacher1Token;
  let teacher2Token;
  let teacher2ClassId;
  let examId;

  before(async () => {
    process.env.BCRYPT_ROUNDS = '6';
    process.env.DISABLE_RATE_LIMIT = 'true';
    mongoose.set('strictQuery', true);
    await mongoose.connect(getIsolatedAdminTestMongoUri());
    await Promise.all([
      Submission.deleteMany({}),
      Exam.deleteMany({}),
      Question.deleteMany({}),
      Class.deleteMany({}),
      User.deleteMany({}),
    ]);

    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}/api`;

    const passHash = await bcrypt.hash('Password@123', 6);
    const adminUser = await User.create({
      fullName: 'Quản trị viên Test',
      email: 'admin-test@thpt.test.vn',
      passwordHash: passHash,
      role: 'admin',
      activeSessionId: 'admin-sess-1',
    });
    adminToken = signAuthToken(adminUser, 'admin-sess-1');

    const [t1Res, t2Res] = await Promise.all([
      apiFetch(baseUrl, '/auth/register', {
        method: 'POST',
        body: {
          fullName: 'Giáo viên Tác giả',
          email: 't1-admin-wf@thpt.test.vn',
          password: 'Password@123',
          role: 'teacher',
        },
      }),
      apiFetch(baseUrl, '/auth/register', {
        method: 'POST',
        body: {
          fullName: 'Giáo viên Khai thác',
          email: 't2-admin-wf@thpt.test.vn',
          password: 'Password@123',
          role: 'teacher',
        },
      }),
    ]);
    teacher1Token = t1Res.json.token;
    teacher2Token = t2Res.json.token;

    const clsRes = await apiFetch(baseUrl, '/classes', {
      method: 'POST',
      token: teacher2Token,
      body: { name: '12A9', grade: 'Lớp 12', subject: 'Toán học' },
    });
    teacher2ClassId = clsRes.json.class._id;

    // Seed 1 existing system question in Toán học for bank duplicate checks
    await Question.create({
      content: 'Tích phân của $\\cos x\\,dx$ trên khoảng bất kỳ bằng:',
      options: [
        { key: 'A', text: '$\\sin x + C$' },
        { key: 'B', text: '$-\\sin x + C$' },
        { key: 'C', text: '$\\cos x + C$' },
        { key: 'D', text: '$-\\cos x + C$' },
      ],
      correctAnswer: 'A',
      subject: 'Toán học',
      grade: 'Lớp 12',
      difficulty: 'nhan_biet',
      scope: 'system',
      seedKey: 'test-admin-wf-toan-1',
    });
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    await Promise.all([
      Submission.deleteMany({}),
      Exam.deleteMany({}),
      Question.deleteMany({}),
      Class.deleteMany({}),
      User.deleteMany({}),
    ]);
    await mongoose.disconnect();
  });

  it('prevents self-registering as admin and blocks teachers from /api/admin endpoints', async () => {
    const regAdmin = await apiFetch(baseUrl, '/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Fake Admin',
        email: 'fake@thpt.test.vn',
        password: 'Password@123',
        role: 'admin',
      },
    });
    assert.equal(regAdmin.status, 400);

    const tAdmin = await apiFetch(baseUrl, '/admin/exams', { token: teacher1Token });
    assert.equal(tAdmin.status, 403);
  });

  it('runs duplicate detection, locks pending/approved edits, supports reject -> fix -> approve, public bank clone, and admin removal', async () => {
    const qUnique = {
      content: 'Thể tích khối lập phương cạnh $a = 3$ bằng bao nhiêu?',
      options: [
        { key: 'A', text: '$9$' },
        { key: 'B', text: '$18$' },
        { key: 'C', text: '$27$' },
        { key: 'D', text: '$81$' },
      ],
      correctAnswer: 'C',
      explanation: '$V = a^3 = 3^3 = 27$.',
    };
    const qBankDup = {
      content: '<p>TÍCH PHÂN   của $\\cos x\\,dx$ trên khoảng bất kỳ bằng!</p>',
      options: [
        { key: 'A', text: '$\\sin x + C$' },
        { key: 'B', text: '$-\\sin x + C$' },
        { key: 'C', text: '$\\cos x + C$' },
        { key: 'D', text: '$-\\cos x + C$' },
      ],
      correctAnswer: 'A',
    };

    // 1. Live duplicate check catches bank duplicate & internal duplicate
    const dupCheck = await apiFetch(baseUrl, '/exams/check-duplicates', {
      method: 'POST',
      token: teacher1Token,
      body: { subject: 'Toán học', questions: [qUnique, qUnique, qBankDup] },
    });
    assert.equal(dupCheck.status, 200);
    assert.equal(dupCheck.json.report.internalDuplicateCount, 1);
    assert.equal(dupCheck.json.report.bankDuplicateCount, 1);

    // 2. Teacher creates private exam (with 0 classes allowed as draft in Đề của tôi)
    const createRes = await apiFetch(baseUrl, '/exams', {
      method: 'POST',
      token: teacher1Token,
      body: {
        title: 'Đề kiểm tra Tổ hợp & Khối đa diện 12',
        subject: 'Toán học',
        grade: 'Lớp 12',
        durationMinutes: 30,
        classIds: [],
        questions: [qUnique, qBankDup],
      },
    });
    assert.equal(createRes.status, 201);
    assert.equal(createRes.json.exam.status, 'private');
    examId = createRes.json.exam._id;

    // 3. Teacher submits to Ngân hàng đề -> status becomes pending + duplicateReport saved
    const submitRes = await apiFetch(baseUrl, `/exams/${examId}/submit-review`, {
      method: 'POST',
      token: teacher1Token,
    });
    assert.equal(submitRes.status, 200);
    assert.equal(submitRes.json.exam.status, 'pending');
    assert.equal(submitRes.json.duplicateReport.bankDuplicateCount, 1);

    // 4. Direct edit locked while pending
    const lockedPut = await apiFetch(baseUrl, `/exams/${examId}`, {
      method: 'PUT',
      token: teacher1Token,
      body: { title: 'Sửa trực tiếp lúc chờ duyệt' },
    });
    assert.equal(lockedPut.status, 400);
    assert.equal(lockedPut.json.code, 'BANK_EXAM_LOCKED');

    // 5. Admin inspects detail & liveDuplicateReport, rejects without reason -> 400, then rejects with reason
    const adminDetail = await apiFetch(baseUrl, `/admin/exams/${examId}`, { token: adminToken });
    assert.equal(adminDetail.status, 200);
    assert.equal(adminDetail.json.liveDuplicateReport.bankDuplicateCount, 1);

    const badReject = await apiFetch(baseUrl, `/admin/exams/${examId}/reject`, {
      method: 'POST',
      token: adminToken,
      body: { reason: '' },
    });
    assert.equal(badReject.status, 400);

    const rejectRes = await apiFetch(baseUrl, `/admin/exams/${examId}/reject`, {
      method: 'POST',
      token: adminToken,
      body: { reason: 'Có câu trùng với Ngân hàng đề, vui lòng thay câu mới.' },
    });
    assert.equal(rejectRes.status, 200);
    assert.equal(rejectRes.json.exam.status, 'rejected');

    // 6. Teacher fixes rejected exam (removes duplicate) and resubmits
    const fixRes = await apiFetch(baseUrl, `/exams/${examId}`, {
      method: 'PUT',
      token: teacher1Token,
      body: { questions: [qUnique] },
    });
    assert.equal(fixRes.status, 200);

    const resubmitRes = await apiFetch(baseUrl, `/exams/${examId}/submit-review`, {
      method: 'POST',
      token: teacher1Token,
    });
    assert.equal(resubmitRes.status, 200);
    assert.equal(resubmitRes.json.duplicateReport.hasDuplicates, false);

    // 7. Admin approves exam -> appears in public /exams/bank, locked against teacher delete
    const approveRes = await apiFetch(baseUrl, `/admin/exams/${examId}/approve`, {
      method: 'POST',
      token: adminToken,
    });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.json.exam.status, 'approved');

    const t1DeleteApproved = await apiFetch(baseUrl, `/exams/${examId}`, {
      method: 'DELETE',
      token: teacher1Token,
    });
    assert.equal(t1DeleteApproved.status, 403);

    const bankListRes = await apiFetch(baseUrl, '/exams/bank?subject=To%C3%A1n%20h%E1%BB%8Dc', {
      token: teacher2Token,
    });
    assert.equal(bankListRes.status, 200);
    assert.ok(bankListRes.json.exams.some((e) => String(e._id) === String(examId)));

    // 8. Teacher 2 clones approved bank exam directly into their Đề của tôi & assigns to class
    const cloneFromBank = await apiFetch(baseUrl, `/exams/${examId}/clone`, {
      method: 'POST',
      token: teacher2Token,
      body: {
        title: 'Đề giao lớp 12A9 từ Ngân hàng đề',
        classIds: [teacher2ClassId],
      },
    });
    assert.equal(cloneFromBank.status, 201);
    assert.equal(cloneFromBank.json.exam.status, 'private');
    assert.equal(cloneFromBank.json.exam.classIds.length, 1);

    // 9. Admin removes violating approved exam from Ngân hàng đề
    const removeBankRes = await apiFetch(baseUrl, `/admin/exams/${examId}/remove-from-bank`, {
      method: 'POST',
      token: adminToken,
      body: { reason: 'Phát hiện lỗi biên tập sau khi xuất bản.' },
    });
    assert.equal(removeBankRes.status, 200);
    assert.equal(removeBankRes.json.exam.status, 'rejected');

    const bankListAfter = await apiFetch(baseUrl, '/exams/bank?subject=To%C3%A1n%20h%E1%BB%8Dc', {
      token: teacher2Token,
    });
    assert.equal(
      bankListAfter.json.exams.some((e) => String(e._id) === String(examId)),
      false
    );
  });
});


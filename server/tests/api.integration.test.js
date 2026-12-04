import 'dotenv/config';
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { Class } from '../src/models/Class.js';
import { Exam } from '../src/models/Exam.js';
import { Submission } from '../src/models/Submission.js';

function getTestMongoUri() {
  const baseUri = process.env.MONGO_URI;
  if (!baseUri) {
    throw new Error('MONGO_URI is required for integration tests');
  }
  const url = new URL(baseUri);
  url.pathname = '/he_thong_thi_test';
  return url.toString();
}

async function apiFetch(baseUrl, path, { method = 'GET', token, body, headers = {} } = {}) {
  const reqHeaders = { ...headers };
  if (token) reqHeaders.Authorization = `Bearer ${token}`;
  if (body !== undefined) reqHeaders['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: reqHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const bytes = new Uint8Array(await res.arrayBuffer());
  const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, bytes, text, json };
}

describe('API Integration Tests (Real Atlas Test DB)', () => {
  let server;
  let baseUrl;
  let teacherToken;
  let studentToken;
  let student2Token;
  let teacherId;
  let studentId;
  let student2Id;
  let classId;
  let joinCode;
  let examId;
  let attemptId;

  before(async () => {
    process.env.BCRYPT_ROUNDS = '6';
    process.env.DISABLE_RATE_LIMIT = 'true';
    mongoose.set('strictQuery', true);
    await mongoose.connect(getTestMongoUri());
    await Promise.all([
      Submission.deleteMany({}),
      Exam.deleteMany({}),
      Class.deleteMany({}),
      User.deleteMany({}),
    ]);

    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}/api`;
  });

  after(async () => {
    await Promise.all([
      Submission.deleteMany({}),
      Exam.deleteMany({}),
      Class.deleteMany({}),
      User.deleteMany({}),
    ]);
    await mongoose.disconnect();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('rejects malformed ObjectIds cleanly with 400 and enforces CORS allowlist', async () => {
    const res = await apiFetch(baseUrl, '/classes/not-an-id', {
      headers: { Origin: 'http://localhost:5173' },
    });
    // Unauthenticated hits 401 first; let's also check health CORS header
    assert.equal(res.status, 401);
    assert.equal(res.headers.get('access-control-allow-origin'), 'http://localhost:5173');

    const badOrigin = await apiFetch(baseUrl, '/health', {
      headers: { Origin: 'http://evil.example.com' },
    });
    assert.equal(badOrigin.status, 403);
  });

  it('registers teacher & students without leaking passwordHash', async () => {
    const tRes = await apiFetch(baseUrl, '/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Giáo viên Test',
        email: 'teacher.test@thpt.test.vn',
        password: 'Password@123',
        role: 'teacher',
        school: 'THPT Test',
      },
    });
    assert.equal(tRes.status, 201);
    assert.ok(tRes.json.token);
    assert.equal(Object.hasOwn(tRes.json.user, 'passwordHash'), false);
    teacherToken = tRes.json.token;
    teacherId = tRes.json.user._id;

    const s1Res = await apiFetch(baseUrl, '/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Học sinh 1',
        email: 'student1.test@thpt.test.vn',
        password: 'Password@123',
        role: 'student',
      },
    });
    assert.equal(s1Res.status, 201);
    assert.equal(Object.hasOwn(s1Res.json.user, 'passwordHash'), false);
    studentToken = s1Res.json.token;
    studentId = s1Res.json.user._id;

    const s2Res = await apiFetch(baseUrl, '/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Học sinh 2',
        email: 'student2.test@thpt.test.vn',
        password: 'Password@123',
        role: 'student',
      },
    });
    assert.equal(s2Res.status, 201);
    student2Token = s2Res.json.token;
    student2Id = s2Res.json.user._id;

    const meRes = await apiFetch(baseUrl, '/auth/me', { token: studentToken });
    assert.equal(meRes.status, 200);
    assert.equal(Object.hasOwn(meRes.json.user, 'passwordHash'), false);
  });

  it('returns 400 on invalid ObjectIds when authenticated', async () => {
    const r1 = await apiFetch(baseUrl, '/classes/not-an-id', { token: teacherToken });
    assert.equal(r1.status, 400);
    assert.equal(r1.json.message, 'Mã định danh không hợp lệ.');

    const r2 = await apiFetch(baseUrl, '/exams/123/start', { token: studentToken });
    assert.equal(r2.status, 400);
    assert.equal(r2.json.message, 'Mã định danh không hợp lệ.');
  });

  it('creates class, joins via 6-char code, and hides classmates PII from students', async () => {
    const cRes = await apiFetch(baseUrl, '/classes', {
      method: 'POST',
      token: teacherToken,
      body: { name: 'Toán 12A', subject: 'Toán' },
    });
    assert.equal(cRes.status, 201);
    assert.match(cRes.json.class.joinCode, /^[A-Z0-9]{6}$/);
    classId = cRes.json.class._id;
    joinCode = cRes.json.class.joinCode;

    const j1 = await apiFetch(baseUrl, '/classes/join', {
      method: 'POST',
      token: studentToken,
      body: { joinCode },
    });
    assert.equal(j1.status, 200);

    const j2 = await apiFetch(baseUrl, '/classes/join', {
      method: 'POST',
      token: student2Token,
      body: { joinCode },
    });
    assert.equal(j2.status, 200);

    const studentView = await apiFetch(baseUrl, `/classes/${classId}`, { token: studentToken });
    assert.equal(studentView.status, 200);
    assert.equal(studentView.json.class.studentsCount, 2);
    assert.equal(studentView.json.class.students, undefined);
  });

  it('parses text, creates exam, and NEVER leaks questions or answers to students', async () => {
    const parseRes = await apiFetch(baseUrl, '/exams/parse-text', {
      method: 'POST',
      token: teacherToken,
      body: {
        rawText: `Câu 1: 1 + 1 bằng mấy?
A. 1
*B. 2
C. 3
D. 4

Câu 2: 2 x 3 bằng mấy?
A. 5
B. 6
C. 7
D. 8
Đáp án: B`,
      },
    });
    assert.equal(parseRes.status, 200);
    assert.equal(parseRes.json.questions.length, 2);

    const examRes = await apiFetch(baseUrl, '/exams', {
      method: 'POST',
      token: teacherToken,
      body: {
        title: 'Đề kiểm tra thử',
        classIds: [classId],
        durationMinutes: 10,
        maxAttempts: 2,
        maxTabSwitches: 1,
        shuffleQuestions: true,
        shuffleOptions: true,
        allowReview: false,
        questions: parseRes.json.questions,
      },
    });
    assert.equal(examRes.status, 201);
    examId = examRes.json.exam._id;

    const listRes = await apiFetch(baseUrl, '/exams', { token: studentToken });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.json.exams.length, 1);
    assert.equal(listRes.json.exams[0].status, 'Chưa làm');
    assert.equal(listRes.json.exams[0].questions, undefined);

    const detailRes = await apiFetch(baseUrl, `/exams/${examId}`, { token: studentToken });
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.json.exam.questions, undefined);
    assert.equal(JSON.stringify(detailRes.json).includes('correctAnswer'), false);
  });

  it('starts exam with frozen order, saves progress, grades on server, blocks answer leak when allowReview=false, and locks questions', async () => {
    const start1 = await apiFetch(baseUrl, `/exams/${examId}/start`, {
      method: 'GET',
      token: studentToken,
    });
    assert.equal(start1.status, 200);
    assert.equal(start1.json.questions.length, 2);
    assert.equal(JSON.stringify(start1.json).includes('correctAnswer'), false);
    assert.equal(JSON.stringify(start1.json).includes('explanation'), false);
    attemptId = start1.json.attempt._id;

    // Resuming (F5) preserves exact order
    const start2 = await apiFetch(baseUrl, `/exams/${examId}/start`, {
      method: 'POST',
      token: studentToken,
    });
    assert.equal(start2.status, 200);
    assert.equal(start2.json.attempt._id, attemptId);
    assert.deepEqual(start2.json.questions, start1.json.questions);

    // Save partial answers
    const q1Id = start1.json.questions[0]._id;
    const progressRes = await apiFetch(baseUrl, `/attempts/${attemptId}/progress`, {
      method: 'PATCH',
      token: studentToken,
      body: { answers: { [q1Id]: 'B' }, flaggedQuestions: [q1Id] },
    });
    assert.equal(progressRes.status, 200);
    assert.ok(progressRes.json.savedAt);

    // Question edits are now locked because Submission exists
    const lockEditRes = await apiFetch(baseUrl, `/exams/${examId}`, {
      method: 'PUT',
      token: teacherToken,
      body: {
        title: 'Đề đã đổi tên',
        durationMinutes: 15,
        questions: [
          {
            content: 'Câu hỏi bị sửa?',
            options: [
              { key: 'A', text: '1' },
              { key: 'B', text: '2' },
              { key: 'C', text: '3' },
              { key: 'D', text: '4' },
            ],
            correctAnswer: 'A',
          },
        ],
      },
    });
    assert.equal(lockEditRes.status, 400);

    // Settings-only edit succeeds
    const settingsEditRes = await apiFetch(baseUrl, `/exams/${examId}`, {
      method: 'PUT',
      token: teacherToken,
      body: { title: 'Đề kiểm tra thử (Cập nhật)', durationMinutes: 15 },
    });
    assert.equal(settingsEditRes.status, 200);

    // Submit and verify allowReview=false hides details from student
    const submitRes = await apiFetch(baseUrl, `/attempts/${attemptId}/submit`, {
      method: 'POST',
      token: studentToken,
      body: {},
    });
    assert.equal(submitRes.status, 200);
    assert.equal(submitRes.json.attempt.score, 5);
    assert.equal(submitRes.json.details, undefined);

    const studentResultRes = await apiFetch(baseUrl, `/attempts/${attemptId}/result`, {
      token: studentToken,
    });
    assert.equal(studentResultRes.status, 200);
    assert.equal(studentResultRes.json.details, undefined);

    // Teacher CAN see details
    const teacherResultRes = await apiFetch(baseUrl, `/attempts/${attemptId}/result`, {
      token: teacherToken,
    });
    assert.equal(teacherResultRes.status, 200);
    assert.equal(teacherResultRes.json.details.length, 2);
  });

  it('auto-submits when tabSwitchCount exceeds maxTabSwitches (deduplicated within 1500ms)', async () => {
    const startRes = await apiFetch(baseUrl, `/exams/${examId}/start`, {
      method: 'POST',
      token: student2Token,
    });
    assert.equal(startRes.status, 200);
    const s2AttemptId = startRes.json.attempt._id;

    // First tab switch: count=1 <= maxTabSwitches=1 -> warn only
    const ts1 = await apiFetch(baseUrl, `/attempts/${s2AttemptId}/tab-switch`, {
      method: 'POST',
      token: student2Token,
      body: { reason: 'visibilitychange' },
    });
    assert.equal(ts1.status, 200);
    assert.equal(ts1.json.autoSubmitted, false);
    assert.equal(ts1.json.tabSwitchCount, 1);

    // Immediate duplicate within 1500ms -> deduplicated
    const tsDup = await apiFetch(baseUrl, `/attempts/${s2AttemptId}/tab-switch`, {
      method: 'POST',
      token: student2Token,
      body: { reason: 'window.blur' },
    });
    assert.equal(tsDup.status, 200);
    assert.equal(tsDup.json.deduplicated, true);
    assert.equal(tsDup.json.tabSwitchCount, 1);

    // Simulate > 1500ms elapsed for second distinct tab switch -> count=2 > 1 -> autoSubmit!
    await Submission.findByIdAndUpdate(s2AttemptId, {
      $set: { lastTabSwitchAt: new Date(Date.now() - 2000) },
    });
    const ts2 = await apiFetch(baseUrl, `/attempts/${s2AttemptId}/tab-switch`, {
      method: 'POST',
      token: student2Token,
      body: { reason: 'visibilitychange' },
    });
    assert.equal(ts2.status, 200);
    assert.equal(ts2.json.autoSubmitted, true);
    assert.equal(ts2.json.tabSwitchCount, 2);
    assert.equal(ts2.json.attempt.autoSubmitReason, 'tab_switch_limit');
  });

  it('auto-finalizes expired attempt with 409 on progress save and exposes teacher results stats', async () => {
    // Student 1 has maxAttempts=2, used 1 so far; start attempt #2 and expire its deadline
    const start2 = await apiFetch(baseUrl, `/exams/${examId}/start`, {
      method: 'POST',
      token: studentToken,
    });
    assert.equal(start2.status, 200);
    const expiredAttemptId = start2.json.attempt._id;

    await Submission.findByIdAndUpdate(expiredAttemptId, {
      $set: { effectiveDeadline: new Date(Date.now() - 5000) },
    });

    const patchExpired = await apiFetch(baseUrl, `/attempts/${expiredAttemptId}/progress`, {
      method: 'PATCH',
      token: studentToken,
      body: { answers: { [start2.json.questions[0]._id]: 'B' } },
    });
    assert.equal(patchExpired.status, 409);
    assert.equal(patchExpired.json.autoSubmitted, true);
    assert.equal(patchExpired.json.attempt.autoSubmitReason, 'timeout');

    const resultsRes = await apiFetch(baseUrl, `/exams/${examId}/results?classId=${classId}`, {
      token: teacherToken,
    });
    assert.equal(resultsRes.status, 200);
    assert.equal(resultsRes.json.summary.totalStudents, 2);
    assert.equal(resultsRes.json.summary.submittedCount, 2);
  });

  it('exports CSV with UTF-8 BOM and preserves submissions when removing student from class', async () => {
    const csvRes = await apiFetch(baseUrl, `/exams/${examId}/results/export`, {
      token: teacherToken,
    });
    assert.equal(csvRes.status, 200);
    assert.deepEqual([...csvRes.bytes.slice(0, 3)], [0xef, 0xbb, 0xbf]);
    assert.ok(csvRes.text.startsWith('\uFEFF'));
    assert.ok(csvRes.text.includes('STT,Họ và tên,Email,Lớp,Trạng thái,Điểm (thang 10)'));

    const gradebookRes = await apiFetch(baseUrl, `/classes/${classId}/gradebook/export`, {
      token: teacherToken,
    });
    assert.equal(gradebookRes.status, 200);
    assert.deepEqual([...gradebookRes.bytes.slice(0, 3)], [0xef, 0xbb, 0xbf]);
    assert.ok(gradebookRes.text.startsWith('\uFEFF'));

    const removeRes = await apiFetch(baseUrl, `/classes/${classId}/students/${studentId}`, {
      method: 'DELETE',
      token: teacherToken,
    });
    assert.equal(removeRes.status, 200);

    const preservedCount = await Submission.countDocuments({ studentId });
    assert.equal(preservedCount, 2);
  });

  it('clones an exam cleanly with "(Bản sao)" title and zero attempts', async () => {
    const cloneRes = await apiFetch(baseUrl, `/exams/${examId}/clone`, {
      method: 'POST',
      token: teacherToken,
    });
    assert.equal(cloneRes.status, 201);
    assert.match(cloneRes.json.exam.title, /\(Bản sao\)$/);
    assert.equal(cloneRes.json.exam.hasAttempts, false);
  });
});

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
  url.pathname = '/he_thong_thi_public_guest_test';
  return url.toString();
}

async function apiFetch(baseUrl, path, { method = 'GET', token, guestToken, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (guestToken) headers['X-Guest-Token'] = guestToken;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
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
  return { status: res.status, text, json };
}

describe('Public Exams & Unauthenticated Guest Flow Tests', () => {
  let server;
  let baseUrl;
  let teacherToken;
  let studentToken;
  let privateExamId;
  let publicExamId;
  let qMcqId;
  let qEssayId;
  let guest1AttemptId;
  let guest1Token;
  let guest2AttemptId;
  let guest2Token;

  before(async () => {
    process.env.BCRYPT_ROUNDS = '6';
    process.env.DISABLE_RATE_LIMIT = 'true';
    mongoose.set('strictQuery', true);
    await mongoose.connect(getTestMongoUri());
    await Submission.syncIndexes();
    await Promise.all([
      Submission.deleteMany({}),
      Exam.deleteMany({}),
      Class.deleteMany({}),
      User.deleteMany({}),
    ]);

    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/api`;

    const tReg = await apiFetch(baseUrl, '/auth/register', {
      method: 'POST',
      body: {
        fullName: 'GV Công Khai',
        email: 'gv.public@thpt.test.vn',
        password: 'Password@123',
        role: 'teacher',
        school: 'THPT Mẫu',
      },
    });
    assert.equal(tReg.status, 201);
    teacherToken = tReg.json.token;

    const sReg = await apiFetch(baseUrl, '/auth/register', {
      method: 'POST',
      body: {
        fullName: 'HS Tự Do Có Tài Khoản',
        email: 'hs.external@thpt.test.vn',
        password: 'Password@123',
        role: 'student',
        school: 'THPT Ngoài',
      },
    });
    assert.equal(sReg.status, 201);
    studentToken = sReg.json.token;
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

  it('creates private and public exams and lists only public exams without leaking answers', async () => {
    const privRes = await apiFetch(baseUrl, '/exams', {
      method: 'POST',
      token: teacherToken,
      body: {
        title: 'Đề nội bộ kín',
        subject: 'Toán học',
        grade: 'Lớp 12',
        durationMinutes: 30,
        isPublic: false,
        questions: [
          {
            questionType: 'mcq',
            content: '1 + 1 = ?',
            options: [
              { key: 'A', text: '1' },
              { key: 'B', text: '2' },
              { key: 'C', text: '3' },
              { key: 'D', text: '4' },
            ],
            correctAnswer: 'B',
          },
        ],
      },
    });
    assert.equal(privRes.status, 201);
    assert.equal(privRes.json.exam.isPublic, false);
    privateExamId = privRes.json.exam._id;

    const pubRes = await apiFetch(baseUrl, '/exams', {
      method: 'POST',
      token: teacherToken,
      body: {
        title: 'Đề luyện tập THPT Công khai',
        subject: 'Toán học',
        grade: 'Lớp 12',
        durationMinutes: 45,
        isPublic: true,
        requireFullscreen: false,
        classIds: [],
        questions: [
          {
            questionType: 'mcq',
            points: 6,
            content: '2 + 3 = ?',
            options: [
              { key: 'A', text: '4' },
              { key: 'B', text: '5' },
              { key: 'C', text: '6' },
              { key: 'D', text: '7' },
            ],
            correctAnswer: 'B',
          },
          {
            questionType: 'essay',
            points: 4,
            content: 'Trình bày định nghĩa hàm số đồng biến.',
            sampleAnswer: 'Hàm số tăng khi x tăng.',
          },
        ],
      },
    });
    assert.equal(pubRes.status, 201);
    assert.equal(pubRes.json.exam.isPublic, true);
    publicExamId = pubRes.json.exam._id;
    qMcqId = String(pubRes.json.exam.questions[0]._id);
    qEssayId = String(pubRes.json.exam.questions[1]._id);

    const catalogRes = await apiFetch(baseUrl, '/exams/public');
    assert.equal(catalogRes.status, 200);
    assert.equal(catalogRes.json.exams.length, 1);
    assert.equal(catalogRes.json.exams[0]._id, publicExamId);
    assert.equal(catalogRes.json.exams[0].questions, undefined);
    assert.equal(catalogRes.json.exams[0].totalQuestions, 2);
  });

  it('blocks guests and non-enrolled students from private exams', async () => {
    const privInfoGuest = await apiFetch(baseUrl, `/exams/${privateExamId}/public-info`);
    assert.equal(privInfoGuest.status, 401);

    const privStartGuest = await apiFetch(baseUrl, `/exams/${privateExamId}/start`, {
      method: 'POST',
      body: { guestInfo: { fullName: 'Khách', className: '12A1', school: 'THPT X' } },
    });
    assert.equal(privStartGuest.status, 401);

    const privStartExtStudent = await apiFetch(baseUrl, `/exams/${privateExamId}/start`, {
      method: 'POST',
      token: studentToken,
    });
    assert.equal(privStartExtStudent.status, 403);
  });

  it('validates guest info and allows multiple unauthenticated guests to start, save, and submit', async () => {
    const pubInfo = await apiFetch(baseUrl, `/exams/${publicExamId}/public-info`);
    assert.equal(pubInfo.status, 200);
    assert.equal(pubInfo.json.requiresGuestInfo, true);
    assert.equal(pubInfo.json.exam.questions, undefined);

    const invalidGuest = await apiFetch(baseUrl, `/exams/${publicExamId}/start`, {
      method: 'POST',
      body: { guestInfo: { fullName: 'A', className: '', school: 'X' } },
    });
    assert.equal(invalidGuest.status, 400);

    const g1Start = await apiFetch(baseUrl, `/exams/${publicExamId}/start`, {
      method: 'POST',
      body: {
        guestInfo: {
          fullName: 'Nguyễn Văn Khách Một',
          className: '12A1',
          school: 'THPT Chu Văn An',
        },
      },
    });
    assert.equal(g1Start.status, 200);
    assert.ok(g1Start.json.guestToken);
    assert.equal(g1Start.json.attempt.isGuest, true);
    guest1AttemptId = g1Start.json.attempt._id;
    guest1Token = g1Start.json.guestToken;

    const g2Start = await apiFetch(baseUrl, `/exams/${publicExamId}/start`, {
      method: 'POST',
      body: {
        guestInfo: {
          fullName: 'Trần Thị Khách Hai',
          className: '12B2',
          school: 'THPT Nguyễn Huệ',
        },
      },
    });
    assert.equal(g2Start.status, 200);
    assert.ok(g2Start.json.guestToken);
    guest2AttemptId = g2Start.json.attempt._id;
    guest2Token = g2Start.json.guestToken;
    assert.notEqual(guest1AttemptId, guest2AttemptId);

    // Cross-guest IDOR check and missing token check
    const noTokenSave = await apiFetch(baseUrl, `/attempts/${guest1AttemptId}/progress`, {
      method: 'PATCH',
      body: { answers: { [qMcqId]: 'B' } },
    });
    assert.equal(noTokenSave.status, 401);

    const idorSave = await apiFetch(baseUrl, `/attempts/${guest2AttemptId}/progress`, {
      method: 'PATCH',
      guestToken: guest1Token,
      body: { answers: { [qMcqId]: 'A' } },
    });
    assert.equal(idorSave.status, 403);

    const idorResult = await apiFetch(baseUrl, `/attempts/${guest2AttemptId}/result`, {
      guestToken: guest1Token,
    });
    assert.equal(idorResult.status, 403);

    // Guest 1 saves and submits
    const g1Save = await apiFetch(baseUrl, `/attempts/${guest1AttemptId}/progress`, {
      method: 'PATCH',
      guestToken: guest1Token,
      body: { answers: { [qMcqId]: 'B', [qEssayId]: { text: 'Hàm đồng biến', imageUrl: '' } } },
    });
    assert.equal(g1Save.status, 200);

    const g1Submit = await apiFetch(baseUrl, `/attempts/${guest1AttemptId}/submit`, {
      method: 'POST',
      guestToken: guest1Token,
    });
    assert.equal(g1Submit.status, 200);
    assert.equal(g1Submit.json.attempt.score, 6);
    assert.equal(g1Submit.json.attempt.gradingStatus, 'pending_manual');

    const g1Result = await apiFetch(baseUrl, `/attempts/${guest1AttemptId}/result`, {
      guestToken: guest1Token,
    });
    assert.equal(g1Result.status, 200);
    assert.equal(g1Result.json.attempt.guestInfo.fullName, 'Nguyễn Văn Khách Một');

    // Guest 2 submits wrong MCQ
    const g2Submit = await apiFetch(baseUrl, `/attempts/${guest2AttemptId}/submit`, {
      method: 'POST',
      guestToken: guest2Token,
      body: { answers: { [qMcqId]: 'A' } },
    });
    assert.equal(g2Submit.status, 200);
    assert.equal(g2Submit.json.attempt.score, 0);
  });

  it('allows external logged-in student to take public exam and supports teacher grading + CSV results', async () => {
    const extStart = await apiFetch(baseUrl, `/exams/${publicExamId}/start`, {
      method: 'POST',
      token: studentToken,
    });
    assert.equal(extStart.status, 200);
    const extAttemptId = extStart.json.attempt._id;

    const extSubmit = await apiFetch(baseUrl, `/attempts/${extAttemptId}/submit`, {
      method: 'POST',
      token: studentToken,
      body: { answers: { [qMcqId]: 'B' } },
    });
    assert.equal(extSubmit.status, 200);
    assert.equal(extSubmit.json.attempt.score, 6);

    // Teacher manual-grades guest 1's essay without failing notification on studentId: null
    const manualRes = await apiFetch(baseUrl, `/attempts/${guest1AttemptId}/manual-grade`, {
      method: 'PATCH',
      token: teacherToken,
      body: { grades: { [qEssayId]: { earnedPoints: 4, feedback: 'Chính xác' } } },
    });
    assert.equal(manualRes.status, 200);
    assert.equal(manualRes.json.attempt.score, 10);
    assert.equal(manualRes.json.attempt.gradingStatus, 'graded');

    const resultsRes = await apiFetch(baseUrl, `/exams/${publicExamId}/results`, {
      token: teacherToken,
    });
    assert.equal(resultsRes.status, 200);
    assert.equal(resultsRes.json.summary.submittedCount, 3);
    assert.equal(resultsRes.json.summary.totalStudents, 3);
    const guestRow = resultsRes.json.rows.find(
      (r) => r.isGuest && r.student.fullName === 'Nguyễn Văn Khách Một'
    );
    assert.ok(guestRow);
    assert.equal(guestRow.className, '12A1');
    assert.equal(guestRow.student.school, 'THPT Chu Văn An');
    assert.equal(guestRow.bestScore, 10);

    const csvRes = await apiFetch(baseUrl, `/exams/${publicExamId}/results/export`, {
      token: teacherToken,
    });
    assert.equal(csvRes.status, 200);
    assert.ok(csvRes.text.includes('Nguyễn Văn Khách Một'));
    assert.ok(csvRes.text.includes('THPT Chu Văn An'));
    assert.ok(csvRes.text.includes('Trường học'));
  });

  it('toggles public access off and prevents new unauthenticated guest starts', async () => {
    const toggleRes = await apiFetch(baseUrl, `/exams/${publicExamId}/public`, {
      method: 'PATCH',
      token: teacherToken,
      body: { isPublic: false },
    });
    assert.equal(toggleRes.status, 200);
    assert.equal(toggleRes.json.exam.isPublic, false);

    const catalogRes = await apiFetch(baseUrl, '/exams/public');
    assert.equal(catalogRes.status, 200);
    assert.equal(catalogRes.json.exams.length, 0);

    const blockedGuestStart = await apiFetch(baseUrl, `/exams/${publicExamId}/start`, {
      method: 'POST',
      body: { guestInfo: { fullName: 'Khách Muộn', className: '12A9', school: 'THPT Z' } },
    });
    assert.equal(blockedGuestStart.status, 401);
  });
});


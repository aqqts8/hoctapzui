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
import { Material } from '../src/models/Material.js';

function getIsolatedMatSecTestMongoUri() {
  const baseUri = process.env.MONGO_URI;
  if (!baseUri) {
    throw new Error('MONGO_URI is required for integration tests');
  }
  const url = new URL(baseUri);
  url.pathname = '/he_thong_thi_mat_sec_test';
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

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: payload,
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

describe('Study Materials, Co-Teacher & Single-Session Security Integration Tests', () => {
  let server;
  let baseUrl;
  let ownerToken;
  let ownerId;
  let coTeacherToken;
  let coTeacherId;
  let studentToken;
  let outsiderStudentToken;
  let classId;
  let joinCode;
  let materialId;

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
    await mongoose.connect(getIsolatedMatSecTestMongoUri());
    await Promise.all([
      Submission.deleteMany({}),
      Exam.deleteMany({}),
      Material.deleteMany({}),
      Class.deleteMany({}),
      User.deleteMany({}),
    ]);

    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}/api`;

    const [ownerRes, coRes, stRes, outStRes] = await Promise.all([
      apiFetch(baseUrl, '/auth/register', {
        method: 'POST',
        body: {
          fullName: 'Thầy Chủ nhiệm 12A1',
          email: 'owner-thpt@test.vn',
          password: 'Password@123',
          role: 'teacher',
        },
      }),
      apiFetch(baseUrl, '/auth/register', {
        method: 'POST',
        body: {
          fullName: 'Cô Bộ môn Vật lý',
          email: 'coteacher-thpt@test.vn',
          password: 'Password@123',
          role: 'teacher',
        },
      }),
      apiFetch(baseUrl, '/auth/register', {
        method: 'POST',
        body: {
          fullName: 'Nguyễn Minh An',
          email: 'hs-enrolled@test.vn',
          password: 'Password@123',
          role: 'student',
        },
      }),
      apiFetch(baseUrl, '/auth/register', {
        method: 'POST',
        body: {
          fullName: 'Trần Bảo Khang',
          email: 'hs-outsider@test.vn',
          password: 'Password@123',
          role: 'student',
        },
      }),
    ]);

    ownerToken = ownerRes.json.token;
    ownerId = ownerRes.json.user._id;
    coTeacherToken = coRes.json.token;
    coTeacherId = coRes.json.user._id;
    studentToken = stRes.json.token;
    outsiderStudentToken = outStRes.json.token;

    const clsRes = await apiFetch(baseUrl, '/classes', {
      method: 'POST',
      token: ownerToken,
      body: { name: '12A1 - Toán', grade: 'Lớp 12', subject: 'Toán học' },
    });
    assert.equal(clsRes.status, 201);
    classId = clsRes.json.class._id;
    joinCode = clsRes.json.class.joinCode;

    const joinRes = await apiFetch(baseUrl, '/classes/join', {
      method: 'POST',
      token: studentToken,
      body: { joinCode },
    });
    assert.equal(joinRes.status, 200);
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await Promise.all([
      Submission.deleteMany({}),
      Exam.deleteMany({}),
      Material.deleteMany({}),
      Class.deleteMany({}),
      User.deleteMany({}),
    ]);
    await mongoose.disconnect();
  });

  it('enforces single-session login (invalidates older JWT) and logout clears session', async () => {
    const regRes = await apiFetch(baseUrl, '/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Học sinh Single Session',
        email: 'single-session@test.vn',
        password: 'Password@123',
        role: 'student',
      },
    });
    assert.equal(regRes.status, 201);
    const firstToken = regRes.json.token;

    const okFirst = await apiFetch(baseUrl, '/auth/me', { token: firstToken });
    assert.equal(okFirst.status, 200);

    // Second login invalidates first token immediately
    const secondLogin = await apiFetch(baseUrl, '/auth/login', {
      method: 'POST',
      body: {
        email: 'single-session@test.vn',
        password: 'Password@123',
      },
    });
    assert.equal(secondLogin.status, 200);
    const secondToken = secondLogin.json.token;

    const rejectedFirst = await apiFetch(baseUrl, '/auth/me', { token: firstToken });
    assert.equal(rejectedFirst.status, 401);
    assert.equal(rejectedFirst.json.code, 'SESSION_REPLACED');

    const okSecond = await apiFetch(baseUrl, '/auth/me', { token: secondToken });
    assert.equal(okSecond.status, 200);

    // Explicit logout clears session
    const logoutRes = await apiFetch(baseUrl, '/auth/logout', {
      method: 'POST',
      token: secondToken,
    });
    assert.equal(logoutRes.status, 200);

    const rejectedAfterLogout = await apiFetch(baseUrl, '/auth/me', { token: secondToken });
    assert.equal(rejectedAfterLogout.status, 401);
    assert.equal(rejectedAfterLogout.json.code, 'SESSION_REPLACED');
  });

  it('supports adding co-teacher for shared class access while reserving class edits for owner', async () => {
    // Before sharing: coTeacher cannot view class detail or assign material
    const preDetail = await apiFetch(baseUrl, `/classes/${classId}`, { token: coTeacherToken });
    assert.equal(preDetail.status, 403);

    // Non-owner cannot add co-teacher
    const forbidAdd = await apiFetch(baseUrl, `/classes/${classId}/co-teachers`, {
      method: 'POST',
      token: coTeacherToken,
      body: { email: 'coteacher-thpt@test.vn' },
    });
    assert.equal(forbidAdd.status, 403);

    // Owner invites co-teacher
    const addRes = await apiFetch(baseUrl, `/classes/${classId}/co-teachers`, {
      method: 'POST',
      token: ownerToken,
      body: { email: 'coteacher-thpt@test.vn' },
    });
    assert.equal(addRes.status, 200);
    assert.equal(addRes.json.class.coTeachers.length, 1);

    // Co-teacher now sees class in list & detail, with isOwner = false
    const coDetail = await apiFetch(baseUrl, `/classes/${classId}`, { token: coTeacherToken });
    assert.equal(coDetail.status, 200);
    assert.equal(coDetail.json.class.isOwner, false);
    assert.equal(coDetail.json.class.students.length, 1);

    // Co-teacher still cannot rename or delete class
    const coEdit = await apiFetch(baseUrl, `/classes/${classId}`, {
      method: 'PUT',
      token: coTeacherToken,
      body: { name: 'Đổi tên trái phép' },
    });
    assert.equal(coEdit.status, 403);

    // Co-teacher CAN assign an exam to the shared class & exam /start never leaks answers
    const coExamRes = await apiFetch(baseUrl, '/exams', {
      method: 'POST',
      token: coTeacherToken,
      body: {
        title: 'Kiểm tra 15 phút Dao động cơ',
        subject: 'Vật lý',
        grade: 'Lớp 12',
        durationMinutes: 15,
        requireFullscreen: true,
        classIds: [classId],
        questions: [
          {
            content: 'Chu kỳ dao động điều hòa của con lắc lò xo là gì?',
            options: [
              { key: 'A', text: '$T = 2\\pi\\sqrt{\\frac{m}{k}}$' },
              { key: 'B', text: '$T = 2\\pi\\sqrt{\\frac{k}{m}}$' },
              { key: 'C', text: '$T = \\frac{1}{2\\pi}\\sqrt{\\frac{k}{m}}$' },
              { key: 'D', text: '$T = 2\\pi\\sqrt{\\frac{l}{g}}$' },
            ],
            correctAnswer: 'A',
            explanation: 'Công thức SGK Vật lý 12.',
          },
        ],
      },
    });
    assert.equal(coExamRes.status, 201);
    const coExamId = coExamRes.json.exam._id;

    // Student starts exam: MUST NOT contain correctAnswer or explanation
    const startRes = await apiFetch(baseUrl, `/exams/${coExamId}/start`, {
      method: 'POST',
      token: studentToken,
    });
    assert.equal(startRes.status, 200);
    assert.equal(startRes.json.attempt.requireFullscreen, true);
    assert.equal(startRes.json.questions[0].correctAnswer, undefined);
    assert.equal(startRes.json.questions[0].explanation, undefined);

    // Submit attempt so teacher ownership can still verify isolation
    const qId = String(startRes.json.questions[0]._id);
    const submitRes = await apiFetch(
      baseUrl,
      `/attempts/${startRes.json.attempt._id}/submit`,
      {
        method: 'POST',
        token: studentToken,
        body: {
          answers: { [qId]: 'A' },
        },
      }
    );
    assert.equal(submitRes.status, 200);
    assert.equal(submitRes.json.attempt.score, 10);

    // Homeroom owner removes co-teacher
    const remRes = await apiFetch(baseUrl, `/classes/${classId}/co-teachers/${coTeacherId}`, {
      method: 'DELETE',
      token: ownerToken,
    });
    assert.equal(remRes.status, 200);

    const [ownerDetailAfter, coDetailAfter] = await Promise.all([
      apiFetch(baseUrl, `/classes/${classId}`, { token: ownerToken }),
      apiFetch(baseUrl, `/classes/${classId}`, { token: coTeacherToken }),
    ]);
    assert.equal(ownerDetailAfter.status, 200);
    assert.equal(ownerDetailAfter.json.class.coTeachers.length, 0);
    assert.equal(coDetailAfter.status, 403);
  });

  it('supports study materials CRUD, attachment download, read/complete tracking, and deletes attachment', async () => {
    const form = new FormData();
    form.append('title', 'Chuyên đề Khảo sát hàm số Lớp 12');
    form.append('description', 'Tóm tắt cực trị và tiệm cận');
    form.append('grade', 'Lớp 12');
    form.append('subject', 'Toán học');
    form.append('materialType', 'Chuyên đề bài tập');
    form.append('content', '# Cực trị hàm số\nXét $f\'(x) = 0$ để tìm điểm cực trị.');
    form.append('classIds', JSON.stringify([classId]));
    form.append(
      'attachment',
      new Blob(['Tài liệu ôn tập Toán 12 THPT\n'], { type: 'text/plain; charset=utf-8' }),
      'khao-sat-ham-so.txt'
    );

    const createRes = await apiFetch(baseUrl, '/materials', {
      method: 'POST',
      token: ownerToken,
      formData: form,
    });
    assert.equal(createRes.status, 201);
    materialId = createRes.json.material._id;
    assert.equal(createRes.json.material.attachment.fileName, 'khao-sat-ham-so.txt');

    // Enrolled student filters materials by grade & subject
    const stList = await apiFetch(
      baseUrl,
      '/materials?grade=L%E1%BB%9Bp%2012&subject=To%C3%A1n%20h%E1%BB%8Dc',
      { token: studentToken }
    );
    assert.equal(stList.status, 200);
    assert.equal(stList.json.materials.length, 1);
    assert.equal(stList.json.materials[0].isRead, false);

    // Outsider student gets empty list and 403 on detail
    const outList = await apiFetch(baseUrl, '/materials', { token: outsiderStudentToken });
    assert.equal(outList.status, 200);
    assert.equal(outList.json.materials.length, 0);

    const outDetail = await apiFetch(baseUrl, `/materials/${materialId}`, {
      token: outsiderStudentToken,
    });
    assert.equal(outDetail.status, 403);

    // Enrolled student opens material -> auto marks readBy
    const stDetail = await apiFetch(baseUrl, `/materials/${materialId}`, { token: studentToken });
    assert.equal(stDetail.status, 200);
    assert.equal(stDetail.json.material.isRead, true);
    assert.equal(stDetail.json.material.isCompleted, false);

    // Enrolled student downloads attachment
    const dlRes = await apiFetch(baseUrl, `/materials/${materialId}/attachment`, {
      token: studentToken,
    });
    assert.equal(dlRes.status, 200);
    assert.match(dlRes.text, /Toán 12 THPT/);

    // Enrolled student marks completed
    const compRes = await apiFetch(baseUrl, `/materials/${materialId}/complete`, {
      method: 'POST',
      token: studentToken,
      body: { completed: true },
    });
    assert.equal(compRes.status, 200);
    assert.equal(compRes.json.isCompleted, true);

    // Owner checks teacher progress stats
    const teacherDetail = await apiFetch(baseUrl, `/materials/${materialId}`, {
      token: ownerToken,
    });
    assert.equal(teacherDetail.status, 200);
    assert.equal(teacherDetail.json.material.readCount, 1);
    assert.equal(teacherDetail.json.material.completedCount, 1);
    assert.equal(teacherDetail.json.material.studentsProgress[0].isCompleted, true);
    assert.equal(teacherDetail.json.material.teacherId, ownerId);

    // Teacher deletes material (and cleans up stored attachment)
    const delRes = await apiFetch(baseUrl, `/materials/${materialId}`, {
      method: 'DELETE',
      token: ownerToken,
    });
    assert.equal(delRes.status, 200);
  });
});

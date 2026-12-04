import 'dotenv/config';
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { Question } from '../src/models/Question.js';
import { upsertSystemQuestionBank } from '../src/services/seedBankService.js';
import { buildSampleExcelTemplateBuffer } from '../src/services/documentImporter.js';

function getIsolatedBankTestMongoUri() {
  const baseUri = process.env.MONGO_URI;
  if (!baseUri) {
    throw new Error('MONGO_URI is required for integration tests');
  }
  const url = new URL(baseUri);
  url.pathname = '/he_thong_thi_bank_test';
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

describe('Question Bank & Document Import Integration Tests', () => {
  let server;
  let baseUrl;
  let teacher1Token;
  let teacher2Token;
  let studentToken;
  let createdPersonalId;
  let systemQuestionId;

  before(async () => {
    process.env.BCRYPT_ROUNDS = '6';
    process.env.DISABLE_RATE_LIMIT = 'true';
    mongoose.set('strictQuery', true);
    await mongoose.connect(getIsolatedBankTestMongoUri());
    await Promise.all([Question.deleteMany({}), User.deleteMany({})]);

    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}/api`;

    const [t1Res, t2Res, sRes] = await Promise.all([
      apiFetch(baseUrl, '/auth/register', {
        method: 'POST',
        body: {
          fullName: 'GV Ngân hàng 1',
          email: 'gv1-bank@test.vn',
          password: 'Password@123',
          role: 'teacher',
        },
      }),
      apiFetch(baseUrl, '/auth/register', {
        method: 'POST',
        body: {
          fullName: 'GV Ngân hàng 2',
          email: 'gv2-bank@test.vn',
          password: 'Password@123',
          role: 'teacher',
        },
      }),
      apiFetch(baseUrl, '/auth/register', {
        method: 'POST',
        body: {
          fullName: 'Học sinh Bank',
          email: 'hs-bank@test.vn',
          password: 'Password@123',
          role: 'student',
        },
      }),
    ]);

    teacher1Token = t1Res.json.token;
    teacher2Token = t2Res.json.token;
    studentToken = sRes.json.token;

    await upsertSystemQuestionBank();
  });

  after(async () => {
    await Promise.all([Question.deleteMany({}), User.deleteMany({})]);
    await mongoose.disconnect();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('blocks student access to question bank endpoints with 403', async () => {
    const res = await apiFetch(baseUrl, '/question-bank/meta', { token: studentToken });
    assert.equal(res.status, 403);
  });

  it('returns seeded 360 THPT system questions across 9 subjects and supports filtering', async () => {
    const metaRes = await apiFetch(baseUrl, '/question-bank/meta', { token: teacher1Token });
    assert.equal(metaRes.status, 200);
    assert.equal(metaRes.json.counts.system, 360);
    assert.ok(metaRes.json.subjects.includes('Toán học'));
    assert.ok(metaRes.json.subjects.includes('Ngữ văn'));
    assert.ok(metaRes.json.subjects.includes('GDCD / KTPL'));
    assert.ok(!metaRes.json.subjects.includes('Tin học'));

    const listRes = await apiFetch(
      baseUrl,
      '/question-bank?scope=system&subject=To%C3%A1n%20h%E1%BB%8Dc&difficulty=nhan_biet',
      { token: teacher1Token }
    );
    assert.equal(listRes.status, 200);
    assert.ok(listRes.json.questions.length > 0);
    assert.ok(
      listRes.json.questions.every((q) => q.subject === 'Toán học' && q.difficulty === 'nhan_biet')
    );
    systemQuestionId = listRes.json.questions[0]._id;
  });

  it('parses uploaded .xlsx document via multipart endpoint and saves bulk to personal bank', async () => {
    const xlsxBuffer = await buildSampleExcelTemplateBuffer();
    const form = new FormData();
    form.append(
      'file',
      new Blob([xlsxBuffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      'de-import.xlsx'
    );
    form.append('mode', 'auto');

    const parseRes = await apiFetch(baseUrl, '/question-bank/parse-document', {
      method: 'POST',
      token: teacher1Token,
      formData: form,
    });
    assert.equal(parseRes.status, 200);
    assert.equal(parseRes.json.questions.length, 2);
    assert.equal(parseRes.json.sourceType, 'xlsx');

    const bulkRes = await apiFetch(baseUrl, '/question-bank/bulk', {
      method: 'POST',
      token: teacher1Token,
      body: {
        questions: parseRes.json.questions,
        subject: 'Toán học',
        grade: 'Lớp 12',
        sourceType: parseRes.json.sourceType,
        sourceFileName: parseRes.json.sourceFileName,
      },
    });
    assert.equal(bulkRes.status, 201);
    assert.equal(bulkRes.json.insertedCount, 2);
    createdPersonalId = bulkRes.json.questions[0]._id;
  });

  it('enforces ownership on personal question edit/delete and protects system questions', async () => {
    // Teacher 2 cannot see or edit Teacher 1's personal question
    const editOther = await apiFetch(baseUrl, `/question-bank/${createdPersonalId}`, {
      method: 'PUT',
      token: teacher2Token,
      body: {
        content: 'Cố tình sửa',
        options: [
          { key: 'A', text: '1' },
          { key: 'B', text: '2' },
          { key: 'C', text: '3' },
          { key: 'D', text: '4' },
        ],
        correctAnswer: 'A',
        subject: 'Toán học',
        grade: 'Lớp 12',
      },
    });
    assert.equal(editOther.status, 403);

    // Teacher 1 cannot delete a system question
    const delSystem = await apiFetch(baseUrl, `/question-bank/${systemQuestionId}`, {
      method: 'DELETE',
      token: teacher1Token,
    });
    assert.equal(delSystem.status, 403);

    // Teacher 1 can update own personal question
    const editOwn = await apiFetch(baseUrl, `/question-bank/${createdPersonalId}`, {
      method: 'PUT',
      token: teacher1Token,
      body: {
        content: 'Câu hỏi Toán học đã cập nhật',
        options: [
          { key: 'A', text: '$y = x^2$' },
          { key: 'B', text: '$y = 2x$' },
          { key: 'C', text: '$y = x^3$' },
          { key: 'D', text: '$y = \\ln x$' },
        ],
        correctAnswer: 'B',
        subject: 'Toán học',
        grade: 'Lớp 12',
        difficulty: 'thong_hieu',
      },
    });
    assert.equal(editOwn.status, 200);
    assert.equal(editOwn.json.question.content, 'Câu hỏi Toán học đã cập nhật');
  });

  it('copies system questions to personal bank, draws by 4-level matrix, and bulk deletes', async () => {
    const copyRes = await apiFetch(baseUrl, '/question-bank/copy-to-personal', {
      method: 'POST',
      token: teacher1Token,
      body: { questionIds: [systemQuestionId] },
    });
    assert.equal(copyRes.status, 201);
    assert.equal(copyRes.json.copiedCount, 1);

    const drawRes = await apiFetch(baseUrl, '/question-bank/draw', {
      method: 'POST',
      token: teacher1Token,
      body: { scope: 'system', subject: 'Toán học', count: 5 },
    });
    assert.equal(drawRes.status, 200);
    assert.equal(drawRes.json.returnedCount, 5);

    const matrixRes = await apiFetch(baseUrl, '/question-bank/draw', {
      method: 'POST',
      token: teacher1Token,
      body: {
        scope: 'system',
        subject: 'Vật lý',
        matrix: { nhan_biet: 2, thong_hieu: 2, van_dung: 1, van_dung_cao: 1 },
      },
    });
    assert.equal(matrixRes.status, 200);
    assert.equal(matrixRes.json.returnedCount, 6);

    const copiedId = copyRes.json.questions[0]._id;
    const bulkDelRes = await apiFetch(baseUrl, '/question-bank/bulk-delete', {
      method: 'POST',
      token: teacher1Token,
      body: { ids: [createdPersonalId, copiedId] },
    });
    assert.equal(bulkDelRes.status, 200);
    assert.equal(bulkDelRes.json.deletedCount, 2);
  });

  it('serves downloadable Excel, Text, and JSON templates', async () => {
    const [xlsxRes, txtRes, jsonRes] = await Promise.all([
      apiFetch(baseUrl, '/question-bank/template/excel', { token: teacher1Token }),
      apiFetch(baseUrl, '/question-bank/template/text', { token: teacher1Token }),
      apiFetch(baseUrl, '/question-bank/template/json', { token: teacher1Token }),
    ]);
    assert.equal(xlsxRes.status, 200);
    assert.ok(xlsxRes.bytes.length > 500);
    assert.equal(txtRes.status, 200);
    assert.match(txtRes.text, /BẢNG ĐÁP ÁN/);
    assert.equal(jsonRes.status, 200);
    assert.match(jsonRes.text, /Toán học/);
  });
});


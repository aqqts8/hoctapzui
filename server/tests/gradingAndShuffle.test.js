import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEffectiveDeadline,
  gradeSubmission,
  buildAttemptSnapshot,
  formatAttemptQuestions,
} from '../src/services/examEngine.js';
import { buildCsv } from '../src/utils/csv.js';
import { sanitizeUser } from '../src/utils/sanitize.js';

describe('examEngine', () => {
  const sampleExam = {
    _id: '65f000000000000000000001',
    durationMinutes: 30,
    closeAt: new Date('2026-11-28T15:00:00.000Z'),
    shuffleQuestions: true,
    shuffleOptions: true,
    questions: [
      {
        _id: '65f000000000000000000101',
        content: 'Câu hỏi 1',
        options: [
          { key: 'A', text: 'Opt A1' },
          { key: 'B', text: 'Opt B1' },
          { key: 'C', text: 'Opt C1' },
          { key: 'D', text: 'Opt D1' },
        ],
        correctAnswer: 'A',
        explanation: 'Vì A đúng',
      },
      {
        _id: '65f000000000000000000102',
        content: 'Câu hỏi 2',
        options: [
          { key: 'A', text: 'Opt A2' },
          { key: 'B', text: 'Opt B2' },
          { key: 'C', text: 'Opt C2' },
          { key: 'D', text: 'Opt D2' },
        ],
        correctAnswer: 'C',
        explanation: 'Vì C đúng',
      },
      {
        _id: '65f000000000000000000103',
        content: 'Câu hỏi 3',
        options: [
          { key: 'A', text: 'Opt A3' },
          { key: 'B', text: 'Opt B3' },
          { key: 'C', text: 'Opt C3' },
          { key: 'D', text: 'Opt D3' },
        ],
        correctAnswer: 'D',
        explanation: 'Vì D đúng',
      },
    ],
  };

  it('computes effectiveDeadline as min(startedAt + duration, closeAt)', () => {
    const earlyStart = new Date('2026-11-28T14:00:00.000Z');
    const earlyDeadline = computeEffectiveDeadline(earlyStart, 30, sampleExam.closeAt);
    assert.equal(earlyDeadline.toISOString(), '2026-11-28T14:30:00.000Z');

    const lateStart = new Date('2026-11-28T14:45:00.000Z');
    const lateDeadline = computeEffectiveDeadline(lateStart, 30, sampleExam.closeAt);
    assert.equal(lateDeadline.toISOString(), '2026-11-28T15:00:00.000Z');

    const noCloseDeadline = computeEffectiveDeadline(lateStart, 30, null);
    assert.equal(noCloseDeadline.toISOString(), '2026-11-28T15:15:00.000Z');
  });

  it('grades answers on a 10-point scale rounded to 2 decimal places', () => {
    const answers = {
      '65f000000000000000000101': 'A', // correct
      '65f000000000000000000102': 'C', // correct
      '65f000000000000000000103': 'B', // wrong
    };
    const graded = gradeSubmission(sampleExam.questions, answers);
    assert.equal(graded.correctCount, 2);
    assert.equal(graded.totalQuestions, 3);
    assert.equal(graded.score, 6.67);
  });

  it('freezes questionOrder & optionOrders and strips correctAnswer & explanation', () => {
    const snapshot = buildAttemptSnapshot(sampleExam);
    assert.equal(snapshot.questionOrder.length, 3);

    const formattedFirst = formatAttemptQuestions(sampleExam, snapshot);
    const formattedSecond = formatAttemptQuestions(sampleExam, snapshot);

    // Deterministic once frozen
    assert.deepEqual(formattedFirst, formattedSecond);

    for (const q of formattedFirst) {
      assert.equal(Object.hasOwn(q, 'correctAnswer'), false);
      assert.equal(Object.hasOwn(q, 'explanation'), false);
      assert.equal(q.options.length, 4);
      assert.deepEqual(
        q.options.map((o) => o.label),
        ['A', 'B', 'C', 'D']
      );
      assert.deepEqual(
        [...q.options.map((o) => o.key)].sort(),
        ['A', 'B', 'C', 'D']
      );
    }
  });
});

describe('buildCsv', () => {
  it('prepends UTF-8 BOM, escapes quotes/commas, and guards formula prefixes', () => {
    const csv = buildCsv(
      ['STT', 'Họ và tên', 'Điểm'],
      [
        [1, 'Nguyễn, Văn A', '9.50'],
        [2, '=cmd("calc")', 10],
      ]
    );

    assert.ok(csv.startsWith('\uFEFF'));
    const body = csv.slice(1);
    const lines = body.trim().split('\r\n');
    assert.equal(lines[0], 'STT,Họ và tên,Điểm');
    assert.equal(lines[1], '1,"Nguyễn, Văn A",9.50');
    assert.match(lines[2], /^2,"'=cmd/);
  });
});

describe('sanitizeUser', () => {
  it('strips passwordHash and internal fields', () => {
    const user = {
      _id: 'u1',
      fullName: 'Giáo viên A',
      email: 'gv@test.vn',
      role: 'teacher',
      phone: '0901234567',
      school: 'THPT ABC',
      passwordHash: '$2a$12$secret',
      __v: 0,
    };
    const safe = sanitizeUser(user);
    assert.equal(Object.hasOwn(safe, 'passwordHash'), false);
    assert.equal(Object.hasOwn(safe, '__v'), false);
    assert.equal(safe.email, 'gv@test.vn');
    assert.equal(safe.role, 'teacher');
  });
});


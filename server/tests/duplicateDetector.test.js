import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateDuplicatesAgainstCorpus } from '../src/services/duplicateDetector.js';
import { normalizeQuestionText } from '../src/utils/textSimilarity.js';

describe('duplicateDetector', () => {
  it('normalizes casing, extra whitespace, punctuation, HTML tags, and LaTeX markers', () => {
    const a = normalizeQuestionText('<p><strong>Giá trị   CỰC ĐẠI</strong> của hàm số $y = x^3 - 3x$?</p>');
    const b = normalizeQuestionText('Câu 1: giá trị cực đại của hàm số y = x^3 - 3x!');
    assert.equal(a, b);
  });

  it('detects exact internal duplicates (including shuffled options) and high similarity >= 85%', () => {
    const questions = [
      {
        content: 'Công thức tính động năng của vật khối lượng $m$, vận tốc $v$ là gì?',
        options: [
          { key: 'A', text: '$W_d = \\frac{1}{2}mv^2$' },
          { key: 'B', text: '$W_d = mv^2$' },
          { key: 'C', text: '$W_d = mgh$' },
          { key: 'D', text: '$W_d = 2mv$' },
        ],
      },
      {
        content: '<p>CÔNG THỨC   tính động năng của vật khối lượng m, vận tốc v là gì!</p>',
        options: [
          { key: 'A', text: '$W_d = 2mv$' },
          { key: 'B', text: '$W_d = \\frac{1}{2}mv^2$' },
          { key: 'C', text: '$W_d = mgh$' },
          { key: 'D', text: '$W_d = mv^2$' },
        ],
      },
      {
        content: 'Hãy cho biết công thức tính động năng của vật khối lượng $m$, vận tốc $v$?',
        options: [
          { key: 'A', text: '$W_d = \\frac{1}{2}mv^2$' },
          { key: 'B', text: '$W_d = mv^2$' },
          { key: 'C', text: '$W_d = mgh$' },
          { key: 'D', text: '$W_d = 2mv$' },
        ],
      },
    ];

    const report = evaluateDuplicatesAgainstCorpus(questions, []);
    assert.equal(report.hasDuplicates, true);
    assert.equal(report.internalDuplicateCount, 2);
    assert.equal(report.matches[0].questionIndex, 1);
    assert.equal(report.matches[0].matchType, 'exact');
    assert.equal(report.matches[0].similarityPercent, 100);
    assert.equal(report.matches[1].questionIndex, 2);
    assert.equal(report.matches[1].matchType, 'similar');
    assert.ok(report.matches[1].similarityPercent >= 85);
  });

  it('does not false-positive when generic prompt shares text but all 4 options are distinct', () => {
    const report = evaluateDuplicatesAgainstCorpus(
      [
        {
          content: 'Phát biểu nào sau đây là đúng?',
          options: [
            { key: 'A', text: 'Natri tác dụng mạnh với nước lạnh giải phóng khí hidro.' },
            { key: 'B', text: 'Đồng tan được trong axit clohidric loãng.' },
            { key: 'C', text: 'Sắt không dẫn điện ở nhiệt độ thường.' },
            { key: 'D', text: 'Nhôm là phi kim.' },
          ],
        },
      ],
      [
        {
          examId: 'bank-1',
          examTitle: 'Đề Sinh học 12',
          content: 'Phát biểu nào sau đây là đúng?',
          options: [
            { key: 'A', text: 'Gen nằm trên nhiễm sắc thể thường phân li độc lập.' },
            { key: 'B', text: 'Quá trình dịch mã diễn ra trong nhân tế bào.' },
            { key: 'C', text: 'ARN không tham gia tổng hợp protein.' },
            { key: 'D', text: 'Đột biến điểm luôn gây hại cho sinh vật.' },
          ],
        },
      ]
    );

    assert.equal(report.hasDuplicates, false);
    assert.equal(report.matches.length, 0);
  });

  it('matches against approved bank exam corpus and identifies source exam title', () => {
    const report = evaluateDuplicatesAgainstCorpus(
      [
        {
          content: 'Dung dịch axit sunfuric đặc nguội ($H_2SO_4$) thụ động hóa kim loại nào?',
          options: [
            { key: 'A', text: 'Fe, Al, Cr' },
            { key: 'B', text: 'Cu, Ag, Au' },
            { key: 'C', text: 'Na, K, Ba' },
            { key: 'D', text: 'Zn, Mg, Ca' },
          ],
        },
      ],
      [
        {
          examId: 'exam-hoa-12',
          examTitle: 'Đề thi thử Hóa học 12 THPT',
          content: 'Dung dịch axit sunfuric đặc nguội ($H_2SO_4$) thụ động hóa kim loại nào?',
          options: [
            { key: 'A', text: 'Fe, Al, Cr' },
            { key: 'B', text: 'Cu, Ag, Au' },
            { key: 'C', text: 'Na, K, Ba' },
            { key: 'D', text: 'Zn, Mg, Ca' },
          ],
          correctAnswer: 'A',
        },
      ]
    );

    assert.equal(report.bankDuplicateCount, 1);
    assert.equal(report.matches[0].source, 'bank');
    assert.equal(report.matches[0].matchType, 'exact');
    assert.equal(report.matches[0].matchedExamTitle, 'Đề thi thử Hóa học 12 THPT');
  });
});


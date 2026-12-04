import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { detectDocumentMetadata, parseQuestionsText } from '../src/utils/questionParser.js';

describe('parseQuestionsText', () => {
  it('parses Câu N: format with * prefix correct option', () => {
    const raw = `Câu 1: Thủ đô của Việt Nam là thành phố nào?
*A. Hà Nội
B. Hải Phòng
C. Đà Nẵng
D. Cần Thơ`;

    const result = parseQuestionsText(raw);
    assert.equal(result.errors.length, 0);
    assert.equal(result.questions.length, 1);
    assert.equal(result.questions[0].content, 'Thủ đô của Việt Nam là thành phố nào?');
    assert.equal(result.questions[0].correctAnswer, 'A');
    assert.deepEqual(
      result.questions[0].options.map((o) => o.key),
      ['A', 'B', 'C', 'D']
    );
    assert.equal(result.questions[0].options[0].text, 'Hà Nội');
  });

  it('parses Câu N., 1., and 1) formats with A) options and Đáp án: / Đáp án đúng: lines', () => {
    const raw = `Câu 1. Kết quả của phép tính 2 + 3 là bao nhiêu?
A) 4
B) 5
C) 6
D) 7
Đáp án: B
Giải thích: 2 cộng 3 bằng 5.

2. Kim loại nào sau đây tác dụng với nước ở nhiệt độ thường tạo dung dịch kiềm?
A. Fe
B. Cu
C. Na
D. Ag
Đáp án đúng: C

3) Đơn vị đo cường độ dòng điện trong hệ SI là gì?
A) Vôn (V)
B) Ôm (Ω)
*C) Ampe (A)
D) Oát (W)`;

    const result = parseQuestionsText(raw);
    assert.equal(result.errors.length, 0);
    assert.equal(result.questions.length, 3);

    assert.equal(result.questions[0].correctAnswer, 'B');
    assert.equal(result.questions[0].explanation, '2 cộng 3 bằng 5.');

    assert.equal(
      result.questions[1].content,
      'Kim loại nào sau đây tác dụng với nước ở nhiệt độ thường tạo dung dịch kiềm?'
    );
    assert.equal(result.questions[1].correctAnswer, 'C');

    assert.equal(
      result.questions[2].content,
      'Đơn vị đo cường độ dòng điện trong hệ SI là gì?'
    );
    assert.equal(result.questions[2].correctAnswer, 'C');
    assert.equal(result.questions[2].options[2].text, 'Ampe (A)');
  });

  it('parses questions without blank lines between blocks and inline options', () => {
    const raw = `Câu 1: Công thức hóa học của axit sunfuric là gì?
A. HCl    *B. H2SO4    C. HNO3    D. H3PO4
Câu 2: Tác phẩm "Truyện Kiều" do ai sáng tác?
A. Hồ Xuân Hương
B. Nguyễn Trãi
C. Nguyễn Du
D. Nguyễn Đình Chiểu
Đáp án: C`;

    const result = parseQuestionsText(raw);
    assert.equal(result.errors.length, 0);
    assert.equal(result.questions.length, 2);
    assert.equal(result.questions[0].correctAnswer, 'B');
    assert.equal(result.questions[0].options[1].text, 'H2SO4');
    assert.equal(result.questions[1].correctAnswer, 'C');
  });

  it('reports clear Vietnamese errors for missing answer, missing option, or conflicting answers', () => {
    const raw = `Câu 1: Câu hỏi thiếu đáp án đúng
A. Đáp án 1
B. Đáp án 2
C. Đáp án 3
D. Đáp án 4

Câu 2: Câu hỏi thiếu lựa chọn D
*A. Đúng
B. Sai 1
C. Sai 2

Câu 3: Câu hỏi xung đột đáp án
*A. Chọn A
B. Chọn B
C. Chọn C
D. Chọn D
Đáp án: B`;

    const result = parseQuestionsText(raw);
    assert.equal(result.questions.length, 0);
    assert.equal(result.errors.length, 3);
    assert.match(result.errors[0].message, /thiếu đáp án/i);
    assert.match(result.errors[1].message, /đủ 4 lựa chọn|thiếu lựa chọn D/i);
    assert.match(result.errors[2].message, /không khớp|xung đột/i);
  });

  it('returns helpful error when rawText is empty', () => {
    const result = parseQuestionsText('   \n  ');
    assert.equal(result.questions.length, 0);
    assert.equal(result.errors.length, 1);
  });

  it('ignores document header preamble and parses trailing answer key and detailed explanations', () => {
    const raw = `ĐỀ THI THỬ MÔN TOÁN HỌC
Thời gian làm bài: 45 phút - Mã đề 101

Câu 1: [Nhận biết] Đạo hàm của x^2 là gì?
(A) x    (B) 2x
(C) x^2    (D) 2

Bài 2: Giá trị của log_2(8) bằng bao nhiêu?
[A] 2
[B] 4
[C] 3
[D] 8

--- BẢNG ĐÁP ÁN ---
Câu | 1 | 2
Đáp án | B | C

--- LỜI GIẢI CHI TIẾT ---
Câu 1: Áp dụng (x^n)' = n.x^(n-1).
Câu 2: 2^3 = 8 nên log_2(8) = 3.`;

    const result = parseQuestionsText(raw);
    assert.equal(result.errors.length, 0);
    assert.equal(result.questions.length, 2);
    assert.equal(result.questions[0].content, 'Đạo hàm của x^2 là gì?');
    assert.equal(result.questions[0].difficulty, 'nhan_biet');
    assert.equal(result.questions[0].correctAnswer, 'B');
    assert.equal(result.questions[0].explanation, "Áp dụng (x^n)' = n.x^(n-1).");
    assert.equal(result.questions[1].correctAnswer, 'C');
    assert.equal(result.questions[1].explanation, '2^3 = 8 nên log_2(8) = 3.');
  });

  it('parses Q1. headers with compact trailing answer key pairs', () => {
    const raw = `Q1. Thủ đô nước Pháp là thành phố nào?
A. Lyon
B. Marseille
C. Paris
D. Nice

Q2. Đơn vị đo điện trở là gì?
A) Vôn  B) Ampe  C) Oát  D) Ôm

ĐÁP ÁN: 1.C 2.D`;

    const result = parseQuestionsText(raw);
    assert.equal(result.errors.length, 0);
    assert.equal(result.questions.length, 2);
    assert.equal(result.questions[0].correctAnswer, 'C');
    assert.equal(result.questions[1].correctAnswer, 'D');
  });

  it('parses Chọn X answers, lowercase options, and separates incomplete drafts for preview', () => {
    const raw = `Câu 1: Giá trị cực đại của hàm số $y = -x^2 + 4$ đạt tại $x$ bằng bao nhiêu?
a) -2   b) 2   c) 0   d) 4
Chọn C
Lời giải: Hàm bậc hai có hệ số $a < 0$ đạt cực đại tại $x = 0$.

Câu 2: Câu hỏi còn thiếu đáp án đúng để giáo viên chọn ở Preview?
A. Phương án A
B. Phương án B
C. Phương án C
D. Phương án D`;

    const result = parseQuestionsText(raw);
    assert.equal(result.questions.length, 1);
    assert.equal(result.questions[0].correctAnswer, 'C');
    assert.equal(result.questions[0].options[2].text, '0');
    assert.equal(result.incompleteQuestions.length, 1);
    assert.equal(result.incompleteQuestions[0].correctAnswer, '');
    assert.ok(result.incompleteQuestions[0].warnings.length > 0);
  });

  it('parses unnumbered questions, Telex Đ. option typo, missing-dot D option, and plain 5-line blocks', () => {
    const raw = `Thuật ngữ nào mô tả vận tốc tức thời?
*A. Đạo hàm của quãng đường theo thời gian
Đ. Tích phân của gia tốc
C. Tỉ số độ dịch chuyển và thời gian lớn
D Vận tốc trung bình cộng
Đặc trưng của dao động điều hòa là gì?
*A. Biên độ không đổi
B. Tần số bằng 0
C. Pha ban đầu luôn dương
D. Lực kéo về không đổi

Trong mạch điện xoay chiều RLC nối tiếp, cộng hưởng xảy ra khi nào?
*Cảm kháng bằng dung kháng
Điện trở bằng không
Hiệu điện thế cực tiểu
Cường độ dòng điện bằng không`;

    const result = parseQuestionsText(raw);
    assert.equal(result.errors.length, 0);
    assert.equal(result.questions.length, 3);
    assert.equal(result.questions[0].correctAnswer, 'A');
    assert.equal(result.questions[0].options[1].text, 'Tích phân của gia tốc');
    assert.equal(result.questions[0].options[3].text, 'Vận tốc trung bình cộng');
    assert.equal(result.questions[1].correctAnswer, 'A');
    assert.equal(result.questions[2].correctAnswer, 'A');
    assert.equal(result.questions[2].options[0].text, 'Cảm kháng bằng dung kháng');
  });

  it('auto-detects THPT subject, grade, and difficulty from document content and filename', () => {
    const meta1 = detectDocumentMetadata(
      'Nguyễn Ái Quốc đọc Luận cương của Lênin năm nào?\nA. 1919\n*B. 1920\nC. 1925\nD. 1930',
      [],
      'De-on-thi-tot-nghiep-Lich-su.docx'
    );
    assert.equal(meta1.subject, 'Lịch sử');
    assert.equal(meta1.grade, 'Ôn thi Tốt nghiệp THPT');

    const meta2 = detectDocumentMetadata(
      'Tính đạo hàm của hàm số $y = \\sqrt{x^2 + 1}$.\n*A. $\\frac{x}{\\sqrt{x^2+1}}$\nB. $2x$\nC. $1$\nD. $0$',
      [],
      'Toan-12-ham-so.docx'
    );
    assert.equal(meta2.subject, 'Toán học');
    assert.equal(meta2.grade, 'Lớp 12');
  });
});

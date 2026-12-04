import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  buildSampleExcelTemplateBuffer,
  importQuestionsFromDocument,
} from '../src/services/documentImporter.js';
import { validateAndNormalizeSingleQuestion } from '../src/utils/questionValidation.js';
import { buildAttemptSnapshot, getOrderedOptionsForQuestion } from '../src/services/examEngine.js';

async function buildDocxBufferFromBodyXml(bodyXml) {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${bodyXml}</w:body>
</w:document>`
  );
  return zip.generateAsync({ type: 'nodebuffer' });
}

function buildMinimalPdfBuffer(lines) {
  const escaped = lines.map((l) =>
    l.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
  );
  const ops = escaped.map((l, idx) => `1 0 0 1 50 ${760 - idx * 20} Tm (${l}) Tj`).join('\n');
  const streamContent = `BT\n/F1 12 Tf\n${ops}\nET\n`;

  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}endstream\nendobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

describe('documentImporter', () => {
  it('imports Excel (.xlsx) template round-trip with metadata', async () => {
    const buffer = await buildSampleExcelTemplateBuffer();
    const res = await importQuestionsFromDocument({
      buffer,
      originalName: 'de-mau.xlsx',
    });

    assert.equal(res.errors.length, 0);
    assert.equal(res.questions.length, 2);
    assert.equal(res.sourceType, 'xlsx');
    assert.equal(res.questions[0].correctAnswer, 'A');
    assert.equal(res.questions[0].subject, 'Toán học');
    assert.equal(res.questions[0].grade, 'Lớp 12');
    assert.equal(res.questions[0].difficulty, 'nhan_biet');
    assert.equal(res.questions[1].correctAnswer, 'C');
    assert.equal(res.questions[1].subject, 'Hóa học');
    assert.equal(res.questions[1].difficulty, 'thong_hieu');
  });

  it('imports CSV (.csv) with BOM, semicolon delimiter, and quoted commas', async () => {
    const csv =
      '\uFEFFCâu hỏi;A;B;C;D;Đáp án đúng;Giải thích;Độ khó\n' +
      '"2 + 2, bằng mấy?";"3";"4";"5";"6";"B";"Hai cộng hai bằng bốn";"Nhận biết"\n';

    const res = await importQuestionsFromDocument({
      buffer: Buffer.from(csv, 'utf8'),
      originalName: 'cau-hoi.csv',
    });

    assert.equal(res.errors.length, 0);
    assert.equal(res.questions.length, 1);
    assert.equal(res.questions[0].content, '2 + 2, bằng mấy?');
    assert.equal(res.questions[0].correctAnswer, 'B');
    assert.equal(res.questions[0].difficulty, 'nhan_biet');
  });

  it('imports Word (.docx) detecting underlined, red-colored, uniquely bolded options and trailing table', async () => {
    const p = (text, rPr = '') =>
      `<w:p><w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;

    const bodyXml = [
      p('ĐỀ THI WORD NHIỀU FORM'),
      p('Câu 1: Gạch chân đáp án đúng?'),
      p('A. Sai'),
      p('B. Đúng (gạch chân)', '<w:u w:val="single"/>'),
      p('C. Sai 2'),
      p('D. Sai 3'),
      p('Câu 2: Tô màu đỏ đáp án đúng?'),
      p('A. Đáp án A'),
      p('B. Đáp án B'),
      p('C. Đáp án C màu đỏ', '<w:color w:val="FF0000"/>'),
      p('D. Đáp án D'),
      p('Câu 3: In đậm duy nhất một đáp án?'),
      p('A. Đáp án A in đậm', '<w:b/>'),
      p('B. Đáp án B'),
      p('C. Đáp án C'),
      p('D. Đáp án D'),
      p('Câu 4: Dùng bảng đáp án cuối file?'),
      p('A. Sai'),
      p('B. Sai'),
      p('C. Sai'),
      p('D. Đúng theo bảng'),
      p('BẢNG ĐÁP ÁN'),
      `<w:tbl>
        <w:tr><w:tc>${p('4')}</w:tc><w:tc>${p('D')}</w:tc></w:tr>
      </w:tbl>`,
    ].join('');

    const docxBuffer = await buildDocxBufferFromBodyXml(bodyXml);
    const res = await importQuestionsFromDocument({
      buffer: docxBuffer,
      originalName: 'de-word.docx',
    });

    assert.equal(res.errors.length, 0);
    assert.equal(res.questions.length, 4);
    assert.equal(res.questions[0].correctAnswer, 'B');
    assert.equal(res.questions[1].correctAnswer, 'C');
    assert.equal(res.questions[2].correctAnswer, 'A');
    assert.equal(res.questions[3].correctAnswer, 'D');
  });

  it('imports Word (.docx) structured question table directly', async () => {
    const cell = (txt) => `<w:tc><w:p><w:r><w:t>${txt}</w:t></w:r></w:p></w:tc>`;
    const row = (cols) => `<w:tr>${cols.map(cell).join('')}</w:tr>`;
    const tbl = `<w:tbl>${row(['Câu hỏi', 'A', 'B', 'C', 'D', 'Đáp án'])}
      ${row(['Thủ đô Nhật Bản?', 'Osaka', 'Tokyo', 'Kyoto', 'Nagoya', 'B'])}</w:tbl>`;

    const docxBuffer = await buildDocxBufferFromBodyXml(tbl);
    const res = await importQuestionsFromDocument({
      buffer: docxBuffer,
      originalName: 'bang-word.docx',
    });

    assert.equal(res.errors.length, 0);
    assert.equal(res.questions.length, 1);
    assert.equal(res.questions[0].correctAnswer, 'B');
    assert.equal(res.questions[0].options[1].text, 'Tokyo');
  });

  it('imports PDF (.pdf) text and trailing answer key', async () => {
    const pdfBuf = buildMinimalPdfBuffer([
      'Cau 1: What is 2 + 2?',
      'A. 3',
      'B. 4',
      'C. 5',
      'D. 6',
      'ANSWER KEY',
      '1. B',
    ]);

    const res = await importQuestionsFromDocument({
      buffer: pdfBuf,
      originalName: 'sample.pdf',
    });

    assert.equal(res.errors.length, 0);
    assert.equal(res.questions.length, 1);
    assert.equal(res.questions[0].correctAnswer, 'B');
  });

  it('rejects legacy .doc and unsupported extensions with clear Vietnamese errors', async () => {
    await assert.rejects(
      () =>
        importQuestionsFromDocument({
          buffer: Buffer.from('dummy'),
          originalName: 'old.doc',
        }),
      (err) => err.code === 'UNSUPPORTED_FORMAT'
    );

    await assert.rejects(
      () =>
        importQuestionsFromDocument({
          buffer: Buffer.from('dummy'),
          originalName: 'virus.exe',
        }),
      (err) => err.code === 'UNSUPPORTED_FORMAT'
    );
  });

  it('imports JSON (.json) questions and flags incomplete items for teacher preview', async () => {
    const payload = JSON.stringify({
      questions: [
        {
          content: 'Công thức tính động năng của vật khối lượng $m$ chuyển động với vận tốc $v$?',
          options: [
            { key: 'A', text: '$W_d = \\frac{1}{2}mv^2$' },
            { key: 'B', text: '$W_d = mv^2$' },
            { key: 'C', text: '$W_d = mgh$' },
            { key: 'D', text: '$W_d = \\frac{1}{2}kx^2$' },
          ],
          correctAnswer: 'A',
          subject: 'Vật lý',
          grade: 'Lớp 10',
          difficulty: 'Nhận biết',
        },
        {
          content: 'Câu hỏi JSON chưa chọn đáp án đúng?',
          a: 'Đúng',
          b: 'Sai 1',
          c: 'Sai 2',
          d: 'Sai 3',
        },
      ],
    });

    const res = await importQuestionsFromDocument({
      buffer: Buffer.from(payload, 'utf8'),
      originalName: 'thpt-ly.json',
    });

    assert.equal(res.sourceType, 'json');
    assert.equal(res.questions.length, 1);
    assert.equal(res.questions[0].subject, 'Vật lý');
    assert.equal(res.questions[0].difficulty, 'nhan_biet');
    assert.equal(res.incompleteQuestions.length, 1);
    assert.equal(res.incompleteQuestions[0].correctAnswer, '');
  });

  it('imports Word (.docx) with Word auto-numbering (numPr) and unprefixed colored options', async () => {
    const zip = new JSZip();
    zip.file(
      '[Content_Types].xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>
</Types>`
    );
    zip.file(
      '_rels/.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
    );
    zip.file(
      'word/numbering.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:abstractNum w:abstractNumId="1">
    <w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl>
    <w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="upperLetter"/><w:lvlText w:val="%2."/></w:lvl>
  </w:abstractNum>
  <w:num w:numId="10"><w:abstractNumId w:val="1"/></w:num>
</w:numbering>`
    );

    const numP = (ilvl, text, rPr = '') =>
      `<w:p><w:pPr><w:numPr><w:ilvl w:val="${ilvl}"/><w:numId w:val="10"/></w:numPr></w:pPr><w:r>${
        rPr ? `<w:rPr>${rPr}</w:rPr>` : ''
      }<w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
    const plainP = (text, rPr = '') =>
      `<w:p><w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;

    const bodyXml = [
      numP(0, 'Công thức hóa học của axit sunfuric là gì?', '<w:b/>'),
      numP(1, 'HCl'),
      numP(1, 'H2SO4', '<w:color w:val="FF0000"/>'),
      numP(1, 'HNO3'),
      numP(1, 'NaOH'),
      plainP('Thủ đô của nước Việt Nam là gì?', '<w:b/>'),
      plainP('Đà Nẵng'),
      plainP('Hải Phòng'),
      plainP('Hà Nội', '<w:u w:val="single"/>'),
      plainP('Huế'),
    ].join('');

    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${bodyXml}</w:body>
</w:document>`
    );

    const docxBuf = await zip.generateAsync({ type: 'nodebuffer' });
    const res = await importQuestionsFromDocument({
      buffer: docxBuf,
      originalName: 'word-numbering-and-plain.docx',
      mode: 'rule',
    });

    assert.equal(res.errors.length, 0);
    assert.equal(res.questions.length, 2);
    assert.equal(res.questions[0].correctAnswer, 'B');
    assert.equal(res.questions[0].options[1].text, 'H2SO4');
    assert.equal(res.questions[1].correctAnswer, 'C');
    assert.equal(res.questions[1].options[2].text, 'Hà Nội');
  });

  it('keeps C.Mác inside option A and detects paragraph-level red/bold answer despite stem highlight and stray space bolding', async () => {
    const zip = new JSZip();
    zip.file(
      '[Content_Types].xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>
</Types>`
    );
    zip.file(
      '_rels/.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
    );
    zip.file(
      'word/numbering.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:abstractNum w:abstractNumId="1">
    <w:lvl w:ilvl="0"><w:start w:val="161"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl>
  </w:abstractNum>
  <w:abstractNum w:abstractNumId="2">
    <w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="lowerLetter"/><w:lvlText w:val="%1."/></w:lvl>
  </w:abstractNum>
  <w:num w:numId="10"><w:abstractNumId w:val="1"/></w:num>
  <w:num w:numId="20"><w:abstractNumId w:val="2"/></w:num>
</w:numbering>`
    );

    const qStem = `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="10"/></w:numPr></w:pPr><w:r><w:rPr><w:highlight w:val="yellow"/></w:rPr><w:t>Luận điểm “học để làm việc, làm người, làm cán bộ. Học để phụng sự nhân dân và tổ quốc” là của ai?</w:t></w:r></w:p>`;
    const optA = `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="20"/></w:numPr></w:pPr><w:r><w:t>C.Mác</w:t></w:r></w:p>`;
    const optB = `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="20"/></w:numPr></w:pPr><w:r><w:t>V.Lê-nin</w:t></w:r></w:p>`;
    const optC = `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="20"/></w:numPr><w:rPr><w:b/><w:color w:val="FF0000"/></w:rPr></w:pPr><w:r><w:t>Hồ Chí Minh</w:t></w:r></w:p>`;
    const optD = `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="20"/></w:numPr></w:pPr><w:r><w:t>Stalin</w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve"> </w:t></w:r></w:p>`;

    const qStem2 = `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="10"/></w:numPr></w:pPr><w:r><w:t>Thủ đô của Việt Nam là gì?</w:t></w:r></w:p>`;
    const q2A = `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="20"/></w:numPr><w:rPr><w:b/><w:color w:val="C00000"/></w:rPr></w:pPr><w:r><w:t>Hà Nội</w:t></w:r></w:p>`;
    const q2B = `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="20"/></w:numPr></w:pPr><w:r><w:t>Huế</w:t></w:r></w:p>`;
    const q2C = `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="20"/></w:numPr></w:pPr><w:r><w:t>Đà Nẵng</w:t></w:r></w:p>`;
    const q2D = `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="20"/></w:numPr></w:pPr><w:r><w:t>Cần Thơ</w:t></w:r></w:p>`;

    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${qStem}${optA}${optB}${optC}${optD}${qStem2}${q2A}${q2B}${q2C}${q2D}</w:body>
</w:document>`
    );

    const docxBuf = await zip.generateAsync({ type: 'nodebuffer' });
    const res = await importQuestionsFromDocument({
      buffer: docxBuf,
      originalName: 'c-mac-and-reused-letter-list.docx',
      mode: 'rule',
    });

    assert.equal(res.errors.length, 0);
    assert.equal(res.questions.length, 2);
    assert.equal(res.questions[0].options[0].text, 'C.Mác');
    assert.equal(res.questions[0].options[1].text, 'V.Lê-nin');
    assert.equal(res.questions[0].options[2].text, 'Hồ Chí Minh');
    assert.equal(res.questions[0].options[3].text, 'Stalin');
    assert.equal(res.questions[0].correctAnswer, 'C');
    assert.equal(res.questions[1].correctAnswer, 'A');
  });

  it('detects styled wrapped loose D option and allows saving 3-option MCQ after removing missing D', async () => {
    const zip = new JSZip();
    zip.file(
      '[Content_Types].xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
    );
    zip.file(
      '_rels/.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
    );

    const p = (text, rPr = '') =>
      `<w:p><w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;

    const bodyXml = [
      p('50. Cách mạng giải phóng dân tộc là sự nghiệp đoàn kết của?', '<w:highlight w:val="yellow"/>'),
      p('A. Giai cấp công nhân với nông dân'),
      p('B. Giai cấp công nhân với trí thức'),
      p('C. Giai cấp công nhân với tiểu tư sản'),
      p('D Của toàn dân trên cơ sở liên minh công nông', '<w:b/><w:color w:val="FF0000"/>'),
      p('và đội ngũ trí thức', '<w:b/><w:color w:val="FF0000"/>'),
      p('182. Việc tán thành quốc tế III đánh dấu bước chuyển biến nào?'),
      p('a. Từ chủ nghĩa yêu nước đến chủ nghĩa Lê-nin'),
      p('b. Từ giác ngộ dân tộc đến giác ngộ giai cấp'),
      p('c. Tất cả sự chuyển biến trên', '<w:b/><w:color w:val="FF0000"/>'),
    ].join('');

    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${bodyXml}</w:body>
</w:document>`
    );

    const docxBuf = await zip.generateAsync({ type: 'nodebuffer' });
    const res = await importQuestionsFromDocument({
      buffer: docxBuf,
      originalName: 'wrapped-loose-and-3opt.docx',
      mode: 'rule',
    });

    assert.equal(res.questions.length, 1);
    assert.equal(res.questions[0].correctAnswer, 'D');
    assert.match(res.questions[0].options[3].text, /Của toàn dân.*đội ngũ trí thức/);

    assert.equal(res.incompleteQuestions.length, 1);
    assert.equal(res.incompleteQuestions[0].correctAnswer, 'C');

    // Simulate teacher removing empty option D so 3 options remain
    const trimmedToThree = {
      content: res.incompleteQuestions[0].content,
      options: res.incompleteQuestions[0].options.slice(0, 3),
      correctAnswer: res.incompleteQuestions[0].correctAnswer,
    };
    const validated = validateAndNormalizeSingleQuestion(trimmedToThree, 1);
    assert.equal(validated.options.length, 3);
    assert.equal(validated.correctAnswer, 'C');

    const snapshot = buildAttemptSnapshot({
      shuffleQuestions: false,
      shuffleOptions: true,
      questions: [{ _id: 'q1', ...validated }],
    });
    assert.equal(snapshot.optionOrders.q1.length, 3);
    const ordered = getOrderedOptionsForQuestion({ _id: 'q1', ...validated }, snapshot.optionOrders);
    assert.equal(ordered.length, 3);
  });
});


import { Exam } from '../src/models/Exam.js';
import { Submission } from '../src/models/Submission.js';
import { Notification } from '../src/models/Notification.js';
import { SYSTEM_BANK_QUESTIONS } from '../src/data/bank/index.js';
import { detectDuplicates } from '../src/services/duplicateDetector.js';
import { buildAttemptSnapshot, gradeSubmission } from '../src/services/examEngine.js';

function pickQuestions(subject, predicateOrLimit = 10, offset = 0, limitOverride = null) {
  let pool = SYSTEM_BANK_QUESTIONS.filter((q) => q.subject === subject);
  if (typeof predicateOrLimit === 'function') {
    pool = pool.filter(predicateOrLimit);
    if (limitOverride) pool = pool.slice(offset, offset + limitOverride);
  } else {
    pool = pool.slice(offset, offset + predicateOrLimit);
  }
  return pool.map((q) => ({
    content: q.content,
    options: q.options.map((o) => ({ key: o.key, text: o.text })),
    correctAnswer: q.correctAnswer,
    explanation: q.explanation,
  }));
}

function buildQ(content, [a, b, c, d], correctAnswer, explanation = '') {
  return {
    content,
    options: [
      { key: 'A', text: a },
      { key: 'B', text: b },
      { key: 'C', text: c },
      { key: 'D', text: d },
    ],
    correctAnswer,
    explanation,
  };
}

function buildSampleAnswers(questions, targetCorrectRatio = 0.8) {
  const answers = {};
  const correctLimit = Math.max(
    1,
    Math.min(questions.length, Math.round(questions.length * targetCorrectRatio))
  );
  const wrongPool = ['A', 'B', 'C', 'D'];

  questions.forEach((q, idx) => {
    if (idx < correctLimit) {
      answers[String(q._id)] = q.correctAnswer;
    } else {
      const wrong = wrongPool.find((k) => k !== q.correctAnswer) || 'A';
      answers[String(q._id)] = wrong;
    }
  });
  return answers;
}

export async function seedExamsAndSubmissions({ adminUser, teacherMap, classMap }) {
  const { toan, ly, hoa, anh, su } = teacherMap;
  const cls10A1 = classMap['10A1'];
  const cls10A2 = classMap['10A2'];
  const cls11A1 = classMap['11A1'];
  const cls11B2 = classMap['11B2'];
  const cls12A1 = classMap['12A1'];
  const cls12D1 = classMap['12D1'];

  const now = Date.now();
  const approvedAt = (hoursAgo) => new Date(now - hoursAgo * 3600 * 1000);

  const mkApproved = ({
    title,
    description,
    subject,
    grade,
    teacher,
    classIds = [],
    durationMinutes = 30,
    questions,
    hoursAgo = 72,
  }) => ({
    title,
    description,
    subject,
    grade,
    teacherId: teacher._id,
    author: teacher._id,
    status: 'approved',
    submittedForReviewAt: approvedAt(hoursAgo + 12),
    reviewedBy: adminUser._id,
    reviewedAt: approvedAt(hoursAgo),
    classIds,
    durationMinutes,
    maxAttempts: 3,
    maxTabSwitches: 3,
    shuffleQuestions: true,
    shuffleOptions: true,
    allowReview: true,
    requireFullscreen: true,
    questions,
  });

  // 1. Seed 32 APPROVED public exams on "Ngân hàng đề" covering ALL 9 subjects x ALL 4 grade groups
  const approvedExams = await Exam.create([
    // --- TOÁN HỌC (5 đề) ---
    mkApproved({
      title: 'Đề kiểm tra Giữa kỳ I - Toán 10 (Mệnh đề, Tập hợp & Bất phương trình)',
      description: 'Đề kiểm tra chuẩn kiến thức trọng tâm học kì I Toán lớp 10.',
      subject: 'Toán học',
      grade: 'Lớp 10',
      teacher: toan,
      classIds: [cls10A1._id],
      durationMinutes: 30,
      questions: pickQuestions('Toán học', (q) => q.grade === 'Lớp 10'),
      hoursAgo: 96,
    }),
    mkApproved({
      title: 'Đề ôn tập Chương Lượng giác & Dãy số - Toán 11',
      description: 'Tổng hợp phương trình lượng giác, cấp số cộng - cấp số nhân và xác suất lớp 11.',
      subject: 'Toán học',
      grade: 'Lớp 11',
      teacher: toan,
      classIds: [cls11A1._id],
      durationMinutes: 35,
      questions: pickQuestions('Toán học', (q) => q.grade === 'Lớp 11'),
      hoursAgo: 92,
    }),
    mkApproved({
      title: 'Đề kiểm tra Chuyên đề Khảo sát hàm số & Mũ - Logarit (Toán 12)',
      description: 'Rèn luyện kỹ năng giải nhanh cực trị, tiệm cận và phương trình mũ logarit.',
      subject: 'Toán học',
      grade: 'Lớp 12',
      teacher: toan,
      classIds: [cls12A1._id],
      durationMinutes: 40,
      questions: pickQuestions('Toán học', 12, 0),
      hoursAgo: 88,
    }),
    mkApproved({
      title: 'Đề thi thử Tốt nghiệp THPT - Môn Toán (Đề số 01)',
      description: 'Kiểm tra tổng hợp Khảo sát hàm số, Mũ - Logarit, Tích phân và Hình học Oxyz chuẩn THPT.',
      subject: 'Toán học',
      grade: 'Ôn thi Tốt nghiệp THPT',
      teacher: toan,
      classIds: [cls12A1._id, cls12D1._id],
      durationMinutes: 45,
      questions: pickQuestions('Toán học', 15, 0),
      hoursAgo: 84,
    }),
    mkApproved({
      title: 'Đề thi thử Tốt nghiệp THPT - Môn Toán (Đề số 02 - Nâng cao)',
      description: 'Tuyển chọn các câu hỏi vận dụng - vận dụng cao Giải tích 12 và Hình học không gian.',
      subject: 'Toán học',
      grade: 'Ôn thi Tốt nghiệp THPT',
      teacher: toan,
      classIds: [],
      durationMinutes: 50,
      questions: pickQuestions('Toán học', 15, 10),
      hoursAgo: 80,
    }),

    // --- VẬT LÝ (4 đề) ---
    mkApproved({
      title: 'Đề kiểm tra Vật lý 10 - Động học, Định luật Newton & Bảo toàn cơ năng',
      description: 'Kiểm tra tổng hợp chuyển động đều, rơi tự do, định luật Newton và động lượng.',
      subject: 'Vật lý',
      grade: 'Lớp 10',
      teacher: ly,
      classIds: [cls10A2._id],
      durationMinutes: 25,
      questions: pickQuestions('Vật lý', (q) => q.grade === 'Lớp 10'),
      hoursAgo: 78,
    }),
    mkApproved({
      title: 'Đề ôn tập Giữa kỳ Vật lý 11 - Dao động điều hòa, Sóng & Quang học',
      description: 'Tổng hợp biên độ, tần số sóng cơ, giao thoa Y-âng và khúc xạ ánh sáng.',
      subject: 'Vật lý',
      grade: 'Lớp 11',
      teacher: ly,
      classIds: [cls11A1._id],
      durationMinutes: 30,
      questions: pickQuestions('Vật lý', (q) => q.grade === 'Lớp 11'),
      hoursAgo: 74,
    }),
    mkApproved({
      title: 'Đề kiểm tra Giữa kỳ I - Vật lý 12 (Dao động & Điện xoay chiều)',
      description: 'Đánh giá kiến thức trọng tâm Vật lý lớp 12 theo chuẩn cấu trúc thi THPT.',
      subject: 'Vật lý',
      grade: 'Lớp 12',
      teacher: ly,
      classIds: [cls12A1._id],
      durationMinutes: 35,
      questions: pickQuestions('Vật lý', 12, 0),
      hoursAgo: 70,
    }),
    mkApproved({
      title: 'Đề thi thử THPT Quốc gia - Môn Vật lý (Tổng hợp)',
      description: 'Bao gồm Dao động cơ, Sóng cơ, Điện xoay chiều, Sóng ánh sáng và Vật lý hạt nhân.',
      subject: 'Vật lý',
      grade: 'Ôn thi Tốt nghiệp THPT',
      teacher: ly,
      classIds: [cls12A1._id, cls10A2._id],
      durationMinutes: 40,
      questions: pickQuestions('Vật lý', 15, 10),
      hoursAgo: 68,
    }),

    // --- HÓA HỌC (4 đề) ---
    mkApproved({
      title: 'Đề kiểm tra Hóa học 10 - Nguyên tử, Liên kết hóa học & Halogen',
      description: 'Kiểm tra cấu hình electron, số oxi hóa, biến thiên entanpi và nhóm Halogen.',
      subject: 'Hóa học',
      grade: 'Lớp 10',
      teacher: hoa,
      classIds: [cls10A1._id],
      durationMinutes: 25,
      questions: pickQuestions('Hóa học', (q) => q.grade === 'Lớp 10'),
      hoursAgo: 66,
    }),
    mkApproved({
      title: 'Đề kiểm tra Hóa học 11 - Cân bằng hóa học, pH & Hiđrocacbon',
      description: 'Hệ thống câu hỏi tính pH, cân bằng Le Chatelier và ankan - anken - ankin - ancol.',
      subject: 'Hóa học',
      grade: 'Lớp 11',
      teacher: hoa,
      classIds: [cls11A1._id],
      durationMinutes: 30,
      questions: pickQuestions('Hóa học', (q) => q.grade === 'Lớp 11'),
      hoursAgo: 64,
    }),
    mkApproved({
      title: 'Đề kiểm tra tổng hợp Hóa học 12 - Este, Polime & Kim loại',
      description: 'Bao phủ kiến thức trọng tâm Hữu cơ và Vô cơ lớp 12 phục vụ ôn thi Tốt nghiệp.',
      subject: 'Hóa học',
      grade: 'Lớp 12',
      teacher: hoa,
      classIds: [cls12A1._id, cls11A1._id],
      durationMinutes: 35,
      questions: pickQuestions('Hóa học', 15, 0),
      hoursAgo: 62,
    }),
    mkApproved({
      title: 'Đề thi thử Tốt nghiệp THPT - Môn Hóa học (Tổng ôn Vô cơ & Hữu cơ)',
      description: 'Đề tổng hợp kiến thức Hóa học 10-11-12 chuẩn cấu trúc đề minh họa.',
      subject: 'Hóa học',
      grade: 'Ôn thi Tốt nghiệp THPT',
      teacher: hoa,
      classIds: [],
      durationMinutes: 45,
      questions: pickQuestions('Hóa học', 15, 12),
      hoursAgo: 60,
    }),

    // --- SINH HỌC (3 đề) ---
    mkApproved({
      title: 'Đề kiểm tra Sinh học 10 - Cấu trúc Tế bào, Nguyên phân & Giảm phân',
      description: 'Đề trắc nghiệm Sinh học tế bào và sinh học vi sinh vật lớp 10.',
      subject: 'Sinh học',
      grade: 'Lớp 10',
      teacher: hoa,
      classIds: [],
      durationMinutes: 25,
      questions: pickQuestions('Sinh học', (q) => q.grade === 'Lớp 10'),
      hoursAgo: 58,
    }),
    mkApproved({
      title: 'Đề ôn tập Sinh học 11 - Quang hợp, Tuần hoàn & Miễn dịch',
      description: 'Tổng hợp sinh lý thực vật và sinh lý động vật lớp 11.',
      subject: 'Sinh học',
      grade: 'Lớp 11',
      teacher: hoa,
      classIds: [],
      durationMinutes: 25,
      questions: pickQuestions('Sinh học', (q) => q.grade === 'Lớp 11'),
      hoursAgo: 56,
    }),
    mkApproved({
      title: 'Đề thi thử Tốt nghiệp THPT - Môn Sinh học (Di truyền & Tiến hóa)',
      description: 'Ôn luyện công thức ADN, quy luật Menđen, hoán vị gen và quần thể Hacđi - Vanbec.',
      subject: 'Sinh học',
      grade: 'Ôn thi Tốt nghiệp THPT',
      teacher: hoa,
      classIds: [cls12A1._id],
      durationMinutes: 40,
      questions: pickQuestions('Sinh học', 15, 0),
      hoursAgo: 54,
    }),

    // --- TIẾNG ANH (4 đề) ---
    mkApproved({
      title: 'Đề kiểm tra Tiếng Anh 10 - Global Success (Unit 1 - Unit 5)',
      description: 'Kiểm tra thì hiện tại, câu bị động, danh động từ và mệnh đề quan hệ không xác định.',
      subject: 'Tiếng Anh',
      grade: 'Lớp 10',
      teacher: anh,
      classIds: [cls10A1._id],
      durationMinutes: 25,
      questions: pickQuestions('Tiếng Anh', (q) => q.grade === 'Lớp 10'),
      hoursAgo: 52,
    }),
    mkApproved({
      title: 'Đề kiểm tra Tiếng Anh 11 - Động từ khuyết thiếu, Phân từ & Câu chẻ',
      description: 'Ôn tập Participle Clauses, Cleft Sentences và câu điều kiện hỗn hợp.',
      subject: 'Tiếng Anh',
      grade: 'Lớp 11',
      teacher: anh,
      classIds: [cls11B2._id],
      durationMinutes: 25,
      questions: pickQuestions('Tiếng Anh', (q) => q.grade === 'Lớp 11'),
      hoursAgo: 50,
    }),
    mkApproved({
      title: 'Đề luyện thi Tiếng Anh 12 - Ngữ pháp nâng cao & Thành ngữ',
      description: 'Tập trung cụm động từ, đảo ngữ, hòa hợp chủ vị và từ vựng học thuật.',
      subject: 'Tiếng Anh',
      grade: 'Lớp 12',
      teacher: anh,
      classIds: [cls12D1._id],
      durationMinutes: 35,
      questions: pickQuestions('Tiếng Anh', 15, 0),
      hoursAgo: 48,
    }),
    mkApproved({
      title: 'Đề thi thử Tốt nghiệp THPT - Môn Tiếng Anh (Đề chuẩn số 01)',
      description: 'Tổng hợp Thì động từ, Câu điều kiện, Bị động, Mệnh đề quan hệ và Đảo ngữ.',
      subject: 'Tiếng Anh',
      grade: 'Ôn thi Tốt nghiệp THPT',
      teacher: anh,
      classIds: [cls12A1._id, cls12D1._id, cls11B2._id],
      durationMinutes: 45,
      questions: pickQuestions('Tiếng Anh', 15, 10),
      hoursAgo: 46,
    }),

    // --- NGỮ VĂN (3 đề) ---
    mkApproved({
      title: 'Đề kiểm tra trắc nghiệm Đọc hiểu & Văn học trung đại - Ngữ văn 10',
      description: 'Ôn tập Sử thi Đăm Săn, Bình Ngô đại cáo, Thu điếu và biện pháp tu từ Tiếng Việt.',
      subject: 'Ngữ văn',
      grade: 'Lớp 10',
      teacher: su,
      classIds: [],
      durationMinutes: 25,
      questions: pickQuestions('Ngữ văn', (q) => q.grade === 'Lớp 10'),
      hoursAgo: 44,
    }),
    mkApproved({
      title: 'Đề ôn tập Ngữ văn 11 - Truyện Kiều, Chí Phèo & Thơ Mới',
      description: 'Hệ thống câu hỏi nhận diện và phân tích giá trị nhân đạo tác phẩm lớp 11.',
      subject: 'Ngữ văn',
      grade: 'Lớp 11',
      teacher: su,
      classIds: [],
      durationMinutes: 25,
      questions: pickQuestions('Ngữ văn', (q) => q.grade === 'Lớp 11'),
      hoursAgo: 42,
    }),
    mkApproved({
      title: 'Bộ câu hỏi ôn tập Văn học hiện đại Việt Nam - Ngữ văn 12 & Ôn thi THPT',
      description: 'Tổng hợp kiến thức Tây Tiến, Việt Bắc, Đất Nước, Sóng và Tuyên ngôn Độc lập.',
      subject: 'Ngữ văn',
      grade: 'Ôn thi Tốt nghiệp THPT',
      teacher: su,
      classIds: [cls12D1._id],
      durationMinutes: 35,
      questions: pickQuestions('Ngữ văn', 15, 0),
      hoursAgo: 40,
    }),

    // --- LỊCH SỬ (3 đề) ---
    mkApproved({
      title: 'Đề kiểm tra Lịch sử 10 - Các nền Văn minh Thế giới & Văn minh Đại Việt',
      description: 'Câu hỏi trọng tâm về Ai Cập, Đông Nam Á cổ và truyền thống lịch sử Đại Việt.',
      subject: 'Lịch sử',
      grade: 'Lớp 10',
      teacher: su,
      classIds: [],
      durationMinutes: 20,
      questions: pickQuestions('Lịch sử', (q) => q.grade === 'Lớp 10'),
      hoursAgo: 38,
    }),
    mkApproved({
      title: 'Đề kiểm tra Lịch sử 11 - Cách mạng tư sản & Kháng chiến bảo vệ Tổ quốc',
      description: 'Bao gồm Bạch Đằng 938, Như Nguyệt 1077, Diên Hồng và Tây Sơn đại phá quân Thanh.',
      subject: 'Lịch sử',
      grade: 'Lớp 11',
      teacher: su,
      classIds: [],
      durationMinutes: 25,
      questions: pickQuestions('Lịch sử', (q) => q.grade === 'Lớp 11'),
      hoursAgo: 36,
    }),
    mkApproved({
      title: 'Đề ôn tập Lịch sử Việt Nam & Thế giới giai đoạn 1945 - 2000 (THPT)',
      description: 'Hệ thống sự kiện Cách mạng tháng Tám, Điện Biên Phủ 1954 và Đại thắng Xuân 1975.',
      subject: 'Lịch sử',
      grade: 'Ôn thi Tốt nghiệp THPT',
      teacher: su,
      classIds: [cls12D1._id],
      durationMinutes: 35,
      questions: pickQuestions('Lịch sử', 15, 0),
      hoursAgo: 34,
    }),

    // --- ĐỊA LÝ (3 đề) ---
    mkApproved({
      title: 'Đề kiểm tra Địa lý 10 - Địa lý Tự nhiên đại cương & Dân cư',
      description: 'Chuyển động Trái Đất, kiến tạo mảng, gió Mậu dịch, thủy triều và quy luật đai cao.',
      subject: 'Địa lý',
      grade: 'Lớp 10',
      teacher: su,
      classIds: [],
      durationMinutes: 20,
      questions: pickQuestions('Địa lý', (q) => q.grade === 'Lớp 10'),
      hoursAgo: 32,
    }),
    mkApproved({
      title: 'Đề ôn tập Địa lý 11 - Kinh tế Thế giới (Hoa Kỳ, EU, Nhật Bản, Trung Quốc, ASEAN)',
      description: 'Chỉ số HDI, toàn cầu hóa WTO và thế mạnh phát triển các nền kinh tế lớn.',
      subject: 'Địa lý',
      grade: 'Lớp 11',
      teacher: su,
      classIds: [],
      durationMinutes: 25,
      questions: pickQuestions('Địa lý', (q) => q.grade === 'Lớp 11'),
      hoursAgo: 30,
    }),
    mkApproved({
      title: 'Đề kiểm tra Địa lý kinh tế & Vùng lãnh thổ Việt Nam - Ôn thi THPT',
      description: 'Kiến thức Atlat Địa lý Việt Nam và phát triển kinh tế 7 vùng trọng điểm.',
      subject: 'Địa lý',
      grade: 'Ôn thi Tốt nghiệp THPT',
      teacher: su,
      classIds: [cls12D1._id],
      durationMinutes: 35,
      questions: pickQuestions('Địa lý', 15, 0),
      hoursAgo: 28,
    }),

    // --- GDCD / KTPL (3 đề) ---
    mkApproved({
      title: 'Đề kiểm tra KTPL 10 - Thị trường, Ngân sách, Tín dụng & Hiến pháp',
      description: 'Câu hỏi trắc nghiệm Kinh tế - Pháp luật lớp 10 chương trình mới.',
      subject: 'GDCD / KTPL',
      grade: 'Lớp 10',
      teacher: su,
      classIds: [],
      durationMinutes: 20,
      questions: pickQuestions('GDCD / KTPL', (q) => q.grade === 'Lớp 10'),
      hoursAgo: 26,
    }),
    mkApproved({
      title: 'Đề ôn tập KTPL 11 - Cạnh tranh, Lạm phát, SWOT & Quyền dân chủ',
      description: 'Vận dụng xử lý tình huống kinh doanh, đạo đức kinh doanh và dân chủ cơ sở.',
      subject: 'GDCD / KTPL',
      grade: 'Lớp 11',
      teacher: su,
      classIds: [],
      durationMinutes: 25,
      questions: pickQuestions('GDCD / KTPL', (q) => q.grade === 'Lớp 11'),
      hoursAgo: 24,
    }),
    mkApproved({
      title: 'Đề kiểm tra GDCD / KTPL 12 - Công dân với Pháp luật (THPT)',
      description: 'Ôn tập hình thức thực hiện pháp luật, bình đẳng giới và quyền tự do cơ bản.',
      subject: 'GDCD / KTPL',
      grade: 'Lớp 12',
      teacher: su,
      classIds: [cls12D1._id],
      durationMinutes: 30,
      questions: pickQuestions('GDCD / KTPL', 15, 0),
      hoursAgo: 22,
    }),
  ]);

  // 2. Seed 4 PENDING exams waiting for Admin review (with duplicate & clean test cases)
  const sampleToanExactDup = SYSTEM_BANK_QUESTIONS.find((q) => q.seedKey === 'sys-toan-01');
  const sampleAnhExactDup = SYSTEM_BANK_QUESTIONS.find((q) => q.seedKey === 'sys-anh-01');
  const sampleHoaExactDup = SYSTEM_BANK_QUESTIONS.find((q) => q.seedKey === 'sys-hoa-01');

  const pendingSpecs = [
    {
      title: 'Đề ôn tập Toán 12 - Cực trị, Tiệm cận & Nguyên hàm (Cần duyệt)',
      description: 'Đề ôn tập do thầy Hùng biên soạn gửi lên Ngân hàng đề, gồm câu mới và 2 câu nghi trùng.',
      subject: 'Toán học',
      grade: 'Lớp 12',
      teacherId: toan._id,
      author: toan._id,
      status: 'pending',
      submittedForReviewAt: new Date(now - 5 * 3600 * 1000),
      classIds: [],
      durationMinutes: 30,
      maxAttempts: 1,
      maxTabSwitches: 3,
      shuffleQuestions: true,
      shuffleOptions: true,
      allowReview: true,
      requireFullscreen: true,
      questions: [
        buildQ(
          'Cho hàm số $y = x^4 - 2x^2 + 3$. Số điểm cực tiểu của hàm số đã cho là:',
          ['$0$', '$1$', '$2$', '$3$'],
          'C',
          "$y' = 4x^3 - 4x = 0 \\Leftrightarrow x = 0$ (cực đại) hoặc $x = \\pm 1$ (2 điểm cực tiểu)."
        ),
        buildQ(
          'Nguyên hàm của hàm số $f(x) = \\cos(3x - 1)$ trên $\\mathbb{R}$ là:',
          [
            '$\\frac{1}{3}\\sin(3x - 1) + C$',
            '$-\\frac{1}{3}\\sin(3x - 1) + C$',
            '$3\\sin(3x - 1) + C$',
            '$\\sin(3x - 1) + C$',
          ],
          'A',
          'Áp dụng công thức $\\int \\cos(ax+b)dx = \\frac{1}{a}\\sin(ax+b)+C$.'
        ),
        buildQ(
          `<p>${sampleToanExactDup.content.toUpperCase()}</p>`,
          sampleToanExactDup.options.map((o) => o.text),
          sampleToanExactDup.correctAnswer,
          sampleToanExactDup.explanation
        ),
        buildQ(
          'Đường tiệm cận ngang của đồ thị hàm số $y = \\frac{2x - 1}{x + 1}$ là đường thẳng nào:',
          ['$y = 1$', '$y = 2$', '$x = -1$', '$y = -1$'],
          'B',
          'Giới hạn khi $x \\to \\pm\\infty$ cho $\\lim y = 2$ nên tiệm cận ngang là $y = 2$.'
        ),
        buildQ(
          'Trong không gian $Oxyz$, mặt cầu $(S): (x-1)^2 + (y+2)^2 + z^2 = 16$ có tâm và bán kính là:',
          [
            '$I(1; -2; 0), R = 4$',
            '$I(-1; 2; 0), R = 4$',
            '$I(1; -2; 0), R = 16$',
            '$I(-1; 2; 0), R = 16$',
          ],
          'A',
          'Từ phương trình chính tắc suy ra $I(1;-2;0)$ và $R = \\sqrt{16} = 4$.'
        ),
        buildQ(
          'Thể tích khối chóp có diện tích đáy $B = 12$ và chiều cao $h = 5$ bằng bao nhiêu?',
          ['$60$', '$20$', '$30$', '$15$'],
          'B',
          '$V = \\frac{1}{3} B \\cdot h = \\frac{1}{3} \\cdot 12 \\cdot 5 = 20$.'
        ),
      ],
    },
    {
      title: 'Kiểm tra 15 phút Vật lý 11 - Điện trường & Dòng điện không đổi',
      description: 'Bộ câu hỏi mới hoàn toàn về định luật Cu-lông, điện thế và định luật Ôm toàn mạch.',
      subject: 'Vật lý',
      grade: 'Lớp 11',
      teacherId: ly._id,
      author: ly._id,
      status: 'pending',
      submittedForReviewAt: new Date(now - 3 * 3600 * 1000),
      classIds: [],
      durationMinutes: 15,
      maxAttempts: 2,
      maxTabSwitches: 3,
      shuffleQuestions: true,
      shuffleOptions: true,
      allowReview: true,
      requireFullscreen: true,
      questions: [
        buildQ(
          'Đơn vị đo cường độ điện trường trong hệ đo lường SI là:',
          ['Vôn trên mét ($V/m$)', 'Cu-lông ($C$)', 'Niu-tơn ($N$)', 'Giu-n ($J$)'],
          'A',
          'Cường độ điện trường $E = \\frac{U}{d}$ nên có đơn vị là $V/m$.'
        ),
        buildQ(
          'Hai điện tích điểm đặt trong chân không. Khi tăng khoảng cách giữa chúng lên gấp đôi thì lực tương tác tĩnh điện sẽ:',
          ['Tăng 2 lần', 'Giảm 2 lần', 'Tăng 4 lần', 'Giảm 4 lần'],
          'D',
          'Theo định luật Cu-lông $F = k\\frac{|q_1 q_2|}{r^2}$, lực $F$ tỉ lệ nghịch với bình phương khoảng cách.'
        ),
        buildQ(
          'Suất điện động của nguồn điện được định nghĩa bằng đại lượng nào?',
          [
            'Tích giữa công của lực lạ và điện lượng dịch chuyển',
            'Thương số giữa công của lực lạ và độ lớn điện tích dịch chuyển qua nguồn',
            'Hiệu điện thế hai cực khi mạch hở nhân điện trở trong',
            'Cường độ dòng điện chạy qua mạch ngoài',
          ],
          'B',
          'Công thức định nghĩa suất điện động: $\\mathcal{E} = \\frac{A_{lạ}}{q}$.'
        ),
        buildQ(
          'Một tụ điện có điện dung $C = 20\\mu F$ được tích điện dưới hiệu điện thế $U = 100V$. Điện tích của tụ điện là:',
          ['$2\\cdot 10^{-3} C$', '$2\\cdot 10^{-4} C$', '$5\\cdot 10^{-3} C$', '$20\\cdot 10^{-2} C$'],
          'A',
          '$Q = C\\cdot U = 20\\cdot 10^{-6} \\cdot 100 = 2\\cdot 10^{-3} C$.'
        ),
        buildQ(
          'Trong mạch điện kín gồm nguồn có suất điện động $\\mathcal{E}$, điện trở trong $r$ và mạch ngoài có điện trở $R$, cường độ dòng điện được tính bởi:',
          [
            '$I = \\frac{\\mathcal{E}}{R}$',
            '$I = \\frac{\\mathcal{E}}{r}$',
            '$I = \\frac{\\mathcal{E}}{R + r}$',
            '$I = \\mathcal{E}(R + r)$',
          ],
          'C',
          'Theo định luật Ôm đối với toàn mạch: $I = \\frac{\\mathcal{E}}{R + r}$.'
        ),
        buildQ(
          'Công suất tỏa nhiệt trên điện trở thuần $R$ khi có dòng điện không đổi cường độ $I$ chạy qua là:',
          ['$P = R I$', '$P = R I^2$', '$P = \\frac{I^2}{R}$', '$P = R^2 I$'],
          'B',
          'Theo định luật Jun - Len-xơ: $P = R I^2$.'
        ),
      ],
    },
    {
      title: 'Đề tổng ôn Tiếng Anh Tốt nghiệp THPT - Đề số 02 (Chờ duyệt)',
      description: 'Đề tổng hợp từ vựng và cấu trúc ngữ pháp lớp 12 gửi xét duyệt lên Ngân hàng đề.',
      subject: 'Tiếng Anh',
      grade: 'Ôn thi Tốt nghiệp THPT',
      teacherId: anh._id,
      author: anh._id,
      status: 'pending',
      submittedForReviewAt: new Date(now - 2 * 3600 * 1000),
      classIds: [],
      durationMinutes: 20,
      maxAttempts: 2,
      maxTabSwitches: 3,
      shuffleQuestions: true,
      shuffleOptions: true,
      allowReview: true,
      requireFullscreen: true,
      questions: [
        buildQ(
          'Choose the correct answer: Neither Lan nor her classmates ____ absent from the literature seminar yesterday.',
          ['was', 'were', 'is', 'are'],
          'B',
          'Với cấu trúc "Neither A nor B", động từ chia theo chủ ngữ gần nhất ("her classmates" - số nhiều) ở thì quá khứ -> "were".'
        ),
        buildQ(
          'Hardly ____ the station when the morning train to Da Nang departed.',
          ['had we reached', 'we had reached', 'did we reached', 'reached we'],
          'A',
          'Đảo ngữ với "Hardly + had + S + V3/ed + when + S + V2/ed".'
        ),
        buildQ(
          'She asked me where ____ my summer holiday the previous year.',
          ['had I spent', 'I had spent', 'did I spend', 'I spend'],
          'B',
          'Câu tường thuật dạng Wh-question không đảo ngữ và lùi thì quá khứ đơn thành quá khứ hoàn thành.'
        ),
        buildQ(
          sampleAnhExactDup.content,
          sampleAnhExactDup.options.map((o) => o.text),
          sampleAnhExactDup.correctAnswer,
          sampleAnhExactDup.explanation
        ),
        buildQ(
          'Choose the correct answer: Neither Lan nor her classmates ____ absent from the literature seminar yesterday!',
          ['was', 'were', 'is', 'are'],
          'B',
          'Trùng với câu 1 trong cùng đề.'
        ),
      ],
    },
    {
      title: 'Đề kiểm tra Hóa học hữu cơ 12 - Amin, Aminoaxit & Peptit',
      description: 'Bộ câu hỏi ôn tập chương Amin - Protein do thầy Nam gửi duyệt lên Ngân hàng đề.',
      subject: 'Hóa học',
      grade: 'Lớp 12',
      teacherId: hoa._id,
      author: hoa._id,
      status: 'pending',
      submittedForReviewAt: new Date(now - 1 * 3600 * 1000),
      classIds: [],
      durationMinutes: 25,
      maxAttempts: 2,
      maxTabSwitches: 3,
      shuffleQuestions: true,
      shuffleOptions: true,
      allowReview: true,
      requireFullscreen: true,
      questions: [
        buildQ(
          'Dung dịch metylamin ($CH_3NH_2$) làm đổi màu giấy quỳ tím sang màu gì?',
          ['Đỏ', 'Xanh', 'Không đổi màu', 'Mất màu'],
          'B',
          'Metylamin có tính bazơ mạnh hơn amoniac nên dung dịch làm quỳ tím hóa xanh.'
        ),
        buildQ(
          'Chất nào sau đây thuộc loại đipeptit?',
          ['$Gly-Ala$', '$Gly-Ala-Val$', '$Ala-Gly-Glu-Val$', 'Glucozơ'],
          'A',
          '$Gly-Ala$ được tạo từ $2$ gốc $\\alpha$-aminoaxit liên kết với nhau bằng $1$ liên kết peptit.'
        ),
        buildQ(
          sampleHoaExactDup.content,
          sampleHoaExactDup.options.map((o) => o.text),
          sampleHoaExactDup.correctAnswer,
          sampleHoaExactDup.explanation
        ),
        buildQ(
          'Khi nhỏ vài giọt nước brom vào ống nghiệm chứa dung dịch anilin ($C_6H_5NH_2$), hiện tượng quan sát được là gì?',
          [
            'Xuất hiện kết tủa trắng 2,4,6-tribromanilin',
            'Có khí màu nâu đỏ thoát ra',
            'Dung dịch hóa xanh tím',
            'Không có hiện tượng gì',
          ],
          'A',
          'Do nhóm $-NH_2$ hoạt hóa vòng benzen nên anilin phản ứng thế dễ dàng với $Br_2$ tạo kết tủa trắng.'
        ),
      ],
    },
  ];

  const pendingExams = [];
  for (const spec of pendingSpecs) {
    const duplicateReport = await detectDuplicates({
      questions: spec.questions,
      subject: spec.subject,
    });
    pendingExams.push(await Exam.create({ ...spec, duplicateReport }));
  }

  // 3. Seed 3 REJECTED exams with explicit rejectionReason
  const rejectedSpecs = [
    {
      title: 'Đề kiểm tra thử Khảo sát hàm số - Toán 12 (Bản nháp cũ)',
      description: 'Đề gửi thử nghiệm trước đó cần bổ sung lời giải và loại bỏ câu trùng.',
      subject: 'Toán học',
      grade: 'Lớp 12',
      teacherId: toan._id,
      author: toan._id,
      status: 'rejected',
      submittedForReviewAt: new Date(now - 48 * 3600 * 1000),
      reviewedBy: adminUser._id,
      reviewedAt: new Date(now - 36 * 3600 * 1000),
      rejectionReason:
        'Phát hiện trùng câu hỏi với Đề thi thử Tốt nghiệp THPT - Môn Toán (Đề số 01) và một số câu vận dụng chưa có lời giải chi tiết.',
      classIds: [cls12A1._id],
      durationMinutes: 25,
      maxAttempts: 2,
      maxTabSwitches: 3,
      shuffleQuestions: false,
      shuffleOptions: true,
      allowReview: true,
      requireFullscreen: true,
      questions: pickQuestions('Toán học', 6, 0),
    },
    {
      title: 'Kiểm tra nhanh Polime & Vật liệu tổng hợp - Hóa 12',
      description: 'Đề ôn tập ngắn chương Polime.',
      subject: 'Hóa học',
      grade: 'Lớp 12',
      teacherId: hoa._id,
      author: hoa._id,
      status: 'rejected',
      submittedForReviewAt: new Date(now - 30 * 3600 * 1000),
      reviewedBy: adminUser._id,
      reviewedAt: new Date(now - 24 * 3600 * 1000),
      rejectionReason: 'Cần cập nhật lại danh pháp IUPAC theo Chương trình GDPT mới 2018.',
      classIds: [],
      durationMinutes: 15,
      maxAttempts: 1,
      maxTabSwitches: 3,
      shuffleQuestions: true,
      shuffleOptions: true,
      allowReview: true,
      requireFullscreen: true,
      questions: pickQuestions('Hóa học', 5, 16),
    },
    {
      title: 'Đề luyện tập Ngữ văn 10 - Văn học dân gian (Cần sửa)',
      description: 'Đề ngắn kiểm tra sử thi và ca dao lớp 10.',
      subject: 'Ngữ văn',
      grade: 'Lớp 10',
      teacherId: su._id,
      author: su._id,
      status: 'rejected',
      submittedForReviewAt: new Date(now - 20 * 3600 * 1000),
      reviewedBy: adminUser._id,
      reviewedAt: new Date(now - 16 * 3600 * 1000),
      rejectionReason: 'Số lượng câu hỏi còn ít (dưới 8 câu cho bài kiểm tra 15 phút) và trùng đề Ngân hàng.',
      classIds: [],
      durationMinutes: 15,
      maxAttempts: 1,
      maxTabSwitches: 3,
      shuffleQuestions: true,
      shuffleOptions: true,
      allowReview: true,
      requireFullscreen: true,
      questions: pickQuestions('Ngữ văn', (q) => q.grade === 'Lớp 10').slice(0, 5),
    },
  ];

  const rejectedExams = [];
  for (const spec of rejectedSpecs) {
    const duplicateReport = await detectDuplicates({
      questions: spec.questions,
      subject: spec.subject,
    });
    rejectedExams.push(await Exam.create({ ...spec, duplicateReport }));
  }

  // 4. Seed 5 PRIVATE exams in teachers' "Đề của tôi" assigned directly to classes
  const privateExams = await Exam.create([
    {
      title: 'Kiểm tra 15 phút - Mệnh đề, Tập hợp & Tổ hợp (Toán 10)',
      description: 'Bài kiểm tra kiến thức cơ bản Toán khối 10 lưu nội bộ lớp 10A1 & 10A2.',
      subject: 'Toán học',
      grade: 'Lớp 10',
      teacherId: toan._id,
      author: toan._id,
      status: 'private',
      classIds: [cls10A1._id, cls10A2._id],
      durationMinutes: 15,
      maxAttempts: 2,
      maxTabSwitches: 3,
      shuffleQuestions: true,
      shuffleOptions: true,
      allowReview: true,
      requireFullscreen: true,
      questions: pickQuestions('Toán học', 10, 10),
    },
    {
      title: 'Kiểm tra chuyên đề Sinh học 12 - Cơ chế di truyền & Tiến hóa',
      description: 'Ôn tập công thức ADN, quy luật Menđen và tiến hóa - sinh thái.',
      subject: 'Sinh học',
      grade: 'Lớp 12',
      teacherId: hoa._id,
      author: hoa._id,
      status: 'private',
      classIds: [cls12A1._id],
      durationMinutes: 25,
      maxAttempts: 2,
      maxTabSwitches: 3,
      shuffleQuestions: false,
      shuffleOptions: true,
      allowReview: true,
      requireFullscreen: true,
      questions: pickQuestions('Sinh học', 10, 0),
    },
    {
      title: 'Kiểm tra định kỳ Hóa học 11 - Nitơ, Photpho & Cân bằng hóa học',
      description: 'Đề luyện tập riêng cho lớp 11A1.',
      subject: 'Hóa học',
      grade: 'Lớp 11',
      teacherId: hoa._id,
      author: hoa._id,
      status: 'private',
      classIds: [cls11A1._id],
      durationMinutes: 20,
      maxAttempts: 2,
      maxTabSwitches: 3,
      shuffleQuestions: true,
      shuffleOptions: true,
      allowReview: true,
      requireFullscreen: true,
      questions: pickQuestions('Hóa học', 10, 15),
    },
    {
      title: 'Bài tập cuối tuần Vật lý 10 - Cơ năng & Định luật bảo toàn',
      description: 'Bài kiểm tra ngắn giao riêng cho lớp 10A2.',
      subject: 'Vật lý',
      grade: 'Lớp 10',
      teacherId: ly._id,
      author: ly._id,
      status: 'private',
      classIds: [cls10A2._id],
      durationMinutes: 20,
      maxAttempts: 3,
      maxTabSwitches: 3,
      shuffleQuestions: true,
      shuffleOptions: true,
      allowReview: true,
      requireFullscreen: true,
      questions: pickQuestions('Vật lý', (q) => q.grade === 'Lớp 10'),
    },
    {
      title: 'Kiểm tra nhanh Tiếng Anh 11B2 - Participle & Modal Verbs',
      description: 'Đề luyện tập riêng của lớp 11B2 chưa gửi lên Ngân hàng đề.',
      subject: 'Tiếng Anh',
      grade: 'Lớp 11',
      teacherId: anh._id,
      author: anh._id,
      status: 'private',
      classIds: [cls11B2._id],
      durationMinutes: 15,
      maxAttempts: 2,
      maxTabSwitches: 3,
      shuffleQuestions: true,
      shuffleOptions: true,
      allowReview: true,
      requireFullscreen: true,
      questions: pickQuestions('Tiếng Anh', (q) => q.grade === 'Lớp 11'),
    },
  ]);

  const allExams = [...approvedExams, ...pendingExams, ...rejectedExams, ...privateExams];

  // 5. Generate realistic student Submissions for exams assigned to classes
  const submissionDocs = [];
  const sampleClassLookup = {
    [String(cls10A1._id)]: cls10A1,
    [String(cls10A2._id)]: cls10A2,
    [String(cls11A1._id)]: cls11A1,
    [String(cls11B2._id)]: cls11B2,
    [String(cls12A1._id)]: cls12A1,
    [String(cls12D1._id)]: cls12D1,
  };
  const ratios = [0.95, 0.87, 0.78, 0.67, 0.9, 0.6];

  allExams.forEach((exam, examIdx) => {
    if (!exam.classIds || exam.classIds.length === 0) return;
    const firstClass = sampleClassLookup[String(exam.classIds[0])];
    if (!firstClass) return;

    const targetStudents = firstClass.students.slice(0, 5);
    targetStudents.forEach((stuId, stuIdx) => {
      const ratio = ratios[(examIdx + stuIdx) % ratios.length];
      const answers = buildSampleAnswers(exam.questions, ratio);
      const { questionOrder, optionOrders } = buildAttemptSnapshot(exam);
      const { correctCount, totalQuestions, score } = gradeSubmission(exam.questions, answers);

      const durationSeconds = 300 + ((examIdx * 137 + stuIdx * 97) % 750);
      const submittedAt = new Date(now - (examIdx + 1) * 3600 * 1000 - stuIdx * 600 * 1000);
      const startedAt = new Date(submittedAt.getTime() - durationSeconds * 1000);
      const effectiveDeadline = new Date(
        startedAt.getTime() + exam.durationMinutes * 60 * 1000
      );
      const tabSwitchCount = stuIdx === 3 ? 2 : stuIdx === 4 ? 1 : 0;

      submissionDocs.push({
        examId: exam._id,
        classId: firstClass._id,
        studentId: stuId,
        attemptNumber: 1,
        status: 'submitted',
        startedAt,
        effectiveDeadline,
        submittedAt,
        durationSeconds,
        questionOrder,
        optionOrders,
        answers,
        flaggedQuestions: [],
        tabSwitchCount,
        tabSwitchLogs:
          tabSwitchCount > 0
            ? Array.from({ length: tabSwitchCount }, (_, k) => ({
                timestamp: new Date(startedAt.getTime() + (k + 1) * 90000),
                reason: k === 0 ? 'visibilitychange' : 'fullscreen_exit',
              }))
            : [],
        lastTabSwitchAt:
          tabSwitchCount > 0 ? new Date(startedAt.getTime() + 180000) : null,
        autoSubmitReason: null,
        correctCount,
        totalQuestions,
        score,
      });
    });
  });

  await Submission.insertMany(submissionDocs);

  // 6. Seed THPT 2025 mixed-type exams (true_false, short_answer, essay alongside mcq)
  const thpt2025Exams = await Exam.create([
    {
      title: 'Đề minh họa THPT 2025 - Toán (Hỗn hợp 4 dạng)',
      description: 'Đề thi thử theo cấu trúc THPT 2025 với trắc nghiệm, đúng/sai 4 ý, trả lời ngắn và tự luận.',
      subject: 'Toán học',
      grade: 'Ôn thi Tốt nghiệp THPT',
      teacherId: toan._id,
      author: toan._id,
      status: 'approved',
      submittedForReviewAt: approvedAt(20),
      reviewedBy: adminUser._id,
      reviewedAt: approvedAt(18),
      classIds: [cls12A1._id],
      durationMinutes: 90,
      maxAttempts: 2,
      maxTabSwitches: 3,
      shuffleQuestions: false,
      shuffleOptions: true,
      allowReview: true,
      requireFullscreen: true,
      questions: [
        // MCQ questions
        {
          questionType: 'mcq',
          points: 1,
          content: 'Giá trị lớn nhất của hàm số $y = -x^2 + 4x - 3$ trên đoạn $[0; 3]$ bằng:',
          options: [
            { key: 'A', text: '$0$' },
            { key: 'B', text: '$1$' },
            { key: 'C', text: '$2$' },
            { key: 'D', text: '$3$' },
          ],
          correctAnswer: 'B',
          explanation: '$y\' = -2x + 4 = 0 \\Rightarrow x = 2$. $y(0) = -3$, $y(2) = 1$, $y(3) = 0$. Vậy $\\max y = 1$.',
        },
        {
          questionType: 'mcq',
          points: 1,
          content: 'Tập xác định của hàm số $y = \\log_2(x - 1)$ là:',
          options: [
            { key: 'A', text: '$(1; +\\infty)$' },
            { key: 'B', text: '$[1; +\\infty)$' },
            { key: 'C', text: '$(0; +\\infty)$' },
            { key: 'D', text: '$\\mathbb{R}$' },
          ],
          correctAnswer: 'A',
          explanation: 'Điều kiện $x - 1 > 0 \\Rightarrow x > 1$.',
        },
        // True/False questions (THPT 2025 format: 4 sub-questions)
        {
          questionType: 'true_false',
          points: 1,
          content: 'Cho hàm số $f(x) = x^3 - 3x + 2$. Xét tính đúng/sai của mỗi khẳng định sau:',
          subQuestions: [
            { key: 'a', text: '$f\'(x) = 3x^2 - 3$', isTrue: true },
            { key: 'b', text: 'Hàm số đạt cực đại tại $x = 1$', isTrue: false },
            { key: 'c', text: 'Hàm số đạt cực tiểu tại $x = 1$', isTrue: true },
            { key: 'd', text: '$f(0) = 2$', isTrue: true },
          ],
          explanation: '$f\'(x) = 3x^2 - 3 = 0 \\Rightarrow x = \\pm 1$. $f\'\'(x) = 6x$; $f\'\'(1) = 6 > 0$ nên cực tiểu.',
        },
        {
          questionType: 'true_false',
          points: 1,
          content: 'Cho cấp số cộng $(u_n)$ có $u_1 = 3$ và công sai $d = 2$. Xét tính đúng/sai:',
          subQuestions: [
            { key: 'a', text: '$u_5 = 11$', isTrue: true },
            { key: 'b', text: '$S_{10} = 120$', isTrue: true },
            { key: 'c', text: '$u_{10} = 22$', isTrue: false },
            { key: 'd', text: 'Dãy $(u_n)$ là dãy tăng', isTrue: true },
          ],
          explanation: '$u_n = 3 + (n-1)\\cdot 2$. $u_5 = 11$, $u_{10} = 21$. $S_{10} = 10 \\cdot (3 + 21)/2 = 120$.',
        },
        // Short answer questions
        {
          questionType: 'short_answer',
          points: 1,
          content: 'Tính $\\int_0^1 (2x + 1) dx = ?$',
          correctText: '2',
          acceptedAnswers: ['2.0', '2,0'],
          explanation: '$\\int_0^1 (2x+1)dx = [x^2 + x]_0^1 = 2$.',
        },
        {
          questionType: 'short_answer',
          points: 1,
          content: 'Cho $\\log_2 8 = ?$',
          correctText: '3',
          acceptedAnswers: ['3.0', '3,0'],
          explanation: '$\\log_2 8 = \\log_2 2^3 = 3$.',
        },
        // Essay question
        {
          questionType: 'essay',
          points: 2,
          content: 'Khảo sát sự biến thiên và vẽ đồ thị hàm số $y = x^3 - 3x^2 + 4$. Từ đồ thị, biện luận theo tham số $m$ số nghiệm của phương trình $x^3 - 3x^2 + 4 = m$.',
          sampleAnswer: 'Tập xác định $\\mathbb{R}$. $y\' = 3x^2 - 6x = 3x(x-2) = 0 \\Rightarrow x = 0$ (CĐ, $y = 4$), $x = 2$ (CT, $y = 0$). Bảng biến thiên: tăng trên $(-\\infty; 0)$, giảm trên $(0; 2)$, tăng trên $(2; +\\infty)$. Phương trình có 3 nghiệm khi $0 < m < 4$, 2 nghiệm khi $m = 0$ hoặc $m = 4$, 1 nghiệm khi $m < 0$ hoặc $m > 4$.',
          explanation: '',
        },
      ],
    },
    {
      title: 'Đề minh họa THPT 2025 - Vật lý (Đề hỗn hợp)',
      description: 'Đề thi thử Vật lý theo cấu trúc mới THPT 2025 kết hợp trắc nghiệm và tự luận.',
      subject: 'Vật lý',
      grade: 'Ôn thi Tốt nghiệp THPT',
      teacherId: ly._id,
      author: ly._id,
      status: 'approved',
      submittedForReviewAt: approvedAt(16),
      reviewedBy: adminUser._id,
      reviewedAt: approvedAt(14),
      classIds: [cls12A1._id, cls10A2._id],
      durationMinutes: 60,
      maxAttempts: 2,
      maxTabSwitches: 3,
      shuffleQuestions: false,
      shuffleOptions: true,
      allowReview: true,
      requireFullscreen: true,
      questions: [
        {
          questionType: 'mcq',
          points: 1,
          content: 'Đơn vị đo tần số trong hệ SI là:',
          options: [
            { key: 'A', text: 'Hz (Héc)' },
            { key: 'B', text: 'rad/s' },
            { key: 'C', text: 's (giây)' },
            { key: 'D', text: 'N (Niu-tơn)' },
          ],
          correctAnswer: 'A',
          explanation: 'Tần số $f$ có đơn vị $Hz = 1/s$.',
        },
        {
          questionType: 'true_false',
          points: 1,
          content: 'Một con lắc lò xo dao động điều hòa. Xét tính đúng/sai:',
          subQuestions: [
            { key: 'a', text: 'Chu kì dao động tỉ lệ thuận với khối lượng vật nặng', isTrue: false },
            { key: 'b', text: 'Biên độ dao động không phụ thuộc vào tần số', isTrue: true },
            { key: 'c', text: 'Cơ năng bảo toàn khi bỏ qua ma sát', isTrue: true },
            { key: 'd', text: 'Lực kéo về tỉ lệ thuận với li độ', isTrue: true },
          ],
          explanation: '$T = 2\\pi\\sqrt{m/k}$, tỉ lệ $\\sqrt{m}$ chứ không phải $m$.',
        },
        {
          questionType: 'short_answer',
          points: 1,
          content: 'Một vật rơi tự do từ độ cao $h = 45m$ (lấy $g = 10 m/s^2$). Thời gian rơi bằng bao nhiêu giây?',
          correctText: '3',
          acceptedAnswers: ['3.0', '3,0', '3s', '3 s'],
          explanation: '$h = \\frac{1}{2}gt^2 \\Rightarrow t = \\sqrt{\\frac{2h}{g}} = \\sqrt{9} = 3s$.',
        },
        {
          questionType: 'essay',
          points: 2,
          content: 'Trình bày và chứng minh định luật bảo toàn động lượng cho hệ hai vật va chạm. Áp dụng: Một viên đạn khối lượng $m = 10g$ bay ngang với vận tốc $v = 400 m/s$ xuyên vào bao cát khối lượng $M = 4 kg$ treo trên sợi dây. Tìm vận tốc của hệ ngay sau khi đạn găm vào bao cát.',
          sampleAnswer: 'Theo ĐL II Newton cho hệ: $\\vec{F}_{\\text{ngoài}} = \\frac{d\\vec{p}}{dt}$. Khi $\\vec{F}_{\\text{ngoài}} = 0$: $\\vec{p}_\\text{trước} = \\vec{p}_\\text{sau}$. Áp dụng: $mv = (m+M)V \\Rightarrow V = \\frac{0.01 \\times 400}{0.01 + 4} = \\frac{4}{4.01} \\approx 1 m/s$.',
          explanation: '',
        },
      ],
    },
  ]);

  // 7. Create submissions for THPT 2025 exams, including pending_manual grading
  const thpt2025SubmissionDocs = [];
  const thpt2025Exam = thpt2025Exams[0]; // Toán exam
  const cls12A1Students = cls12A1.students.slice(0, 4);

  for (let si = 0; si < cls12A1Students.length; si++) {
    const stuId = cls12A1Students[si];
    const { questionOrder, optionOrders } = buildAttemptSnapshot(thpt2025Exam);
    const answers = {};
    const manualGrades = {};

    // Generate realistic answers for each question
    for (const q of thpt2025Exam.questions) {
      const qId = String(q._id);
      const qType = q.questionType || 'mcq';

      if (qType === 'mcq') {
        answers[qId] = si < 3 ? q.correctAnswer : 'B'; // 3 students get correct
      } else if (qType === 'true_false') {
        // Student 0: all correct, Student 1: 3/4, Student 2: 2/4, Student 3: 1/4
        const subs = {};
        for (const sq of q.subQuestions) {
          if (si === 0) subs[sq.key] = sq.isTrue;
          else if (si === 1) subs[sq.key] = sq.key === 'd' ? !sq.isTrue : sq.isTrue;
          else if (si === 2) subs[sq.key] = (sq.key === 'c' || sq.key === 'd') ? !sq.isTrue : sq.isTrue;
          else subs[sq.key] = sq.key === 'a' ? sq.isTrue : !sq.isTrue;
        }
        answers[qId] = subs;
      } else if (qType === 'short_answer') {
        if (si < 2) answers[qId] = q.correctText;
        else if (si === 2) answers[qId] = q.correctText.replace('.', ','); // comma variant
        else answers[qId] = 'sai';
      } else if (qType === 'essay') {
        answers[qId] = {
          text: si === 0
            ? 'Bài làm đầy đủ, trình bày chi tiết bảng biến thiên và vẽ đồ thị chính xác.'
            : si === 1
              ? 'Bài làm khá tốt, có phần biện luận theo m nhưng thiếu trường hợp m = 0.'
              : 'Bài làm sơ sài.',
          imageUrl: '',
        };
        // Only student 0 has been manually graded
        if (si === 0) {
          manualGrades[qId] = {
            earnedPoints: 1.8,
            maxPoints: 2,
            feedback: 'Trình bày rõ ràng, chỉ thiếu kết luận cuối cùng.',
            gradedAt: new Date(now - 2 * 3600 * 1000),
            gradedBy: toan._id,
          };
        }
      }
    }

    const { correctCount, totalQuestions, score, autoScore, maxScore, gradingStatus } =
      gradeSubmission(thpt2025Exam.questions, answers, manualGrades);

    const startedAt = new Date(now - (10 + si) * 3600 * 1000);
    const submittedAt = new Date(startedAt.getTime() + 3600 * 1000);
    const effectiveDeadline = new Date(startedAt.getTime() + thpt2025Exam.durationMinutes * 60000);

    thpt2025SubmissionDocs.push({
      examId: thpt2025Exam._id,
      classId: cls12A1._id,
      studentId: stuId,
      attemptNumber: 1,
      status: 'submitted',
      startedAt,
      effectiveDeadline,
      submittedAt,
      durationSeconds: 3600,
      questionOrder,
      optionOrders,
      answers,
      flaggedQuestions: [],
      tabSwitchCount: 0,
      tabSwitchLogs: [],
      lastTabSwitchAt: null,
      autoSubmitReason: null,
      correctCount,
      totalQuestions,
      score,
      autoScore,
      maxScore,
      gradingStatus,
      manualGrades,
    });
  }

  if (thpt2025SubmissionDocs.length > 0) {
    await Submission.insertMany(thpt2025SubmissionDocs);
  }

  // 8. Seed sample Notification documents for teachers and students
  const notificationDocs = [
    // Notification for teacher: exam approved
    {
      userId: toan._id,
      type: 'exam_approved',
      title: 'Đề thi đã được phê duyệt',
      message: `Đề "${thpt2025Exams[0].title}" đã được duyệt lên Ngân hàng đề công khai.`,
      link: '/teacher/question-bank',
      isRead: false,
      metadata: { examId: String(thpt2025Exams[0]._id), status: 'approved' },
    },
    {
      userId: ly._id,
      type: 'exam_approved',
      title: 'Đề thi đã được phê duyệt',
      message: `Đề "${thpt2025Exams[1].title}" đã được duyệt lên Ngân hàng đề công khai.`,
      link: '/teacher/question-bank',
      isRead: true,
      metadata: { examId: String(thpt2025Exams[1]._id), status: 'approved' },
    },
    // Notification for teacher: exam rejected
    {
      userId: toan._id,
      type: 'exam_rejected',
      title: 'Đề thi cần chỉnh sửa',
      message: 'Đề "Đề kiểm tra thử Khảo sát hàm số - Toán 12" bị từ chối duyệt: Phát hiện trùng câu hỏi.',
      link: '/teacher/exams',
      isRead: false,
      metadata: { status: 'rejected' },
    },
    // Notification for student: new exam assigned
    ...cls12A1.students.slice(0, 5).map((stuId) => ({
      userId: stuId,
      type: 'exam_assigned',
      title: 'Có bài kiểm tra mới',
      message: `Giáo viên đã giao đề "${thpt2025Exams[0].title}" cho lớp của bạn.`,
      link: '/student/exams',
      isRead: false,
      metadata: { examId: String(thpt2025Exams[0]._id) },
    })),
    // Notification for student: essay graded
    {
      userId: cls12A1Students[0],
      type: 'exam_graded',
      title: 'Bài tự luận đã được chấm',
      message: `Giáo viên đã chấm bài tự luận trong đề "${thpt2025Exams[0].title}".`,
      link: '/student/exams',
      isRead: false,
      metadata: { examId: String(thpt2025Exams[0]._id) },
    },
    // Notification for teacher: new material (simulated)
    {
      userId: hoa._id,
      type: 'material',
      title: 'Tài liệu mới được chia sẻ',
      message: 'Giáo viên Toán đã chia sẻ tài liệu ôn tập mới cho lớp 12A1.',
      link: '/teacher/materials',
      isRead: true,
      metadata: {},
    },
  ];

  await Notification.insertMany(notificationDocs);

  const totalThpt2025Exams = thpt2025Exams.length;
  const totalThpt2025Subs = thpt2025SubmissionDocs.length;

  return {
    approvedExams: [...approvedExams, ...thpt2025Exams],
    pendingExams,
    rejectedExams,
    privateExams,
    totalExams: allExams.length + totalThpt2025Exams,
    totalSubmissions: submissionDocs.length + totalThpt2025Subs,
    totalNotifications: notificationDocs.length,
  };
}

// Authentic THPT 2025 mixed-format questions (true_false, short_answer, essay),
// subject exam catalog definitions, and study materials across all 9 THPT subjects.

export const NEW_TEACHER_SPECS = [
  {
    key: 'sinh',
    fullName: 'Nguyễn Thị Bích Ngọc',
    email: 'giaoviensinh@thpt.edu.vn',
    phone: '0912345006',
    school: 'Trường THPT Chu Văn An - Tổ Sinh học',
  },
  {
    key: 'van',
    fullName: 'Lê Minh Châu',
    email: 'giaovienvan@thpt.edu.vn',
    phone: '0912345007',
    school: 'Trường THPT Chu Văn An - Tổ Ngữ văn',
  },
  {
    key: 'dia',
    fullName: 'Trần Quốc Tuấn',
    email: 'giaoviendia@thpt.edu.vn',
    phone: '0912345008',
    school: 'Trường THPT Lê Quý Đôn - Tổ Địa lý',
  },
  {
    key: 'gdcd',
    fullName: 'Phạm Hồng Nhung',
    email: 'giaoviengdcd@thpt.edu.vn',
    phone: '0912345009',
    school: 'Trường THPT Trần Phú - Tổ GDKT & PL',
  },
  {
    key: 'toan2',
    fullName: 'Vũ Hoàng Hải',
    email: 'giaovientoan2@thpt.edu.vn',
    phone: '0912345010',
    school: 'Trường THPT Lê Quý Đôn - Tổ Toán học',
  },
  {
    key: 'anh2',
    fullName: 'Đặng Thảo Nguyên',
    email: 'giaovienanh2@thpt.edu.vn',
    phone: '0912345011',
    school: 'Trường THPT Trần Phú - Tổ Ngoại ngữ',
  },
  {
    key: 'ly2',
    fullName: 'Hoàng Bảo Lâm',
    email: 'giaovienly2@thpt.edu.vn',
    phone: '0912345012',
    school: 'Trường THPT Nguyễn Trãi - Tổ Vật lý',
  },
];

export const EXTRA_STUDENT_NAMES = [
  'Nguyễn Gia Hưng',
  'Trần Thảo Vy',
  'Lê Quang Huy',
  'Phạm Minh Anh',
  'Hoàng Nhật Nam',
  'Vũ Ngọc Hà',
  'Đặng Bảo Long',
  'Bùi Khánh Chi',
  'Đỗ Đức Mạnh',
  'Hồ Phương Linh',
  'Ngô Trung Hiếu',
  'Dương Thanh Trúc',
  'Lý Minh Quân',
  'Phan Ngọc Diệp',
  'Võ Anh Tuấn',
  'Trịnh Mai Anh',
  'Nguyễn Hoàng Long',
  'Trần Bảo Châu',
  'Lê Thành Công',
  'Phạm Thùy Dương',
  'Hoàng Minh Triết',
  'Vũ Yến Nhi',
  'Đặng Quốc Khánh',
  'Bùi Gia Hân',
  'Đỗ Tuấn Anh',
  'Hồ Khánh Ngân',
  'Ngô Minh Nhật',
  'Dương Gia Linh',
  'Lý Hải Đăng',
  'Phan Thảo My',
  'Võ Hoàng Việt',
  'Trịnh Phương Thảo',
  'Nguyễn Thiên Ân',
  'Trần Đức Thịnh',
  'Lê Ngọc Hân',
  'Phạm Gia Khang',
  'Hoàng Ánh Tuyết',
  'Vũ Minh Khang',
  'Đặng Tường Vy',
  'Bùi Nhật Minh',
];

export const STUDENT_SCHOOLS = [
  'Trường THPT Chu Văn An',
  'Trường THPT Lê Quý Đôn',
  'Trường THPT Trần Phú',
  'Trường THPT Nguyễn Trãi',
  'Trường THPT Kim Liên',
];

export const EXTRA_CLASS_SPECS = [
  { name: '10A3', grade: 'Lớp 10', subject: 'Ngữ văn', joinCode: 'LP10A3', teacherKey: 'van', coKeys: ['su', 'anh'], description: 'Lớp 10A3 chuyên đề Đọc hiểu & Nghị luận xã hội' },
  { name: '10B1', grade: 'Lớp 10', subject: 'Sinh học', joinCode: 'LP10B1', teacherKey: 'sinh', coKeys: ['hoa', 'toan'], description: 'Lớp 10B1 khối B Sinh học tế bào & vi sinh vật' },
  { name: '10C1', grade: 'Lớp 10', subject: 'Tiếng Anh', joinCode: 'LP10C1', teacherKey: 'anh2', coKeys: ['anh', 'van'], description: 'Lớp 10C1 tăng cường Ngữ pháp & Đọc hiểu Tiếng Anh' },
  { name: '11A2', grade: 'Lớp 11', subject: 'Hóa học', joinCode: 'LP11A2', teacherKey: 'hoa', coKeys: ['ly', 'toan2'], description: 'Lớp 11A2 chuyên đề Cân bằng hóa học & Hóa hữu cơ' },
  { name: '11C1', grade: 'Lớp 11', subject: 'Lịch sử', joinCode: 'LP11C1', teacherKey: 'su', coKeys: ['dia', 'van'], description: 'Lớp 11C1 ôn luyện Lịch sử cận đại & hiện đại' },
  { name: '11D1', grade: 'Lớp 11', subject: 'Địa lý', joinCode: 'LP11D1', teacherKey: 'dia', coKeys: ['su', 'gdcd'], description: 'Lớp 11D1 thực hành Địa lý khu vực & biểu đồ' },
  { name: '12A2', grade: 'Lớp 12', subject: 'Vật lý', joinCode: 'LP12A2', teacherKey: 'ly2', coKeys: ['ly', 'toan'], description: 'Lớp 12A2 luyện đề Dao động cơ, Sóng & Điện xoay chiều' },
  { name: '12A3', grade: 'Lớp 12', subject: 'Hóa học', joinCode: 'LP12A3', teacherKey: 'hoa', coKeys: ['sinh', 'toan'], description: 'Lớp 12A3 chuyên đề Este - Polime & Kim loại' },
  { name: '12B1', grade: 'Lớp 12', subject: 'Sinh học', joinCode: 'LP12B1', teacherKey: 'sinh', coKeys: ['hoa', 'toan2'], description: 'Lớp 12B1 luyện thi THPT môn Sinh học chuyên sâu' },
  { name: '12C1', grade: 'Lớp 12', subject: 'Ngữ văn', joinCode: 'LP12C1', teacherKey: 'van', coKeys: ['su', 'dia'], description: 'Lớp 12C1 luyện viết Nghị luận văn học & Đọc hiểu' },
  { name: '12C2', grade: 'Lớp 12', subject: 'GDCD / KTPL', joinCode: 'LP12C2', teacherKey: 'gdcd', coKeys: ['su', 'dia'], description: 'Lớp 12C2 ôn tập Giáo dục Kinh tế và Pháp luật' },
  { name: '12A0 - Luyện đề THPT', grade: 'Ôn thi Tốt nghiệp THPT', subject: 'Toán học', joinCode: 'THPT25', teacherKey: 'toan2', coKeys: ['toan', 'ly2', 'anh2'], description: 'Lớp tổng ôn thi Tốt nghiệp THPT 2025 theo cấu trúc mới' },
];

export const FLAGSHIP_EXTRA_QUESTIONS = {
  'Toán học': {
    trueFalse: [
      {
        content: 'Cho hàm số $y = x^3 - 3x^2 + 2$. Xét tính đúng sai của các mệnh đề sau:',
        subQuestions: [
          { key: 'a', text: 'Đạo hàm của hàm số là $y\' = 3x^2 - 6x$.', isTrue: true },
          { key: 'b', text: 'Hàm số đồng biến trên khoảng $(0; 2)$.', isTrue: false },
          { key: 'c', text: 'Giá trị cực đại của hàm số bằng $2$.', isTrue: true },
          { key: 'd', text: 'Đồ thị hàm số cắt trục tung tại điểm $(0; 1)$.', isTrue: false },
        ],
        explanation: 'y\' = 3x^2 - 6x = 0 <=> x = 0 hoặc x = 2; nghịch biến trên (0; 2), cực đại y(0) = 2.',
      },
      {
        content: 'Trong không gian $Oxyz$, cho điểm $A(1; -2; 3)$ và mặt phẳng $(P): 2x - y + 2z - 1 = 0$.',
        subQuestions: [
          { key: 'a', text: 'Vectơ $\\vec{n} = (2; -1; 2)$ là một vectơ pháp tuyến của $(P)$.', isTrue: true },
          { key: 'b', text: 'Điểm $A$ thuộc mặt phẳng $(P)$.', isTrue: false },
          { key: 'c', text: 'Khoảng cách từ $A$ đến $(P)$ bằng $3$.', isTrue: true },
          { key: 'd', text: 'Phương trình đường thẳng qua $A$ vuông góc $(P)$ có vectơ chỉ phương $(1; 2; 1)$.', isTrue: false },
        ],
        explanation: 'd(A,(P)) = |2(1) - (-2) + 2(3) - 1| / sqrt(4+1+4) = 9/3 = 3.',
      },
    ],
    shortAnswer: [
      { content: 'Tính tích phân $\\int_0^2 3x^2\\,dx$.', correctText: '8', acceptedAnswers: ['8', '8.0'], explanation: '[x^3]_0^2 = 8.' },
      { content: 'Nghiệm của phương trình $\\log_2(x + 1) = 3$ là bao nhiêu?', correctText: '7', acceptedAnswers: ['7'], explanation: 'x + 1 = 2^3 = 8 => x = 7.' },
    ],
    essay: {
      content: 'Nêu các bước tìm giá trị lớn nhất và giá trị nhỏ nhất của hàm số liên tục $f(x)$ trên đoạn $[a; b]$.',
      sampleAnswer: 'Tính đạo hàm f\'(x), tìm các điểm x_i thuộc (a; b) làm f\'(x)=0 hoặc không xác định, tính f(a), f(b), f(x_i) rồi so sánh chọn GTLN và GTNN.',
    },
  },
  'Vật lý': {
    trueFalse: [
      {
        content: 'Một con lắc lò xo dao động điều hòa với phương trình $x = 4\\cos(10t)\\text{ (cm)}$.',
        subQuestions: [
          { key: 'a', text: 'Biên độ dao động của vật là $4\\text{ cm}$.', isTrue: true },
          { key: 'b', text: 'Tần số góc dao động bằng $10\\pi\\text{ rad/s}$.', isTrue: false },
          { key: 'c', text: 'Tốc độ cực đại của vật bằng $40\\text{ cm/s}$.', isTrue: true },
          { key: 'd', text: 'Gia tốc của vật luôn cùng hướng với li độ.', isTrue: false },
        ],
        explanation: 'A = 4 cm, omega = 10 rad/s => v_max = omega.A = 40 cm/s; gia tốc a = -omega^2.x luôn ngược pha với x.',
      },
      {
        content: 'Xét mạch điện xoay chiều $RLC$ mắc nối tiếp đang xảy ra cộng hưởng điện.',
        subQuestions: [
          { key: 'a', text: 'Cảm kháng bằng dung kháng ($Z_L = Z_C$).', isTrue: true },
          { key: 'b', text: 'Hệ số công suất của mạch đạt cực đại bằng $1$.', isTrue: true },
          { key: 'c', text: 'Cường độ dòng điện hiệu dụng đạt giá trị nhỏ nhất.', isTrue: false },
          { key: 'd', text: 'Điện áp hai đầu mạch cùng pha với cường độ dòng điện.', isTrue: true },
        ],
        explanation: 'Khi cộng hưởng Z_L = Z_C => Z = R đạt cực tiểu, I đạt cực đại, cos(phi) = 1.',
      },
    ],
    shortAnswer: [
      { content: 'Một sóng cơ truyền với tần số $20\\text{ Hz}$ và vận tốc $4\\text{ m/s}$. Bước sóng bằng bao nhiêu mét?', correctText: '0.2', acceptedAnswers: ['0.2', '0,2'], explanation: 'lambda = v / f = 4 / 20 = 0,2 m.' },
      { content: 'Đoạn mạch thuần trở $R = 50\\,\\Omega$ có dòng điện hiệu dụng $I = 2\\text{ A}$. Công suất tiêu thụ bằng bao nhiêu oát?', correctText: '200', acceptedAnswers: ['200'], explanation: 'P = I^2.R = 4.50 = 200 W.' },
    ],
    essay: {
      content: 'Trình bày điều kiện xảy ra hiện tượng cộng hưởng trong mạch điện xoay chiều $RLC$ nối tiếp và ứng dụng thực tế.',
      sampleAnswer: 'Điều kiện Z_L = Z_C (omega^2 LC = 1). Khi đó tổng trở Z = R cực tiểu, dòng điện cực đại. Ứng dụng trong chọn sóng mạch thu vô tuyến.',
    },
  },
  'Hóa học': {
    trueFalse: [
      {
        content: 'Xét tính chất hóa học của este etyl axetat ($\\text{CH}_3\\text{COOC}_2\\text{H}_5$).',
        subQuestions: [
          { key: 'a', text: 'Công thức phân tử của etyl axetat là $\\text{C}_4\\text{H}_8\\text{O}_2$.', isTrue: true },
          { key: 'b', text: 'Thủy phân hoàn toàn trong dung dịch $\\text{NaOH}$ thu được muối $\\text{CH}_3\\text{COONa}$ và etanol.', isTrue: true },
          { key: 'c', text: 'Etyl axetat có khả năng tham gia phản ứng tráng bạc với $\\text{AgNO}_3/\\text{NH}_3$.', isTrue: false },
          { key: 'd', text: 'Nhiệt độ sôi của etyl axetat thấp hơn axit axetic.', isTrue: true },
        ],
        explanation: 'Este no đơn chức C4H8O2 thủy phân kiềm tạo CH3COONa + C2H5OH, không tráng bạc.',
      },
      {
        content: 'Cho kim loại $\\text{Fe}$ tác dụng lần lượt với các dung dịch loãng dư.',
        subQuestions: [
          { key: 'a', text: 'Với dung dịch $\\text{HCl}$, sản phẩm khí thu được là $\\text{H}_2$.', isTrue: true },
          { key: 'b', text: 'Với dung dịch $\\text{CuSO}_4$, $\\text{Fe}$ đẩy được $\\text{Cu}$ ra khỏi dung dịch muối.', isTrue: true },
          { key: 'c', text: 'Trong dung dịch $\\text{HNO}_3$ đặc nguội, $\\text{Fe}$ phản ứng mãnh liệt.', isTrue: false },
          { key: 'd', text: 'Phản ứng với $\\text{HCl}$ tạo muối sắt(II) clorua.', isTrue: true },
        ],
        explanation: 'Fe bị thụ động hóa trong HNO3 đặc nguội và H2SO4 đặc nguội.',
      },
    ],
    shortAnswer: [
      { content: 'Phân tử khối của alanin ($\\text{H}_2\\text{N-CH(CH}_3\\text{)-COOH}$) bằng bao nhiêu đvC?', correctText: '89', acceptedAnswers: ['89'], explanation: 'C3H7O2N có M = 36 + 7 + 32 + 14 = 89.' },
      { content: 'Thủy phân hoàn toàn $8,8\\text{ g}$ etyl axetat ($M=88$) bằng dung dịch $\\text{NaOH}$ dư thu được bao nhiêu gam muối $\\text{CH}_3\\text{COONa}$ ($M=82$)?', correctText: '8.2', acceptedAnswers: ['8.2', '8,2'], explanation: 'n_este = 0,1 mol => m_muối = 0,1 . 82 = 8,2 g.' },
    ],
    essay: {
      content: 'Phân biệt phản ứng thủy phân chất béo trong môi trường axit và trong môi trường kiềm (phản ứng xà phòng hóa).',
      sampleAnswer: 'Môi trường axit là phản ứng thuận nghịch tạo glixerol và axit béo; môi trường kiềm (xà phòng hóa) là phản ứng một chiều tạo glixerol và muối natri/kali của axit béo.',
    },
  },
  'Sinh học': {
    trueFalse: [
      {
        content: 'Xét cấu trúc và cơ chế nhân đôi ADN ở sinh vật nhân thực.',
        subQuestions: [
          { key: 'a', text: 'Hai mạch đơn của phân tử ADN xoắn song song ngược chiều nhau.', isTrue: true },
          { key: 'b', text: 'Nhân đôi ADN diễn ra theo nguyên tắc bổ sung và bán bảo tồn.', isTrue: true },
          { key: 'c', text: 'Enzim ADN polimeraza tổng hợp mạch mới theo chiều $3\' \\to 5\'$.', isTrue: false },
          { key: 'd', text: 'Mạch khuôn $3\' \\to 5\'$ được tổng hợp liên tục.', isTrue: true },
        ],
        explanation: 'ADN polimeraza chỉ tổng hợp mạch mới theo chiều 5\' -> 3\'.',
      },
      {
        content: 'Xét quá trình quang hợp và hô hấp ở thực vật.',
        subQuestions: [
          { key: 'a', text: 'Pha sáng quang hợp diễn ra tại tilacoit của lục lạp.', isTrue: true },
          { key: 'b', text: 'Ôxi giải phóng trong quang hợp có nguồn gốc từ $\\text{CO}_2$.', isTrue: false },
          { key: 'c', text: 'Hô hấp hiếu khí tạo ra nhiều ATP hơn lên men.', isTrue: true },
          { key: 'd', text: 'Chu trình Crep diễn ra trong chất nền ti thể.', isTrue: true },
        ],
        explanation: 'O2 giải phóng trong pha sáng có nguồn gốc từ quá trình quang phân li nước (H2O).',
      },
    ],
    shortAnswer: [
      { content: 'Một đoạn ADN có tổng số $2400$ nuclêôtit. Số chu kì xoắn của đoạn ADN đó là bao nhiêu?', correctText: '120', acceptedAnswers: ['120'], explanation: 'C = N / 20 = 2400 / 20 = 120 chu kì.' },
      { content: 'Một loài thực vật có bộ NST lưỡng bội $2n = 24$. Số NST trong tế bào thể ba ($2n + 1$) là bao nhiêu?', correctText: '25', acceptedAnswers: ['25'], explanation: 'Thể ba có số NST = 2n + 1 = 25.' },
    ],
    essay: {
      content: 'Trình bày ý nghĩa của quá trình giảm phân kết hợp với thụ tinh trong duy trì ổn định bộ NST của loài sinh sản hữu tính.',
      sampleAnswer: 'Giảm phân tạo giao tử đơn bội (n); thụ tinh kết hợp giao tử đực (n) và cái (n) khôi phục bộ NST lưỡng bội (2n) đặc trưng của loài, đồng thời tạo biến dị tổ hợp.',
    },
  },
  'Tiếng Anh': {
    trueFalse: [
      {
        content: 'Evaluate whether each English grammar statement below is True (Đúng) or False (Sai):',
        subQuestions: [
          { key: 'a', text: '"She has lived in Hanoi since 2020." uses the Present Perfect tense correctly.', isTrue: true },
          { key: 'b', text: '"If I were you, I will accept the job." is a grammatically correct Type 2 conditional.', isTrue: false },
          { key: 'c', text: '"The book which I bought yesterday is interesting." uses "which" properly for things.', isTrue: true },
          { key: 'd', text: '"Despite of the heavy rain, they went out." is standard English.', isTrue: false },
        ],
        explanation: 'Type 2 uses "would accept", and "Despite" is never followed by "of".',
      },
      {
        content: 'Determine whether each passive transformation and vocabulary usage is accurate:',
        subQuestions: [
          { key: 'a', text: 'Passive of "They built this bridge in 1998" is "This bridge was built in 1998."', isTrue: true },
          { key: 'b', text: 'The synonym of "crucial" is "essential".', isTrue: true },
          { key: 'c', text: '"Enjoy" is always followed by a to-infinitive verb.', isTrue: false },
          { key: 'd', text: 'In reported speech, "today" normally shifts to "that day".', isTrue: true },
        ],
        explanation: '"Enjoy" takes V-ing (gerund), not to-infinitive.',
      },
    ],
    shortAnswer: [
      { content: 'Fill in the blank with ONE preposition: "She is interested ____ learning English."', correctText: 'in', acceptedAnswers: ['in', 'IN'], explanation: 'Cấu trúc "be interested in + V-ing/N".' },
      { content: 'Write the past participle form of the irregular verb "write".', correctText: 'written', acceptedAnswers: ['written'], explanation: 'write - wrote - written.' },
    ],
    essay: {
      content: 'Write a short paragraph (80–100 words) about the benefits of self-study with online practice platforms.',
      sampleAnswer: 'Online practice platforms help students review lessons flexibly anytime and anywhere. Instant grading highlights mistakes quickly, while structured tests improve time-management skills before major exams.',
    },
  },
  'Ngữ văn': {
    trueFalse: [
      {
        content: 'Xác định tính đúng sai của các nhận định văn học Việt Nam hiện đại sau:',
        subQuestions: [
          { key: 'a', text: 'Bài thơ "Tây Tiến" được Quang Dũng sáng tác năm 1948 tại Phù Lưu Chanh.', isTrue: true },
          { key: 'b', text: 'Nhân vật Tràng là nhân vật chính trong truyện ngắn "Chiếc thuyền ngoài xa".', isTrue: false },
          { key: 'c', text: 'Tác phẩm "Tuyên ngôn Độc lập" do Chủ tịch Hồ Chí Minh đọc ngày 2/9/1945.', isTrue: true },
          { key: 'd', text: 'Tùy bút "Người lái đò Sông Đà" của Nguyễn Tuân ca ngợi thiên nhiên Tây Bắc và người lao động mới.', isTrue: true },
        ],
        explanation: 'Nhân vật Tràng thuộc truyện ngắn "Vợ nhặt" của Kim Lân.',
      },
      {
        content: 'Xét kiến thức về biện pháp tu từ và phong cách ngôn ngữ tiếng Việt:',
        subQuestions: [
          { key: 'a', text: 'Ẩn dụ là gọi tên sự vật, hiện tượng này bằng tên sự vật, hiện tượng khác có nét tương đồng.', isTrue: true },
          { key: 'b', text: 'Hoán dụ dựa trên quan hệ tương đồng giữa hai sự vật.', isTrue: false },
          { key: 'c', text: 'Thao tác lập luận bác bỏ dùng lí lẽ và dẫn chứng để gạt bỏ quan điểm sai lệch.', isTrue: true },
          { key: 'd', text: 'Điệp ngữ giúp nhấn mạnh ý và tạo nhịp điệu cho câu văn, câu thơ.', isTrue: true },
        ],
        explanation: 'Hoán dụ dựa trên quan hệ tương cận (gần gũi), còn ẩn dụ dựa trên quan hệ tương đồng.',
      },
    ],
    shortAnswer: [
      { content: 'Tên thật của nhà thơ Tố Hữu là gì?', correctText: 'Nguyễn Kim Thành', acceptedAnswers: ['nguyễn kim thành', 'nguyen kim thanh'], explanation: 'Tố Hữu tên khai sinh là Nguyễn Kim Thành.' },
      { content: 'Thể thơ chính của bài thơ "Sóng" (Xuân Quỳnh) là thể thơ mấy chữ?', correctText: '5', acceptedAnswers: ['5', 'ngũ ngôn', '5 chữ'], explanation: 'Bài thơ "Sóng" viết theo thể thơ 5 chữ.' },
    ],
    essay: {
      content: 'Viết đoạn văn nghị luận ngắn (khoảng 150 chữ) trình bày suy nghĩ về giá trị của tinh thần tự học đối với học sinh THPT.',
      sampleAnswer: 'Tinh thần tự học là chìa khóa giúp học sinh chủ động chiếm lĩnh tri thức, rèn luyện tư duy độc lập và thích nghi trước sự thay đổi nhanh của thời đại số.',
    },
  },
  'Lịch sử': {
    trueFalse: [
      {
        content: 'Xét các mốc sự kiện trọng đại của Cách mạng tháng Tám năm 1945 và kháng chiến chống Pháp:',
        subQuestions: [
          { key: 'a', text: 'Ngày 19/8/1945, khởi nghĩa giành chính quyền thắng lợi ở Hà Nội.', isTrue: true },
          { key: 'b', text: 'Chiến dịch Điện Biên Phủ giành thắng lợi hoàn toàn vào ngày 7/5/1954.', isTrue: true },
          { key: 'c', text: 'Hiệp định Giơnevơ về Đông Dương được kí kết năm 1953.', isTrue: false },
          { key: 'd', text: 'Chiến thắng Việt Bắc thu - đông 1947 làm phá sản kế hoạch đánh nhanh thắng nhanh của Pháp.', isTrue: true },
        ],
        explanation: 'Hiệp định Giơnevơ về Đông Dương được kí kết ngày 21/7/1954.',
      },
      {
        content: 'Xét lịch sử thế giới hiện đại sau Chiến tranh thế giới thứ hai (1945–2000):',
        subQuestions: [
          { key: 'a', text: 'Tổ chức Liên hợp quốc chính thức thành lập năm 1945.', isTrue: true },
          { key: 'b', text: 'Hiệp hội các quốc gia Đông Nam Á (ASEAN) thành lập năm 1967 tại Băng Cốc.', isTrue: true },
          { key: 'c', text: 'Việt Nam gia nhập ASEAN vào năm 1999.', isTrue: false },
          { key: 'd', text: 'Công cuộc Đổi mới ở Việt Nam được khởi xướng từ Đại hội VI (12/1986).', isTrue: true },
        ],
        explanation: 'Việt Nam chính thức trở thành thành viên thứ 7 của ASEAN vào tháng 7/1995.',
      },
    ],
    shortAnswer: [
      { content: 'Chiến dịch Hồ Chí Minh lịch sử toàn thắng vào ngày 30 tháng 4 năm nào?', correctText: '1975', acceptedAnswers: ['1975'], explanation: 'Chiến dịch Hồ Chí Minh toàn thắng ngày 30/4/1975.' },
      { content: 'Nguyễn Ái Quốc đọc Luận cương của Lênin vào tháng 7 năm nào?', correctText: '1920', acceptedAnswers: ['1920'], explanation: 'Tháng 7/1920, Nguyễn Ái Quốc đọc Sơ thảo lần thứ nhất những luận cương về vấn đề dân tộc và thuộc địa.' },
    ],
    essay: {
      content: 'Phân tích ý nghĩa lịch sử của Chiến thắng Điện Biên Phủ năm 1954 đối với Việt Nam và phong trào giải phóng dân tộc trên thế giới.',
      sampleAnswer: 'Đập tan hoàn toàn kế hoạch Nava, giáng đòn quyết định vào ý chí xâm lược của thực dân Pháp, tạo cơ sở quyết định dẫn tới kí kết Hiệp định Giơnevơ và cổ vũ phong trào giải phóng dân tộc.',
    },
  },
  'Địa lý': {
    trueFalse: [
      {
        content: 'Xét đặc điểm tự nhiên và vùng kinh tế của nước ta:',
        subQuestions: [
          { key: 'a', text: 'Việt Nam nằm ở rìa phía đông của bán đảo Đông Dương, gần trung tâm Đông Nam Á.', isTrue: true },
          { key: 'b', text: 'Thiên nhiên nước ta chịu ảnh hưởng sâu sắc của gió mùa châu Á.', isTrue: true },
          { key: 'c', text: 'Đồng bằng sông Cửu Long là vùng có diện tích nhỏ hơn Đồng bằng sông Hồng.', isTrue: false },
          { key: 'd', text: 'Tây Nguyên có thế mạnh hàng đầu về cây công nghiệp lâu năm như cà phê, hồ tiêu.', isTrue: true },
        ],
        explanation: 'Đồng bằng sông Cửu Long rộng khoảng 40.000 km2, lớn nhất cả nước.',
      },
      {
        content: 'Xét đặc điểm dân số, lao động và ngành dịch vụ Việt Nam:',
        subQuestions: [
          { key: 'a', text: 'Dân số nước ta phân bố đồng đều giữa đồng bằng và miền núi.', isTrue: false },
          { key: 'b', text: 'Cơ cấu lao động đang chuyển dịch theo hướng tăng tỉ trọng công nghiệp và dịch vụ.', isTrue: true },
          { key: 'c', text: 'Giao thông vận tải đường biển đóng vai trò chủ đạo trong xuất nhập khẩu hàng hóa.', isTrue: true },
          { key: 'd', text: 'Bão thường tập trung nhiều nhất vào mùa đông lạnh ở miền Bắc.', isTrue: false },
        ],
        explanation: 'Dân cư tập trung đông ở đồng bằng và ven biển; mùa bão chủ yếu từ tháng 6 đến tháng 11.',
      },
    ],
    shortAnswer: [
      { content: 'Nước ta có đường bờ biển dài khoảng bao nhiêu kilômét (nhập số chuẩn SGK)?', correctText: '3260', acceptedAnswers: ['3260', '3.260'], explanation: 'Đường bờ biển Việt Nam dài khoảng 3.260 km từ Móng Cái đến Hà Tiên.' },
      { content: 'Biên độ nhiệt năm tính bằng nhiệt độ tháng cao nhất trừ tháng thấp nhất. Nếu tháng 7 là $29^\\circ\\text{C}$ và tháng 1 là $17^\\circ\\text{C}$ thì biên độ nhiệt là bao nhiêu độ C?', correctText: '12', acceptedAnswers: ['12'], explanation: '29 - 17 = 12 độ C.' },
    ],
    essay: {
      content: 'Giải thích vì sao Đồng bằng sông Cửu Long trở thành vùng trọng điểm sản xuất lương thực lớn nhất cả nước.',
      sampleAnswer: 'Nhờ diện tích đất phù sa rộng lớn, hệ thống sông ngòi kênh rạch chằng chịt, khí hậu cận xích đạo nóng ẩm quanh năm và kinh nghiệm thâm canh của người dân.',
    },
  },
  'GDCD / KTPL': {
    trueFalse: [
      {
        content: 'Xét các quy định về quyền bình đẳng và thực hiện pháp luật ở Việt Nam:',
        subQuestions: [
          { key: 'a', text: 'Mọi công dân đều bình đẳng trước pháp luật về quyền, nghĩa vụ và trách nhiệm pháp lý.', isTrue: true },
          { key: 'b', text: 'Công dân từ đủ 18 tuổi trở lên có quyền bầu cử đại biểu Quốc hội và HĐND.', isTrue: true },
          { key: 'c', text: 'Vi phạm hành chính luôn bị xử lý bằng hình phạt tù có thời hạn.', isTrue: false },
          { key: 'd', text: 'Khiếu nại và tố cáo đều là quyền dân chủ cơ bản của công dân.', isTrue: true },
        ],
        explanation: 'Hình phạt tù chỉ áp dụng cho tội phạm (vi phạm hình sự).',
      },
      {
        content: 'Xét kiến thức về thị trường, cạnh tranh và lạm phát trong Giáo dục Kinh tế:',
        subQuestions: [
          { key: 'a', text: 'Khi cung nhỏ hơn cầu, giá cả hàng hóa trên thị trường có xu hướng tăng.', isTrue: true },
          { key: 'b', text: 'Lạm phát vừa phải (dưới một con số) thường không gây rối loạn nghiêm trọng cho nền kinh tế.', isTrue: true },
          { key: 'c', text: 'Người tiêu dùng không có vai trò tác động tới hoạt động sản xuất.', isTrue: false },
          { key: 'd', text: 'Thuế là nguồn thu chủ yếu của ngân sách nhà nước.', isTrue: true },
        ],
        explanation: 'Nhu cầu tiêu dùng định hướng trực tiếp quy mô và cơ cấu sản xuất hàng hóa.',
      },
    ],
    shortAnswer: [
      { content: 'Theo Hiến pháp 2013, công dân Việt Nam đủ bao nhiêu tuổi trở lên có quyền ứng cử vào Quốc hội?', correctText: '21', acceptedAnswers: ['21'], explanation: 'Đủ 18 tuổi có quyền bầu cử, đủ 21 tuổi có quyền ứng cử.' },
      { content: 'Có mấy hình thức thực hiện pháp luật cơ bản (sử dụng, thi hành, tuân thủ, áp dụng)?', correctText: '4', acceptedAnswers: ['4'], explanation: 'Gồm 4 hình thức: sử dụng pháp luật, thi hành pháp luật, tuân thủ pháp luật, áp dụng pháp luật.' },
    ],
    essay: {
      content: 'Phân biệt ngắn gọn giữa quyền khiếu nại và quyền tố cáo của công dân.',
      sampleAnswer: 'Khiếu nại nhằm bảo vệ quyền, lợi ích hợp pháp của chính người khiếu nại trước quyết định/hành vi hành chính sai trái; tố cáo nhằm phát hiện, ngăn chặn hành vi vi phạm pháp luật gây thiệt hại lợi ích Nhà nước, tổ chức hoặc công dân.',
    },
  },
};

export const EXTRA_PUBLIC_EXAMS_SPECS = [
  // Flagship THPT 2025 (staggered order -> newest 6 cover distinct subjects on HomePage)
  { subject: 'Toán học', grade: 'Ôn thi Tốt nghiệp THPT', title: 'Đề chuẩn THPT 2025 (4 dạng) - Toán học Tổng hợp', description: 'Đầy đủ Trắc nghiệm, Đúng/Sai 4 ý, Trả lời ngắn và Tự luận ôn thi Tốt nghiệp THPT môn Toán.', durationMinutes: 45, teacherKey: 'toan2', classCode: 'THPT25', flagship: true, priorityOrder: 1 },
  { subject: 'Vật lý', grade: 'Ôn thi Tốt nghiệp THPT', title: 'Đề chuẩn THPT 2025 (4 dạng) - Vật lý Điện & Sóng', description: 'Đề minh họa định dạng mới gồm Trắc nghiệm, Đúng/Sai 4 ý, Trả lời ngắn và Tự luận Vật lý.', durationMinutes: 45, teacherKey: 'ly2', classCode: 'LP12A2', flagship: true, priorityOrder: 2 },
  { subject: 'Hóa học', grade: 'Ôn thi Tốt nghiệp THPT', title: 'Đề chuẩn THPT 2025 (4 dạng) - Hóa học Hữu cơ & Vô cơ', description: 'Tổng ôn Este, Polime, Kim loại kèm bài tập tính toán ngắn chuẩn THPT 2025.', durationMinutes: 45, teacherKey: 'hoa', classCode: 'LP12A3', flagship: true, priorityOrder: 3 },
  { subject: 'Sinh học', grade: 'Ôn thi Tốt nghiệp THPT', title: 'Đề chuẩn THPT 2025 (4 dạng) - Sinh học Di truyền & Tiến hóa', description: 'Ôn luyện ADN, Quy luật phân li và Sinh thái học đủ 4 dạng câu hỏi.', durationMinutes: 45, teacherKey: 'sinh', classCode: 'LP12B1', flagship: true, priorityOrder: 4 },
  { subject: 'Tiếng Anh', grade: 'Ôn thi Tốt nghiệp THPT', title: 'Đề chuẩn THPT 2025 (4 dạng) - Tiếng Anh Ngữ pháp & Viết', description: 'Kiểm tra ngữ pháp, từ vựng, điền từ ngắn và viết đoạn văn tiếng Anh THPT.', durationMinutes: 45, teacherKey: 'anh2', classCode: 'LP10C1', flagship: true, priorityOrder: 5 },
  { subject: 'Ngữ văn', grade: 'Ôn thi Tốt nghiệp THPT', title: 'Đề chuẩn THPT 2025 (4 dạng) - Ngữ văn Đọc hiểu & Nghị luận', description: 'Kết hợp trắc nghiệm kiến thức tác phẩm, Đúng/Sai và viết đoạn nghị luận xã hội.', durationMinutes: 45, teacherKey: 'van', classCode: 'LP12C1', flagship: true, priorityOrder: 6 },
  { subject: 'Lịch sử', grade: 'Ôn thi Tốt nghiệp THPT', title: 'Đề chuẩn THPT 2025 (4 dạng) - Lịch sử Việt Nam & Thế giới', description: 'Ôn tập các giai đoạn lịch sử trọng tâm 1945–2000 theo cấu trúc đề mới.', durationMinutes: 45, teacherKey: 'su', classCode: 'LP11C1', flagship: true, priorityOrder: 7 },
  { subject: 'Địa lý', grade: 'Ôn thi Tốt nghiệp THPT', title: 'Đề chuẩn THPT 2025 (4 dạng) - Địa lý Tự nhiên & Vùng kinh tế', description: 'Rèn kỹ năng đọc số liệu, phân tích vùng kinh tế trọng điểm chuẩn THPT 2025.', durationMinutes: 45, teacherKey: 'dia', classCode: 'LP11D1', flagship: true, priorityOrder: 8 },
  { subject: 'GDCD / KTPL', grade: 'Ôn thi Tốt nghiệp THPT', title: 'Đề chuẩn THPT 2025 (4 dạng) - Kinh tế & Pháp luật', description: 'Tổng hợp kiến thức Pháp luật công dân, Kinh tế thị trường và Hiến pháp.', durationMinutes: 45, teacherKey: 'gdcd', classCode: 'LP12C2', flagship: true, priorityOrder: 9 },

  // 27 Practice / Midterm / Final Public Exams (3 more per subject)
  { subject: 'Toán học', grade: 'Lớp 10', title: 'Kiểm tra 15 phút - Toán 10: Mệnh đề & Tập hợp', description: 'Đề luyện tập nhanh kiến thức Mệnh đề và Các phép toán tập hợp lớp 10.', durationMinutes: 15, teacherKey: 'toan', classCode: 'LP10A1', count: 10, offset: 0 },
  { subject: 'Toán học', grade: 'Lớp 11', title: 'Đề giữa kỳ I - Toán 11: Lượng giác & Dãy số', description: 'Tổng hợp phương trình lượng giác, cấp số cộng, cấp số nhân lớp 11.', durationMinutes: 35, teacherKey: 'toan2', classCode: 'LP11A1', count: 12, offset: 4 },
  { subject: 'Toán học', grade: 'Lớp 12', title: 'Đề luyện tập Toán 12: Hàm số, Mũ - Logarit & Oxyz', description: 'Bộ câu hỏi trắc nghiệm trọng tâm Giải tích và Hình học lớp 12.', durationMinutes: 40, teacherKey: 'toan2', classCode: 'THPT25', count: 15, offset: 8 },

  { subject: 'Vật lý', grade: 'Lớp 10', title: 'Kiểm tra 15 phút - Vật lý 10: Động học & Lực', description: 'Ôn tập chuyển động thẳng biến đổi đều và các định luật Newton.', durationMinutes: 15, teacherKey: 'ly', classCode: 'LP10A2', count: 10, offset: 0 },
  { subject: 'Vật lý', grade: 'Lớp 11', title: 'Đề giữa kỳ I - Vật lý 11: Dao động & Sóng cơ', description: 'Củng cố công thức dao động điều hòa, sóng dừng và giao thoa sóng.', durationMinutes: 30, teacherKey: 'ly2', classCode: 'LP11B2', count: 12, offset: 4 },
  { subject: 'Vật lý', grade: 'Lớp 12', title: 'Đề tổng ôn Vật lý 12: Điện xoay chiều & Hạt nhân', description: 'Kiểm tra nhanh mạch RLC, máy biến áp và phản ứng hạt nhân.', durationMinutes: 40, teacherKey: 'ly2', classCode: 'LP12A2', count: 15, offset: 8 },

  { subject: 'Hóa học', grade: 'Lớp 10', title: 'Kiểm tra 15 phút - Hóa học 10: Bảng tuần hoàn & Liên kết', description: 'Luyện cấu hình electron, liên kết ion và cộng hóa trị.', durationMinutes: 15, teacherKey: 'hoa', classCode: 'LP10A1', count: 10, offset: 0 },
  { subject: 'Hóa học', grade: 'Lớp 11', title: 'Đề kiểm tra Hóa học 11: Cân bằng & Hữu cơ', description: 'Tổng hợp tốc độ phản ứng, nitơ - lưu huỳnh và hiđrocacbon.', durationMinutes: 30, teacherKey: 'hoa', classCode: 'LP11A2', count: 12, offset: 4 },
  { subject: 'Hóa học', grade: 'Lớp 12', title: 'Đề thi thử Hóa học 12: Este - Amin & Kim loại', description: 'Bộ đề trắc nghiệm chuẩn hóa luyện thi học kỳ lớp 12.', durationMinutes: 40, teacherKey: 'hoa', classCode: 'LP12A3', count: 15, offset: 8 },

  { subject: 'Sinh học', grade: 'Lớp 10', title: 'Kiểm tra 15 phút - Sinh học 10: Tế bào & Chuyển hóa', description: 'Ôn tập cấu trúc tế bào nhân thực, nguyên phân và giảm phân.', durationMinutes: 15, teacherKey: 'sinh', classCode: 'LP10B1', count: 10, offset: 0 },
  { subject: 'Sinh học', grade: 'Lớp 11', title: 'Đề giữa kỳ - Sinh học 11: Trao đổi chất & Cảm ứng', description: 'Kiến thức quang hợp, hô hấp và điều hòa nội môi ở sinh vật.', durationMinutes: 30, teacherKey: 'sinh', classCode: 'LP11B2', count: 12, offset: 4 },
  { subject: 'Sinh học', grade: 'Lớp 12', title: 'Đề ôn tập Sinh học 12: Cơ chế di truyền & Quần thể', description: 'Tổng hợp bài tập ADN, ARN, đột biến và di truyền quần thể.', durationMinutes: 40, teacherKey: 'sinh', classCode: 'LP12B1', count: 15, offset: 8 },

  { subject: 'Tiếng Anh', grade: 'Lớp 10', title: 'Quick Quiz 15m - Tiếng Anh 10: Thì & Giới từ', description: 'Luyện tập thì hiện tại hoàn thành, quá khứ đơn và cụm giới từ.', durationMinutes: 15, teacherKey: 'anh2', classCode: 'LP10C1', count: 10, offset: 0 },
  { subject: 'Tiếng Anh', grade: 'Lớp 11', title: 'Đề kiểm tra 30 phút - Tiếng Anh 11: Câu điều kiện & Bị động', description: 'Rèn kỹ năng chuyển câu bị động, mệnh đề quan hệ và từ vựng.', durationMinutes: 30, teacherKey: 'anh', classCode: 'LP11A1', count: 12, offset: 4 },
  { subject: 'Tiếng Anh', grade: 'Lớp 12', title: 'Đề tổng ôn Tiếng Anh 12: Đọc hiểu & Ngữ pháp nâng cao', description: 'Kiểm tra trọng âm, từ đồng nghĩa/trái nghĩa và cấu trúc câu.', durationMinutes: 40, teacherKey: 'anh2', classCode: 'THPT25', count: 15, offset: 8 },

  { subject: 'Ngữ văn', grade: 'Lớp 10', title: 'Kiểm tra 15 phút - Ngữ văn 10: Văn học dân gian & Tiếng Việt', description: 'Ôn tập sử thi, thần thoại và các biện pháp tu từ cơ bản.', durationMinutes: 15, teacherKey: 'van', classCode: 'LP10A3', count: 10, offset: 0 },
  { subject: 'Ngữ văn', grade: 'Lớp 11', title: 'Đề kiểm tra Ngữ văn 11: Truyện trung đại & Thơ mới', description: 'Củng cố kiến thức tác giả, tác phẩm và kỹ năng đọc hiểu văn bản.', durationMinutes: 30, teacherKey: 'van', classCode: 'LP11C1', count: 12, offset: 4 },
  { subject: 'Ngữ văn', grade: 'Lớp 12', title: 'Đề ôn tập Ngữ văn 12: Văn học hiện đại 1945–1975', description: 'Trắc nghiệm kiến thức Tây Tiến, Việt Bắc, Đất Nước và Chiếc thuyền ngoài xa.', durationMinutes: 35, teacherKey: 'van', classCode: 'LP12C1', count: 14, offset: 8 },

  { subject: 'Lịch sử', grade: 'Lớp 10', title: 'Kiểm tra 15 phút - Lịch sử 10: Văn minh nhân loại', description: 'Ôn tập các nền văn minh cổ đại phương Đông, phương Tây và Đại Việt.', durationMinutes: 15, teacherKey: 'su', classCode: 'LP10A3', count: 10, offset: 0 },
  { subject: 'Lịch sử', grade: 'Lớp 11', title: 'Đề giữa kỳ - Lịch sử 11: Chiến tranh thế giới & Cách mạng', description: 'Hệ thống hóa kiến thức lịch sử thế giới cận hiện đại.', durationMinutes: 30, teacherKey: 'su', classCode: 'LP11C1', count: 12, offset: 4 },
  { subject: 'Lịch sử', grade: 'Lớp 12', title: 'Đề tổng ôn Lịch sử 12: Việt Nam 1945–1975', description: 'Luyện trắc nghiệm 2 cuộc kháng chiến chống Pháp và chống Mỹ.', durationMinutes: 40, teacherKey: 'su', classCode: 'LP12C1', count: 15, offset: 8 },

  { subject: 'Địa lý', grade: 'Lớp 10', title: 'Kiểm tra 15 phút - Địa lý 10: Khí quyển & Thủy quyển', description: 'Ôn tập kiến thức trái đất, các đới khí hậu và dòng biển.', durationMinutes: 15, teacherKey: 'dia', classCode: 'LP10B1', count: 10, offset: 0 },
  { subject: 'Địa lý', grade: 'Lớp 11', title: 'Đề kiểm tra Địa lý 11: Các khu vực kinh tế thế giới', description: 'Tìm hiểu đặc điểm tự nhiên và kinh tế Hoa Kỳ, EU, Nhật Bản, Đông Nam Á.', durationMinutes: 30, teacherKey: 'dia', classCode: 'LP11D1', count: 12, offset: 4 },
  { subject: 'Địa lý', grade: 'Lớp 12', title: 'Đề tổng ôn Địa lý 12: Tự nhiên & 7 Vùng kinh tế', description: 'Luyện nhanh vị trí địa lý, dân cư và cơ cấu ngành kinh tế Việt Nam.', durationMinutes: 40, teacherKey: 'dia', classCode: 'LP12C2', count: 15, offset: 8 },

  { subject: 'GDCD / KTPL', grade: 'Lớp 10', title: 'Kiểm tra 15 phút - KTPL 10: Nền kinh tế & Pháp luật', description: 'Khái niệm thị trường, ngân sách nhà nước và hệ thống chính trị.', durationMinutes: 15, teacherKey: 'gdcd', classCode: 'LP10C1', count: 10, offset: 0 },
  { subject: 'GDCD / KTPL', grade: 'Lớp 11', title: 'Đề giữa kỳ - KTPL 11: Cạnh tranh, Lạm phát & Thất nghiệp', description: 'Vận dụng quy luật cung cầu và quyền bình đẳng của công dân.', durationMinutes: 30, teacherKey: 'gdcd', classCode: 'LP11D1', count: 12, offset: 4 },
  { subject: 'GDCD / KTPL', grade: 'Lớp 12', title: 'Đề ôn tập GDCD 12: Quyền tự do cơ bản & Thực hiện pháp luật', description: 'Luyện giải tình huống pháp luật thường gặp trong đề thi THPT.', durationMinutes: 35, teacherKey: 'gdcd', classCode: 'LP12C2', count: 14, offset: 8 },
];

export const EXTRA_PENDING_EXAMS_SPECS = [
  { subject: 'Sinh học', grade: 'Lớp 12', title: '[Chờ duyệt] Đề thử nghiệm Sinh học - Đột biến gen', teacherKey: 'sinh', classCode: 'LP12B1', durationMinutes: 30 },
  { subject: 'Ngữ văn', grade: 'Lớp 12', title: '[Chờ duyệt] Đề thử nghiệm Ngữ văn - Văn học 1945–1975', teacherKey: 'van', classCode: 'LP12C1', durationMinutes: 35 },
  { subject: 'Địa lý', grade: 'Lớp 12', title: '[Chờ duyệt] Đề thử nghiệm Địa lý - Biển đảo & Vùng kinh tế', teacherKey: 'dia', classCode: 'LP11D1', durationMinutes: 30 },
  { subject: 'GDCD / KTPL', grade: 'Lớp 12', title: '[Chờ duyệt] Đề thử nghiệm KTPL - Pháp luật và Đời sống', teacherKey: 'gdcd', classCode: 'LP12C2', durationMinutes: 30 },
  { subject: 'Hóa học', grade: 'Lớp 11', title: '[Chờ duyệt] Đề thử nghiệm Hóa học - Ancol & Phenol', teacherKey: 'hoa', classCode: 'LP11A2', durationMinutes: 25 },
  { subject: 'Tiếng Anh', grade: 'Lớp 10', title: '[Chờ duyệt] Đề thử nghiệm Tiếng Anh - Reading Practice', teacherKey: 'anh2', classCode: 'LP10C1', durationMinutes: 30 },
];

export const EXTRA_MATERIAL_SPECS = [
  { subject: 'Toán học', grade: 'Ôn thi Tốt nghiệp THPT', materialType: 'Đề cương ôn tập', teacherKey: 'toan2', classCode: 'THPT25', title: 'Sổ tay Công thức Toán THPT 2025: Giải tích & Oxyz', description: 'Hệ thống công thức đạo hàm, nguyên hàm, tích phân và khoảng cách Oxyz.', content: '1. Đạo hàm & Cực trị: y\' = 0 đổi dấu.\n2. Tích phân từng phần & đổi biến.\n3. Phương trình mặt phẳng, đường thẳng và mặt cầu trong Oxyz.' },
  { subject: 'Toán học', grade: 'Lớp 11', materialType: 'Chuyên đề bài tập', teacherKey: 'toan', classCode: 'LP11A1', title: 'Chuyên đề Phương trình Lượng giác & Cấp số', description: 'Tóm tắt công thức lượng giác cơ bản và bài tập tự luyện lớp 11.', content: '1. Công thức nghiệm cơ bản sin x = a, cos x = a, tan x = a.\n2. Công thức số hạng tổng quát và tổng n số hạng đầu của CSC, CSN.' },
  { subject: 'Vật lý', grade: 'Lớp 12', materialType: 'Tóm tắt lý thuyết', teacherKey: 'ly2', classCode: 'LP12A2', title: 'Tóm tắt Sóng cơ & Sóng ánh sáng trọng tâm', description: 'Tổng hợp hiện tượng giao thoa, sóng dừng và bước sóng ánh sáng.', content: '1. Bước sóng lambda = v/f = vT.\n2. Giao thoa sóng hai nguồn cùng pha và giao thoa khe Y-âng.' },
  { subject: 'Vật lý', grade: 'Lớp 10', materialType: 'Chuyên đề bài tập', teacherKey: 'ly', classCode: 'LP10A2', title: 'Bài tập Ba định luật Newton và Lực ma sát', description: 'Hướng dẫn phân tích lực và viết phương trình định luật II Newton.', content: '1. Định luật I, II, III Newton.\n2. Lực ma sát trượt F_ms = mu.N và chuyển động trên mặt phẳng nghiêng.' },
  { subject: 'Hóa học', grade: 'Lớp 12', materialType: 'Đề cương ôn tập', teacherKey: 'hoa', classCode: 'LP12A3', title: 'Tổng hợp Tính chất Este - Lipit - Cacbohiđrat', description: 'Phản ứng xà phòng hóa, phản ứng tráng bạc và sơ đồ chuyển hóa hữu cơ.', content: '1. Thủy phân este trong axit (thuận nghịch) và kiềm (xà phòng hóa).\n2. Phân biệt Glucozơ, Fructozơ, Saccarozơ, Tinh bột và Xenlulozơ.' },
  { subject: 'Hóa học', grade: 'Lớp 11', materialType: 'Tóm tắt lý thuyết', teacherKey: 'hoa', classCode: 'LP11A2', title: 'Cân bằng hóa học & Sự điện li lớp 11', description: 'Nguyên lí chuyển dịch cân bằng Lơ Sa-tơ-li-ê và tính pH dung dịch.', content: '1. Ảnh hưởng của nhiệt độ, áp suất, nồng độ tới cân bằng.\n2. Chất điện li mạnh, yếu và công thức tính pH = -lg[H+].' },
  { subject: 'Sinh học', grade: 'Lớp 12', materialType: 'Tóm tắt lý thuyết', teacherKey: 'sinh', classCode: 'LP12B1', title: 'Cơ chế Di truyền ở cấp độ Phân tử', description: 'Tóm tắt nhân đôi ADN, phiên mã ARN, dịch mã và điều hòa Opêron Lac.', content: '1. Nguyên tắc bổ sung (A-T, G-X) và bán bảo tồn.\n2. Cấu trúc Opêron Lac gồm P, O và nhóm gen cấu trúc Z, Y, A.' },
  { subject: 'Sinh học', grade: 'Lớp 10', materialType: 'Đề cương ôn tập', teacherKey: 'sinh', classCode: 'LP10B1', title: 'Cấu trúc Tế bào Nhân sơ & Nhân thực', description: 'So sánh bào quan ti thể, lục lạp, lưới nội chất và bộ máy Gôngi.', content: '1. Thành phần hóa học của tế bào.\n2. Phân biệt vận chuyển thụ động, chủ động qua màng sinh chất.' },
  { subject: 'Tiếng Anh', grade: 'Lớp 12', materialType: 'Đề cương ôn tập', teacherKey: 'anh2', classCode: 'THPT25', title: 'Tổng hợp 12 Thì Tiếng Anh & Câu bị động chuẩn THPT', description: 'Bảng công thức thì động từ, dấu hiệu nhận biết và chuyển đổi bị động.', content: '1. Simple Present / Present Perfect / Past Continuous.\n2. Passive voice: Be + V3/ed across tenses.' },
  { subject: 'Tiếng Anh', grade: 'Lớp 10', materialType: 'Chuyên đề bài tập', teacherKey: 'anh2', classCode: 'LP10C1', title: 'Chuyên đề Mệnh đề Quan hệ & Câu điều kiện', description: 'Phân biệt who, whom, which, that và 3 loại câu điều kiện cơ bản.', content: '1. Defining vs Non-defining relative clauses.\n2. Conditionals Type 1, Type 2, and Type 3.' },
  { subject: 'Ngữ văn', grade: 'Lớp 12', materialType: 'Đề cương ôn tập', teacherKey: 'van', classCode: 'LP12C1', title: 'Hệ thống tác phẩm Văn học Việt Nam 1945–1975', description: 'Ghi nhớ hoàn cảnh sáng tác, hình tượng nghệ thuật Tây Tiến, Việt Bắc, Đất Nước.', content: '1. Quang Dũng - Tây Tiến: vẻ đẹp lãng mạn và bi tráng.\n2. Tố Hữu - Việt Bắc: khúc tình ca cách mạng.' },
  { subject: 'Ngữ văn', grade: 'Lớp 10', materialType: 'Tóm tắt lý thuyết', teacherKey: 'van', classCode: 'LP10A3', title: 'Kỹ năng Đọc hiểu & Phân tích Biện pháp tu từ', description: 'Nhận diện và nêu tác dụng ẩn dụ, hoán dụ, điệp ngữ, nhân hóa.', content: '1. Cách xác định thể thơ, phương thức biểu đạt.\n2. Mẫu câu nêu hiệu quả nghệ thuật của biện pháp tu từ.' },
  { subject: 'Lịch sử', grade: 'Lớp 12', materialType: 'Đề cương ôn tập', teacherKey: 'su', classCode: 'LP12C1', title: 'Biên niên sự kiện Lịch sử Việt Nam 1945–1975', description: 'Các chiến dịch lớn Việt Bắc 1947, Biên giới 1950, Điện Biên Phủ 1954, 1975.', content: '1. Cao trào kháng chiến 1945–1954.\n2. Tổng tiến công và nổi dậy Xuân 1975.' },
  { subject: 'Lịch sử', grade: 'Lớp 11', materialType: 'Tóm tắt lý thuyết', teacherKey: 'su', classCode: 'LP11C1', title: 'Chủ nghĩa tư bản hiện đại & Các cuộc cách mạng', description: 'Tóm tắt các cuộc cách mạng tư sản tiêu biểu và xu thế thế giới sau 1945.', content: '1. Cách mạng tư sản Anh, Mỹ, Pháp.\n2. Sự ra đời và vai trò của Liên hợp quốc, ASEAN.' },
  { subject: 'Địa lý', grade: 'Lớp 12', materialType: 'Đề cương ôn tập', teacherKey: 'dia', classCode: 'LP11D1', title: 'Đặc điểm 7 Vùng kinh tế trọng điểm Việt Nam', description: 'Tổng hợp thế mạnh nông - lâm - ngư nghiệp và công nghiệp từng vùng.', content: '1. Trung du và miền núi Bắc Bộ, Đồng bằng sông Hồng.\n2. Tây Nguyên, Đông Nam Bộ và Đồng bằng sông Cửu Long.' },
  { subject: 'Địa lý', grade: 'Lớp 10', materialType: 'Tóm tắt lý thuyết', teacherKey: 'dia', classCode: 'LP10B1', title: 'Tóm tắt Địa lý Tự nhiên: Khí quyển & Thổ nhưỡng', description: 'Các đới gió, hoàn lưu khí quyển và quy luật địa đới - phi địa đới.', content: '1. Các đai khí áp và gió Tín phong, gió Tây ôn đới.\n2. Thổ nhưỡng và sinh quyển.' },
  { subject: 'GDCD / KTPL', grade: 'Lớp 12', materialType: 'Đề cương ôn tập', teacherKey: 'gdcd', classCode: 'LP12C2', title: 'Hệ thống Quyền bình đẳng & Quyền tự do cơ bản', description: 'Phân biệt các loại vi phạm pháp luật và quyền khiếu nại, tố cáo.', content: '1. Vi phạm hình sự, hành chính, dân sự, kỷ luật.\n2. Quyền bầu cử (18+), ứng cử (21+), khiếu nại và tố cáo.' },
  { subject: 'GDCD / KTPL', grade: 'Lớp 11', materialType: 'Tóm tắt lý thuyết', teacherKey: 'gdcd', classCode: 'LP11D1', title: 'Cung - Cầu, Cạnh tranh và Lạm phát trong Kinh tế', description: 'Các quy luật kinh tế cơ bản và vai trò điều tiết của Nhà nước.', content: '1. Quan hệ cung - cầu và biến động giá cả.\n2. Phân loại lạm phát và thất nghiệp.' },
];

export const GUEST_PROFILES = [
  { fullName: 'Nguyễn Minh Quân', className: '12A1', school: 'THPT Chu Văn An' },
  { fullName: 'Trần Ngọc Hân', className: '12A4', school: 'THPT Lê Quý Đôn' },
  { fullName: 'Lê Hoàng Bảo', className: '11A2', school: 'THPT Trần Phú' },
  { fullName: 'Phạm Thùy Linh', className: '10A3', school: 'THPT Nguyễn Trãi' },
  { fullName: 'Võ Thành Trung', className: '12D2', school: 'THPT Kim Liên' },
  { fullName: 'Đặng Khánh Vy', className: '12B1', school: 'THPT Yên Hòa' },
];


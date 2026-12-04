import { Material } from '../src/models/Material.js';
import { THPT_MATERIALS_SEED } from '../src/data/thptMaterialsSeed.js';

const EXTRA_MATERIALS = [
  // Bổ sung Lớp 10 (Sinh, Anh, Sử, Địa, GDCD) -> đủ 9 môn cho Lớp 10
  {
    title: 'Cấu trúc Tế bào nhân thực & Phân bào Nguyên phân - Giảm phân (Sinh 10)',
    grade: 'Lớp 10',
    subject: 'Sinh học',
    materialType: 'Tóm tắt lý thuyết',
    description: 'Phân biệt chức năng ti thể, lục lạp, bộ máy Gôngi và các kì của nguyên phân, giảm phân.',
    teacherKey: 'hoa',
    classKeys: ['10A1', '10A2'],
    content: `1. Hệ thống bào quan tế bào nhân thực
- Ti thể: hô hấp tế bào, tổng hợp $ATP$.
- Lục lạp (chỉ có ở thực vật/tảo): thực hiện quang hợp chuyển hóa quang năng thành hóa năng.
- Mạng lưới nội chất hạt: tổng hợp protein nhờ đính nhiều ribôxôm.

2. Chu kì tế bào & Nguyên phân - Giảm phân
- Sau $k$ lần nguyên phân từ $1$ tế bào $2n$, tạo thành $2^k$ tế bào con có bộ NST giữ nguyên $2n$.
- Giảm phân tạo $4$ giao tử đơn bội $n$ từ $1$ tế bào sinh dục chín $2n$; có tiếp hợp và trao đổi chéo tại kì đầu I.`,
    resourceUrl: '',
  },
  {
    title: 'Ngữ pháp Tiếng Anh 10: Thì Hiện tại & Câu Bị động cơ bản',
    grade: 'Lớp 10',
    subject: 'Tiếng Anh',
    materialType: 'Đề cương ôn tập',
    description: 'Tổng hợp chủ đề Family Life, Humans and the Environment và cấu trúc bị động thì hiện tại/quá khứ.',
    teacherKey: 'anh',
    classKeys: ['10A1', '10A2'],
    content: `1. Present Simple vs Present Continuous
- Present Simple ($S + V_{(s/es)}$): thói quen hàng ngày, chân lý (always, usually, every day).
- Present Continuous ($S + am/is/are + V\\text{-ing}$): đang diễn ra lúc nói (now, at the moment, Look!).

2. Passive Voice cơ bản
- Hiện tại đơn: $S + am/is/are + V_3/V\\text{-ed} + (by\\ O)$.
- Quá khứ đơn: $S + was/were + V_3/V\\text{-ed} + (by\\ O)$.
- Động từ khuyết thiếu: $S + modal + be + V_3/V\\text{-ed}$.`,
    resourceUrl: '',
  },
  {
    title: 'Lịch sử 10: Các nền Văn minh Cổ - Trung đại & Văn minh Đại Việt',
    grade: 'Lớp 10',
    subject: 'Lịch sử',
    materialType: 'Tóm tắt lý thuyết',
    description: 'Hệ thống thành tựu nổi bật của Ai Cập, Hy Lạp - La Mã, Trung Hoa, Ấn Độ và Đại Việt thời Lý - Trần - Lê.',
    teacherKey: 'su',
    classKeys: ['10A1', '10A2'],
    content: `1. Văn minh phương Đông và phương Tây cổ đại
- Ai Cập: Kim tự tháp, chữ tượng hình trên giấy papyrus, lịch 365 ngày.
- Hy Lạp - La Mã: nền tảng dân chủ cổ đại, chữ cái La-tinh, định lý Ta-lét, Py-ta-go, Ác-si-mét.

2. Văn minh Đại Việt (thế kỉ X - XIX)
- Phát triển rực rỡ trên nền tảng độc lập tự chủ từ chiến thắng Bạch Đằng (938): dựng Quốc Tử Giám (1076), ban hành Bộ luật Hồng Đức, chữ Nôm phát triển mạnh.`,
    resourceUrl: '',
  },
  {
    title: 'Địa lý 10: Hệ quả chuyển động Trái Đất, Khí quyển & Thủy quyển',
    grade: 'Lớp 10',
    subject: 'Địa lý',
    materialType: 'Chuyên đề bài tập',
    description: 'Cách tính giờ khu vực theo kinh tuyến, phân biệt gió Tín phong - gió Tây ôn đới và thủy triều.',
    teacherKey: 'su',
    classKeys: ['10A1', '10A2'],
    content: `1. Tính giờ khu vực trên Trái Đất
- Trái Đất quay một vòng $360^\\circ$ hết $24$ giờ $\\Rightarrow$ mỗi múi giờ rộng $15^\\circ$ kinh tuyến.
- Việt Nam nằm trọn trong múi giờ số $+7$ ($GMT+7$).

2. Các loại gió chính & Quy luật đai cao
- Gió Mậu dịch (Tín phong): thổi quanh năm từ áp cao chí tuyến về áp thấp xích đạo.
- Càng lên cao $100\\,m$ nhiệt độ không khí ẩm giảm trung bình $0,6^\\circ C$ tạo phân hóa vành đai thực vật theo độ cao.`,
    resourceUrl: '',
  },
  {
    title: 'KTPL 10: Quy luật Thị trường, Ngân sách Nhà nước & Hiến pháp 2013',
    grade: 'Lớp 10',
    subject: 'GDCD / KTPL',
    materialType: 'Tóm tắt lý thuyết',
    description: 'Tài liệu nền tảng Giáo dục Kinh tế và Pháp luật lớp 10 chương trình GDPT 2018.',
    teacherKey: 'su',
    classKeys: ['10A1', '10A2'],
    content: `1. Cơ chế thị trường & Quan hệ cung - cầu
- Khi Cầu $>$ Cung: giá cả tăng, kích thích người sản xuất mở rộng quy mô.
- Khi Cung $>$ Cầu: giá cả có xu hướng giảm, buộc doanh nghiệp tối ưu chi phí.

2. Ngân sách nhà nước & Hiến pháp
- Thuế là nguồn thu chủ yếu và ổn định nhất của Ngân sách nhà nước.
- Hiến pháp là đạo luật gốc có hiệu lực pháp lý cao nhất; Quốc hội là cơ quan quyền lực nhà nước cao nhất.`,
    resourceUrl: '',
  },

  // Bổ sung Lớp 11 (Sinh, Văn, Sử, Địa, GDCD) -> đủ 9 môn cho Lớp 11
  {
    title: 'Sinh học 11: Quang hợp C3 - C4 - CAM, Tuần hoàn & Truyền tin Xináp',
    grade: 'Lớp 11',
    subject: 'Sinh học',
    materialType: 'Chuyên đề bài tập',
    description: 'So sánh chu trình quang hợp các nhóm thực vật và cơ chế truyền xung thần kinh một chiều qua xináp.',
    teacherKey: 'hoa',
    classKeys: ['11A1', '11B2'],
    content: `1. Phân biệt thực vật $C_3$, $C_4$ và $CAM$
- $C_3$ (lúa, khoai): chất nhận $CO_2$ đầu tiên là $RiDP$, sản phẩm đầu tiên là $APG$ ($3C$).
- $C_4$ (ngô, mía): cố định $CO_2$ ở tế bào mô giậu và thực hiện chu trình Canvin tại tế bào bao bó mạch, năng suất cao.
- $CAM$ (xương rồng, dứa): mở khí khổng ban đêm để cố định $CO_2$, ban ngày đóng khí khổng chống mất nước.

2. Truyền tin qua xináp hóa học
- Chỉ truyền một chiều từ màng trước ra màng sau vì chỉ chuỳ xináp có chất trung gian và màng sau có thụ thể tiếp nhận.`,
    resourceUrl: '',
  },
  {
    title: 'Ngữ văn 11: Truyện Kiều (Nguyễn Du), Nam Cao, Thạch Lam & Xuân Diệu',
    grade: 'Lớp 11',
    subject: 'Ngữ văn',
    materialType: 'Đề cương ôn tập',
    description: 'Phân tích đoạn trích Trao duyên, Chí Phèo, Hai đứa trẻ, Chữ người tử tù và phong cách thơ Mới.',
    teacherKey: 'su',
    classKeys: ['11A1', '11B2'],
    content: `1. "Chí Phèo" (Nam Cao) & Giá trị hiện thực - nhân đạo
- Khắc họa bi kịch bị cự tuyệt quyền làm người của người nông dân lương thiện trước Cách mạng tháng Tám qua chi tiết bát cháo hành Thị Nở.

2. "Chữ người tử tù" (Nguyễn Tuân)
- Cảnh cho chữ cuối tác phẩm: "cảnh tượng xưa nay chưa từng có" tôn vinh sự chiến thắng của cái Đẹp và Thiên lương ngay giữa chốn ngục tù u tối.`,
    resourceUrl: '',
  },
  {
    title: 'Lịch sử 11: Cách mạng Tư sản cận đại & Chiến tranh giữ nước trước 1945',
    grade: 'Lớp 11',
    subject: 'Lịch sử',
    materialType: 'Tóm tắt lý thuyết',
    description: 'Hệ thống mốc Cách mạng Pháp 1789, Cách mạng tháng Mười Nga 1917 và Bạch Đằng - Như Nguyệt - Ngọc Hồi Đống Đa.',
    teacherKey: 'su',
    classKeys: ['11A1', '11B2'],
    content: `1. Cách mạng cận - hiện đại thế giới
- 14/7/1789: Tấn công ngục Ba-xti mở đầu Cách mạng tư sản Pháp.
- 1917: Cách mạng tháng Mười Nga thành công lập nên nhà nước Xô viết.

2. Nghệ thuật giữ nước tiêu biểu của dân tộc
- Ngô Quyền (938): trận địa cọc Bạch Đằng chấm dứt hơn 1000 năm Bắc thuộc.
- Lý Thường Kiệt (1077): phòng tuyến sông Như Nguyệt kết hợp tuyên ngôn "Nam quốc sơn hà".
- Quang Trung (1789): hành quân thần tốc đại phá 29 vạn quân Thanh tại Ngọc Hồi - Đống Đa.`,
    resourceUrl: '',
  },
  {
    title: 'Địa lý 11: Chỉ số HDI, Toàn cầu hóa WTO & Kinh tế Hoa Kỳ - EU - Nhật Bản - ASEAN',
    grade: 'Lớp 11',
    subject: 'Địa lý',
    materialType: 'Chuyên đề bài tập',
    description: 'Kiến thức địa lý kinh tế xã hội thế giới lớp 11 kèm phân tích thế mạnh các nền kinh tế lớn.',
    teacherKey: 'su',
    classKeys: ['11A1', '11B2'],
    content: `1. Chỉ số phát triển con người $HDI$
- Gồm 3 trụ cột: Tuổi thọ trung bình, trình độ học vấn và thu nhập bình quân đầu người ($GNI$/người).

2. Các trung tâm kinh tế lớn
- $EU$: thị trường chung tự do lưu thông hàng hóa, dịch vụ, vốn và con người.
- Nhật Bản: giàu ngư trường nhờ giao điểm dòng biển nóng Ku-rô-si-ô và dòng biển lạnh Ô-ya-si-ô.
- Cộng đồng ASEAN: 3 trụ cột Chính trị - An ninh, Kinh tế, Văn hóa - Xã hội.`,
    resourceUrl: '',
  },
  {
    title: 'KTPL 11: Cạnh tranh, Lạm phát, Phân tích SWOT & Bình đẳng pháp luật',
    grade: 'Lớp 11',
    subject: 'GDCD / KTPL',
    materialType: 'Tóm tắt lý thuyết',
    description: 'Tổng hợp kiến thức Giáo dục Kinh tế và Pháp luật lớp 11 về kinh doanh, đạo đức tiêu dùng và dân chủ.',
    teacherKey: 'su',
    classKeys: ['11A1', '11B2'],
    content: `1. Kinh tế thị trường & Khởi nghiệp
- Cạnh tranh lành mạnh thúc đẩy đổi mới công nghệ, nâng chất lượng hàng hóa.
- Lạm phát: mức giá chung tăng liên tục khiến sức mua đồng tiền giảm.
- Phân tích SWOT: Điểm mạnh (Strengths) - Điểm yếu (Weaknesses) - Cơ hội (Opportunities) - Thách thức (Threats).

2. Quyền dân chủ & Bình đẳng
- Công dân thực hiện dân chủ trực tiếp ở cơ sở theo phương châm "Dân biết, dân bàn, dân làm, dân kiểm tra".`,
    resourceUrl: '',
  },

  // Bổ sung Lớp 12 & Ôn thi THPT (Văn, Địa 12, GDCD 12, Hóa ôn thi, Sinh ôn thi, Anh ôn thi, Sử ôn thi)
  {
    title: 'Đề cương Đọc hiểu & Nghị luận xã hội chuẩn THPT 2025 - Ngữ văn 12',
    grade: 'Ôn thi Tốt nghiệp THPT',
    subject: 'Ngữ văn',
    materialType: 'Đề cương ôn tập',
    description: 'Hướng dẫn kỹ năng nhận diện phong cách ngôn ngữ, biện pháp tu từ và cấu trúc đoạn văn 200 chữ.',
    teacherKey: 'su',
    classKeys: ['12D1', '12A1'],
    content: `1. Hệ thống câu hỏi Đọc hiểu thường gặp
- Nhận biết: Xác định thể thơ, ngôi kể, phương thức biểu đạt chính (tự sự, biểu cảm, nghị luận, thuyết minh, miêu tả, hành chính - công vụ).
- Thông hiểu: Nêu tác dụng của biện pháp tu từ (ẩn dụ, hoán dụ, điệp ngữ, liệt kê, tương phản).
- Vận dụng: Rút ra thông điệp có ý nghĩa sâu sắc nhất đối với bản thân.

2. Cấu trúc đoạn văn Nghị luận xã hội (~200 chữ)
- Mở đoạn $\\to$ Giải thích $\\to$ Phân tích ý nghĩa & dẫn chứng $\\to$ Bàn luận mở rộng $\\to$ Bài học nhận thức và hành động.`,
    resourceUrl: '',
  },
  {
    title: 'Tổng ôn Pháp luật với sự phát triển của công dân - GDCD / KTPL 12',
    grade: 'Lớp 12',
    subject: 'GDCD / KTPL',
    materialType: 'Tóm tắt lý thuyết',
    description: 'Phân biệt các quyền học tập, sáng tạo, phát triển của công dân và các hình thức thực hiện pháp luật.',
    teacherKey: 'su',
    classKeys: ['12D1'],
    content: `1. Bốn hình thức thực hiện pháp luật
- Sử dụng pháp luật: Làm những gì pháp luật cho phép làm.
- Thi hành pháp luật: Chủ động thực hiện nghĩa vụ bắt buộc.
- Tuân thủ pháp luật: Kiềm chế không làm điều pháp luật cấm.
- Áp dụng pháp luật: Cơ quan nhà nước có thẩm quyền ra quyết định hành chính / tư pháp.`,
    resourceUrl: '',
  },
  {
    title: 'Văn học hiện đại 1945 - 1975: Tây Tiến, Việt Bắc, Đất Nước & Tuyên ngôn Độc lập',
    grade: 'Lớp 12',
    subject: 'Ngữ văn',
    materialType: 'Tóm tắt lý thuyết',
    description: 'Tổng hợp hoàn cảnh sáng tác, cảm hứng chủ đạo và giá trị nghệ thuật các tác phẩm trọng tâm lớp 12.',
    teacherKey: 'su',
    classKeys: ['12D1', '12A1'],
    content: `1. Thơ kháng chiến
- "Tây Tiến" (Quang Dũng - 1948): bút pháp lãng mạn kết hợp bi tráng khắc họa hình tượng người lính Tây Tiến hào hoa, kiêu hùng.
- "Việt Bắc" (Tố Hữu - 1954): thể thơ lục bát đằm thắm, kết cấu đối đáp giữa người đi và người ở lại.

2. Văn chính luận & Truyện ngắn
- "Tuyên ngôn Độc lập" (Hồ Chí Minh - 2/9/1945): lập luận chặt chẽ, đanh thép khẳng định quyền độc lập tự do của dân tộc Việt Nam.`,
    resourceUrl: '',
  },
  {
    title: 'Địa lý Tự nhiên & Dân cư Việt Nam - Lớp 12',
    grade: 'Lớp 12',
    subject: 'Địa lý',
    materialType: 'Chuyên đề bài tập',
    description: 'Hệ thống vị trí địa lý, khí hậu nhiệt đới ẩm gió mùa, thiên tai và phân bố dân cư nước ta.',
    teacherKey: 'su',
    classKeys: ['12D1'],
    content: `1. Vị trí địa lý & Khí hậu Việt Nam
- Nằm ở rìa phía đông bán đảo Đông Dương, hoàn toàn trong vùng nội chí tuyến bán cầu Bắc.
- Gió mùa Đông Bắc tạo một mùa đông lạnh ở miền Bắc (từ dãy Bạch Mã trở ra); dãy Trường Sơn gây hiệu ứng phơn (gió Lào) khô nóng cho Bắc Trung Bộ.

2. Dân cư & Lao động
- Dân số đông, cơ cấu dân số trẻ đang chuyển sang già hóa; phân bố không đều giữa đồng bằng (đông) và trung du miền núi (thưa).`,
    resourceUrl: '',
  },
  {
    title: 'Tổng ôn Kim loại kiềm, Kiềm thổ, Nhôm, Sắt & Chống ăn mòn - Hóa học THPT',
    grade: 'Ôn thi Tốt nghiệp THPT',
    subject: 'Hóa học',
    materialType: 'Chuyên đề bài tập',
    description: 'Dãy điện hóa kim loại, phản ứng nhiệt nhôm và phương pháp bảo vệ kim loại bằng điện hóa.',
    teacherKey: 'hoa',
    classKeys: ['12A1', '11A1'],
    content: `1. Dãy điện hóa & Tính chất đặc trưng
- Kim loại đứng trước $H$ (trừ $Pb$ tùy điều kiện) khử được $H^+$ trong dung dịch $HCl, H_2SO_4$ loãng giải phóng $H_2$.
- $Fe, Al, Cr$ bị thụ động hóa trong dung dịch $HNO_3$ đặc nguội và $H_2SO_4$ đặc nguội.

2. Điện phân & Chống ăn mòn
- Gắn tấm kẽm ($Zn$) vào vỏ tàu thép giúp bảo vệ vỏ thép theo phương pháp điện hóa ($Zn$ làm anot bị ăn mòn thay cho $Fe$).`,
    resourceUrl: '',
  },
  {
    title: 'Chiến thuật giải nhanh Đọc điền, Đọc hiểu & Đảo ngữ Tiếng Anh THPT 2025',
    grade: 'Ôn thi Tốt nghiệp THPT',
    subject: 'Tiếng Anh',
    materialType: 'Video bài giảng',
    description: 'Tổng hợp cấu trúc đảo ngữ với Hardly, No sooner, Not only, Only after và mẹo xử lý bài đọc hiểu.',
    teacherKey: 'anh',
    classKeys: ['12A1', '12D1'],
    content: `1. Cấu trúc Đảo ngữ trọng tâm
- $Hardly + had + S + V_3 + when + S + V_2$ (Vừa mới... thì...).
- $No\\ sooner + had + S + V_3 + than + S + V_2$.
- $Not\\ only + trợ\\ động\\ từ + S + V + but\\ also...$
- $Not\\ until + mốc\\ thời\\ gian + trợ\\ động\\ từ + S + V$.

2. Mẹo làm bài Đọc hiểu nhanh
- Đọc câu hỏi từ khóa trước để định vị đoạn văn chứa thông tin (Scanning), tránh dịch từng chữ toàn bài.`,
    resourceUrl: 'https://www.youtube.com/watch?v=ysz5S6PUM-U',
  },
  {
    title: 'Tổng ôn Quy luật Menđen, Di truyền Liên kết & Quần thể - Sinh học THPT',
    grade: 'Ôn thi Tốt nghiệp THPT',
    subject: 'Sinh học',
    materialType: 'Đề cương ôn tập',
    description: 'Công thức cân bằng Hacđi - Vanbec và cách nhận diện hoán vị gen, tương tác gen trong đề thi thử.',
    teacherKey: 'hoa',
    classKeys: ['12A1'],
    content: `1. Định luật Hacđi - Vanbec
- Quần thể cân bằng di truyền với 2 alen $A, a$ (tần số $p + q = 1$) có cấu trúc: $p^2 AA + 2pq Aa + q^2 aa = 1$.

2. Quy luật Menđen & Liên kết gen
- Phân li độc lập: tỉ lệ kiểu hình đời con bằng tích xác suất từng tính trạng.
- Hoán vị gen với tần số $f$: giao tử liên kết chiếm $\\frac{1 - f}{2}$, giao tử hoán vị chiếm $\\frac{f}{2}$.`,
    resourceUrl: '',
  },
  {
    title: 'Hệ thống mốc Lịch sử Thế giới & Việt Nam 1945 - 2000 - Ôn thi THPT',
    grade: 'Ôn thi Tốt nghiệp THPT',
    subject: 'Lịch sử',
    materialType: 'Đề cương ôn tập',
    description: 'So sánh Trật tự hai cực I-an-ta, Chiến tranh lạnh và Đường lối Đổi mới đất nước từ 1986.',
    teacherKey: 'su',
    classKeys: ['12D1'],
    content: `1. Lịch sử Thế giới 1945 - 2000
- 1945: Hội nghị I-an-ta xác lập trật tự hai cực Mỹ - Liên Xô và thành lập Liên Hợp Quốc.
- 1989: Mỹ và Liên Xô tuyên bố chấm dứt Chiến tranh lạnh tại đảo Man-ta.

2. Lịch sử Việt Nam từ 1986
- Đại hội VI (12/1986) khởi xướng công cuộc Đổi mới toàn diện, trọng tâm là đổi mới kinh tế gắn với ổn định chính trị xã hội.`,
    resourceUrl: '',
  },
];

export async function seedMaterials({ teacherMap, classMap }) {
  const now = Date.now();
  const allSeeds = [...THPT_MATERIALS_SEED, ...EXTRA_MATERIALS];

  const materialDocs = allSeeds.map((m, idx) => {
    const targetClasses = m.classKeys.map((k) => classMap[k]).filter(Boolean);
    const assignedStudentIds = [
      ...new Set(targetClasses.flatMap((c) => c.students.map((id) => String(id)))),
    ];
    const readCount = Math.min(assignedStudentIds.length, 3 + (idx % 5));
    const completedCount = Math.min(readCount, 1 + (idx % 3));

    return {
      title: m.title,
      description: m.description,
      grade: m.grade,
      subject: m.subject,
      materialType: m.materialType,
      content: m.content,
      resourceUrl: m.resourceUrl || '',
      teacherId: teacherMap[m.teacherKey]._id,
      classIds: targetClasses.map((c) => c._id),
      readBy: assignedStudentIds.slice(0, readCount).map((sid, i) => ({
        studentId: sid,
        at: new Date(now - (i + 1) * 3600 * 1000),
      })),
      completedBy: assignedStudentIds.slice(0, completedCount).map((sid, i) => ({
        studentId: sid,
        at: new Date(now - (i + 1) * 1800 * 1000),
      })),
    };
  });

  return Material.insertMany(materialDocs);
}

export const THPT_GRADES = [
  'Lớp 10',
  'Lớp 11',
  'Lớp 12',
  'Ôn thi Tốt nghiệp THPT',
];

export const THPT_SUBJECTS = [
  'Toán học',
  'Vật lý',
  'Hóa học',
  'Sinh học',
  'Tiếng Anh',
  'Ngữ văn',
  'Lịch sử',
  'Địa lý',
  'GDCD / KTPL',
];

export const COGNITIVE_LEVELS = [
  'nhan_biet',
  'thong_hieu',
  'van_dung',
  'van_dung_cao',
];

export const MATERIAL_TYPES = [
  'Tóm tắt lý thuyết',
  'Chuyên đề bài tập',
  'Đề cương ôn tập',
  'Video bài giảng',
];

export function stripVietnameseAccents(input) {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export function normalizeCognitiveLevel(raw, fallback = 'thong_hieu') {
  if (!raw) return fallback;
  const val = stripVietnameseAccents(raw);
  if (['nhan_biet', 'nhan biet', 'nb', 'easy', 'de', 'coban', 'co ban', '1', 'muc 1'].includes(val)) {
    return 'nhan_biet';
  }
  if (
    ['thong_hieu', 'thong hieu', 'th', 'medium', 'trung binh', 'tb', 'kha', '2', 'muc 2'].includes(
      val
    )
  ) {
    return 'thong_hieu';
  }
  if (['van_dung', 'van dung', 'vd', 'hard', 'kho', '3', 'muc 3'].includes(val)) {
    return 'van_dung';
  }
  if (
    ['van_dung_cao', 'van dung cao', 'vdc', 'nang cao', 'rat kho', '4', 'muc 4'].includes(val)
  ) {
    return 'van_dung_cao';
  }
  return fallback;
}

export function normalizeThptGrade(raw, fallback = '') {
  if (!raw) return fallback;
  const val = stripVietnameseAccents(raw);
  if (['10', 'lop 10', 'khoi 10'].includes(val)) return 'Lớp 10';
  if (['11', 'lop 11', 'khoi 11'].includes(val)) return 'Lớp 11';
  if (['12', 'lop 12', 'khoi 12'].includes(val)) return 'Lớp 12';
  if (
    ['on thi tot nghiep thpt', 'on thi thpt', 'tot nghiep thpt', 'thpt', 'on thi'].includes(val)
  ) {
    return 'Ôn thi Tốt nghiệp THPT';
  }
  return String(raw).trim();
}


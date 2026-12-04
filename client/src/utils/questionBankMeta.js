export const THPT_GRADES = [
  'Lớp 10',
  'Lớp 11',
  'Lớp 12',
  'Ôn thi Tốt nghiệp THPT',
];

export const DEFAULT_SUBJECTS = [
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

export const DIFFICULTY_OPTIONS = [
  { value: 'nhan_biet', label: 'Nhận biết' },
  { value: 'thong_hieu', label: 'Thông hiểu' },
  { value: 'van_dung', label: 'Vận dụng' },
  { value: 'van_dung_cao', label: 'Vận dụng cao' },
];

export const DIFFICULTY_LABEL_MAP = {
  nhan_biet: 'Nhận biết',
  thong_hieu: 'Thông hiểu',
  van_dung: 'Vận dụng',
  van_dung_cao: 'Vận dụng cao',
  easy: 'Nhận biết',
  medium: 'Thông hiểu',
  hard: 'Vận dụng',
};

export const DIFFICULTY_BADGE_CLASSES = {
  nhan_biet: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  thong_hieu: 'border-[#C7DBFF] bg-[#EEF4FF] text-[#1E6BF1]',
  van_dung: 'border-amber-200 bg-amber-50 text-[#D97706]',
  van_dung_cao: 'border-red-200 bg-red-50 text-[#DC2626]',
  easy: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  medium: 'border-[#C7DBFF] bg-[#EEF4FF] text-[#1E6BF1]',
  hard: 'border-amber-200 bg-amber-50 text-[#D97706]',
};

export const MATERIAL_TYPES = [
  'Tóm tắt lý thuyết',
  'Chuyên đề bài tập',
  'Đề cương ôn tập',
  'Video bài giảng',
];

export const SOURCE_TYPE_LABELS = {
  manual: 'Nhập tay',
  text: 'Văn bản',
  docx: 'Word (.docx)',
  pdf: 'PDF (.pdf)',
  xlsx: 'Excel (.xlsx)',
  csv: 'CSV (.csv)',
  txt: 'Text (.txt)',
  md: 'Markdown (.md)',
  json: 'JSON (.json)',
  seed: 'Ngân hàng đề',
  cloned: 'Sao chép',
};

export function triggerBlobDownload(blobData, filename) {
  const url = window.URL.createObjectURL(new Blob([blobData]));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export const EXAM_STATUS_META = {
  private: {
    label: 'Riêng tư',
    badgeClass: 'border-slate-200 bg-slate-100 text-[#475569]',
  },
  pending: {
    label: 'Chờ duyệt',
    badgeClass: 'border-amber-200 bg-amber-50 text-[#D97706]',
  },
  approved: {
    label: 'Đã lên Ngân hàng đề',
    badgeClass: 'border-green-200 bg-green-50 text-[#16A34A]',
  },
  rejected: {
    label: 'Bị từ chối',
    badgeClass: 'border-red-200 bg-red-50 text-[#DC2626]',
  },
};

export function getExamStatusMeta(status) {
  return EXAM_STATUS_META[status] || EXAM_STATUS_META.private;
}


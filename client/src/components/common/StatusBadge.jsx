import { AlertTriangle, CheckCircle2, Clock, MinusCircle, XCircle } from 'lucide-react';

const BADGE_MAP = {
  'Đã nộp': {
    label: 'Đã nộp',
    classes: 'border-green-200 bg-green-50 text-[#16A34A]',
    Icon: CheckCircle2,
  },
  submitted: {
    label: 'Đã nộp',
    classes: 'border-green-200 bg-green-50 text-[#16A34A]',
    Icon: CheckCircle2,
  },
  auto_submitted: {
    label: 'Tự động nộp',
    classes: 'border-green-200 bg-green-50 text-[#16A34A]',
    Icon: CheckCircle2,
  },
  'Đang làm dở': {
    label: 'Đang làm dở',
    classes: 'border-amber-200 bg-amber-50 text-[#D97706]',
    Icon: Clock,
  },
  in_progress: {
    label: 'Đang làm dở',
    classes: 'border-amber-200 bg-amber-50 text-[#D97706]',
    Icon: Clock,
  },
  'Chưa làm': {
    label: 'Chưa làm',
    classes: 'border-[#E2E8F0] bg-slate-100 text-[#64748B]',
    Icon: MinusCircle,
  },
  'Đã hết hạn': {
    label: 'Đã hết hạn',
    classes: 'border-red-200 bg-red-50 text-[#DC2626]',
    Icon: XCircle,
  },
  'Chưa mở': {
    label: 'Chưa mở',
    classes: 'border-[#E2E8F0] bg-slate-100 text-[#64748B]',
    Icon: Clock,
  },
  warning: {
    label: 'Cảnh báo',
    classes: 'border-red-200 bg-red-50 text-[#DC2626]',
    Icon: AlertTriangle,
  },
};

export function StatusBadge({ status, label, className = '' }) {
  const config = BADGE_MAP[status] || {
    label: label || status || 'Không rõ',
    classes: 'border-[#E2E8F0] bg-slate-100 text-[#64748B]',
    Icon: MinusCircle,
  };
  const Icon = config.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${config.classes} ${className}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label || config.label}</span>
    </span>
  );
}

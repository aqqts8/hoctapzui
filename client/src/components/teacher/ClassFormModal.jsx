import { useEffect, useState } from 'react';
import { DEFAULT_SUBJECTS, THPT_GRADES } from '../../utils/questionBankMeta';
import { Button } from '../common/Button';
import { ErrorBanner } from '../common/ErrorBanner';
import { Modal } from '../common/Modal';

export function ClassFormModal({ isOpen, onClose, onSubmit, initialClass = null, loading = false }) {
  const [name, setName] = useState('');
  const [grade, setGrade] = useState('Lớp 12');
  const [subject, setSubject] = useState('Toán học');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setName(initialClass?.name || '');
      setGrade(
        THPT_GRADES.includes(initialClass?.grade) ? initialClass.grade : 'Lớp 12'
      );
      setSubject(initialClass?.subject || 'Toán học');
      setDescription(initialClass?.description || '');
      setError('');
    }
  }, [isOpen, initialClass]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Vui lòng nhập tên lớp học.');
      return;
    }
    try {
      await onSubmit({
        name: name.trim(),
        grade,
        subject: subject.trim(),
        description: description.trim(),
      });
    } catch (err) {
      setError(err?.message || 'Không thể lưu lớp học.');
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={loading ? undefined : onClose}
      title={initialClass ? 'Chỉnh sửa lớp học' : 'Tạo lớp học THPT mới'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            Hủy
          </Button>
          <Button type="submit" form="class-form" loading={loading}>
            {initialClass ? 'Lưu thay đổi' : 'Tạo lớp'}
          </Button>
        </>
      }
    >
      <form id="class-form" onSubmit={handleSubmit} className="space-y-4">
        <ErrorBanner message={error} />

        <div>
          <label htmlFor="class-name" className="mb-1.5 block text-sm font-medium text-[#0F172A]">
            Tên lớp học <span className="text-[#DC2626]">*</span>
          </label>
          <input
            id="class-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ví dụ: 12A1 - Luyện thi THPT"
            className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="class-grade" className="mb-1.5 block text-sm font-medium text-[#0F172A]">
              Khối lớp
            </label>
            <select
              id="class-grade"
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
            >
              {THPT_GRADES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="class-subject" className="mb-1.5 block text-sm font-medium text-[#0F172A]">
              Môn học chính
            </label>
            <select
              id="class-subject"
              value={DEFAULT_SUBJECTS.includes(subject) ? subject : ''}
              onChange={(e) => setSubject(e.target.value)}
              className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
            >
              <option value="">Tổng hợp các môn</option>
              {DEFAULT_SUBJECTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="class-desc" className="mb-1.5 block text-sm font-medium text-[#0F172A]">
            Mô tả
          </label>
          <textarea
            id="class-desc"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ghi chú ngắn gọn cho lớp học (không bắt buộc)"
            className="w-full rounded-md border border-[#E2E8F0] bg-white p-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
          />
        </div>
      </form>
    </Modal>
  );
}

import { useEffect, useState } from 'react';
import { questionBankApi } from '../../api/questionBankApi';
import { getApiErrorMessage } from '../../api/axios';
import {
  DEFAULT_SUBJECTS,
  DIFFICULTY_OPTIONS,
  THPT_GRADES,
} from '../../utils/questionBankMeta';
import { Button } from '../common/Button';
import { ErrorBanner } from '../common/ErrorBanner';
import { Modal } from '../common/Modal';

const EMPTY_FORM = {
  content: '',
  options: [
    { key: 'A', text: '' },
    { key: 'B', text: '' },
    { key: 'C', text: '' },
    { key: 'D', text: '' },
  ],
  correctAnswer: 'A',
  explanation: '',
  subject: 'Toán học',
  grade: 'Lớp 12',
  topic: '',
  difficulty: 'thong_hieu',
  tagsText: '',
};

export function QuestionBankModal({
  isOpen,
  onClose,
  onSaved,
  initialQuestion = null,
  subjects = DEFAULT_SUBJECTS,
}) {
  const isEditing = Boolean(initialQuestion?._id);
  const [form, setForm] = useState(EMPTY_FORM);
  const [customSubject, setCustomSubject] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (initialQuestion) {
      const subj = initialQuestion.subject || subjects[0] || 'Toán học';
      const isKnownSubj = subjects.includes(subj);
      setForm({
        content: initialQuestion.content || '',
        options: ['A', 'B', 'C', 'D'].map((key) => {
          const found = (initialQuestion.options || []).find((o) => o.key === key);
          return { key, text: found?.text || '' };
        }),
        correctAnswer: initialQuestion.correctAnswer || 'A',
        explanation: initialQuestion.explanation || '',
        subject: isKnownSubj ? subj : '__custom__',
        grade: THPT_GRADES.includes(initialQuestion.grade) ? initialQuestion.grade : 'Lớp 12',
        topic: initialQuestion.topic || '',
        difficulty: initialQuestion.difficulty || 'thong_hieu',
        tagsText: Array.isArray(initialQuestion.tags) ? initialQuestion.tags.join(', ') : '',
      });
      setCustomSubject(isKnownSubj ? '' : subj);
    } else {
      setForm({ ...EMPTY_FORM, subject: subjects[0] || 'Toán học' });
      setCustomSubject('');
    }
  }, [isOpen, initialQuestion, subjects]);

  const handleOptionChange = (key, text) => {
    setForm((prev) => ({
      ...prev,
      options: prev.options.map((o) => (o.key === key ? { ...o, text } : o)),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const content = form.content.trim();
    if (!content) {
      setError('Vui lòng nhập nội dung câu hỏi.');
      return;
    }
    if (form.options.some((o) => !o.text.trim())) {
      setError('Vui lòng nhập đầy đủ nội dung cho 4 đáp án A, B, C, D.');
      return;
    }
    const finalSubject =
      form.subject === '__custom__' ? customSubject.trim() : form.subject.trim();
    if (!finalSubject) {
      setError('Vui lòng chọn hoặc nhập môn học.');
      return;
    }

    setError('');
    setSaving(true);
    try {
      const payload = {
        content,
        options: form.options.map((o) => ({ key: o.key, text: o.text.trim() })),
        correctAnswer: form.correctAnswer,
        explanation: form.explanation.trim(),
        subject: finalSubject,
        grade: form.grade,
        topic: form.topic.trim(),
        difficulty: form.difficulty,
        tags: form.tagsText,
      };

      const res = isEditing
        ? await questionBankApi.update(initialQuestion._id, payload)
        : await questionBankApi.create(payload);

      onSaved(res?.question, isEditing);
      onClose();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể lưu câu hỏi.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title={isEditing ? 'Chỉnh sửa câu hỏi trong Đề của tôi' : 'Thêm câu hỏi vào Đề của tôi'}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <ErrorBanner message={error} />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#475569]">Môn học *</label>
            <select
              value={form.subject}
              onChange={(e) => setForm((prev) => ({ ...prev, subject: e.target.value }))}
              className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-2.5 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
            >
              {subjects.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
              <option value="__custom__">+ Môn học khác...</option>
            </select>
            {form.subject === '__custom__' && (
              <input
                type="text"
                value={customSubject}
                onChange={(e) => setCustomSubject(e.target.value)}
                placeholder="Nhập tên môn học..."
                className="mt-1.5 h-8 w-full rounded-md border border-[#E2E8F0] px-2.5 text-xs focus:border-[#1E6BF1] focus:outline-none"
              />
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#475569]">Khối lớp *</label>
            <select
              value={form.grade}
              onChange={(e) => setForm((prev) => ({ ...prev, grade: e.target.value }))}
              className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-2.5 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
            >
              {THPT_GRADES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#475569]">Mức độ nhận thức</label>
            <select
              value={form.difficulty}
              onChange={(e) => setForm((prev) => ({ ...prev, difficulty: e.target.value }))}
              className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-2.5 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
            >
              {DIFFICULTY_OPTIONS.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#475569]">Chuyên đề</label>
            <input
              type="text"
              value={form.topic}
              onChange={(e) => setForm((prev) => ({ ...prev, topic: e.target.value }))}
              placeholder="VD: Hàm số, Sóng cơ..."
              className="h-9 w-full rounded-md border border-[#E2E8F0] px-2.5 text-sm focus:border-[#1E6BF1] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[#475569]">
            Nội dung câu hỏi * (hỗ trợ công thức KaTeX như $x^2 + 1$, $\\frac&#123;a&#125;&#123;b&#125;$)
          </label>
          <textarea
            rows={3}
            value={form.content}
            onChange={(e) => setForm((prev) => ({ ...prev, content: e.target.value }))}
            placeholder="Nhập nội dung câu hỏi trắc nghiệm..."
            className="w-full rounded-md border border-[#E2E8F0] p-2.5 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
          />
        </div>

        <fieldset className="space-y-2">
          <legend className="text-xs font-medium text-[#475569]">
            4 lựa chọn và chọn đáp án đúng *
          </legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {form.options.map((opt) => {
              const isCorrect = form.correctAnswer === opt.key;
              return (
                <div
                  key={opt.key}
                  className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 ${
                    isCorrect ? 'border-[#16A34A] bg-green-50/50' : 'border-[#E2E8F0] bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="bank-modal-correct"
                    checked={isCorrect}
                    onChange={() => setForm((prev) => ({ ...prev, correctAnswer: opt.key }))}
                    aria-label={`Chọn ${opt.key} là đáp án đúng`}
                    className="h-4 w-4 shrink-0 accent-[#16A34A]"
                  />
                  <span className="w-4 shrink-0 text-xs font-semibold">{opt.key}.</span>
                  <input
                    type="text"
                    value={opt.text}
                    onChange={(e) => handleOptionChange(opt.key, e.target.value)}
                    placeholder={`Đáp án ${opt.key}`}
                    className="h-8 w-full min-w-0 bg-transparent text-sm focus:outline-none"
                  />
                </div>
              );
            })}
          </div>
        </fieldset>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#475569]">
              Lời giải chi tiết (không bắt buộc)
            </label>
            <input
              type="text"
              value={form.explanation}
              onChange={(e) => setForm((prev) => ({ ...prev, explanation: e.target.value }))}
              placeholder="Hiển thị khi học sinh xem lại bài làm..."
              className="h-9 w-full rounded-md border border-[#E2E8F0] px-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#475569]">
              Từ khóa (phân cách bởi dấu phẩy)
            </label>
            <input
              type="text"
              value={form.tagsText}
              onChange={(e) => setForm((prev) => ({ ...prev, tagsText: e.target.value }))}
              placeholder="VD: học kỳ 1, ôn thi"
              className="h-9 w-full rounded-md border border-[#E2E8F0] px-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Hủy
          </Button>
          <Button type="submit" loading={saving}>
            {isEditing ? 'Lưu thay đổi' : 'Thêm vào ngân hàng'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

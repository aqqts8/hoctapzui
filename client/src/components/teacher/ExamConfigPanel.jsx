import { DEFAULT_SUBJECTS, THPT_GRADES } from '../../utils/questionBankMeta';
import { Card, CardBody, CardHeader } from '../common/Card';

export function ExamConfigPanel({ config, onChange, classes, disabled = false }) {
  const toggleClass = (classId) => {
    const exists = config.classIds.includes(classId);
    const next = exists
      ? config.classIds.filter((id) => id !== classId)
      : [...config.classIds, classId];
    onChange('classIds', next);
  };

  return (
    <Card>
      <CardHeader>
        <h2 className="text-base font-semibold text-[#0F172A]">Cấu hình đề thi</h2>
      </CardHeader>
      <CardBody>
        <fieldset disabled={disabled} className="space-y-4 disabled:opacity-75">
        <div>
          <label htmlFor="exam-title" className="mb-1.5 block text-sm font-medium text-[#0F172A]">
            Tên bài kiểm tra <span className="text-[#DC2626]">*</span>
          </label>
          <input
            id="exam-title"
            type="text"
            required
            value={config.title}
            onChange={(e) => onChange('title', e.target.value)}
            placeholder="Ví dụ: Đề thi thử Tốt nghiệp THPT - Môn Toán"
            className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="exam-grade" className="mb-1.5 block text-sm font-medium text-[#0F172A]">
              Khối lớp
            </label>
            <select
              id="exam-grade"
              value={config.grade || ''}
              onChange={(e) => onChange('grade', e.target.value)}
              className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
            >
              <option value="">Không phân loại khối</option>
              {THPT_GRADES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="exam-subject" className="mb-1.5 block text-sm font-medium text-[#0F172A]">
              Môn học
            </label>
            <select
              id="exam-subject"
              value={config.subject || ''}
              onChange={(e) => onChange('subject', e.target.value)}
              className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
            >
              <option value="">Tổ hợp / Tổng hợp</option>
              {DEFAULT_SUBJECTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="exam-desc" className="mb-1.5 block text-sm font-medium text-[#0F172A]">
            Mô tả / Hướng dẫn làm bài
          </label>
          <textarea
            id="exam-desc"
            rows={2}
            value={config.description}
            onChange={(e) => onChange('description', e.target.value)}
            placeholder="Hướng dẫn ngắn cho học sinh trước khi bắt đầu..."
            className="w-full rounded-md border border-[#E2E8F0] bg-white p-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
          />
        </div>

        <div>
          <span className="mb-1 block text-sm font-medium text-[#0F172A]">
            Giao cho lớp học
          </span>
          <p className="mb-1.5 text-xs text-[#475569]">
            Tùy chọn: có thể để trống nếu chỉ lưu riêng trong Đề của tôi hoặc gửi lên Ngân hàng đề.
          </p>
          {classes.length === 0 ? (
            <p className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#475569]">
              Bạn chưa có lớp học nào. Vui lòng tạo lớp trước khi giao đề.
            </p>
          ) : (
            <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-md border border-[#E2E8F0] p-2.5">
              {classes.map((cls) => {
                const checked = config.classIds.includes(cls._id);
                return (
                  <label
                    key={cls._id}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded px-2 py-1.5 text-sm hover:bg-slate-50"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleClass(cls._id)}
                        className="h-4 w-4 rounded accent-[#1E6BF1]"
                      />
                      <span className="truncate font-medium text-[#0F172A]">{cls.name}</span>
                    </span>
                    <span className="shrink-0 font-mono text-xs text-[#475569]">
                      {cls.joinCode}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor="exam-duration"
              className="mb-1.5 block text-sm font-medium text-[#0F172A]"
            >
              Thời gian (phút)
            </label>
            <input
              id="exam-duration"
              type="number"
              min={1}
              max={300}
              value={config.durationMinutes}
              onChange={(e) => onChange('durationMinutes', Number(e.target.value) || 1)}
              className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="exam-attempts"
              className="mb-1.5 block text-sm font-medium text-[#0F172A]"
            >
              Số lượt làm tối đa
            </label>
            <input
              id="exam-attempts"
              type="number"
              min={1}
              max={20}
              value={config.maxAttempts}
              onChange={(e) => onChange('maxAttempts', Number(e.target.value) || 1)}
              className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="exam-tabswitches"
              className="mb-1.5 block text-sm font-medium text-[#0F172A]"
            >
              Giới hạn rời trang
            </label>
            <input
              id="exam-tabswitches"
              type="number"
              min={0}
              max={50}
              value={config.maxTabSwitches}
              onChange={(e) =>
                onChange('maxTabSwitches', Math.max(0, Number(e.target.value) || 0))
              }
              className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
            />
          </div>
        </div>
        <p className="text-xs text-[#475569]">
          Giới hạn rời trang: <span className="font-medium text-[#0F172A]">0 = chỉ cảnh báo</span>{' '}
          và ghi nhận số lần thoát; nếu &ge; 1 hệ thống sẽ tự động nộp bài khi học sinh vượt quá số
          lần cho phép.
        </p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="exam-open" className="mb-1.5 block text-sm font-medium text-[#0F172A]">
              Thời điểm mở đề
            </label>
            <input
              id="exam-open"
              type="datetime-local"
              value={config.openAt}
              onChange={(e) => onChange('openAt', e.target.value)}
              className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="exam-close" className="mb-1.5 block text-sm font-medium text-[#0F172A]">
              Thời điểm đóng đề
            </label>
            <input
              id="exam-close"
              type="datetime-local"
              value={config.closeAt}
              onChange={(e) => onChange('closeAt', e.target.value)}
              className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-2.5 border-t border-[#E2E8F0] pt-3">
          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#0F172A]">
            <input
              type="checkbox"
              checked={config.shuffleQuestions}
              onChange={(e) => onChange('shuffleQuestions', e.target.checked)}
              className="h-4 w-4 rounded accent-[#1E6BF1]"
            />
            <span>Đảo thứ tự câu hỏi cho mỗi học sinh</span>
          </label>

          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#0F172A]">
            <input
              type="checkbox"
              checked={config.shuffleOptions}
              onChange={(e) => onChange('shuffleOptions', e.target.checked)}
              className="h-4 w-4 rounded accent-[#1E6BF1]"
            />
            <span>Đảo thứ tự đáp án A, B, C, D</span>
          </label>

          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#0F172A]">
            <input
              type="checkbox"
              checked={config.allowReview}
              onChange={(e) => onChange('allowReview', e.target.checked)}
              className="h-4 w-4 rounded accent-[#1E6BF1]"
            />
            <span>Cho phép học sinh xem lại đáp án sau khi nộp bài</span>
          </label>

          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#0F172A]">
            <input
              type="checkbox"
              checked={config.requireFullscreen !== false}
              onChange={(e) => onChange('requireFullscreen', e.target.checked)}
              className="h-4 w-4 rounded accent-[#1E6BF1]"
            />
            <span>Yêu cầu làm bài ở chế độ Toàn màn hình</span>
          </label>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-sm text-[#0F172A]">
            <input
              type="checkbox"
              checked={Boolean(config.isPublic)}
              onChange={(e) => onChange('isPublic', e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-[#1E6BF1]"
            />
            <div>
              <span className="font-medium">
                Mở công khai cho mọi học sinh
              </span>
              <p className="mt-0.5 text-xs text-[#475569]">
                Học sinh ngoài lớp và thí sinh tự do có thể làm bài trực tiếp qua trang chủ, Kho đề công khai hoặc link QR bằng cách điền Họ tên, Lớp, Trường học.
              </p>
            </div>
          </label>
        </div>
        </fieldset>
      </CardBody>
    </Card>
  );
}

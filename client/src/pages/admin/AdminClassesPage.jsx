import { useCallback, useEffect, useState } from 'react';
import { GraduationCap, Search, Trash2, Users } from 'lucide-react';
import { adminApi } from '../../api/adminApi';
import { getApiErrorMessage } from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { formatDateTime } from '../../utils/format';
import { DEFAULT_SUBJECTS, THPT_GRADES } from '../../utils/questionBankMeta';
import { Button } from '../../components/common/Button';
import { Card, CardBody } from '../../components/common/Card';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { PageHeader } from '../../components/common/PageHeader';

export function AdminClassesPage() {
  const toast = useToast();

  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [grade, setGrade] = useState('all');
  const [subject, setSubject] = useState('all');

  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [deletingClass, setDeletingClass] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadClasses = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await adminApi.getClasses({
        grade: grade === 'all' ? undefined : grade,
        subject: subject === 'all' ? undefined : subject,
        search: appliedSearch || undefined,
      });
      setClasses(Array.isArray(data?.classes) ? data.classes : []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tải danh sách lớp học toàn hệ thống.'));
    } finally {
      setLoading(false);
    }
  }, [grade, subject, appliedSearch]);

  useEffect(() => {
    loadClasses();
  }, [loadClasses]);

  const handleConfirmDelete = async () => {
    if (!deletingClass) return;
    setDeleting(true);
    try {
      const res = await adminApi.deleteClass(deletingClass._id);
      toast.success(res?.message || `Đã xóa lớp "${deletingClass.name}".`);
      setDeletingClass(null);
      await loadClasses();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể xóa lớp học.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quản lý lớp học"
        subtitle="Theo dõi tất cả lớp học trên toàn hệ thống, giáo viên phụ trách, sĩ số và mã tham gia"
      />

      <Card>
        <CardBody className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <div className="sm:col-span-6 flex gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#64748B]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') setAppliedSearch(search.trim());
                }}
                placeholder="Tìm theo tên lớp, môn học hoặc mã lớp..."
                className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white pl-9 pr-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
              />
            </div>
            <Button variant="secondary" onClick={() => setAppliedSearch(search.trim())}>
              Tìm
            </Button>
          </div>

          <div className="sm:col-span-3">
            <select
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              aria-label="Lọc theo khối lớp"
              className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
            >
              <option value="all">Tất cả khối lớp</option>
              {THPT_GRADES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              aria-label="Lọc theo môn học"
              className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
            >
              <option value="all">Tất cả môn học</option>
              {DEFAULT_SUBJECTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </CardBody>
      </Card>

      <ErrorBanner message={error} onRetry={loadClasses} />

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : classes.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="Không tìm thấy lớp học phù hợp"
          description="Chưa có lớp học nào trong hệ thống hoặc không khớp với bộ lọc hiện tại."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569] whitespace-nowrap">
                  <th className="px-4 py-3">Lớp học</th>
                  <th className="px-4 py-3">Khối &amp; Môn</th>
                  <th className="px-4 py-3">GV chủ nhiệm</th>
                  <th className="px-4 py-3">GV bộ môn</th>
                  <th className="px-4 py-3">Sĩ số</th>
                  <th className="px-4 py-3">Mã lớp</th>
                  <th className="px-4 py-3">Ngày tạo</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {classes.map((cls) => {
                  const homeroomTeacher =
                    cls.teacher?.fullName
                      ? cls.teacher
                      : typeof cls.teacherId === 'object'
                        ? cls.teacherId
                        : null;
                  const coTeachersCount =
                    cls.coTeachersCount ??
                    cls.coTeacherCount ??
                    (Array.isArray(cls.coTeacherIds) ? cls.coTeacherIds.length : 0);
                  const studentsCount =
                    cls.studentsCount ??
                    (Array.isArray(cls.students) ? cls.students.length : 0);

                  return (
                    <tr key={cls._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5 max-w-[240px]">
                        <p className="font-medium text-[#0F172A] truncate">{cls.name}</p>
                        {cls.description && (
                          <p className="mt-0.5 line-clamp-1 text-xs text-[#64748B]">
                            {cls.description}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-xs text-[#475569] whitespace-nowrap">
                        {[cls.grade, cls.subject].filter(Boolean).join(' • ') || '—'}
                      </td>

                      <td className="px-4 py-3.5 text-xs text-[#475569]">
                        <p className="font-medium text-[#0F172A]">
                          {homeroomTeacher?.fullName || 'Giáo viên'}
                        </p>
                        {homeroomTeacher?.email && (
                          <p className="text-[#64748B]">{homeroomTeacher.email}</p>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-xs text-[#475569] tabular-nums whitespace-nowrap">
                        {coTeachersCount} GV
                      </td>

                      <td className="px-4 py-3.5 text-xs text-[#0F172A] tabular-nums whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 font-medium">
                          <Users className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                          {studentsCount} HS
                        </span>
                        {typeof cls.examsCount === 'number' && (
                          <span className="ml-2 text-[#64748B]">• {cls.examsCount} đề</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <code className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 font-mono text-xs font-semibold text-[#0F172A]">
                          {cls.joinCode}
                        </code>
                      </td>

                      <td className="px-4 py-3.5 text-xs text-[#475569] whitespace-nowrap">
                        {formatDateTime(cls.createdAt)}
                      </td>

                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <Button
                          size="sm"
                          variant="danger-outline"
                          onClick={() => setDeletingClass(cls)}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Xóa lớp</span>
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <ConfirmModal
        isOpen={Boolean(deletingClass)}
        onClose={() => setDeletingClass(null)}
        onConfirm={handleConfirmDelete}
        title="Xác nhận xóa lớp học"
        message={`Bạn có chắc muốn xóa lớp "${deletingClass?.name}" (${deletingClass?.joinCode || ''})? Lớp sẽ bị gỡ khỏi toàn bộ đề kiểm tra và tài liệu đang giao và không thể khôi phục.`}
        confirmLabel="Xóa lớp học"
        confirmVariant="danger"
        loading={deleting}
      />
    </div>
  );
}

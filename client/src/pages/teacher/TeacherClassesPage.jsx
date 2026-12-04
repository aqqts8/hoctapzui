import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, GraduationCap, Pencil, Plus, QrCode, Trash2, Users } from 'lucide-react';
import { classApi } from '../../api/classApi';
import { getApiErrorMessage } from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/common/Button';
import { Card, CardBody, CardFooter } from '../../components/common/Card';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { PageHeader } from '../../components/common/PageHeader';
import { ShareLinkQrModal } from '../../components/common/ShareLinkQrModal';
import { ClassFormModal } from '../../components/teacher/ClassFormModal';

export function TeacherClassesPage() {
  const toast = useToast();
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingClass, setEditingClass] = useState(null);
  const [saving, setSaving] = useState(false);

  const [deletingClass, setDeletingClass] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [shareClass, setShareClass] = useState(null);

  const fetchClasses = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await classApi.getAll();
      setClasses(data?.classes || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tải danh sách lớp học.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchClasses();
  }, [fetchClasses]);

  const handleCopyCode = async (joinCode) => {
    try {
      await navigator.clipboard.writeText(joinCode);
      toast.success(`Đã sao chép mã tham gia lớp: ${joinCode}`);
    } catch {
      toast.info(`Mã tham gia lớp: ${joinCode}`);
    }
  };

  const handleSaveClass = async (payload) => {
    setSaving(true);
    try {
      if (editingClass) {
        await classApi.update(editingClass._id, payload);
        toast.success('Đã cập nhật thông tin lớp học.');
      } else {
        await classApi.create(payload);
        toast.success('Đã tạo lớp học mới.');
      }
      setFormOpen(false);
      setEditingClass(null);
      await fetchClasses();
    } catch (err) {
      throw new Error(getApiErrorMessage(err, 'Không thể lưu lớp học.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClass = async () => {
    if (!deletingClass) return;
    setDeleting(true);
    try {
      await classApi.remove(deletingClass._id);
      toast.success(`Đã xóa lớp "${deletingClass.name}".`);
      setDeletingClass(null);
      await fetchClasses();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể xóa lớp học.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Quản lý lớp học"
        subtitle="Tạo lớp học, chia sẻ mã tham gia lớp và theo dõi sĩ số học sinh"
        actions={
          <Button
            onClick={() => {
              setEditingClass(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Tạo lớp học</span>
          </Button>
        }
      />

      <ErrorBanner message={error} onRetry={fetchClasses} />

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : classes.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="Chưa có lớp học nào"
          description="Tạo lớp học đầu tiên để nhận mã tham gia lớp và giao bài kiểm tra cho học sinh."
          action={
            <Button
              onClick={() => {
                setEditingClass(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Tạo lớp học</span>
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {classes.map((cls) => {
            const studentsCount = cls.studentsCount ?? cls.students?.length ?? 0;
            const examsCount = cls.examsCount ?? 0;
            return (
              <Card key={cls._id} className="flex flex-col justify-between">
                <CardBody className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        to={`/teacher/classes/${cls._id}`}
                        className="block truncate text-base font-semibold text-[#0F172A] hover:text-[#1E6BF1]"
                      >
                        {cls.name}
                      </Link>
                      {(cls.grade || cls.subject) && (
                        <p className="mt-0.5 text-xs font-medium text-[#475569]">
                          {[cls.grade, cls.subject].filter(Boolean).join(' • ')}
                        </p>
                      )}
                    </div>
                    {cls.isOwner !== false ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingClass(cls);
                            setFormOpen(true);
                          }}
                          aria-label={`Chỉnh sửa lớp ${cls.name}`}
                          className="rounded p-1.5 text-[#475569] hover:bg-slate-100 hover:text-[#0F172A]"
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingClass(cls)}
                          aria-label={`Xóa lớp ${cls.name}`}
                          className="rounded p-1.5 text-[#475569] hover:bg-red-50 hover:text-[#DC2626]"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <span className="shrink-0 rounded-full border border-[#C7DBFF] bg-[#EEF4FF] px-2 py-0.5 text-[11px] font-medium text-[#1E6BF1]">
                        GV bộ môn
                      </span>
                    )}
                  </div>

                  {cls.description && (
                    <p className="line-clamp-2 text-xs text-[#475569]">{cls.description}</p>
                  )}

                  <div className="flex items-center justify-between rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                    <div>
                      <span className="block text-[11px] text-[#475569]">Mã tham gia lớp</span>
                      <span className="font-mono text-sm font-semibold tracking-wider text-[#0F172A]">
                        {cls.joinCode}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleCopyCode(cls.joinCode)}
                        aria-label={`Sao chép mã tham gia lớp ${cls.name}`}
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Sao chép</span>
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setShareClass(cls)}
                        title="Tạo link mời & mã QR vào lớp"
                        aria-label={`Link và QR vào lớp ${cls.name}`}
                      >
                        <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-xs text-[#475569]">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      <strong className="font-semibold text-[#0F172A] tabular-nums">
                        {studentsCount}
                      </strong>{' '}
                      học sinh
                    </span>
                    <span>•</span>
                    <span>
                      <strong className="font-semibold text-[#0F172A] tabular-nums">
                        {examsCount}
                      </strong>{' '}
                      bài kiểm tra
                    </span>
                  </div>
                </CardBody>

                <CardFooter className="flex items-center justify-between gap-2">
                  <Link
                    to={`/teacher/classes/${cls._id}`}
                    className="text-xs font-medium text-[#1E6BF1] hover:underline"
                  >
                    Xem danh sách lớp &rarr;
                  </Link>
                  <Link
                    to={`/teacher/exams/new?classId=${cls._id}`}
                    className="text-xs font-medium text-[#475569] hover:text-[#0F172A]"
                  >
                    + Giao đề mới
                  </Link>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      <ClassFormModal
        isOpen={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingClass(null);
        }}
        onSubmit={handleSaveClass}
        initialClass={editingClass}
        loading={saving}
      />

      <ConfirmModal
        isOpen={Boolean(deletingClass)}
        onClose={() => setDeletingClass(null)}
        onConfirm={handleDeleteClass}
        title="Xác nhận xóa lớp học"
        message={`Bạn có chắc muốn xóa lớp "${deletingClass?.name}"? Hành động này không thể hoàn tác.`}
        confirmLabel="Xóa lớp"
        confirmVariant="danger"
        loading={deleting}
      />

      <ShareLinkQrModal
        isOpen={Boolean(shareClass)}
        onClose={() => setShareClass(null)}
        title={`Chia sẻ lớp: ${shareClass?.name || ''}`}
        subtitle="Gửi mã QR hoặc đường dẫn này để học sinh đăng nhập và tự động tham gia lớp."
        shareUrl={
          shareClass?.joinCode
            ? `${window.location.origin}/student/classes?join=${shareClass.joinCode}`
            : ''
        }
        codeLabel="Mã tham gia lớp"
        codeValue={shareClass?.joinCode}
        fileName={`qr-lop-${shareClass?.joinCode || 'hoc'}.png`}
        note="Học sinh cần đăng nhập tài khoản Học sinh; sau khi đăng nhập sẽ tự động vào lớp bằng liên kết này."
      />
    </div>
  );
}

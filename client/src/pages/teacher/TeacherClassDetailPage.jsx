import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  BarChart3,
  Copy,
  Download,
  Pencil,
  Plus,
  QrCode,
  UserMinus,
  Users,
} from 'lucide-react';
import { classApi } from '../../api/classApi';
import { examApi } from '../../api/examApi';
import { getApiErrorMessage } from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { downloadBlobResponse, formatDateTime } from '../../utils/format';
import { Button } from '../../components/common/Button';
import { Card, CardBody, CardHeader } from '../../components/common/Card';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { PageHeader } from '../../components/common/PageHeader';
import { ShareLinkQrModal } from '../../components/common/ShareLinkQrModal';
import { ClassFormModal } from '../../components/teacher/ClassFormModal';

export function TeacherClassDetailPage() {
  const { id } = useParams();
  const toast = useToast();

  const [cls, setCls] = useState(null);
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [removingStudent, setRemovingStudent] = useState(null);
  const [removing, setRemoving] = useState(false);

  const [coTeacherEmail, setCoTeacherEmail] = useState('');
  const [addingCoTeacher, setAddingCoTeacher] = useState(false);
  const [sharePayload, setSharePayload] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [clsData, examData] = await Promise.all([
        classApi.getById(id),
        examApi.getAll({ classId: id }),
      ]);
      setCls(clsData?.class || null);
      setExams(examData?.exams || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tải thông tin lớp học.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCopyCode = async () => {
    if (!cls?.joinCode) return;
    try {
      await navigator.clipboard.writeText(cls.joinCode);
      toast.success(`Đã sao chép mã tham gia lớp: ${cls.joinCode}`);
    } catch {
      toast.info(`Mã tham gia lớp: ${cls.joinCode}`);
    }
  };

  const handleUpdateClass = async (payload) => {
    setSaving(true);
    try {
      await classApi.update(id, payload);
      toast.success('Cập nhật thông tin lớp học thành công.');
      setEditOpen(false);
      await loadData();
    } catch (err) {
      throw new Error(getApiErrorMessage(err, 'Không thể cập nhật lớp học.'));
    } finally {
      setSaving(false);
    }
  };

  const handleExportGradebook = async () => {
    setExporting(true);
    try {
      const response = await classApi.exportGradebook(id);
      downloadBlobResponse(response, `bang-diem-${cls?.joinCode || id}.csv`);
      toast.success('Đã xuất bảng điểm tổng hợp (.csv).');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể xuất bảng điểm.'));
    } finally {
      setExporting(false);
    }
  };

  const handleRemoveStudent = async () => {
    if (!removingStudent) return;
    setRemoving(true);
    try {
      await classApi.removeStudent(id, removingStudent._id);
      toast.success(`Đã xóa học sinh ${removingStudent.fullName} khỏi lớp.`);
      setRemovingStudent(null);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể xóa học sinh khỏi lớp.'));
    } finally {
      setRemoving(false);
    }
  };

  const handleAddCoTeacher = async (e) => {
    e.preventDefault();
    if (!coTeacherEmail.trim()) return;
    setAddingCoTeacher(true);
    try {
      const res = await classApi.addCoTeacher(id, coTeacherEmail.trim());
      toast.success(res?.message || 'Đã thêm giáo viên bộ môn.');
      setCoTeacherEmail('');
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể thêm giáo viên bộ môn.'));
    } finally {
      setAddingCoTeacher(false);
    }
  };

  const handleRemoveCoTeacher = async (teacherId) => {
    try {
      await classApi.removeCoTeacher(id, teacherId);
      toast.success('Đã gỡ giáo viên bộ môn khỏi lớp.');
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể gỡ giáo viên bộ môn.'));
    }
  };

  if (loading) {
    return <LoadingSkeleton rows={4} />;
  }

  if (error && !cls) {
    return <ErrorBanner message={error} onRetry={loadData} />;
  }

  const students = cls?.students || [];
  const coTeachers = cls?.coTeachers || [];
  const isOwner = Boolean(cls?.isOwner);

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={
          <span>
            <Link to="/teacher/classes" className="text-[#1E6BF1] hover:underline">
              Lớp học
            </Link>{' '}
            / {cls?.name}
          </span>
        }
        title={cls?.name || 'Chi tiết lớp học'}
        subtitle={
          [cls?.grade, cls?.subject, cls?.description].filter(Boolean).join(' • ') ||
          'Quản lý danh sách học sinh và đề kiểm tra của lớp'
        }
        actions={
          <>
            <Button variant="secondary" onClick={handleCopyCode}>
              <Copy className="h-4 w-4" aria-hidden="true" />
              <span className="font-mono">{cls?.joinCode}</span>
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                setSharePayload({
                  title: `Chia sẻ lớp: ${cls?.name || ''}`,
                  subtitle: 'Gửi mã QR hoặc liên kết mời để học sinh tự động tham gia lớp.',
                  shareUrl: `${window.location.origin}/student/classes?join=${cls?.joinCode}`,
                  codeLabel: 'Mã tham gia lớp',
                  codeValue: cls?.joinCode,
                  fileName: `qr-lop-${cls?.joinCode || id}.png`,
                  note: 'Học sinh quét QR hoặc mở link -> đăng nhập tài khoản Học sinh -> hệ thống tự động đưa vào lớp.',
                })
              }
            >
              <QrCode className="h-4 w-4" aria-hidden="true" />
              <span>Link & QR lớp</span>
            </Button>
            {isOwner && (
              <Button variant="secondary" onClick={() => setEditOpen(true)}>
                <Pencil className="h-4 w-4" aria-hidden="true" />
                <span>Sửa thông tin</span>
              </Button>
            )}
            <Button variant="secondary" onClick={handleExportGradebook} loading={exporting}>
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Xuất bảng điểm tổng hợp (.csv)</span>
            </Button>
            <Link to={`/teacher/exams/new?classId=${id}`}>
              <Button>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Tạo đề cho lớp</span>
              </Button>
            </Link>
          </>
        }
      />

      <ErrorBanner message={error} onRetry={loadData} />

      {/* Co-teachers / Teaching Staff */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              Giáo viên giảng dạy lớp ({1 + coTeachers.length})
            </h2>
            <p className="text-xs text-[#475569]">
              Chủ nhiệm / Quản lý lớp: <strong>{cls?.teacher?.fullName}</strong> (
              {cls?.teacher?.email})
            </p>
          </div>
          {isOwner && (
            <form onSubmit={handleAddCoTeacher} className="flex items-center gap-2">
              <input
                type="email"
                value={coTeacherEmail}
                onChange={(e) => setCoTeacherEmail(e.target.value)}
                placeholder="Email giáo viên bộ môn..."
                className="h-8 w-56 rounded-md border border-[#E2E8F0] bg-white px-2.5 text-xs focus:border-[#1E6BF1] focus:outline-none"
              />
              <Button size="sm" type="submit" loading={addingCoTeacher}>
                Thêm GV bộ môn
              </Button>
            </form>
          )}
        </CardHeader>
        {coTeachers.length > 0 && (
          <CardBody className="flex flex-wrap gap-2">
            {coTeachers.map((ct) => (
              <span
                key={ct._id}
                className="inline-flex items-center gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs text-[#0F172A]"
              >
                <span>
                  {ct.fullName} ({ct.email})
                </span>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => handleRemoveCoTeacher(ct._id)}
                    className="text-[#DC2626] hover:underline"
                  >
                    Gỡ
                  </button>
                )}
              </span>
            ))}
          </CardBody>
        )}
      </Card>

      {/* Assigned Exams */}
      <Card>
        <CardHeader className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#0F172A]">
            Bài kiểm tra được giao ({exams.length})
          </h2>
        </CardHeader>
        <CardBody>
          {exams.length === 0 ? (
            <p className="text-sm text-[#475569]">
              Chưa có bài kiểm tra nào được giao cho lớp này.
            </p>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {exams.map((exam) => (
                <div
                  key={exam._id}
                  className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[#0F172A] truncate">{exam.title}</p>
                    <p className="mt-0.5 text-xs text-[#475569]">
                      {exam.questionsCount ?? exam.questions?.length ?? 0} câu hỏi •{' '}
                      {exam.durationMinutes} phút
                      {exam.closeAt ? ` • Hạn nộp: ${formatDateTime(exam.closeAt)}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        setSharePayload({
                          title: `Link & QR làm bài: ${exam.title}`,
                          subtitle: `Lớp ${cls?.name || ''} • ${exam.durationMinutes} phút`,
                          shareUrl: `${window.location.origin}/student/exams/${exam._id}/take`,
                          fileName: `qr-de-${exam._id}.png`,
                          note: 'Học sinh cần đăng nhập tài khoản Học sinh đã tham gia lớp này để bắt đầu làm bài.',
                        })
                      }
                    >
                      <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>QR / Link</span>
                    </Button>
                    <Link to={`/teacher/exams/${exam._id}/results`}>
                      <Button variant="secondary" size="sm">
                        <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Bảng điểm</span>
                      </Button>
                    </Link>
                    <Link to={`/teacher/exams/${exam._id}/edit`}>
                      <Button variant="secondary" size="sm">
                        Chỉnh sửa
                      </Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      {/* Student Roster */}
      <Card>
        <CardHeader>
          <h2 className="text-base font-semibold text-[#0F172A]">
            Danh sách học sinh ({students.length})
          </h2>
        </CardHeader>
        {students.length === 0 ? (
          <CardBody>
            <EmptyState
              icon={Users}
              title="Lớp chưa có học sinh nào"
              description={`Chia sẻ mã tham gia lớp "${cls?.joinCode}" để học sinh tự tham gia vào lớp.`}
            />
          </CardBody>
        ) : (
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569] whitespace-nowrap">
                  <th className="px-4 py-3 w-12">STT</th>
                  <th className="px-4 py-3">Họ và tên</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Số điện thoại</th>
                  <th className="px-4 py-3">Trường</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {students.map((st, idx) => (
                  <tr key={st._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-[#475569] tabular-nums">{idx + 1}</td>
                    <td className="px-4 py-3 font-medium text-[#0F172A]">{st.fullName}</td>
                    <td className="px-4 py-3 text-[#475569]">{st.email}</td>
                    <td className="px-4 py-3 text-[#475569]">{st.phone || '—'}</td>
                    <td className="px-4 py-3 text-[#475569]">{st.school || '—'}</td>
                    <td className="px-4 py-3 text-right">
                      {isOwner && (
                        <Button
                          variant="danger-outline"
                          size="sm"
                          onClick={() => setRemovingStudent(st)}
                        >
                          <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Xóa khỏi lớp</span>
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ClassFormModal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        onSubmit={handleUpdateClass}
        initialClass={cls}
        loading={saving}
      />

      <ConfirmModal
        isOpen={Boolean(removingStudent)}
        onClose={() => setRemovingStudent(null)}
        onConfirm={handleRemoveStudent}
        title="Xác nhận xóa học sinh khỏi lớp"
        message={`Bạn có chắc muốn xóa học sinh "${removingStudent?.fullName}" khỏi lớp "${cls?.name}"? Lịch sử bài làm và điểm số trước đây của học sinh vẫn được giữ nguyên.`}
        confirmLabel="Xóa khỏi lớp"
        confirmVariant="danger"
        loading={removing}
      />

      <ShareLinkQrModal
        isOpen={Boolean(sharePayload)}
        onClose={() => setSharePayload(null)}
        title={sharePayload?.title || ''}
        subtitle={sharePayload?.subtitle}
        shareUrl={sharePayload?.shareUrl}
        codeLabel={sharePayload?.codeLabel}
        codeValue={sharePayload?.codeValue}
        fileName={sharePayload?.fileName}
        note={sharePayload?.note}
      />
    </div>
  );
}

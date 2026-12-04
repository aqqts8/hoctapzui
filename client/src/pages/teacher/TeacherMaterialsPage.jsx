import { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Eye,
  FileText,
  Link2,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { classApi } from '../../api/classApi';
import { materialApi } from '../../api/materialApi';
import { getApiErrorMessage } from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { formatDateTime } from '../../utils/format';
import {
  DEFAULT_SUBJECTS,
  MATERIAL_TYPES,
  THPT_GRADES,
  triggerBlobDownload,
} from '../../utils/questionBankMeta';
import { Button } from '../../components/common/Button';
import { Card, CardBody } from '../../components/common/Card';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { RichStudyContent } from '../../components/common/MathText';
import { Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';

const EMPTY_MATERIAL_FORM = {
  title: '',
  grade: 'Lớp 12',
  subject: 'Toán học',
  materialType: 'Tóm tắt lý thuyết',
  description: '',
  content: '',
  resourceUrl: '',
  classIds: [],
  removeAttachment: false,
};

export function TeacherMaterialsPage() {
  const toast = useToast();

  const [materials, setMaterials] = useState([]);
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [gradeFilter, setGradeFilter] = useState('all');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState(null);
  const [form, setForm] = useState(EMPTY_MATERIAL_FORM);
  const [attachmentFile, setAttachmentFile] = useState(null);
  const [previewContent, setPreviewContent] = useState(false);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [progressMaterial, setProgressMaterial] = useState(null);
  const [progressLoading, setProgressLoading] = useState(false);

  const [deletingMaterial, setDeletingMaterial] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [clsRes, matRes] = await Promise.all([
        classApi.getAll(),
        materialApi.getAll({
          grade: gradeFilter === 'all' ? undefined : gradeFilter,
          subject: subjectFilter === 'all' ? undefined : subjectFilter,
          materialType: typeFilter === 'all' ? undefined : typeFilter,
          search: appliedSearch || undefined,
        }),
      ]);
      setClasses(clsRes?.classes || []);
      setMaterials(matRes?.materials || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tải danh sách tài liệu học tập.'));
    } finally {
      setLoading(false);
    }
  }, [gradeFilter, subjectFilter, typeFilter, appliedSearch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setEditingMaterial(null);
    setForm({
      ...EMPTY_MATERIAL_FORM,
      classIds: classes.length === 1 ? [classes[0]._id] : [],
    });
    setAttachmentFile(null);
    setPreviewContent(false);
    setFormError('');
    setFormOpen(true);
  };

  const openEditModal = (m) => {
    setEditingMaterial(m);
    setForm({
      title: m.title || '',
      grade: m.grade || 'Lớp 12',
      subject: m.subject || 'Toán học',
      materialType: m.materialType || 'Tóm tắt lý thuyết',
      description: m.description || '',
      content: m.content || '',
      resourceUrl: m.resourceUrl || '',
      classIds: (m.classIds || []).map((id) => String(id?._id || id)),
      removeAttachment: false,
    });
    setAttachmentFile(null);
    setPreviewContent(false);
    setFormError('');
    setFormOpen(true);
  };

  const toggleClassId = (classId) => {
    setForm((prev) => {
      const exists = prev.classIds.includes(classId);
      return {
        ...prev,
        classIds: exists
          ? prev.classIds.filter((id) => id !== classId)
          : [...prev.classIds, classId],
      };
    });
  };

  const handleSaveMaterial = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!form.title.trim()) {
      setFormError('Vui lòng nhập tiêu đề tài liệu.');
      return;
    }
    if (form.classIds.length === 0) {
      setFormError('Vui lòng chọn ít nhất 1 lớp học áp dụng.');
      return;
    }
    const hasExistingAttachment =
      Boolean(editingMaterial?.attachment?.fileName) && !form.removeAttachment;
    if (!form.content.trim() && !form.resourceUrl.trim() && !attachmentFile && !hasExistingAttachment) {
      setFormError('Vui lòng nhập nội dung, đường dẫn tài liệu hoặc tải lên tệp đính kèm.');
      return;
    }

    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('title', form.title.trim());
      fd.append('grade', form.grade);
      fd.append('subject', form.subject);
      fd.append('materialType', form.materialType);
      fd.append('description', form.description.trim());
      fd.append('content', form.content.trim());
      fd.append('resourceUrl', form.resourceUrl.trim());
      fd.append('classIds', JSON.stringify(form.classIds));
      if (form.removeAttachment) {
        fd.append('removeAttachment', 'true');
      }
      if (attachmentFile) {
        fd.append('attachment', attachmentFile);
      }

      if (editingMaterial?._id) {
        await materialApi.update(editingMaterial._id, fd);
        toast.success('Đã cập nhật tài liệu học tập.');
      } else {
        await materialApi.create(fd);
        toast.success('Đã đăng tài liệu học tập mới.');
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'Không thể lưu tài liệu học tập.'));
    } finally {
      setSaving(false);
    }
  };

  const handleViewProgress = async (material) => {
    setProgressMaterial({ ...material, studentsProgress: [] });
    setProgressLoading(true);
    try {
      const res = await materialApi.getById(material._id);
      setProgressMaterial(res?.material || material);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể tải thống kê học sinh đọc tài liệu.'));
    } finally {
      setProgressLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingMaterial) return;
    setDeleting(true);
    try {
      await materialApi.remove(deletingMaterial._id);
      toast.success(`Đã xóa tài liệu "${deletingMaterial.title}".`);
      setDeletingMaterial(null);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể xóa tài liệu.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tài liệu học tập THPT"
        subtitle="Đăng chuyên đề lý thuyết, đề cương ôn tập, video bài giảng theo khối lớp và theo dõi tiến độ đọc của học sinh"
        actions={
          <Button onClick={openCreateModal}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Đăng tài liệu mới</span>
          </Button>
        }
      />

      {/* Filter Card */}
      <Card>
        <CardBody>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <div className="sm:col-span-4 flex gap-2">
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
                  placeholder="Tìm kiếm tiêu đề, nội dung..."
                  className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white pl-9 pr-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
                />
              </div>
              <Button variant="secondary" onClick={() => setAppliedSearch(search.trim())}>
                Tìm
              </Button>
            </div>

            <div className="sm:col-span-3">
              <select
                value={gradeFilter}
                onChange={(e) => setGradeFilter(e.target.value)}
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
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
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

            <div className="sm:col-span-2">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                aria-label="Lọc theo loại tài liệu"
                className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
              >
                <option value="all">Mọi loại</option>
                {MATERIAL_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardBody>
      </Card>

      <ErrorBanner message={error} onRetry={loadData} />

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : materials.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Chưa có tài liệu học tập nào"
          description="Hãy đăng chuyên đề ôn tập, tóm tắt công thức Toán/Lý/Hóa hoặc video bài giảng cho học sinh THPT."
          action={
            <Button onClick={openCreateModal}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Đăng tài liệu mới</span>
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {materials.map((m) => (
            <Card key={m._id} className="flex flex-col">
              <CardBody className="flex flex-1 flex-col justify-between space-y-3">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="rounded border border-[#C7DBFF] bg-[#EEF4FF] px-2 py-0.5 font-medium text-[#1E6BF1]">
                      {m.grade}
                    </span>
                    <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 font-medium text-[#0F172A]">
                      {m.subject}
                    </span>
                    <span className="rounded border border-[#E2E8F0] bg-white px-2 py-0.5 text-[#475569]">
                      {m.materialType}
                    </span>
                  </div>

                  <h2 className="text-base font-semibold text-[#0F172A]">{m.title}</h2>
                  {m.description && (
                    <p className="text-xs leading-relaxed text-[#475569] line-clamp-2">
                      {m.description}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                    {m.attachment?.fileName && (
                      <span className="inline-flex items-center gap-1 rounded bg-[#F8FAFC] px-2 py-0.5 border border-[#E2E8F0]">
                        <Paperclip className="h-3 w-3" aria-hidden="true" />
                        {m.attachment.fileName}
                      </span>
                    )}
                    {m.resourceUrl && (
                      <span className="inline-flex items-center gap-1 rounded bg-[#F8FAFC] px-2 py-0.5 border border-[#E2E8F0]">
                        <Link2 className="h-3 w-3" aria-hidden="true" />
                        Có liên kết ngoài
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1 pt-1">
                    {(m.classes || []).map((c) => (
                      <span
                        key={c._id}
                        className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] text-[#475569]"
                      >
                        Lớp {c.name}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3">
                  <div className="flex items-center gap-3 text-xs text-[#475569]">
                    <span className="inline-flex items-center gap-1">
                      <Eye className="h-3.5 w-3.5 text-[#1E6BF1]" aria-hidden="true" />
                      Đã xem: <strong>{m.readCount || 0}/{m.totalStudents || 0}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" aria-hidden="true" />
                      Hoàn thành: <strong>{m.completedCount || 0}/{m.totalStudents || 0}</strong>
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleViewProgress(m)}
                      title="Thống kê học sinh"
                    >
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Tiến độ</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => openEditModal(m)}
                      title="Chỉnh sửa"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      size="sm"
                      variant="danger-outline"
                      onClick={() => setDeletingMaterial(m)}
                      title="Xóa"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Material Modal */}
      <Modal
        isOpen={formOpen}
        onClose={saving ? undefined : () => setFormOpen(false)}
        size="xl"
        title={editingMaterial ? 'Chỉnh sửa tài liệu học tập' : 'Đăng tài liệu học tập mới'}
      >
        <form onSubmit={handleSaveMaterial} className="space-y-4">
          <ErrorBanner message={formError} />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-6">
              <label className="mb-1 block text-xs font-medium text-[#475569]">
                Tiêu đề tài liệu *
              </label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="VD: Chuyên đề Khảo sát hàm số 12..."
                className="h-9 w-full rounded-md border border-[#E2E8F0] px-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-[#475569]">Khối lớp *</label>
              <select
                value={form.grade}
                onChange={(e) => setForm((p) => ({ ...p, grade: e.target.value }))}
                className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-2 text-xs focus:border-[#1E6BF1] focus:outline-none"
              >
                {THPT_GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-[#475569]">Môn học *</label>
              <select
                value={form.subject}
                onChange={(e) => setForm((p) => ({ ...p, subject: e.target.value }))}
                className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-2 text-xs focus:border-[#1E6BF1] focus:outline-none"
              >
                {DEFAULT_SUBJECTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-[#475569]">Loại tài liệu</label>
              <select
                value={form.materialType}
                onChange={(e) => setForm((p) => ({ ...p, materialType: e.target.value }))}
                className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-2 text-xs focus:border-[#1E6BF1] focus:outline-none"
              >
                {MATERIAL_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#475569]">
              Mô tả ngắn gọn
            </label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Tóm tắt nội dung chính hoặc mục tiêu cần đạt..."
              className="h-9 w-full rounded-md border border-[#E2E8F0] px-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
            />
          </div>

          <div>
            <span className="mb-1 block text-xs font-medium text-[#475569]">
              Giao cho lớp học *
            </span>
            {classes.length === 0 ? (
              <p className="text-xs text-[#64748B]">Bạn chưa quản lý lớp học nào.</p>
            ) : (
              <div className="flex flex-wrap gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                {classes.map((cls) => {
                  const checked = form.classIds.includes(cls._id);
                  return (
                    <label
                      key={cls._id}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                        checked
                          ? 'border-[#1E6BF1] bg-[#EEF4FF] text-[#1E6BF1]'
                          : 'border-[#E2E8F0] bg-white text-[#475569]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleClassId(cls._id)}
                        className="accent-[#1E6BF1]"
                      />
                      <span>{cls.name}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-medium text-[#475569]">
                Nội dung kiến thức / Bài giảng (hỗ trợ công thức LaTeX $...$, $$...$$)
              </label>
              <button
                type="button"
                onClick={() => setPreviewContent((p) => !p)}
                className="text-xs font-medium text-[#1E6BF1] hover:underline"
              >
                {previewContent ? 'Quay lại soạn thảo' : 'Xem trước công thức KaTeX'}
              </button>
            </div>
            {previewContent ? (
              <div className="min-h-[160px] rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                {form.content.trim() ? (
                  <RichStudyContent content={form.content} />
                ) : (
                  <p className="text-xs text-[#64748B]">Chưa có nội dung để xem trước.</p>
                )}
              </div>
            ) : (
              <textarea
                rows={7}
                value={form.content}
                onChange={(e) => setForm((p) => ({ ...p, content: e.target.value }))}
                placeholder="1. Lý thuyết trọng tâm&#10;- Công thức: $f'(x) = 3x^2$..."
                className="w-full rounded-md border border-[#E2E8F0] p-3 font-mono text-xs leading-relaxed focus:border-[#1E6BF1] focus:outline-none"
              />
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#475569]">
                Link PDF / Slide / Video YouTube (tùy chọn)
              </label>
              <input
                type="url"
                value={form.resourceUrl}
                onChange={(e) => setForm((p) => ({ ...p, resourceUrl: e.target.value }))}
                placeholder="https://www.youtube.com/watch?v=..."
                className="h-9 w-full rounded-md border border-[#E2E8F0] px-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#475569]">
                Tải tệp đính kèm (.pdf, .docx, .pptx — tối đa 10MB)
              </label>
              <input
                type="file"
                accept=".pdf,.docx,.doc,.pptx,.ppt,.xlsx,.csv,.txt,.png,.jpg,.jpeg"
                onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
                className="block w-full text-xs text-[#475569] file:mr-2 file:rounded-md file:border file:border-[#E2E8F0] file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[#0F172A] hover:file:bg-slate-50"
              />
              {editingMaterial?.attachment?.fileName && !attachmentFile && !form.removeAttachment && (
                <div className="mt-1 flex items-center justify-between text-xs text-[#475569]">
                  <span>Đang đính kèm: {editingMaterial.attachment.fileName}</span>
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, removeAttachment: true }))}
                    className="text-[#DC2626] hover:underline"
                  >
                    Gỡ tệp
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
            <Button variant="secondary" onClick={() => setFormOpen(false)} disabled={saving}>
              Hủy
            </Button>
            <Button type="submit" loading={saving}>
              {editingMaterial ? 'Lưu thay đổi' : 'Đăng tài liệu'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Progress Stats Modal */}
      <Modal
        isOpen={Boolean(progressMaterial)}
        onClose={() => setProgressMaterial(null)}
        size="lg"
        title={`Thống kê học tập: ${progressMaterial?.title || ''}`}
      >
        {progressLoading ? (
          <LoadingSkeleton rows={4} />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-4 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
              <span>
                Tổng học sinh: <strong>{progressMaterial?.totalStudents || 0}</strong>
              </span>
              <span>
                Đã mở xem: <strong className="text-[#1E6BF1]">{progressMaterial?.readCount || 0}</strong>
              </span>
              <span>
                Đã hoàn thành:{' '}
                <strong className="text-[#16A34A]">{progressMaterial?.completedCount || 0}</strong>
              </span>
              {progressMaterial?.attachment?.fileName && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const res = await materialApi.downloadAttachment(progressMaterial._id);
                      triggerBlobDownload(res.data, progressMaterial.attachment.fileName);
                    } catch {
                      toast.error('Không thể tải tệp đính kèm.');
                    }
                  }}
                  className="ml-auto inline-flex items-center gap-1 font-medium text-[#1E6BF1] hover:underline"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{progressMaterial.attachment.fileName}</span>
                </button>
              )}
            </div>

            {!progressMaterial?.studentsProgress?.length ? (
              <p className="text-sm text-[#64748B]">Chưa có học sinh nào trong các lớp được giao.</p>
            ) : (
              <div className="max-h-96 overflow-y-auto rounded-md border border-[#E2E8F0]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
                      <th className="px-3 py-2.5">Học sinh</th>
                      <th className="px-3 py-2.5">Lớp</th>
                      <th className="px-3 py-2.5">Đã xem</th>
                      <th className="px-3 py-2.5">Hoàn thành</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {progressMaterial.studentsProgress.map((st) => (
                      <tr key={st._id}>
                        <td className="px-3 py-2.5">
                          <p className="font-medium text-[#0F172A]">{st.fullName}</p>
                          <p className="text-[11px] text-[#64748B]">{st.email}</p>
                        </td>
                        <td className="px-3 py-2.5 text-[#475569]">{st.className}</td>
                        <td className="px-3 py-2.5">
                          {st.isRead ? (
                            <span className="text-[#1E6BF1]">
                              Đã xem ({formatDateTime(st.readAt)})
                            </span>
                          ) : (
                            <span className="text-[#94A3B8]">Chưa xem</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {st.isCompleted ? (
                            <span className="inline-flex items-center gap-1 font-medium text-[#16A34A]">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Đã xong
                            </span>
                          ) : (
                            <span className="text-[#94A3B8]">Chưa xong</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmModal
        isOpen={Boolean(deletingMaterial)}
        onClose={() => setDeletingMaterial(null)}
        onConfirm={handleDelete}
        title="Xóa tài liệu học tập"
        message={`Bạn có chắc muốn xóa tài liệu "${deletingMaterial?.title}"?`}
        confirmLabel="Xóa tài liệu"
        confirmVariant="danger"
        loading={deleting}
      />
    </div>
  );
}


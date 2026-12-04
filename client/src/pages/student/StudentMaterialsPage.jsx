import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  Eye,
  Paperclip,
  PlayCircle,
  Search,
} from 'lucide-react';
import { materialApi } from '../../api/materialApi';
import { getApiErrorMessage } from '../../api/axios';
import {
  DEFAULT_SUBJECTS,
  MATERIAL_TYPES,
  THPT_GRADES,
} from '../../utils/questionBankMeta';
import { Button } from '../../components/common/Button';
import { Card, CardBody } from '../../components/common/Card';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { PageHeader } from '../../components/common/PageHeader';

export function StudentMaterialsPage() {
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [grade, setGrade] = useState('all');
  const [subject, setSubject] = useState('all');
  const [materialType, setMaterialType] = useState('all');
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');

  const loadMaterials = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await materialApi.getAll({
        grade: grade === 'all' ? undefined : grade,
        subject: subject === 'all' ? undefined : subject,
        materialType: materialType === 'all' ? undefined : materialType,
        search: appliedSearch || undefined,
      });
      setMaterials(res?.materials || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tải danh sách tài liệu học tập.'));
    } finally {
      setLoading(false);
    }
  }, [grade, subject, materialType, appliedSearch]);

  useEffect(() => {
    loadMaterials();
  }, [loadMaterials]);

  const completedCount = materials.filter((m) => m.isCompleted).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tài liệu học tập THPT"
        subtitle="Ôn tập lý thuyết trọng tâm, chuyên đề bài tập và đề cương luyện thi theo từng khối lớp"
        actions={
          materials.length > 0 && (
            <div className="rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-[#475569]">
              Hoàn thành: <strong className="text-[#16A34A]">{completedCount}</strong> /{' '}
              <strong>{materials.length}</strong> tài liệu
            </div>
          )
        }
      />

      {/* Grade Quick Pills + Search */}
      <Card>
        <CardBody className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setGrade('all')}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                grade === 'all'
                  ? 'border-[#1E6BF1] bg-[#EEF4FF] text-[#1E6BF1]'
                  : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-slate-50'
              }`}
            >
              Tất cả khối
            </button>
            {THPT_GRADES.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGrade(g)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  grade === g
                    ? 'border-[#1E6BF1] bg-[#EEF4FF] text-[#1E6BF1]'
                    : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-slate-50'
                }`}
              >
                {g}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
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
                  placeholder="Tìm kiếm tài liệu ôn tập..."
                  className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white pl-9 pr-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
                />
              </div>
              <Button variant="secondary" onClick={() => setAppliedSearch(search.trim())}>
                Tìm
              </Button>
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

            <div className="sm:col-span-3">
              <select
                value={materialType}
                onChange={(e) => setMaterialType(e.target.value)}
                aria-label="Lọc theo loại tài liệu"
                className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm focus:border-[#1E6BF1] focus:outline-none"
              >
                <option value="all">Mọi loại tài liệu</option>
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

      <ErrorBanner message={error} onRetry={loadMaterials} />

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : materials.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Chưa có tài liệu nào phù hợp"
          description="Thử thay đổi bộ lọc khối lớp, môn học hoặc tham gia lớp học của giáo viên bộ môn để nhận tài liệu mới."
          action={
            <Link to="/student/classes">
              <Button variant="secondary">Xem lớp học của tôi</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {materials.map((m) => (
            <Card key={m._id} className="flex flex-col">
              <CardBody className="flex flex-1 flex-col justify-between space-y-3">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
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

                    {m.isCompleted ? (
                      <span className="inline-flex items-center gap-1 rounded border border-green-200 bg-green-50 px-2 py-0.5 text-xs font-medium text-[#16A34A]">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Đã hoàn thành
                      </span>
                    ) : m.isRead ? (
                      <span className="inline-flex items-center gap-1 rounded border border-[#C7DBFF] bg-[#EEF4FF] px-2 py-0.5 text-xs font-medium text-[#1E6BF1]">
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Đã xem
                      </span>
                    ) : (
                      <span className="rounded border border-[#E2E8F0] bg-slate-100 px-2 py-0.5 text-xs font-medium text-[#64748B]">
                        Mới
                      </span>
                    )}
                  </div>

                  <h2 className="text-base font-semibold text-[#0F172A]">{m.title}</h2>
                  {m.description && (
                    <p className="text-xs leading-relaxed text-[#475569] line-clamp-2">
                      {m.description}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                    {m.teacher?.fullName && <span>GV: {m.teacher.fullName}</span>}
                    {m.attachment?.fileName && (
                      <span className="inline-flex items-center gap-1">
                        • <Paperclip className="h-3 w-3" aria-hidden="true" />{' '}
                        {m.attachment.fileName}
                      </span>
                    )}
                    {m.materialType === 'Video bài giảng' && (
                      <span className="inline-flex items-center gap-1 text-[#1E6BF1]">
                        • <PlayCircle className="h-3 w-3" aria-hidden="true" /> Video
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-3">
                  <div className="flex flex-wrap gap-1">
                    {(m.classes || []).map((c) => (
                      <span
                        key={c._id}
                        className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] text-[#475569]"
                      >
                        Lớp {c.name}
                      </span>
                    ))}
                  </div>
                  <Link to={`/student/materials/${m._id}`}>
                    <Button size="sm">Xem tài liệu</Button>
                  </Link>
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}


import { useCallback, useEffect, useState } from 'react';
import { ClipboardList, Globe, Search } from 'lucide-react';
import { classApi } from '../../api/classApi';
import { examApi } from '../../api/examApi';
import { getApiErrorMessage } from '../../api/axios';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { PageHeader } from '../../components/common/PageHeader';
import { StudentExamCard } from '../../components/common/StudentExamCard';

export function StudentExamsPage() {
  const [activeTab, setActiveTab] = useState('assigned'); // 'assigned' | 'public'
  const [exams, setExams] = useState([]);
  const [publicExams, setPublicExams] = useState([]);
  const [meta, setMeta] = useState({ subjects: [], grades: [] });
  const [classes, setClasses] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [subject, setSubject] = useState('all');
  const [grade, setGrade] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (activeTab === 'assigned') {
        const [clsRes, examRes] = await Promise.all([
          classApi.getAll(),
          examApi.getAll(selectedClassId ? { classId: selectedClassId } : {}),
        ]);
        setClasses(clsRes?.classes || []);
        setExams(examRes?.exams || []);
      } else {
        const pubRes = await examApi.getPublicCatalog({
          ...(subject !== 'all' ? { subject } : {}),
          ...(grade !== 'all' ? { grade } : {}),
          ...(search.trim() ? { search: search.trim() } : {}),
        });
        setPublicExams(pubRes?.exams || []);
        if (pubRes?.meta) setMeta(pubRes.meta);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tải danh sách bài kiểm tra.'));
    } finally {
      setLoading(false);
    }
  }, [activeTab, selectedClassId, subject, grade, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Bài kiểm tra"
        subtitle={
          activeTab === 'assigned'
            ? 'Danh sách các bài kiểm tra được giao trong các lớp bạn đã tham gia'
            : 'Kho bài kiểm tra mở công khai để luyện tập thêm và nâng cao kiến thức'
        }
        actions={
          activeTab === 'assigned' ? (
            <select
              aria-label="Lọc theo lớp học"
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="h-9 rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
            >
              <option value="">Tất cả lớp học</option>
              {classes.map((cls) => (
                <option key={cls._id} value={cls._id}>
                  {cls.name}
                </option>
              ))}
            </select>
          ) : null
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('assigned')}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors ${
              activeTab === 'assigned'
                ? 'border-[#1E6BF1] bg-[#EEF4FF] text-[#1E6BF1]'
                : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-slate-50'
            }`}
          >
            <ClipboardList className="h-4 w-4" aria-hidden="true" />
            <span>Bài trong lớp của tôi</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('public')}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors ${
              activeTab === 'public'
                ? 'border-[#1E6BF1] bg-[#EEF4FF] text-[#1E6BF1]'
                : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-slate-50'
            }`}
          >
            <Globe className="h-4 w-4" aria-hidden="true" />
            <span>Kho đề thi công khai</span>
          </button>
        </div>

        {activeTab === 'public' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[#64748B]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm tên bài thi..."
                className="h-9 w-48 rounded-md border border-[#E2E8F0] bg-white pl-8 pr-3 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
              />
            </div>
            <select
              aria-label="Lọc theo môn học"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="h-9 rounded-md border border-[#E2E8F0] bg-white px-2.5 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
            >
              <option value="all">Tất cả môn</option>
              {(meta.subjects || []).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <select
              aria-label="Lọc theo khối lớp"
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              className="h-9 rounded-md border border-[#E2E8F0] bg-white px-2.5 text-sm text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
            >
              <option value="all">Tất cả khối</option>
              {(meta.grades || []).map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <ErrorBanner message={error} onRetry={loadData} />

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : activeTab === 'assigned' ? (
        exams.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="Chưa có bài kiểm tra nào"
            description="Hiện tại chưa có bài kiểm tra nào trong lớp học của bạn."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {exams.map((exam) => (
              <StudentExamCard key={exam._id} exam={exam} />
            ))}
          </div>
        )
      ) : publicExams.length === 0 ? (
        <EmptyState
          icon={Globe}
          title="Chưa có đề công khai phù hợp"
          description="Hiện chưa có bài kiểm tra công khai nào khớp bộ lọc của bạn."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {publicExams.map((exam) => (
            <StudentExamCard
              key={exam._id}
              exam={exam}
              takePath={`/exams/${exam._id}/take`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

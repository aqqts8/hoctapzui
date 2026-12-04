import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ClipboardList } from 'lucide-react';
import { classApi } from '../../api/classApi';
import { examApi } from '../../api/examApi';
import { getApiErrorMessage } from '../../api/axios';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { PageHeader } from '../../components/common/PageHeader';
import { StudentExamCard } from '../../components/common/StudentExamCard';

export function StudentClassDetailPage() {
  const { id } = useParams();
  const [cls, setCls] = useState(null);
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [clsRes, examsRes] = await Promise.all([
        classApi.getById(id),
        examApi.getAll({ classId: id }),
      ]);
      setCls(clsRes?.class || null);
      setExams(examsRes?.exams || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tải thông tin lớp học.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading) return <LoadingSkeleton rows={4} />;
  if (error && !cls) return <ErrorBanner message={error} onRetry={loadData} />;

  const teacherName = cls?.teacher?.fullName || cls?.teacherId?.fullName || 'Giáo viên';

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={
          <span>
            <Link to="/student/classes" className="text-[#1E6BF1] hover:underline">
              Lớp học
            </Link>{' '}
            / {cls?.name}
          </span>
        }
        title={cls?.name || 'Chi tiết lớp học'}
        subtitle={`Giáo viên: ${teacherName}${cls?.subject ? ` • Môn: ${cls.subject}` : ''}`}
      />

      <ErrorBanner message={error} onRetry={loadData} />

      {exams.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Chưa có bài kiểm tra nào"
          description="Giáo viên chưa giao bài kiểm tra nào cho lớp học này."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {exams.map((exam) => (
            <StudentExamCard key={exam._id} exam={exam} />
          ))}
        </div>
      )}
    </div>
  );
}

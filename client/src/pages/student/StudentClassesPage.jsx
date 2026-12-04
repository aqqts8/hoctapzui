import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { GraduationCap, KeyRound, Users } from 'lucide-react';
import { classApi } from '../../api/classApi';
import { getApiErrorMessage } from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/common/Button';
import { Card, CardBody, CardFooter } from '../../components/common/Card';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { PageHeader } from '../../components/common/PageHeader';

export function StudentClassesPage() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const autoJoinedCodeRef = useRef('');
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState('');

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

  useEffect(() => {
    const inviteCode = String(searchParams.get('join') || '')
      .trim()
      .toUpperCase();
    if (!inviteCode || autoJoinedCodeRef.current === inviteCode) return;
    autoJoinedCodeRef.current = inviteCode;
    setJoinCode(inviteCode);

    setJoining(true);
    setJoinError('');
    classApi
      .join(inviteCode)
      .then((data) => {
        if (!isMountedRef.current) return;
        toast.success(data?.message || `Đã tự động tham gia lớp (${inviteCode}).`);
        setJoinCode('');
        setSearchParams({}, { replace: true });
        fetchClasses();
      })
      .catch((err) => {
        if (!isMountedRef.current) return;
        if (err?.response?.status === 409) {
          toast.info('Bạn đã tham gia lớp học này từ trước.');
          setJoinCode('');
          setSearchParams({}, { replace: true });
        } else {
          setJoinError(getApiErrorMessage(err, 'Không thể tự động tham gia lớp bằng liên kết mời.'));
        }
      })
      .finally(() => {
        if (isMountedRef.current) setJoining(false);
      });
  }, [searchParams, setSearchParams, toast, fetchClasses]);

  const handleJoinClass = async (e) => {
    e.preventDefault();
    setJoinError('');
    const normalized = joinCode.trim().toUpperCase();
    if (!normalized) {
      setJoinError('Vui lòng nhập mã tham gia lớp.');
      return;
    }

    setJoining(true);
    try {
      const data = await classApi.join(normalized);
      toast.success(data?.message || 'Tham gia lớp học thành công.');
      setJoinCode('');
      await fetchClasses();
    } catch (err) {
      setJoinError(getApiErrorMessage(err, 'Không thể tham gia lớp học.'));
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lớp học của tôi"
        subtitle="Nhập mã tham gia lớp do giáo viên cung cấp để xem bài kiểm tra"
      />

      {/* Join Class Card */}
      <Card>
        <CardBody>
          <form onSubmit={handleJoinClass} className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1 max-w-sm">
                <label
                  htmlFor="join-code-input"
                  className="mb-1.5 block text-sm font-medium text-[#0F172A]"
                >
                  Mã tham gia lớp (6 ký tự)
                </label>
                <div className="relative">
                  <KeyRound
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                    aria-hidden="true"
                  />
                  <input
                    id="join-code-input"
                    type="text"
                    maxLength={10}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="Ví dụ: THPT12"
                    className="h-10 w-full rounded-md border border-[#E2E8F0] bg-white pl-9 pr-3 font-mono text-sm uppercase tracking-wider text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
                  />
                </div>
              </div>
              <Button type="submit" loading={joining} size="lg">
                Tham gia lớp
              </Button>
            </div>
            <ErrorBanner message={joinError} />
          </form>
        </CardBody>
      </Card>

      <ErrorBanner message={error} onRetry={fetchClasses} />

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : classes.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="Bạn chưa tham gia lớp học nào"
          description="Hãy nhập mã tham gia lớp gồm 6 ký tự ở ô phía trên để vào lớp học của bạn."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {classes.map((cls) => {
            const teacherName = cls.teacher?.fullName || cls.teacherId?.fullName || 'Giáo viên';
            const studentsCount = cls.studentsCount ?? cls.students?.length ?? 0;
            const examsCount = cls.examsCount ?? 0;
            return (
              <Card key={cls._id} className="flex flex-col justify-between">
                <CardBody className="space-y-2.5">
                  <div>
                    <Link
                      to={`/student/classes/${cls._id}`}
                      className="text-base font-semibold text-[#0F172A] hover:text-[#1E6BF1]"
                    >
                      {cls.name}
                    </Link>
                    {(cls.grade || cls.subject) && (
                      <p className="mt-0.5 text-xs font-medium text-[#475569]">
                        {[cls.grade, cls.subject].filter(Boolean).join(' • ')}
                      </p>
                    )}
                  </div>
                  <p className="text-xs text-[#475569]">Giáo viên: {teacherName}</p>
                  <div className="flex items-center gap-4 text-xs text-[#475569]">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      {studentsCount} học sinh
                    </span>
                    <span>•</span>
                    <span>{examsCount} bài kiểm tra</span>
                  </div>
                </CardBody>
                <CardFooter>
                  <Link
                    to={`/student/classes/${cls._id}`}
                    className="text-xs font-medium text-[#1E6BF1] hover:underline"
                  >
                    Xem bài kiểm tra trong lớp &rarr;
                  </Link>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

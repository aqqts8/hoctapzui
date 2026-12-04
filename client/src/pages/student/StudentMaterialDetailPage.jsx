import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  ExternalLink,
  Paperclip,
} from 'lucide-react';
import { materialApi } from '../../api/materialApi';
import { getApiErrorMessage } from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { formatDateTime } from '../../utils/format';
import { triggerBlobDownload } from '../../utils/questionBankMeta';
import { Button } from '../../components/common/Button';
import { Card, CardBody, CardHeader } from '../../components/common/Card';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { RichStudyContent } from '../../components/common/MathText';
import { PageHeader } from '../../components/common/PageHeader';

function extractYouTubeEmbedUrl(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtube.com')) {
      const vid = u.searchParams.get('v');
      return vid ? `https://www.youtube.com/embed/${vid}` : null;
    }
    if (u.hostname === 'youtu.be') {
      const vid = u.pathname.replace('/', '').trim();
      return vid ? `https://www.youtube.com/embed/${vid}` : null;
    }
  } catch {
    return null;
  }
  return null;
}

export function StudentMaterialDetailPage() {
  const { id } = useParams();
  const toast = useToast();

  const [material, setMaterial] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toggling, setToggling] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await materialApi.getById(id);
      setMaterial(res?.material || null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể tải nội dung tài liệu học tập.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleToggleComplete = async () => {
    if (!material) return;
    setToggling(true);
    try {
      const nextState = !material.isCompleted;
      const res = await materialApi.toggleComplete(id, nextState);
      setMaterial((prev) => ({
        ...prev,
        isCompleted: res.isCompleted,
        completedAt: res.completedAt,
      }));
      toast.success(res?.message || (nextState ? 'Đã đánh dấu hoàn thành.' : 'Đã cập nhật.'));
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể cập nhật trạng thái hoàn thành.'));
    } finally {
      setToggling(false);
    }
  };

  const handleDownloadAttachment = async () => {
    if (!material?.attachment?.fileName) return;
    setDownloading(true);
    try {
      const res = await materialApi.downloadAttachment(id);
      triggerBlobDownload(res.data, material.attachment.fileName);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể tải tệp đính kèm.'));
    } finally {
      setDownloading(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={5} />;

  if (error && !material) {
    return (
      <div className="space-y-4">
        <ErrorBanner message={error} onRetry={loadDetail} />
        <Link to="/student/materials">
          <Button variant="secondary">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Quay lại kho tài liệu</span>
          </Button>
        </Link>
      </div>
    );
  }

  const youtubeEmbed = extractYouTubeEmbedUrl(material?.resourceUrl);

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={
          <span>
            <Link to="/student/materials" className="text-[#1E6BF1] hover:underline">
              Tài liệu học tập
            </Link>{' '}
            / Chi tiết
          </span>
        }
        title={material?.title}
        subtitle={[
          material?.grade,
          material?.subject,
          material?.materialType,
          material?.teacher?.fullName ? `GV: ${material.teacher.fullName}` : '',
        ]
          .filter(Boolean)
          .join(' • ')}
        actions={
          <>
            <Link to="/student/materials">
              <Button variant="secondary">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Danh sách</span>
              </Button>
            </Link>
            <Button
              variant={material?.isCompleted ? 'secondary' : 'primary'}
              loading={toggling}
              onClick={handleToggleComplete}
            >
              <CheckCircle2
                className={`h-4 w-4 ${material?.isCompleted ? 'text-[#16A34A]' : ''}`}
                aria-hidden="true"
              />
              <span>
                {material?.isCompleted ? 'Đã hoàn thành (Nhấn để hủy)' : 'Đánh dấu đã hoàn thành'}
              </span>
            </Button>
          </>
        }
      />

      {material?.description && (
        <div className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-3 text-sm text-[#475569]">
          {material.description}
        </div>
      )}

      {youtubeEmbed && (
        <Card>
          <CardHeader>
            <h2 className="text-base font-semibold text-[#0F172A]">Video bài giảng</h2>
          </CardHeader>
          <CardBody>
            <div className="aspect-video w-full overflow-hidden rounded-md border border-[#E2E8F0] bg-black">
              <iframe
                src={youtubeEmbed}
                title={material.title}
                className="h-full w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          </CardBody>
        </Card>
      )}

      {(material?.attachment?.fileName || (material?.resourceUrl && !youtubeEmbed)) && (
        <Card>
          <CardBody className="flex flex-wrap items-center justify-between gap-3">
            {material.attachment?.fileName && (
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-md bg-[#EEF4FF] text-[#1E6BF1]">
                  <Paperclip className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-sm font-medium text-[#0F172A]">
                    {material.attachment.fileName}
                  </p>
                  <p className="text-xs text-[#64748B]">Tài liệu đính kèm từ giáo viên</p>
                </div>
                <Button size="sm" loading={downloading} onClick={handleDownloadAttachment}>
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Tải xuống</span>
                </Button>
              </div>
            )}

            {material.resourceUrl && !youtubeEmbed && (
              <a
                href={material.resourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm font-medium text-[#1E6BF1] hover:bg-slate-50"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                <span>Mở tài liệu liên kết ngoài</span>
              </a>
            )}
          </CardBody>
        </Card>
      )}

      {material?.content && (
        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#0F172A]">Nội dung ôn tập</h2>
            {material?.completedAt && (
              <span className="text-xs text-[#16A34A]">
                Đã hoàn thành lúc {formatDateTime(material.completedAt)}
              </span>
            )}
          </CardHeader>
          <CardBody>
            <RichStudyContent content={material.content} />
          </CardBody>
        </Card>
      )}
    </div>
  );
}


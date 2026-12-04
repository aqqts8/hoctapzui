import { useEffect, useState } from 'react';
import { Volume2, X, ZoomIn } from 'lucide-react';
import api from '../../api/axios';

export function resolveMediaUrl(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!url) return '';
  if (/^(https?:|data:|blob:)/i.test(url)) return url;

  const base = api?.defaults?.baseURL || '';
  try {
    const originBase =
      typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5000';
    const parsedBase = new URL(base || originBase, originBase);
    if (url.startsWith('/')) {
      return `${parsedBase.origin}${url}`;
    }
    const normalizedBase = parsedBase.href.endsWith('/')
      ? parsedBase.href
      : `${parsedBase.href}/`;
    return new URL(url, normalizedBase).href;
  } catch {
    return url;
  }
}

function isAudioMedia(media, resolvedUrl) {
  if (media?.type === 'audio') return true;
  if (media?.type === 'image') return false;
  return /\.(mp3|wav|ogg|m4a|aac)(\?.*)?$/i.test(resolvedUrl);
}

export function QuestionMediaBox({
  media,
  alt = 'Hình ảnh minh họa câu hỏi',
  compact = false,
  className = '',
}) {
  const [zoomed, setZoomed] = useState(false);

  const resolvedUrl = resolveMediaUrl(media?.url);

  useEffect(() => {
    if (!zoomed) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setZoomed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zoomed]);

  if (!resolvedUrl) return null;

  if (isAudioMedia(media, resolvedUrl)) {
    return (
      <div
        className={`rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 ${className}`}
      >
        <div className="mb-1.5 flex items-center gap-2 text-xs font-medium text-[#475569]">
          <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#1E6BF1]" aria-hidden="true" />
          <span className="truncate">{media?.fileName || 'Tệp âm thanh nghe hiểu'}</span>
        </div>
        <audio
          controls
          preload="metadata"
          controlsList="nodownload"
          src={resolvedUrl}
          className="h-9 w-full"
        >
          Trình duyệt của bạn không hỗ trợ phát âm thanh.
        </audio>
      </div>
    );
  }

  return (
    <>
      <div
        className={`inline-flex max-w-full flex-col gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 ${className}`}
      >
        <div className="group relative inline-block overflow-hidden rounded-md border border-[#E2E8F0] bg-white">
          <img
            src={resolvedUrl}
            alt={media?.fileName || alt}
            onClick={() => setZoomed(true)}
            className={`cursor-zoom-in object-contain transition-transform ${
              compact ? 'max-h-44 max-w-full' : 'max-h-72 max-w-full'
            }`}
          />
          <button
            type="button"
            onClick={() => setZoomed(true)}
            aria-label="Phóng to hình ảnh"
            className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white/95 px-2 py-1 text-[11px] font-medium text-[#0F172A] shadow-sm hover:bg-white"
          >
            <ZoomIn className="h-3 w-3 text-[#1E6BF1]" aria-hidden="true" />
            <span>Phóng to</span>
          </button>
        </div>
        {media?.fileName && (
          <span className="truncate text-[11px] text-[#64748B]">{media.fileName}</span>
        )}
      </div>

      {zoomed && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xem ảnh phóng to"
          onClick={() => setZoomed(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[92vh] max-w-[92vw] rounded-lg border border-[#E2E8F0] bg-white p-2"
          >
            <button
              type="button"
              onClick={() => setZoomed(false)}
              aria-label="Đóng xem ảnh"
              className="absolute -right-3 -top-3 flex h-8 w-8 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#0F172A] shadow hover:bg-slate-50"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
            <img
              src={resolvedUrl}
              alt={media?.fileName || alt}
              className="max-h-[85vh] max-w-[88vw] rounded object-contain"
            />
          </div>
        </div>
      )}
    </>
  );
}

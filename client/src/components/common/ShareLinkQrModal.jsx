import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, Link2 } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { Button } from './Button';
import { Modal } from './Modal';

export function ShareLinkQrModal({
  isOpen,
  onClose,
  title,
  subtitle,
  shareUrl,
  codeLabel,
  codeValue,
  fileName = 'qr-chia-se.png',
  note,
}) {
  const toast = useToast();
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    let active = true;
    if (!isOpen || !shareUrl) {
      setQrDataUrl('');
      return undefined;
    }

    QRCode.toDataURL(shareUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [isOpen, shareUrl]);

  const handleCopy = async (text, successMsg, markUrl = false) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast.success(successMsg);
      if (markUrl) {
        setCopiedUrl(true);
        setTimeout(() => setCopiedUrl(false), 1800);
      }
    } catch {
      toast.info(text);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} size="md">
      <div className="space-y-4">
        {subtitle && <p className="text-sm text-[#475569]">{subtitle}</p>}

        <div className="flex flex-col items-center gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`Mã QR - ${title}`}
              className="h-52 w-52 rounded-md border border-[#E2E8F0] bg-white p-2"
            />
          ) : (
            <div className="flex h-52 w-52 items-center justify-center rounded-md border border-[#E2E8F0] bg-white text-xs text-[#64748B]">
              Đang tạo mã QR...
            </div>
          )}

          {qrDataUrl && (
            <a href={qrDataUrl} download={fileName}>
              <Button variant="secondary" size="sm">
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tải ảnh QR (.png)</span>
              </Button>
            </a>
          )}
        </div>

        {codeValue && (
          <div className="flex items-center justify-between rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
            <div>
              <span className="block text-xs text-[#475569]">{codeLabel || 'Mã tham gia'}</span>
              <span className="font-mono text-base font-semibold tracking-wider text-[#0F172A]">
                {codeValue}
              </span>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleCopy(codeValue, `Đã sao chép mã: ${codeValue}`)}
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sao chép mã</span>
            </Button>
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#475569]">
            Liên kết chia sẻ trực tiếp
          </label>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Link2
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                aria-hidden="true"
              />
              <input
                type="text"
                readOnly
                value={shareUrl || ''}
                onFocus={(e) => e.target.select()}
                className="h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] pl-9 pr-3 text-xs text-[#0F172A] focus:border-[#1E6BF1] focus:outline-none"
              />
            </div>
            <Button
              size="sm"
              onClick={() => handleCopy(shareUrl, 'Đã sao chép liên kết chia sẻ.', true)}
            >
              {copiedUrl ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Đã chép</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sao chép link</span>
                </>
              )}
            </Button>
          </div>
        </div>

        {note && (
          <p className="rounded-md border border-[#C7DBFF] bg-[#EEF4FF] px-3 py-2 text-xs text-[#1E40AF]">
            {note}
          </p>
        )}
      </div>
    </Modal>
  );
}


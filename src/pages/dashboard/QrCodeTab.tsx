import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  RefreshCw,
  Share2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';
import { BotanicalCorner, BotanicalDivider } from '../../components/BotanicalDecor';

interface QrResponse {
  wedding: {
    id: string;
    wedding_code: string;
    slug: string;
    bride_name: string;
    groom_name: string;
    wedding_date: string;
    venue: string;
    city: string;
  };
  publicUrl: string;
  qrUrlWithToken: string;
  qrDataUrl: string;
  qrMeta: {
    version: number;
    scan_count: number;
  };
}

export const QrCodeTab: React.FC = () => {
  const { activeWedding } = useAuth();
  const [qrData, setQrData] = useState<QrResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [posterPhotoFailed, setPosterPhotoFailed] = useState(false);

  const publicBaseUrl = (
    (import.meta.env.VITE_PUBLIC_SITE_URL as string | undefined) || window.location.origin
  ).replace(/\/$/, '');
  const originQuery = `?origin=${encodeURIComponent(publicBaseUrl)}`;

  const loadQr = () => {
    if (!activeWedding) return;
    apiFetch<QrResponse>(`/api/weddings/${activeWedding.id}/qr${originQuery}`).then(setQrData);
  };

  useEffect(() => {
    setPosterPhotoFailed(false);
    loadQr();
  }, [activeWedding?.id]);

  const copyUrl = async () => {
    if (!qrData) return;
    await navigator.clipboard.writeText(qrData.publicUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const regenerateQr = async () => {
    if (!activeWedding) return;
    setRegenerating(true);
    setStatusMsg('');
    try {
      const res = await apiFetch<{ message: string }>(
        `/api/weddings/${activeWedding.id}/qr/regenerate${originQuery}`,
        {
          method: 'POST',
        }
      );
      setStatusMsg(res.message);
      loadQr();
    } finally {
      setRegenerating(false);
    }
  };

  if (!qrData) {
    return <p className="py-12 text-center text-sm text-[#77776F]">Generating Wedding QR...</p>;
  }

  const whatsappText = encodeURIComponent(
    `You're warmly invited to ${qrData.wedding.groom_name} & ${qrData.wedding.bride_name}'s Wedding! Scan or open our digital Wedding Book to send blessings or register your gift: ${qrData.publicUrl}`
  );

  return (
    <div className="font-dashboard grid gap-8 lg:grid-cols-2">
      {/* Left: Controls & Sharing */}
      <div className="min-w-0 space-y-5 rounded-3xl border border-[#E4DFD2] bg-white p-5 shadow-sm sm:p-7">
        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-[#777B55]">
            QR Management • Version v{qrData.qrMeta.version}
          </span>
          <h2 className="font-display mt-1 text-2xl font-bold text-[#34372F]">
            Unique Wedding QR Code
          </h2>
          <p className="mt-1 text-xs text-[#77776F]">
            Total recorded QR scans: <strong className="text-[#34372F]">{qrData.qrMeta.scan_count}</strong>
          </p>
        </div>

        <div className="rounded-2xl border border-[#E4DFD2] bg-[#F8F6EF] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#77776F]">
            Public Wedding URL
          </p>
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 flex-1 break-all font-mono text-xs font-semibold text-[#667765]">
              {qrData.publicUrl}
            </span>
            <button
              type="button"
              onClick={copyUrl}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E4DFD2] bg-white px-3 py-1.5 text-xs font-semibold text-[#34372F] shadow-sm transition hover:border-[#899889]"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-[#667765]" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy URL'}
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <a
            href={`/api/weddings/${qrData.wedding.id}/qr/png${originQuery}`}
            className="flex items-center justify-center gap-2 rounded-2xl bg-[#667765] py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#777B55]"
          >
            <Download className="h-4 w-4 text-[#C5AD82]" />
            Download QR (PNG)
          </a>
          <a
            href={`/api/weddings/${qrData.wedding.id}/qr/poster-pdf${originQuery}`}
            className="flex items-center justify-center gap-2 rounded-2xl bg-[#C5AD82] py-3.5 text-sm font-semibold text-[#34372F] shadow-sm transition hover:bg-[#DDD0B6]"
          >
            <FileText className="h-4 w-4" />
            Printable Poster (PDF)
          </a>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <a
            href={`https://wa.me/?text=${whatsappText}`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-center gap-2 rounded-2xl border border-[#899889]/45 bg-[#EEF1EC] py-3 text-xs font-semibold text-[#667765] transition hover:bg-[#E4EAE1]"
          >
            <Share2 className="h-4 w-4" />
            Share via WhatsApp
          </a>
          <button
            type="button"
            disabled={regenerating}
            onClick={regenerateQr}
            className="flex items-center justify-center gap-2 rounded-2xl border border-[#E4DFD2] bg-white py-3 text-xs font-semibold text-[#34372F] transition hover:border-[#899889] hover:bg-[#F8F6EF] disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${regenerating ? 'animate-spin' : ''}`} />
            Regenerate QR Token
          </button>
        </div>

        {statusMsg && (
          <p className="rounded-xl bg-[#EEF1EC] px-4 py-2.5 text-xs font-medium text-[#667765]">
            {statusMsg}
          </p>
        )}

        <a
          href={`/w/${qrData.wedding.slug}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#667765] hover:underline"
        >
          Test Guest QR Landing Page <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      {/* Right: Printable Wedding QR Poster Preview */}
      <div className="relative overflow-hidden rounded-3xl border-2 border-[#C5AD82] bg-[#F1EEE5] p-6 shadow-botanical sm:p-8">
        <BotanicalCorner className="pointer-events-none absolute right-2 top-2 h-24 w-24 text-[#899889]/35" />
        <div className="relative rounded-2xl border border-[#E4DFD2] bg-white p-7 text-center">
          <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-[#667765]">
            Wedding Book
          </p>
          {activeWedding?.couple_photo_url &&
            !posterPhotoFailed && (
              <div className="mx-auto mt-3 h-24 w-24 overflow-hidden rounded-full border-2 border-[#C5AD82] shadow-sm">
                <img
                  src={activeWedding.couple_photo_url}
                  alt={`${qrData.wedding.groom_name} & ${qrData.wedding.bride_name}`}
                  onError={() => setPosterPhotoFailed(true)}
                  className="h-full w-full object-cover"
                />
              </div>
            )}
          <p className="font-display mt-3 text-lg italic text-[#777B55]">
            &ldquo;Your Presence Makes Our Day Special!&rdquo;
          </p>
          <h3 className="font-cormorant mt-2 text-4xl font-semibold text-[#34372F]">
            {qrData.wedding.groom_name} &amp; {qrData.wedding.bride_name}
          </h3>
          <BotanicalDivider className="my-3" />
          <p className="text-xs text-[#77776F]">
            {qrData.wedding.wedding_date} • {qrData.wedding.venue}, {qrData.wedding.city}
          </p>

          <div className="mx-auto mt-5 inline-block max-w-full rounded-2xl border border-[#E4DFD2] bg-[#F8F6EF] p-3 shadow-sm sm:p-4">
            <img
              src={qrData.qrDataUrl}
              alt="Wedding QR Code"
              className="mx-auto h-44 w-44 max-w-full object-contain sm:h-52 sm:w-52"
            />
          </div>

          <p className="mt-4 text-sm font-bold text-[#667765]">
            Scan Here to Register Your Gift
          </p>
          <p className="mt-1 text-[11px] text-[#77776F]">
            UPI Blessings • Physical Gift Registration • Gift Photographs
          </p>
          <p className="mt-3 font-mono text-[11px] text-[#C5AD82]">
            {qrData.wedding.wedding_code}
          </p>
        </div>
      </div>
    </div>
  );
};

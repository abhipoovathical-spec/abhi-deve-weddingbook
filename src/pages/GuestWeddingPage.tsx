import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  BookHeart,
  Calendar,
  Camera,
  CheckCircle2,
  Gift,
  Heart,
  IndianRupee,
  MapPin,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { compressImageFile } from '../lib/imageCompress';
import { checkPhoneClient, checkPlaceClient } from '../lib/validators';
import { useAuth } from '../context/AuthContext';
import { t } from '../i18n/translations';
import { LanguageSelector } from '../components/LanguageSelector';
import { BotanicalDivider } from '../components/BotanicalDecor';
import { LUXURY_EASE } from '../components/PageTransition';

interface PublicWeddingData {
  wedding: {
    id: string;
    wedding_code: string;
    slug: string;
    bride_name: string;
    groom_name: string;
    wedding_date: string;
    venue: string;
    city: string;
    welcome_message: string;
    cover_photo_url: string | null;
    couple_photo_url: string | null;
    upi_id: string | null;
    upi_payee_name: string | null;
    is_demo: number;
  };
  paymentConfig: {
    aiOcrConfigured: boolean;
    mode: 'direct_upi_ai';
    suggestedAmounts: number[];
  };
}

export const GuestWeddingPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const { language } = useAuth();

  const [data, setData] = useState<PublicWeddingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [heroPhotoIdx, setHeroPhotoIdx] = useState(0);

  // Form state
  const [fullName, setFullName] = useState('');
  const [address, setAddress] = useState('');
  const [mobile, setMobile] = useState('');
  const [giftType, setGiftType] = useState<'monetary' | 'physical'>('monetary');

  // Monetary
  const [giftMessage, setGiftMessage] = useState('');
  const [amount, setAmount] = useState<number>(1001);
  const [customAmount, setCustomAmount] = useState<string>('');
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    crypto.randomUUID ? crypto.randomUUID() : `idem-${Date.now()}`
  );
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [screenshotPreview, setScreenshotPreview] = useState<string>('');
  const [directUpiSession, setDirectUpiSession] = useState<{
    paymentRecordId: string;
    transactionRef: string;
    amount: number;
    upiId: string;
    payeeName: string;
    upiUri: string;
    qrDataUrl: string;
    uploadedQrUrl?: string | null;
    status: string;
  } | null>(null);
  const [verifyingOcr, setVerifyingOcr] = useState(false);

  // Physical
  const [giftName, setGiftName] = useState('');
  const [giftDescription, setGiftDescription] = useState('');
  const [estimatedValue, setEstimatedValue] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [ocrError, setOcrError] = useState('');
  const [receipt, setReceipt] = useState<{
    type: 'monetary' | 'physical';
    message: string;
    amount?: number;
    paymentId?: string;
    transactionRef?: string;
    mode?: string;
    giftName?: string;
    photoCount?: number;
  } | null>(null);

  useEffect(() => {
    const qrToken = searchParams.get('qr') || '';
    setLoading(true);
    apiFetch<PublicWeddingData>(
      `/api/public/weddings/${slug}${qrToken ? `?qr=${encodeURIComponent(qrToken)}` : ''}`
    )
      .then((res) => setData(res))
      .catch((err) => setLoadError(err instanceof Error ? err.message : 'Wedding not found'))
      .finally(() => setLoading(false));
  }, [slug, searchParams]);

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []).slice(0, 5);
    setPhotos((prev) => [...prev, ...selected].slice(0, 5));
    const urls = selected.map((f) => URL.createObjectURL(f));
    setPhotoPreviews((prev) => [...prev, ...urls].slice(0, 5));
  };

  const removePhoto = (idx: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== idx));
    setPhotoPreviews((prev) => prev.filter((_, i) => i !== idx));
  };

  const activeAmount = customAmount ? Number(customAmount) : amount;

  const startMonetaryContribution = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!fullName.trim() || fullName.trim().length < 2) {
      setFormError('Please enter your Full Name.');
      return;
    }
    const addrErr = checkPlaceClient(address, 'Address / Place', false);
    if (addrErr) {
      setFormError(addrErr);
      return;
    }
    const phoneErr = checkPhoneClient(mobile, false);
    if (phoneErr) {
      setFormError(phoneErr);
      return;
    }
    if (!activeAmount || Number.isNaN(activeAmount) || activeAmount < 1) {
      setFormError('Please select or enter a valid contribution amount (₹1 or more).');
      return;
    }

    if (!data?.wedding?.upi_id && !data?.wedding?.cover_photo_url) {
      setFormError(
        'The couple has not configured their personal UPI ID or payment QR code yet. Please ask them to add it in Wedding Settings.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const direct = await apiFetch<{
        paymentRecordId: string;
        transactionRef: string;
        amount: number;
        upiId: string;
        payeeName: string;
        upiUri: string;
        qrDataUrl: string;
        uploadedQrUrl?: string | null;
        status: string;
      }>('/api/payments/direct-upi/initiate', {
        method: 'POST',
        body: JSON.stringify({
          slug,
          fullName: fullName.trim(),
          message: giftMessage.trim(),
          address: address.trim(),
          mobile: mobile.trim(),
          preferredLanguage: language,
          amount: activeAmount,
          idempotencyKey,
        }),
      });
      setDirectUpiSession(direct);

      // Trigger dynamic UPI intent on mobile browsers while keeping screenshot upload open below
      if (
        direct.upiUri &&
        typeof navigator !== 'undefined' &&
        /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
      ) {
        window.location.href = direct.upiUri;
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to start UPI payment');
    } finally {
      setSubmitting(false);
    }
  };

  const handleScreenshotPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (screenshotPreview) URL.revokeObjectURL(screenshotPreview);
    setScreenshotFile(file);
    setScreenshotPreview(file ? URL.createObjectURL(file) : '');
    setFormError('');
    setOcrError('');
  };

  const submitScreenshotVerification = async () => {
    if (!screenshotFile) {
      setOcrError('Invalid: Please select your Paytm, Google Pay, or PhonePe payment screenshot first.');
      return;
    }
    if (!fullName.trim() || fullName.trim().length < 2) {
      setOcrError('Invalid: Please enter your Full Name above before verifying.');
      return;
    }
    setVerifyingOcr(true);
    setFormError('');
    setOcrError('');
    try {
      const compressed = await compressImageFile(screenshotFile);
      const fd = new FormData();
      fd.append('screenshot', compressed);
      fd.append('slug', String(slug || ''));
      fd.append('coupleUpiId', data?.wedding?.upi_id || '');
      fd.append('fullName', fullName.trim());
      fd.append('message', giftMessage.trim());
      fd.append('address', address.trim());
      fd.append('mobile', mobile.trim());
      fd.append('preferredLanguage', language);
      fd.append('typedAmount', String(activeAmount || ''));
      fd.append('idempotencyKey', idempotencyKey);
      if (directUpiSession?.paymentRecordId) {
        fd.append('paymentRecordId', directUpiSession.paymentRecordId);
      }

      const res = await apiFetch<{
        verified: boolean;
        status: string;
        actualAmount: number;
        utrNumber: string;
        receiverUpiOrName?: string;
        paymentId: string;
        message: string;
      }>('/api/verify-payment', {
        method: 'POST',
        body: fd,
      });

      setDirectUpiSession(null);
      setScreenshotFile(null);
      setScreenshotPreview('');
      setOcrError('');
      setReceipt({
        type: 'monetary',
        message: res.message,
        amount: res.actualAmount,
        paymentId: res.paymentId,
        transactionRef: res.utrNumber,
        mode: 'ai_ocr_upi',
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Invalid: Screenshot verification failed. Please upload a valid payment receipt.';
      setOcrError(msg.toLowerCase().startsWith('invalid') ? msg : `Invalid: ${msg}`);
    } finally {
      setVerifyingOcr(false);
    }
  };

  const submitPhysicalGift = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!fullName.trim() || fullName.trim().length < 2) {
      setFormError('Please enter your Full Name.');
      return;
    }
    const addrErr = checkPlaceClient(address, 'Address / Place', false);
    if (addrErr) {
      setFormError(addrErr);
      return;
    }
    const phoneErr = checkPhoneClient(mobile, false);
    if (phoneErr) {
      setFormError(phoneErr);
      return;
    }
    if (!giftName.trim() || giftName.trim().length < 2) {
      setFormError('Please enter the Gift Name.');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('fullName', fullName.trim());
      fd.append('address', address.trim());
      fd.append('mobile', mobile.trim());
      fd.append('preferredLanguage', language);
      fd.append('giftName', giftName.trim());
      fd.append('giftDescription', giftDescription.trim());
      if (estimatedValue) fd.append('estimatedValue', estimatedValue);
      for (const ph of photos) {
        const compressedPhoto = await compressImageFile(ph);
        fd.append('photos', compressedPhoto);
      }

      const res = await apiFetch<{ message: string; photoCount: number }>(
        `/api/public/weddings/${slug}/physical-gift`,
        {
          method: 'POST',
          body: fd,
        }
      );

      setReceipt({
        type: 'physical',
        message: res.message,
        giftName: giftName.trim(),
        photoCount: res.photoCount,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not register gift');
    } finally {
      setSubmitting(false);
    }
  };

  const resetForAnother = () => {
    setReceipt(null);
    setGiftName('');
    setGiftDescription('');
    setEstimatedValue('');
    setPhotos([]);
    setPhotoPreviews([]);
    setGiftMessage('');
    setScreenshotFile(null);
    setScreenshotPreview('');
    setOcrError('');
    setDirectUpiSession(null);
    setIdempotencyKey(crypto.randomUUID ? crypto.randomUUID() : `idem-${Date.now()}`);
  };

  if (loading) {
    return (
      <div className="botanical-ivory-bg flex min-h-screen items-center justify-center text-[#667765]">
        <div className="text-center">
          <BookHeart className="mx-auto h-10 w-10 animate-pulse" />
          <p className="font-cormorant mt-3 text-2xl">Opening Wedding Book...</p>
        </div>
      </div>
    );
  }

  if (loadError || !data) {
    return (
      <div className="botanical-ivory-bg flex min-h-screen items-center justify-center p-4">
        <div className="max-w-md rounded-3xl border border-[#E4DFD2] bg-white p-8 text-center shadow-botanical">
          <AlertCircle className="mx-auto h-10 w-10 text-[#667765]" />
          <h1 className="font-display mt-4 text-2xl font-bold text-[#34372F]">Wedding Not Found</h1>
          <p className="mt-2 text-sm text-[#77776F]">
            {loadError || 'This wedding QR link may be inactive or incorrect.'}
          </p>
          <Link
            to="/"
            className="mt-6 inline-block rounded-full bg-[#667765] px-6 py-2.5 text-sm font-semibold text-white"
          >
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  const { wedding, paymentConfig } = data;
  const coupleDisplay = `${wedding.groom_name} & ${wedding.bride_name}`;
  const heroCandidates = [wedding.couple_photo_url].filter(
    (u, idx, arr): u is string => Boolean(u) && arr.indexOf(u) === idx
  );

  return (
    <div className="botanical-ivory-bg min-h-screen pb-16">
      {/* Lightweight Top Bar with Language Selector */}
      <header className="sticky top-0 z-30 border-b border-[#E4DFD2] bg-[#F8F6EF]/92 pt-safe backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-3 py-2.5 sm:px-4 sm:py-3">
          <Link to="/" className="flex min-w-0 items-center gap-1.5 text-[#34372F] sm:gap-2">
            <BookHeart className="h-5 w-5 shrink-0 text-[#667765]" />
            <span className="font-cormorant truncate text-lg font-semibold tracking-wide sm:text-xl">
              {t(language, 'brandName')}
            </span>
          </Link>
          <LanguageSelector variant="light" />
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 pt-6">
        {wedding.is_demo === 1 && (
          <div className="mb-4 rounded-2xl border border-[#C5AD82] bg-[#F1EEE5] px-4 py-2.5 text-center text-xs font-medium text-[#34372F]">
            Demo Wedding Showcase ({wedding.wedding_code}) — Try submitting a gift or UPI test blessing!
          </div>
        )}

        {/* Couple Invitation Header Card */}
        <div className="overflow-hidden rounded-3xl border border-[#E4DFD2] bg-white text-[#34372F] shadow-botanical">
          <div className="relative aspect-[16/9] w-full max-h-72 bg-[#667765]">
            {heroCandidates[heroPhotoIdx] ? (
              <img
                src={heroCandidates[heroPhotoIdx]}
                alt={coupleDisplay}
                decoding="async"
                onError={() => setHeroPhotoIdx((i) => i + 1)}
                className="h-full w-full object-cover transition duration-700 hover:scale-[1.03]"
              />
            ) : (
              <div className="botanical-sage-gradient flex h-full w-full flex-col items-center justify-center gap-2 text-[#F8F6EF]">
                <Heart className="h-12 w-12" strokeWidth={1.6} />
                <span className="font-cormorant text-xl tracking-wide opacity-90">
                  {coupleDisplay}
                </span>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#34372F]/80 via-[#34372F]/25 to-transparent" />
            <div className="absolute bottom-4 left-5 right-5 text-white">
              <p className="font-dashboard text-[10px] font-semibold uppercase tracking-[0.28em] text-[#C5AD82]">
                {wedding.wedding_code}
              </p>
              <h1 className="font-cormorant mt-1 text-3xl font-semibold leading-snug sm:text-4xl">
                {`${t(language, 'welcomePrefix')} ${coupleDisplay}${t(language, 'weddingSuffix')}`}
              </h1>
            </div>
          </div>

          <div className="p-5 sm:p-6">
            <div className="flex flex-wrap gap-4 text-xs font-medium text-[#77776F]">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-[#C5AD82]" />
                {wedding.wedding_date}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#C5AD82]" />
                {wedding.venue}, {wedding.city}
              </span>
            </div>
            <BotanicalDivider className="my-4" />
            <p className="font-display rounded-2xl border border-[#E4DFD2] bg-[#F8F6EF] p-4 text-sm italic leading-relaxed text-[#34372F]">
              &ldquo;{wedding.welcome_message}&rdquo;
            </p>
            <p className="mt-3 text-center text-xs font-medium text-[#667765]">
              {t(language, 'noAccountNeeded')}
            </p>
          </div>
        </div>

        {/* Receipt / Thank You Screen */}
        {receipt ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4, ease: LUXURY_EASE }}
            className="mt-6 rounded-3xl border-2 border-[#C5AD82] bg-white p-7 text-center shadow-botanical sm:p-9"
          >
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#EEF1EC] text-[#667765]">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h2 className="font-display mt-4 text-2xl font-bold text-[#34372F]">
              {receipt.type === 'monetary'
                ? t(language, 'thankYouMonetary')
                : t(language, 'thankYouPhysical')}
            </h2>

            {receipt.type === 'monetary' ? (
              <div className="font-dashboard mt-5 space-y-2 rounded-2xl border border-[#E4DFD2] bg-[#F8F6EF] p-4 text-left text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="shrink-0 text-[#77776F]">{t(language, 'amountPaidLabel')}</span>
                  <strong className="text-[#667765]">
                    ₹{receipt.amount?.toLocaleString('en-IN')}
                  </strong>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <span className="shrink-0 text-[#77776F]">{t(language, 'paymentIdLabel')}</span>
                  <span className="break-all text-right font-mono text-xs">{receipt.paymentId}</span>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <span className="shrink-0 text-[#77776F]">UTR / Reference No.</span>
                  <span className="break-all text-right font-mono text-xs font-semibold text-[#34372F]">
                    {receipt.transactionRef}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="shrink-0 text-[#77776F]">Verification Status</span>
                  <span className="rounded-full bg-[#EEF1EC] px-2.5 py-0.5 text-[11px] font-bold text-[#667765]">
                    VERIFIED (0% FEE DIRECT UPI)
                  </span>
                </div>
              </div>
            ) : (
              <div className="mt-5 rounded-2xl border border-[#E4DFD2] bg-[#F8F6EF] p-4 text-sm text-[#34372F]">
                <p className="font-semibold">{receipt.giftName}</p>
                <p className="mt-1 text-xs text-[#77776F]">
                  {receipt.photoCount ? `${receipt.photoCount} photo(s) attached` : 'Recorded without photo'}
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={resetForAnother}
              className="mt-6 rounded-full bg-[#667765] px-7 py-3 text-sm font-semibold text-white transition hover:bg-[#777B55]"
            >
              {t(language, 'submitAnother')}
            </button>
          </motion.div>
        ) : (
          /* Simple Mobile-First Gift Submission Form */
          <div className="mt-6 rounded-3xl border border-[#E4DFD2] bg-white p-5 shadow-botanical sm:p-7">
            <h2 className="font-display text-xl font-bold text-[#34372F]">
              {t(language, 'guestDetailsTitle')}
            </h2>

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-[#34372F]">
                  {t(language, 'fullNameLabel')}
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={t(language, 'fullNamePlaceholder')}
                  className="mt-1.5 w-full rounded-2xl border border-[#E4DFD2] bg-[#F8F6EF] px-4 py-3.5 text-base text-[#34372F] outline-none transition focus:border-[#899889] focus:bg-white"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-[#77776F]">
                    {t(language, 'addressLabel')}
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder={t(language, 'addressPlaceholder')}
                    className="mt-1.5 w-full rounded-2xl border border-[#E4DFD2] bg-[#F8F6EF] px-4 py-3 text-sm text-[#34372F] outline-none focus:border-[#899889] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#77776F]">
                    {t(language, 'mobileLabel')}
                  </label>
                  <input
                    type="tel"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder={t(language, 'mobilePlaceholder')}
                    className="mt-1.5 w-full rounded-2xl border border-[#E4DFD2] bg-[#F8F6EF] px-4 py-3 text-sm text-[#34372F] outline-none focus:border-[#899889] focus:bg-white"
                  />
                </div>
              </div>
            </div>

            {/* Gift Type Large Tactile Selector */}
            <div id="guest-gift-form-section" className="mt-7">
              <p className="font-display text-lg font-bold text-[#34372F]">
                {t(language, 'chooseGiftType')}
              </p>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    setGiftType('monetary');
                    setFormError('');
                    const el = document.getElementById('guest-gift-form-section');
                    if (el) {
                      const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - 76);
                      window.scrollTo({ top, behavior: 'smooth' });
                    }
                  }}
                  className={`flex items-start gap-3 rounded-2xl border-2 p-4 text-left transition duration-300 ${
                    giftType === 'monetary'
                      ? 'border-[#667765] bg-[#EEF1EC] shadow-sm'
                      : 'border-[#E4DFD2] bg-white hover:bg-[#F8F6EF]'
                  }`}
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#667765] text-white">
                    <IndianRupee className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-base font-bold text-[#34372F]">
                      {t(language, 'monetaryTitle')}
                    </p>
                    <p className="mt-0.5 text-xs text-[#77776F]">
                      {t(language, 'monetarySubtitle')}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setGiftType('physical');
                    setFormError('');
                    const el = document.getElementById('guest-gift-form-section');
                    if (el) {
                      const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - 76);
                      window.scrollTo({ top, behavior: 'smooth' });
                    }
                  }}
                  className={`flex items-start gap-3 rounded-2xl border-2 p-4 text-left transition duration-300 ${
                    giftType === 'physical'
                      ? 'border-[#667765] bg-[#EEF1EC] shadow-sm'
                      : 'border-[#E4DFD2] bg-white hover:bg-[#F8F6EF]'
                  }`}
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#C5AD82] text-[#34372F]">
                    <Gift className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-base font-bold text-[#34372F]">
                      {t(language, 'physicalTitle')}
                    </p>
                    <p className="mt-0.5 text-xs text-[#77776F]">
                      {t(language, 'physicalSubtitle')}
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* Monetary Flow */}
            {giftType === 'monetary' ? (
              <form
                onSubmit={startMonetaryContribution}
                className="mt-6 space-y-5 border-t border-[#E4DFD2] pt-6"
              >
                <div>
                  <label className="block text-sm font-semibold text-[#34372F]">
                    {t(language, 'enterAmountLabel')}
                  </label>
                  <div className="font-dashboard mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {paymentConfig.suggestedAmounts.map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => {
                          setAmount(amt);
                          setCustomAmount('');
                        }}
                        className={`rounded-2xl border-2 py-3.5 text-base font-bold transition duration-200 ${
                          !customAmount && amount === amt
                            ? 'border-[#667765] bg-[#667765] text-white shadow-sage'
                            : 'border-[#E4DFD2] bg-[#F8F6EF] text-[#34372F] hover:border-[#899889]'
                        }`}
                      >
                        ₹{amt.toLocaleString('en-IN')}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#77776F]">
                    {t(language, 'customAmountLabel')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500000}
                    value={customAmount}
                    onChange={(e) => setCustomAmount(e.target.value)}
                    placeholder="e.g., 10001"
                    className="font-dashboard mt-1.5 w-full rounded-2xl border border-[#E4DFD2] bg-[#F8F6EF] px-4 py-3.5 text-lg font-semibold text-[#34372F] outline-none focus:border-[#899889] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#77776F]">
                    Optional Message / Blessing for the Couple
                  </label>
                  <textarea
                    rows={2}
                    value={giftMessage}
                    onChange={(e) => setGiftMessage(e.target.value)}
                    placeholder="Wishing you both a lifetime of love and happiness!"
                    className="mt-1.5 w-full rounded-2xl border border-[#E4DFD2] bg-[#F8F6EF] px-4 py-3 text-sm text-[#34372F] outline-none focus:border-[#899889] focus:bg-white"
                  />
                </div>

                <div className="rounded-2xl border border-[#C5AD82]/60 bg-[#F8F6EF] p-4 text-xs text-[#34372F]">
                  <p>
                    <strong>0%-Fee Direct UPI:</strong> 100% of your blessing goes directly to{' '}
                    <span className="font-mono font-semibold">
                      {wedding.upi_id ||
                        (wedding.cover_photo_url ? 'the couple’s uploaded QR' : 'couple UPI (not yet set)')}
                    </span>
                    . No gateway commission or middleman fee.
                  </p>

                  {!directUpiSession && (wedding.cover_photo_url || wedding.upi_id) && (
                    <div className="mt-3 flex flex-col items-center gap-3 rounded-xl border border-[#E4DFD2] bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
                      {wedding.cover_photo_url && (
                        <div className="flex items-center gap-3">
                          <img
                            src={wedding.cover_photo_url}
                            alt="Couple Uploaded Payment QR Code"
                            className="h-24 w-24 shrink-0 rounded-xl border border-[#E4DFD2] bg-white object-contain p-1 shadow-sm"
                          />
                          <div>
                            <p className="text-xs font-semibold text-[#34372F]">
                              Couple&apos;s Payment QR Scanner
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#77776F]">
                              Scan with GPay, PhonePe, or Paytm to pay ₹
                              {(activeAmount || 0).toLocaleString('en-IN')}
                            </p>
                          </div>
                        </div>
                      )}

                      {wedding.upi_id && activeAmount > 0 && (
                        <a
                          href={`upi://pay?pa=${encodeURIComponent(
                            wedding.upi_id
                          )}&pn=${encodeURIComponent(
                            wedding.upi_payee_name || `${wedding.groom_name} & ${wedding.bride_name}`
                          )}&am=${Number(activeAmount).toFixed(2)}&cu=INR`}
                          className="inline-flex shrink-0 items-center justify-center rounded-xl border border-[#667765] bg-[#EEF1EC] px-3.5 py-2 text-xs font-bold text-[#667765] transition hover:bg-[#667765] hover:text-white"
                        >
                          Tap to Pay ₹{Number(activeAmount).toLocaleString('en-IN')} via UPI
                        </a>
                      )}
                    </div>
                  )}
                </div>

                {formError && (
                  <p className="rounded-xl bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting || (!wedding.upi_id && !wedding.cover_photo_url)}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#667765] py-4 text-base font-bold text-white shadow-sage transition hover:bg-[#777B55] disabled:opacity-60"
                >
                  <ShieldCheck className="h-5 w-5 text-[#C5AD82]" />
                  {submitting
                    ? t(language, 'submitting')
                    : `Pay via Paytm / UPI (₹${(activeAmount || 0).toLocaleString('en-IN')})`}
                </button>

                {directUpiSession && (
                  <div className="mt-4 space-y-5 rounded-3xl border-2 border-[#C5AD82] bg-[#F8F6EF] p-5">
                    <div className="text-center">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#667765]">
                        Step 1: Complete Payment to {directUpiSession.payeeName}
                      </p>
                      <p className="font-dashboard mt-1 text-3xl font-bold text-[#34372F]">
                        ₹{Number(directUpiSession.amount).toLocaleString('en-IN')}
                      </p>
                      <p className="font-mono text-xs text-[#77776F]">
                        UPI ID: {directUpiSession.upiId}
                      </p>
                    </div>

                    <div className="text-center">
                      <p className="text-xs font-semibold text-[#34372F]">
                        {directUpiSession.upiUri
                          ? 'Scan QR Code (Desktop) or Tap a UPI App (Mobile)'
                          : 'Scan Couple’s Uploaded Payment QR Code'}
                      </p>
                      <div className="mx-auto mt-2.5 flex items-center justify-center">
                        <div className="inline-block rounded-2xl border border-[#E4DFD2] bg-white p-3 shadow-sm">
                          <img
                            src={directUpiSession.qrDataUrl}
                            alt="Direct UPI Payment QR"
                            className="h-44 w-44 object-contain"
                          />
                        </div>
                      </div>
                    </div>

                    {directUpiSession.upiUri && (
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          {
                            label: 'Paytm',
                            href: directUpiSession.upiUri.replace('upi://pay?', 'paytmmp://pay?'),
                          },
                          {
                            label: 'Google Pay',
                            href: directUpiSession.upiUri.replace('upi://pay?', 'tez://upi/pay?'),
                          },
                          {
                            label: 'PhonePe',
                            href: directUpiSession.upiUri.replace('upi://pay?', 'phonepe://pay?'),
                          },
                          { label: 'Any UPI App', href: directUpiSession.upiUri },
                        ].map((app) => (
                          <a
                            key={app.label}
                            href={app.href}
                            className="rounded-xl border border-[#667765] bg-white py-2.5 text-center text-xs font-bold text-[#667765] transition hover:bg-[#667765] hover:text-white"
                          >
                            Open {app.label}
                          </a>
                        ))}
                      </div>
                    )}

                    {/* Step 2: Upload Payment Screenshot Section */}
                    <div className="border-t border-[#C5AD82]/40 pt-4">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#667765]">
                        Step 2: Upload Payment Screenshot
                      </p>
                      <p className="mt-1 text-xs text-[#77776F]">
                        After paying in Paytm, GPay, or PhonePe, upload your confirmation screenshot
                        below. AI verifies the exact paid amount and UTR automatically.
                      </p>

                      <label className="mt-3 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#899889] bg-white p-5 text-center transition hover:border-[#667765]">
                        <Upload className="h-6 w-6 text-[#667765]" />
                        <span className="mt-2 text-xs font-semibold text-[#34372F]">
                          {screenshotFile
                            ? screenshotFile.name
                            : 'Tap to Upload Payment Screenshot (JPG / PNG / WebP)'}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleScreenshotPick}
                          className="hidden"
                        />
                      </label>

                      {screenshotPreview && (
                        <div className="mt-3 overflow-hidden rounded-2xl border border-[#E4DFD2] bg-white p-2">
                          <img
                            src={screenshotPreview}
                            alt="Uploaded UPI screenshot preview"
                            className="mx-auto max-h-48 rounded-xl object-contain"
                          />
                        </div>
                      )}

                      {ocrError && (
                        <div
                          role="alert"
                          className="mt-3 flex items-start gap-2 rounded-2xl border-2 border-rose-400 bg-rose-50 px-4 py-3 text-left text-xs font-semibold text-rose-800 shadow-sm"
                        >
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                          <span>{ocrError}</span>
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={verifyingOcr || !screenshotFile}
                        onClick={submitScreenshotVerification}
                        className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#34372F] py-3.5 text-sm font-bold text-white transition hover:bg-[#667765] disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-4 w-4 text-[#C5AD82]" />
                        {verifyingOcr
                          ? 'Verifying Screenshot with AI...'
                          : 'Verify Payment Screenshot'}
                      </button>
                    </div>
                  </div>
                )}
              </form>
            ) : (
              /* Physical Gift Flow */
              <form
                onSubmit={submitPhysicalGift}
                className="mt-6 space-y-4 border-t border-[#E4DFD2] pt-6"
              >
                <div>
                  <label className="block text-sm font-semibold text-[#34372F]">
                    {t(language, 'giftNameLabel')}
                  </label>
                  <input
                    type="text"
                    required
                    value={giftName}
                    onChange={(e) => setGiftName(e.target.value)}
                    placeholder={t(language, 'giftNamePlaceholder')}
                    className="mt-1.5 w-full rounded-2xl border border-[#E4DFD2] bg-[#F8F6EF] px-4 py-3.5 text-base text-[#34372F] outline-none focus:border-[#899889] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#77776F]">
                    {t(language, 'giftDescLabel')}
                  </label>
                  <textarea
                    rows={2}
                    value={giftDescription}
                    onChange={(e) => setGiftDescription(e.target.value)}
                    placeholder={t(language, 'giftDescPlaceholder')}
                    className="mt-1.5 w-full rounded-2xl border border-[#E4DFD2] bg-[#F8F6EF] px-4 py-3 text-sm text-[#34372F] outline-none focus:border-[#899889] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#77776F]">
                    {t(language, 'giftValueLabel')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={estimatedValue}
                    onChange={(e) => setEstimatedValue(e.target.value)}
                    placeholder="e.g., 3500"
                    className="font-dashboard mt-1.5 w-full rounded-2xl border border-[#E4DFD2] bg-[#F8F6EF] px-4 py-3 text-sm text-[#34372F] outline-none focus:border-[#899889] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-[#34372F]">
                    {t(language, 'giftPhotoLabel')}
                  </label>
                  <label className="mt-2 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#E4DFD2] bg-[#F8F6EF] p-5 text-center transition hover:border-[#899889]">
                    <Camera className="h-7 w-7 text-[#667765]" />
                    <span className="mt-2 text-sm font-medium text-[#34372F]">
                      {t(language, 'tapToUpload')}
                    </span>
                    <span className="mt-0.5 text-[11px] text-[#77776F]">
                      JPG, PNG or WebP • Max 5MB per photo
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      onChange={handlePhotoSelect}
                      className="hidden"
                    />
                  </label>

                  {photoPreviews.length > 0 && (
                    <div className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                      {photoPreviews.map((url, idx) => (
                        <div
                          key={url}
                          className="relative overflow-hidden rounded-xl border border-[#E4DFD2]"
                        >
                          <img src={url} alt="Gift preview" className="h-20 w-full object-cover" />
                          <button
                            type="button"
                            onClick={() => removePhoto(idx)}
                            className="absolute right-1 top-1 rounded-full bg-[#34372F]/75 p-1 text-white"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {formError && (
                  <p className="rounded-xl bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#667765] py-4 text-base font-bold text-white shadow-sage transition hover:bg-[#777B55] disabled:opacity-60"
                >
                  <Upload className="h-5 w-5 text-[#C5AD82]" />
                  {submitting ? t(language, 'submitting') : t(language, 'registerGiftBtn')}
                </button>
              </form>
            )}
          </div>
        )}
      </main>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  BookHeart,
  Calendar,
  Camera,
  CheckCircle2,
  Gift,
  IndianRupee,
  MapPin,
  ShieldCheck,
  Sparkles,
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
    razorpayConfigured: boolean;
    mode: 'razorpay_live' | 'test_simulation';
    suggestedAmounts: number[];
  };
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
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
  const [amount, setAmount] = useState<number>(1001);
  const [customAmount, setCustomAmount] = useState<string>('');
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    crypto.randomUUID ? crypto.randomUUID() : `idem-${Date.now()}`
  );
  const [simModal, setSimModal] = useState<{
    orderId: string;
    amountPaise: number;
    weddingTitle: string;
  } | null>(null);
  const [upiApp, setUpiApp] = useState('Google Pay');
  const [supportingShot, setSupportingShot] = useState<File | null>(null);
  const [directUpiModal, setDirectUpiModal] = useState<{
    paymentRecordId: string;
    transactionRef: string;
    amount: number;
    upiId: string;
    payeeName: string;
    upiUri: string;
    qrDataUrl: string;
    status: string;
  } | null>(null);
  const [utrRef, setUtrRef] = useState('');

  // Physical
  const [giftName, setGiftName] = useState('');
  const [giftDescription, setGiftDescription] = useState('');
  const [estimatedValue, setEstimatedValue] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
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

    setSubmitting(true);
    try {
      // If couple configured a personal UPI ID, use Direct Fixed-Amount UPI Payment
      if (data?.wedding?.upi_id) {
        const direct = await apiFetch<{
          paymentRecordId: string;
          transactionRef: string;
          amount: number;
          upiId: string;
          payeeName: string;
          upiUri: string;
          qrDataUrl: string;
          status: string;
        }>('/api/payments/direct-upi/initiate', {
          method: 'POST',
          body: JSON.stringify({
            slug,
            fullName: fullName.trim(),
            address: address.trim(),
            mobile: mobile.trim(),
            preferredLanguage: language,
            amount: activeAmount,
            idempotencyKey,
          }),
        });
        setUtrRef('');
        setDirectUpiModal(direct);
        return;
      }

      const order = await apiFetch<{
        orderId: string;
        amountPaise: number;
        currency: string;
        mode: 'razorpay_live' | 'test_simulation';
        razorpayKeyId: string | null;
        weddingTitle: string;
      }>('/api/payments/create-order', {
        method: 'POST',
        body: JSON.stringify({
          slug,
          fullName: fullName.trim(),
          address: address.trim(),
          mobile: mobile.trim(),
          preferredLanguage: language,
          amount: activeAmount,
          idempotencyKey,
        }),
      });

      if (order.mode === 'razorpay_live' && order.razorpayKeyId && window.Razorpay) {
        const rzp = new window.Razorpay({
          key: order.razorpayKeyId,
          amount: order.amountPaise,
          currency: order.currency,
          name: 'Wedding Book',
          description: `Blessings for ${order.weddingTitle}`,
          order_id: order.orderId,
          prefill: {
            name: fullName.trim(),
            contact: mobile.trim(),
          },
          theme: { color: '#667765' },
          handler: async (response: {
            razorpay_payment_id: string;
            razorpay_order_id: string;
            razorpay_signature: string;
          }) => {
            try {
              const verified = await apiFetch<{
                verified: boolean;
                paymentId: string;
                transactionRef: string;
                amount: number;
                message: string;
              }>('/api/payments/verify', {
                method: 'POST',
                body: JSON.stringify({
                  orderId: response.razorpay_order_id,
                  paymentId: response.razorpay_payment_id,
                  signature: response.razorpay_signature,
                }),
              });
              setReceipt({
                type: 'monetary',
                message: verified.message,
                amount: verified.amount,
                paymentId: verified.paymentId,
                transactionRef: verified.transactionRef,
                mode: 'razorpay_live',
              });
            } catch (err) {
              setFormError(
                err instanceof Error ? err.message : 'Server payment verification failed.'
              );
            }
          },
        });
        rzp.open();
      } else {
        setSimModal({
          orderId: order.orderId,
          amountPaise: order.amountPaise,
          weddingTitle: order.weddingTitle,
        });
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to start payment');
    } finally {
      setSubmitting(false);
    }
  };

  const confirmTestVerification = async () => {
    if (!simModal) return;
    setSubmitting(true);
    setFormError('');
    try {
      const fd = new FormData();
      fd.append('orderId', simModal.orderId);
      fd.append('paymentId', `pay_sim_${Date.now()}`);
      fd.append('upiApp', upiApp);
      if (supportingShot) {
        const compressedShot = await compressImageFile(supportingShot);
        fd.append('screenshot', compressedShot);
      }

      const verified = await apiFetch<{
        verified: boolean;
        paymentId: string;
        transactionRef: string;
        amount: number;
        mode: string;
        message: string;
      }>('/api/payments/verify', {
        method: 'POST',
        body: fd,
      });

      setSimModal(null);
      setReceipt({
        type: 'monetary',
        message: verified.message,
        amount: verified.amount,
        paymentId: verified.paymentId,
        transactionRef: verified.transactionRef,
        mode: verified.mode,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setSubmitting(false);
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
    setSupportingShot(null);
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
  const heroCandidates = [wedding.couple_photo_url, wedding.cover_photo_url].filter(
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
          <div className="relative h-52 bg-[#667765] sm:h-60">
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
                <Sparkles className="h-12 w-12" />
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
                  <span className="shrink-0 text-[#77776F]">{t(language, 'paymentRefLabel')}</span>
                  <span className="break-all text-right font-mono text-xs">{receipt.transactionRef}</span>
                </div>
                {receipt.mode === 'test_simulation' && (
                  <p className="mt-2 rounded-lg bg-[#F1EEE5] px-3 py-2 text-[11px] text-[#777B55]">
                    Recorded in Test Verification Mode because live Razorpay credentials are not set in `.env`.
                  </p>
                )}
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

                {!paymentConfig.razorpayConfigured && (
                  <div className="rounded-2xl border border-[#C5AD82] bg-[#F1EEE5] px-4 py-3 text-xs text-[#34372F]">
                    <strong>Razorpay Credentials Not Set:</strong> Test Verification Mode is active so
                    you can verify the end-to-end backend order &amp; verification flow safely without
                    real charges.
                  </div>
                )}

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
                  <ShieldCheck className="h-5 w-5 text-[#C5AD82]" />
                  {submitting
                    ? t(language, 'submitting')
                    : `${t(language, 'contributeNowBtn')} (₹${(activeAmount || 0).toLocaleString('en-IN')})`}
                </button>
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

      {/* Direct Fixed-Amount UPI Payment Modal */}
      <AnimatePresence>
        {directUpiModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#34372F]/65 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.3, ease: LUXURY_EASE }}
              className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-[#E4DFD2] bg-white p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[#E4DFD2] pb-3">
                <div>
                  <span className="inline-block rounded-full bg-[#F1EEE5] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#777B55]">
                    Status: {directUpiModal.status.toUpperCase()}
                  </span>
                  <h3 className="font-display mt-1 text-xl font-bold text-[#34372F]">
                    Pay Directly to Couple
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDirectUpiModal(null)}
                  className="rounded-full p-1 text-[#77776F] hover:bg-[#F1EEE5]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-4 rounded-2xl border border-[#C5AD82]/60 bg-[#F8F6EF] p-4 text-center">
                <p className="text-xs uppercase tracking-wider text-[#77776F]">Fixed Gift Amount</p>
                <p className="font-dashboard mt-1 text-3xl font-bold text-[#667765]">
                  ₹{Number(directUpiModal.amount).toLocaleString('en-IN')}
                </p>
                <p className="mt-1 text-xs font-medium text-[#34372F]">
                  To: {directUpiModal.payeeName}
                </p>
                <p className="font-mono text-[11px] text-[#77776F]">
                  UPI ID: {directUpiModal.upiId} • Ref: {directUpiModal.transactionRef}
                </p>
              </div>

              <div className="mt-4 text-center">
                <p className="text-xs font-semibold text-[#34372F]">
                  Scan Exact-Amount UPI QR Code
                </p>
                <div className="mx-auto mt-2 inline-block rounded-2xl border border-[#E4DFD2] bg-white p-2.5 shadow-sm">
                  <img
                    src={directUpiModal.qrDataUrl}
                    alt="Direct UPI Payment QR"
                    className="h-44 w-44 object-contain"
                  />
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2">
                {[
                  { label: 'Google Pay', href: directUpiModal.upiUri.replace('upi://pay?', 'tez://upi/pay?') },
                  { label: 'PhonePe', href: directUpiModal.upiUri.replace('upi://pay?', 'phonepe://pay?') },
                  { label: 'Paytm', href: directUpiModal.upiUri.replace('upi://pay?', 'paytmmp://pay?') },
                  { label: 'Any UPI App', href: directUpiModal.upiUri },
                ].map((app) => (
                  <a
                    key={app.label}
                    href={app.href}
                    className="rounded-xl border border-[#667765] bg-[#EEF1EC] py-2.5 text-center text-xs font-bold text-[#667765] transition hover:bg-[#667765] hover:text-white"
                  >
                    Open {app.label}
                  </a>
                ))}
              </div>

              <div className="mt-4 space-y-2.5 border-t border-[#E4DFD2] pt-4">
                <p className="text-[11px] leading-relaxed text-[#77776F]">
                  Money goes directly to the couple&apos;s bank account. After paying in your UPI app,
                  optionally enter your 12-digit UTR/Ref below so the couple can confirm receipt:
                </p>
                <input
                  type="text"
                  value={utrRef}
                  onChange={(e) => setUtrRef(e.target.value)}
                  placeholder="Optional 12-digit UPI UTR / Reference"
                  className="w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-3.5 py-2.5 text-xs outline-none focus:border-[#899889]"
                />
                <button
                  type="button"
                  disabled={submitting}
                  onClick={async () => {
                    setSubmitting(true);
                    try {
                      const res = await apiFetch<{
                        status: string;
                        transactionRef: string;
                        message: string;
                      }>('/api/payments/direct-upi/mark-unverified', {
                        method: 'POST',
                        body: JSON.stringify({
                          paymentRecordId: directUpiModal.paymentRecordId,
                          utrRef: utrRef.trim(),
                        }),
                      });
                      const savedAmount = directUpiModal.amount;
                      setDirectUpiModal(null);
                      setReceipt({
                        type: 'monetary',
                        message: `${res.message} (Status: ${res.status.toUpperCase()})`,
                        amount: savedAmount,
                        paymentId: directUpiModal.paymentRecordId,
                        transactionRef: res.transactionRef,
                        mode: 'direct_upi',
                      });
                    } catch (err) {
                      setFormError(
                        err instanceof Error ? err.message : 'Could not update payment status'
                      );
                    } finally {
                      setSubmitting(false);
                    }
                  }}
                  className="w-full rounded-xl bg-[#667765] py-3 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#777B55] disabled:opacity-60"
                >
                  {submitting ? 'Submitting...' : 'I Have Completed Payment (Mark Unverified)'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Transparent Test Verification Modal when Razorpay Keys are not set */}
      <AnimatePresence>
        {simModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#34372F]/65 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.3, ease: LUXURY_EASE }}
              className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-[#E4DFD2] bg-white p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[#E4DFD2] pb-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#777B55]">
                    Razorpay Test Simulation Mode
                  </p>
                  <h3 className="font-display text-xl font-bold text-[#34372F]">
                    Complete UPI Contribution
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSimModal(null)}
                  className="rounded-full p-1 text-[#77776F] hover:bg-[#F1EEE5]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-4 rounded-2xl border border-[#E4DFD2] bg-[#F8F6EF] p-4">
                <p className="text-xs text-[#77776F]">Paying to {simModal.weddingTitle}</p>
                <p className="font-dashboard mt-1 text-3xl font-bold text-[#667765]">
                  ₹{(simModal.amountPaise / 100).toLocaleString('en-IN')}
                </p>
                {wedding.upi_id && (
                  <p className="mt-1 font-mono text-xs text-[#77776F]">UPI: {wedding.upi_id}</p>
                )}
              </div>

              <div className="mt-4">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                  Select UPI App
                </label>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {['Google Pay', 'PhonePe', 'Paytm', 'BHIM UPI'].map((app) => (
                    <button
                      key={app}
                      type="button"
                      onClick={() => setUpiApp(app)}
                      className={`rounded-xl border py-2.5 text-xs font-semibold transition ${
                        upiApp === app
                          ? 'border-[#667765] bg-[#EEF1EC] text-[#667765]'
                          : 'border-[#E4DFD2] text-[#77776F]'
                      }`}
                    >
                      {app}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4">
                <label className="block text-xs font-medium text-[#77776F]">
                  Optional Payment Screenshot (Supporting evidence only)
                </label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setSupportingShot(e.target.files?.[0] || null)}
                  className="mt-1.5 w-full text-xs text-[#77776F]"
                />
              </div>

              {formError && (
                <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {formError}
                </p>
              )}

              <button
                type="button"
                disabled={submitting}
                onClick={confirmTestVerification}
                className="mt-5 w-full rounded-2xl bg-[#667765] py-3.5 text-sm font-bold text-white shadow-sage transition hover:bg-[#777B55] disabled:opacity-60"
              >
                {submitting ? 'Verifying on Server...' : 'Verify & Record Test Payment'}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

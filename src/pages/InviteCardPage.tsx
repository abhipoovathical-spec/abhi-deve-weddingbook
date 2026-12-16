import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  BookHeart,
  Calendar,
  Clock,
  ExternalLink,
  Heart,
  MapPin,
  Phone,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { WeddingCard } from './dashboard/WeddingCardsTab';
import { BotanicalCorner, BotanicalDivider } from '../components/BotanicalDecor';
import { LUXURY_EASE } from '../components/PageTransition';

const THEME_STYLES: Record<
  WeddingCard['theme'],
  {
    pageBg: string;
    cardBg: string;
    cardText: string;
    mutedText: string;
    accent: string;
    border: string;
    curtainLeft: string;
    curtainRight: string;
    sealBg: string;
    petalColor: string;
    btnClass: string;
  }
> = {
  royal_gold: {
    pageBg: 'bg-gradient-to-br from-[#14110E] via-[#0E0D0C] to-[#1D1710]',
    cardBg: 'bg-[#171411]',
    cardText: 'text-[#FAF7F0]',
    mutedText: 'text-[#C8BFA8]',
    accent: 'text-[#DFC48C]',
    border: 'border-[#C5AD82]/45',
    curtainLeft: 'bg-gradient-to-r from-[#0B0908] via-[#1B1610] to-[#261E14]',
    curtainRight: 'bg-gradient-to-l from-[#0B0908] via-[#1B1610] to-[#261E14]',
    sealBg: 'bg-gradient-to-br from-[#DFC48C] to-[#9E7B3B] text-[#14110E]',
    petalColor: '#DFC48C',
    btnClass: 'bg-[#C5AD82] text-[#14110E] hover:bg-[#DFC48C]',
  },
  floral_pastel: {
    pageBg: 'botanical-ivory-bg',
    cardBg: 'bg-white',
    cardText: 'text-[#34372F]',
    mutedText: 'text-[#77776F]',
    accent: 'text-[#667765]',
    border: 'border-[#E4DFD2]',
    curtainLeft: 'bg-gradient-to-r from-[#5D6D5C] via-[#667765] to-[#7D8E7C]',
    curtainRight: 'bg-gradient-to-l from-[#5D6D5C] via-[#667765] to-[#7D8E7C]',
    sealBg: 'bg-gradient-to-br from-[#C5AD82] to-[#A38B61] text-white',
    petalColor: '#899889',
    btnClass: 'bg-[#667765] text-white hover:bg-[#777B55]',
  },
  traditional: {
    pageBg: 'bg-gradient-to-br from-[#3B141D] via-[#56202B] to-[#290D14]',
    cardBg: 'bg-[#FAF7F0]',
    cardText: 'text-[#292525]',
    mutedText: 'text-[#5D5555]',
    accent: 'text-[#702D3A]',
    border: 'border-[#C5AD82]',
    curtainLeft: 'bg-gradient-to-r from-[#4A1722] via-[#702D3A] to-[#833645]',
    curtainRight: 'bg-gradient-to-l from-[#4A1722] via-[#702D3A] to-[#833645]',
    sealBg: 'bg-gradient-to-br from-[#DFC48C] to-[#A78440] text-[#4A1722]',
    petalColor: '#DFC48C',
    btnClass: 'bg-[#702D3A] text-white hover:bg-[#56202B]',
  },
};

function computeCountdown(dateStr: string, timeStr: string) {
  const parsedDate = new Date(`${dateStr} ${timeStr}`);
  const targetMs = Number.isNaN(parsedDate.getTime())
    ? new Date(`${dateStr}T10:30:00`).getTime()
    : parsedDate.getTime();
  const diff = Math.max(0, targetMs - Date.now());
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { days, hours, minutes, seconds, passed: diff === 0 };
}

export const InviteCardPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [card, setCard] = useState<WeddingCard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [opened, setOpened] = useState(false);
  const [countdown, setCountdown] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0, passed: false });

  useEffect(() => {
    setLoading(true);
    setError('');
    const cleanSlug = encodeURIComponent(String(slug || '').trim());
    apiFetch<{ card: WeddingCard }>(`/api/cards/public/${cleanSlug}`)
      .then((res) => setCard(res.card))
      .catch((err) => setError(err instanceof Error ? err.message : 'Invitation not found'))
      .finally(() => setLoading(false));
  }, [slug]);

  useEffect(() => {
    if (!card) return;
    const tick = () => setCountdown(computeCountdown(card.marriage_date, card.wedding_time));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [card]);

  const petals = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => ({
        id: i,
        left: `${(i * 7.3) % 96}%`,
        delay: (i % 5) * 0.7,
        duration: 6 + (i % 4) * 1.5,
        size: 10 + (i % 3) * 4,
      })),
    []
  );

  if (loading) {
    return (
      <div className="botanical-ivory-bg flex min-h-screen items-center justify-center text-[#667765]">
        <div className="text-center">
          <BookHeart className="mx-auto h-10 w-10 animate-pulse" />
          <p className="font-cormorant mt-3 text-2xl">Preparing Your Invitation...</p>
        </div>
      </div>
    );
  }

  if (error || !card) {
    return (
      <div className="botanical-ivory-bg flex min-h-screen items-center justify-center p-4">
        <div className="max-w-md rounded-3xl border border-[#E4DFD2] bg-white p-8 text-center shadow-botanical">
          <AlertCircle className="mx-auto h-10 w-10 text-[#667765]" />
          <h1 className="font-display mt-4 text-2xl font-bold text-[#34372F]">
            Invitation Not Found
          </h1>
          <p className="mt-2 text-sm text-[#77776F]">{error}</p>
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

  const theme = THEME_STYLES[card.theme] || THEME_STYLES.royal_gold;
  const initials = `${card.groom_name.charAt(0).toUpperCase()} & ${card.bride_name
    .charAt(0)
    .toUpperCase()}`;

  return (
    <div className={`relative min-h-screen overflow-hidden ${theme.pageBg} px-4 py-10 sm:py-16`}>
      {/* Floating Botanical / Petal Particles */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        {petals.map((p) => (
          <motion.div
            key={p.id}
            initial={{ y: -30, opacity: 0, rotate: 0 }}
            animate={{
              y: ['0vh', '105vh'],
              opacity: [0, 0.55, 0.55, 0],
              rotate: [0, 180, 360],
              x: [0, 22, -18, 12],
            }}
            transition={{
              duration: p.duration,
              delay: p.delay,
              repeat: Infinity,
              ease: 'linear',
            }}
            style={{ left: p.left, width: p.size, height: p.size }}
            className="absolute -top-6"
          >
            <svg viewBox="0 0 24 24" fill={theme.petalColor} className="h-full w-full opacity-60">
              <path d="M12 2 C16 7, 19 13, 12 22 C5 13, 8 7, 12 2 Z" />
            </svg>
          </motion.div>
        ))}
      </div>

      {/* Interactive Wax-Sealed Curtain Entrance */}
      <AnimatePresence>
        {!opened && (
          <motion.div
            key="curtain-overlay"
            exit={{ opacity: 0, transition: { duration: 0.7, delay: 0.35 } }}
            className="fixed inset-0 z-40 flex items-center justify-center"
          >
            {/* Left & Right Unfolding Luxury Curtains */}
            <motion.div
              initial={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.9, ease: LUXURY_EASE }}
              className={`absolute inset-y-0 left-0 w-1/2 border-r border-[#C5AD82]/40 ${theme.curtainLeft}`}
            />
            <motion.div
              initial={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.9, ease: LUXURY_EASE }}
              className={`absolute inset-y-0 right-0 w-1/2 border-l border-[#C5AD82]/40 ${theme.curtainRight}`}
            />

            {/* Center Sealed Envelope Medallion */}
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 1.15, opacity: 0 }}
              transition={{ duration: 0.55, ease: LUXURY_EASE }}
              className="relative z-10 mx-4 max-w-md rounded-3xl border border-[#C5AD82]/50 bg-black/25 p-8 text-center text-white shadow-2xl backdrop-blur-md sm:p-10"
            >
              <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-[#DFC48C]">
                Wedding Invitation
              </p>
              <h2 className="font-cormorant mt-3 text-4xl font-semibold sm:text-5xl">
                {card.groom_name} &amp; {card.bride_name}
              </h2>
              <p className="mt-2 text-xs text-white/80">
                {card.marriage_date} • {card.venue_name}
              </p>

              <motion.button
                type="button"
                onClick={() => setOpened(true)}
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.96 }}
                className={`mx-auto mt-8 flex h-28 w-28 flex-col items-center justify-center rounded-full border-4 border-white/30 shadow-2xl ${theme.sealBg}`}
              >
                <span className="font-cormorant text-xl font-bold tracking-wider">{initials}</span>
                <span className="mt-0.5 text-[9px] font-bold uppercase tracking-[0.2em]">
                  Tap to Open
                </span>
              </motion.button>

              <p className="mt-5 text-xs text-white/75">
                Tap the wax seal to reveal your invitation
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Revealed Invitation Card */}
      <motion.div
        initial={{ opacity: 0, y: 26, scale: 0.97 }}
        animate={opened ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: 26, scale: 0.97 }}
        transition={{ duration: 0.85, delay: 0.15, ease: LUXURY_EASE }}
        className={`relative mx-auto max-w-3xl overflow-hidden rounded-[2rem] border-2 ${theme.border} ${theme.cardBg} ${theme.cardText} p-6 shadow-2xl sm:p-12`}
      >
        <BotanicalCorner className="pointer-events-none absolute right-2 top-2 h-28 w-28 text-[#C5AD82]/40" />
        <BotanicalCorner className="pointer-events-none absolute bottom-2 left-2 h-28 w-28 rotate-180 text-[#C5AD82]/35" />

        <div className="relative text-center">
          <div className={`inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.28em] ${theme.accent}`}>
            <Heart className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Together With Their Families</span>
          </div>

          <h1 className="font-cormorant mt-5 text-5xl font-semibold leading-tight sm:text-6xl">
            {card.groom_name}
            <span className={`mx-3 block font-serif text-3xl italic sm:inline ${theme.accent}`}>
              &amp;
            </span>
            {card.bride_name}
          </h1>

          <BotanicalDivider className="my-6" />

          <p className={`font-display mx-auto max-w-xl text-base italic leading-relaxed sm:text-lg ${theme.mutedText}`}>
            &ldquo;{card.invitation_message}&rdquo;
          </p>

          {/* Date, Time & Venue Pill Grid */}
          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            <div className={`rounded-2xl border ${theme.border} p-4 text-left`}>
              <p className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider ${theme.accent}`}>
                <Calendar className="h-4 w-4" /> Date &amp; Muhurtham
              </p>
              <p className="mt-1.5 text-base font-bold">{card.marriage_date}</p>
              <p className={`flex items-center gap-1 text-xs ${theme.mutedText}`}>
                <Clock className="h-3.5 w-3.5" /> {card.wedding_time}
              </p>
            </div>
            <div className={`rounded-2xl border ${theme.border} p-4 text-left`}>
              <p className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider ${theme.accent}`}>
                <MapPin className="h-4 w-4" /> Venue
              </p>
              <p className="mt-1.5 text-base font-bold">{card.venue_name}</p>
              <p className={`text-xs ${theme.mutedText}`}>{card.venue_address}</p>
            </div>
          </div>

          {/* Live Countdown Timer / Celebrated Keepsake Badge */}
          <div className={`mt-8 rounded-2xl border ${theme.border} p-5`}>
            {countdown.passed ? (
              <div className="space-y-2 py-2">
                <span className={`inline-flex items-center gap-1.5 rounded-full border ${theme.border} px-4 py-1 text-xs font-semibold uppercase tracking-widest ${theme.accent}`}>
                  <Heart className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Happily Celebrated • Permanent Keepsake
                </span>
                <p className={`text-xs ${theme.mutedText}`}>
                  Thank you for celebrating with {card.groom_name} &amp; {card.bride_name} on{' '}
                  {card.marriage_date}. This invitation memory remains open forever.
                </p>
              </div>
            ) : (
              <>
                <p className={`text-[11px] font-semibold uppercase tracking-[0.24em] ${theme.accent}`}>
                  Counting Down To The Big Day
                </p>
                <div className="font-dashboard mt-3 grid grid-cols-4 gap-2 sm:gap-4">
                  {[
                    { label: 'Days', val: countdown.days },
                    { label: 'Hours', val: countdown.hours },
                    { label: 'Minutes', val: countdown.minutes },
                    { label: 'Seconds', val: countdown.seconds },
                  ].map((item) => (
                    <div key={item.label} className={`rounded-xl border ${theme.border} py-3`}>
                      <p className="text-2xl font-bold sm:text-4xl">
                        {String(item.val).padStart(2, '0')}
                      </p>
                      <p className={`mt-1 text-[10px] uppercase tracking-widest ${theme.mutedText}`}>
                        {item.label}
                      </p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Event Schedule / Itinerary */}
          {card.schedule.length > 0 && (
            <div className="mt-8 text-left">
              <h3 className={`text-center font-display text-2xl font-semibold ${theme.accent}`}>
                Wedding Itinerary
              </h3>
              <div className="mt-4 space-y-3">
                {card.schedule.map((ev, idx) => (
                  <div
                    key={idx}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border ${theme.border} px-5 py-3.5`}
                  >
                    <div>
                      <p className="font-display text-lg font-semibold">{ev.title}</p>
                      {ev.description && (
                        <p className={`text-xs ${theme.mutedText}`}>{ev.description}</p>
                      )}
                    </div>
                    <span className={`font-dashboard rounded-full border ${theme.border} px-3.5 py-1 text-xs font-bold ${theme.accent}`}>
                      {ev.time}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Action Buttons: Google Maps & RSVP */}
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            {card.maps_url && (
              <a
                href={card.maps_url}
                target="_blank"
                rel="noreferrer"
                className={`inline-flex items-center gap-2 rounded-full px-6 py-3 text-xs font-bold uppercase tracking-wider shadow-md transition ${theme.btnClass}`}
              >
                <MapPin className="h-4 w-4" />
                Open Venue in Google Maps
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            {card.rsvp_phone && (
              <a
                href={`tel:${card.rsvp_phone}`}
                className={`inline-flex items-center gap-2 rounded-full border ${theme.border} px-6 py-3 text-xs font-bold uppercase tracking-wider transition hover:opacity-85`}
              >
                <Phone className="h-4 w-4" />
                RSVP: {card.rsvp_phone}
              </a>
            )}
          </div>

          <p className={`mt-8 flex items-center justify-center gap-1.5 text-xs ${theme.mutedText}`}>
            <Heart className="h-3.5 w-3.5 text-[#C5AD82]" />
            Crafted with Wedding Book
          </p>
        </div>
      </motion.div>
    </div>
  );
};

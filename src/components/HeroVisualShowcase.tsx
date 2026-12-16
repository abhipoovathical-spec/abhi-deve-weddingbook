import React, { useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion, useScroll, useTransform } from 'framer-motion';
import { ArrowRight, CheckCircle2, Heart, QrCode, ShieldCheck, Smartphone } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { t } from '../i18n/translations';
import { BotanicalCorner, BotanicalDivider, BotanicalSprig } from './BotanicalDecor';
import { LUXURY_EASE } from './PageTransition';

export const HeroVisualShowcase: React.FC = () => {
  const { language } = useAuth();
  const sectionRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end start'],
  });
  // Subtle GPU-friendly scroll parallax on decorative botanicals and preview frame
  const sprigY = useTransform(scrollYProgress, [0, 1], [0, 42]);
  const cardY = useTransform(scrollYProgress, [0, 1], [0, -18]);

  return (
    <section
      id="showcase-top"
      ref={sectionRef}
      className="botanical-ivory-bg relative overflow-hidden border-b border-[#E4DFD2] pb-20 pt-28 text-[#34372F] sm:pb-28 sm:pt-36"
    >
      {/* Subtle 4K-sharp Botanical SVG Parallax Accents */}
      <motion.div
        style={{ y: sprigY }}
        className="pointer-events-none absolute -left-8 top-24 opacity-45"
      >
        <BotanicalSprig className="h-24 w-60 text-[#899889]" />
      </motion.div>
      <motion.div
        style={{ y: sprigY }}
        className="pointer-events-none absolute -right-8 top-32 rotate-180 opacity-40"
      >
        <BotanicalSprig className="h-24 w-60 text-[#777B55]" />
      </motion.div>

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 2xl:max-w-[1440px] min-[2400px]:max-w-[1680px]">
        {/* Top Botanical Editorial Masthead */}
        <motion.div
          initial={{ opacity: 0, y: 20, filter: 'blur(4px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.75, ease: LUXURY_EASE }}
          className="mx-auto max-w-3xl text-center"
        >
          <p className="inline-flex max-w-full flex-wrap items-center justify-center gap-2 rounded-full border border-[#E4DFD2] bg-white px-3.5 py-1.5 text-[10px] font-medium uppercase tracking-[0.18em] text-[#667765] shadow-sm sm:px-4 sm:text-[11px] sm:tracking-[0.24em]">
            <Heart className="h-3.5 w-3.5 shrink-0 text-[#C5AD82]" strokeWidth={1.75} />
            <span>{t(language, 'tagline')}</span>
          </p>

          <h1 className="font-cormorant fluid-hero-title mt-6 font-semibold tracking-tight text-[#34372F]">
            {t(language, 'heroHeadline')}
          </h1>

          <BotanicalDivider className="mt-5" />

          <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-[#77776F] sm:text-base">
            {t(language, 'heroDesc')}
          </p>

          <div className="mt-8 flex flex-col items-center gap-3.5 sm:gap-4">
            <Link
              to="/register"
              className="group inline-flex items-center justify-center gap-2 rounded-full border border-[#667765] bg-[#667765] px-8 py-3.5 text-xs font-semibold uppercase tracking-[0.16em] text-white shadow-sage transition duration-300 hover:-translate-y-0.5 hover:border-[#777B55] hover:bg-[#777B55]"
            >
              {t(language, 'createBookBtn')}
              <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
            </Link>

            <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
              <a
                href="#how-it-works"
                className="inline-flex items-center justify-center gap-2 rounded-full border border-[#E4DFD2] bg-white px-6 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-[#34372F] shadow-sm transition duration-300 hover:-translate-y-0.5 hover:border-[#899889] hover:text-[#667765]"
              >
                {t(language, 'exploreBtn')}
              </a>
              <Link
                to="/login"
                className="inline-flex items-center justify-center gap-2 rounded-full border border-[#C5AD82] bg-[#F1EEE5] px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#34372F] transition duration-300 hover:-translate-y-0.5 hover:bg-white"
              >
                <QrCode className="h-4 w-4 text-[#667765]" />
                Couple &amp; Admin Login
              </Link>
            </div>
          </div>
        </motion.div>

        {/* Two-Column Luxury Botanical Showcase (Preserving existing structure) */}
        <motion.div
          style={{ y: cardY }}
          initial={{ opacity: 0, y: 26 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.85, delay: 0.15, ease: LUXURY_EASE }}
          className="mt-14 grid items-stretch gap-8 lg:grid-cols-12"
        >
          {/* Left Panel: Arched Botanical Wedding Invitation Card */}
          <div className="relative flex min-w-0 flex-col justify-between overflow-hidden rounded-3xl border border-[#E4DFD2] bg-white p-5 shadow-botanical transition duration-500 hover:shadow-sage sm:p-9 lg:col-span-5">
            <BotanicalCorner className="pointer-events-none absolute right-0 top-0 h-24 w-24 text-[#899889]/35 sm:h-28 sm:w-28" />

            <div className="relative flex flex-wrap items-center justify-between gap-2 text-[10px] font-medium uppercase tracking-[0.2em] text-[#777B55] sm:tracking-[0.26em]">
              <span>Together With Their Families</span>
              <span className="font-dashboard">WB-2026-XXXX</span>
            </div>

            <div className="my-6 flex flex-col items-center text-center sm:my-7">
              <div className="relative w-full max-w-[290px] overflow-hidden rounded-t-full border border-[#E4DFD2] bg-[#F8F6EF] px-6 pb-7 pt-9 shadow-inner transition duration-500 hover:border-[#C5AD82] sm:px-9 sm:pb-8 sm:pt-11">
                <p className="font-cormorant text-4xl font-semibold tracking-wide text-[#34372F] sm:text-5xl">
                  Bride
                </p>
                <p className="font-cormorant my-1 text-3xl italic text-[#C5AD82]">&amp;</p>
                <p className="font-cormorant text-4xl font-semibold tracking-wide text-[#34372F] sm:text-5xl">
                  Groom
                </p>
                <p className="font-dashboard mt-5 text-[11px] font-medium uppercase tracking-[0.24em] text-[#77776F]">
                  DD . MM . YYYY
                </p>
                <p className="font-display mt-1 text-sm italic text-[#667765]">
                  Your Wedding Venue • City
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E4DFD2] bg-[#F1EEE5] px-3.5 py-3 sm:px-4">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#C5AD82]/60 bg-white text-[#667765] sm:h-11 sm:w-11">
                  <QrCode className="h-5 w-5 sm:h-6 sm:w-6" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#34372F]">
                    Scan to Register Your Gift
                  </p>
                  <p className="font-dashboard truncate text-[11px] text-[#77776F]">
                    weddingbook.in/w/bride-groom
                  </p>
                </div>
              </div>
              <Link
                to="/register"
                className="shrink-0 rounded-full border border-[#667765] bg-[#667765] px-3.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#777B55]"
              >
                Create
              </Link>
            </div>
          </div>

          {/* Right Panel: Crisp White + Sage Botanical Editorial Preview */}
          <div className="min-w-0 overflow-hidden rounded-3xl border border-[#E4DFD2] bg-white text-[#34372F] shadow-botanical transition duration-500 hover:shadow-sage lg:col-span-7">
            <div className="grid h-full md:grid-cols-12">
              {/* Crisp White Ledger Band */}
              <div className="flex min-w-0 flex-col justify-between bg-white p-5 sm:p-9 md:col-span-7">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#777B55]">
                    Live Celebration Registry
                  </p>
                  <h2 className="font-display mt-2 text-2xl font-semibold text-[#34372F] sm:text-3xl">
                    The Blessings Ledger
                  </h2>
                  <p className="mt-1 text-xs text-[#77776F]">
                    Every rupee paid directly to your UPI ID &amp; verified via AI OCR + gift photos.
                  </p>
                </div>

                {/* Clean Non-Demo Dashboard Metric Placeholders */}
                <div className="font-dashboard my-5 grid grid-cols-3 gap-2 border-y border-[#E4DFD2] py-4 text-center sm:my-6 sm:gap-3 sm:py-5">
                  <div className="min-w-0">
                    <p className="text-lg font-semibold text-[#34372F] sm:text-xl">
                      ₹ —
                    </p>
                    <p className="mt-1 text-[9px] uppercase tracking-[0.14em] text-[#77776F] sm:text-[10px] sm:tracking-[0.18em]">
                      Verified UPI
                    </p>
                  </div>
                  <div className="min-w-0 border-x border-[#E4DFD2] px-1">
                    <p className="text-lg font-semibold text-[#34372F] sm:text-xl">
                      Live
                    </p>
                    <p className="mt-1 text-[9px] uppercase tracking-[0.14em] text-[#77776F] sm:text-[10px] sm:tracking-[0.18em]">
                      Guests
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-lg font-semibold text-[#34372F] sm:text-xl">
                      HD
                    </p>
                    <p className="mt-1 text-[9px] uppercase tracking-[0.14em] text-[#77776F] sm:text-[10px] sm:tracking-[0.18em]">
                      Gift Photos
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {[
                    { name: 'Guest Blessing', detail: 'UPI • Server Verified', val: 'Verified' },
                    {
                      name: 'Physical Gift Entry',
                      detail: 'Gift Details + Photo',
                      val: 'Recorded',
                    },
                    { name: 'Family Contribution', detail: 'UPI • Instant Receipt', val: 'Saved' },
                  ].map((row) => (
                    <div
                      key={row.name}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-3 py-2.5 transition duration-300 hover:border-[#899889] sm:px-3.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-[#34372F]">{row.name}</p>
                        <p className="truncate text-[11px] text-[#77776F]">{row.detail}</p>
                      </div>
                      <span className="font-dashboard inline-flex shrink-0 items-center gap-1 rounded-full bg-[#667765] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                        <CheckCircle2 className="h-3 w-3 text-[#C5AD82]" />
                        {row.val}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Sage Green Smartphone Preview Side */}
              <div className="botanical-sage-gradient flex flex-col justify-between p-6 text-white md:col-span-5">
                <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.22em] text-[#F1EEE5]">
                  <span>Guest Mobile</span>
                  <ShieldCheck className="h-4 w-4 text-[#C5AD82]" />
                </div>

                <div className="my-5 rounded-[1.8rem] border-4 border-[#F1EEE5]/30 bg-[#F8F6EF] p-4 text-[#34372F] shadow-2xl transition duration-500 hover:scale-[1.02]">
                  <div className="mx-auto mb-3 h-1 w-12 rounded-full bg-[#E4DFD2]" />
                  <p className="text-center text-[9px] font-medium uppercase tracking-[0.2em] text-[#777B55]">
                    English • മലയാളം • हिन्दी
                  </p>
                  <p className="font-cormorant mt-2 text-center text-2xl font-semibold text-[#34372F]">
                    Bride &amp; Groom
                  </p>
                  <div className="font-dashboard mt-4 grid grid-cols-2 gap-2 text-center text-[11px]">
                    <div className="rounded-xl border border-[#899889] bg-white py-2 font-semibold text-[#667765]">
                      UPI Gift
                    </div>
                    <div className="rounded-xl border border-[#E4DFD2] bg-[#F1EEE5] py-2 font-semibold text-[#34372F]">
                      Photo Gift
                    </div>
                  </div>
                  <div className="mt-3 rounded-xl bg-[#667765] py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-white">
                    Contribute Now
                  </div>
                </div>

                <div className="flex items-center justify-center gap-2 text-[11px] text-[#F1EEE5]">
                  <Smartphone className="h-3.5 w-3.5 text-[#C5AD82]" />
                  <span>Zero App Download Needed</span>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
};

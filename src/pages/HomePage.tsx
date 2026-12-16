import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  FileSpreadsheet,
  Heart,
  HeartHandshake,
  IndianRupee,
  Lock,
  MapPin,
  QrCode,
  Share2,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { HeroVisualShowcase } from '../components/HeroVisualShowcase';
import { BotanicalDivider } from '../components/BotanicalDecor';
import { LUXURY_EASE, LuxuryReveal } from '../components/PageTransition';

const faqs = [
  {
    q: 'Do wedding guests need to download an app or create an account?',
    a: 'No! Guests simply scan your Wedding QR code with their phone camera or Google Lens. It opens directly in their mobile browser and takes under 30 seconds.',
  },
  {
    q: 'How do guests pay via UPI, and is there any gateway fee?',
    a: 'There is 0% gateway or platform commission. Guests pay directly to your personal UPI ID (Paytm, Google Pay, PhonePe) via dynamic UPI intent/QR, then upload their payment screenshot. Our Gemini AI OCR verifies the exact paid amount, status, and unique 12-digit UTR number.',
  },
  {
    q: 'Can elderly relatives or guests in Kerala use it easily in Malayalam?',
    a: 'Yes! The guest QR page has large buttons, minimal fields, and a one-tap language selector supporting English, Malayalam (മലയാളം), and Hindi (हिन्दी).',
  },
  {
    q: 'Can parents or trusted family members also view the gift list?',
    a: 'Yes. From Wedding Settings, the couple can invite trusted family members by email with either Viewer (read-only) or Administrator access, and revoke access anytime.',
  },
  {
    q: 'Can we export everything after the wedding?',
    a: 'Yes. You can download your Complete Guest List (Excel), Monetary Contribution Report (Excel & PDF), Physical Gift Report (PDF), and a beautifully formatted Complete Wedding Gift Book PDF.',
  },
];

export const HomePage: React.FC = () => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const { user } = useAuth();
  const location = useLocation();

  useEffect(() => {
    if (!location.hash) return;
    const timer = setTimeout(() => {
      const target = document.querySelector(location.hash);
      if (!target) return;
      const header = document.querySelector('header');
      const headerHeight = header ? header.getBoundingClientRect().height : 72;
      const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - headerHeight - 8);
      window.scrollTo({ top, behavior: 'smooth' });
    }, 100);
    return () => clearTimeout(timer);
  }, [location.hash]);

  return (
    <div className="min-h-screen bg-[#F8F6EF] text-[#34372F]">
      <Navbar />

      {/* Luxury Botanical Showcase */}
      <HeroVisualShowcase />

      {/* Animated Shareable Wedding Card Section */}
      <section id="wedding-cards" className="border-b border-[#E4DFD2] bg-white py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 2xl:max-w-[1440px] min-[2400px]:max-w-[1680px]">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <LuxuryReveal className="lg:col-span-6">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C5AD82] bg-[#F8F6EF] px-4 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#667765]">
                <Heart className="h-3.5 w-3.5 text-[#C5AD82]" strokeWidth={1.75} />
                New Feature • Animated Wedding Invitations
              </span>
              <h2 className="font-display fluid-section-title mt-4 font-semibold text-[#34372F]">
                Animated Shareable Wedding Card Creator
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[#77776F] sm:text-base">
                Design a luxury digital wedding invitation in minutes with your wedding date,
                Muhurtham &amp; reception itinerary, Google Maps venue link, and RSVP contact. Share
                one unique link on WhatsApp — guests tap a golden wax seal to unfold your
                animated invitation with floating petals and a live countdown timer.
              </p>
              <div className="mt-6 grid grid-cols-1 gap-3 text-xs text-[#34372F] sm:grid-cols-3">
                <div className="rounded-2xl border border-[#E4DFD2] bg-[#F8F6EF] p-3.5">
                  <Calendar className="h-4 w-4 text-[#667765]" />
                  <p className="mt-1.5 font-semibold">Live Countdown &amp; Itinerary</p>
                </div>
                <div className="rounded-2xl border border-[#E4DFD2] bg-[#F8F6EF] p-3.5">
                  <MapPin className="h-4 w-4 text-[#667765]" />
                  <p className="mt-1.5 font-semibold">Google Maps &amp; RSVP</p>
                </div>
                <div className="rounded-2xl border border-[#E4DFD2] bg-[#F8F6EF] p-3.5">
                  <Share2 className="h-4 w-4 text-[#667765]" />
                  <p className="mt-1.5 font-semibold">1-Tap WhatsApp Share</p>
                </div>
              </div>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link
                  to={user ? '/cards' : '/login'}
                  className="group inline-flex items-center gap-2 rounded-full bg-[#667765] px-7 py-3.5 text-xs font-bold uppercase tracking-[0.16em] text-white shadow-sage transition duration-300 hover:-translate-y-0.5 hover:bg-[#777B55]"
                >
                  {user ? 'Open Wedding Card Creator' : 'Sign In to Create Card'}
                  <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
                </Link>
                {!user && (
                  <Link
                    to="/register"
                    className="inline-flex items-center gap-2 rounded-full border border-[#E4DFD2] bg-[#F8F6EF] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#34372F] transition hover:border-[#899889]"
                  >
                    Create Couple Account
                  </Link>
                )}
              </div>
            </LuxuryReveal>

            <LuxuryReveal delay={0.1} className="lg:col-span-6">
              <div className="botanical-sage-gradient relative overflow-hidden rounded-3xl border-2 border-[#C5AD82] p-7 text-center text-white shadow-sage sm:p-10">
                <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[#F1EEE5]">
                  Royal Gold • Floral Pastel • Traditional
                </p>
                <div className="mx-auto mt-5 max-w-xs rounded-2xl border border-[#C5AD82]/60 bg-[#34372F]/25 p-6 backdrop-blur-md">
                  <p className="font-cormorant text-3xl font-semibold">Bride &amp; Groom</p>
                  <p className="mt-1 text-xs text-[#F1EEE5]/85">Wax-Sealed Curtain Reveal</p>
                  <div className="mx-auto mt-4 flex h-16 w-16 items-center justify-center rounded-full border-2 border-white/40 bg-[#C5AD82] font-cormorant text-sm font-bold text-[#34372F] shadow-lg">
                    B &amp; G
                  </div>
                  <p className="mt-3 text-[11px] uppercase tracking-widest text-[#C5AD82]">
                    Tap Seal to Open
                  </p>
                </div>
              </div>
            </LuxuryReveal>
          </div>
        </div>
      </section>

      {/* 1. How It Works — Cream Band */}
      <section id="how-it-works" className="botanical-cream-band py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 2xl:max-w-[1440px] min-[2400px]:max-w-[1680px]">
          <LuxuryReveal className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E4DFD2] bg-white px-4 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#667765]">
              <Heart className="h-3.5 w-3.5 text-[#C5AD82]" strokeWidth={1.75} />
              Simple 4-Step Flow
            </span>
            <h2 className="font-display mt-4 text-4xl font-semibold text-[#34372F] sm:text-5xl">
              How Wedding Book Works
            </h2>
            <BotanicalDivider className="mt-4" />
            <p className="mt-4 text-sm text-[#77776F] sm:text-base">
              Designed so couples set up in 2 minutes and guests of every generation can contribute effortlessly.
            </p>
          </LuxuryReveal>

          <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                step: '01',
                icon: UserPlus,
                title: 'Create Your Wedding Profile',
                desc: 'Add couple names, wedding date, venue, photo, and welcome message to generate your unique Wedding ID.',
              },
              {
                step: '02',
                icon: QrCode,
                title: 'Upload Your UPI QR Code',
                desc: 'Upload your personal GPay, PhonePe, or Paytm payment QR code and generate your shareable event QR link or printable standee.',
              },
              {
                step: '03',
                icon: IndianRupee,
                title: 'Guests Scan, Pay & Submit',
                desc: 'Guests scan the event QR, enter their gift amount, pay directly via your uploaded UPI scanner, and log physical gifts with photos — no login needed.',
              },
              {
                step: '04',
                icon: BookOpenCheck,
                title: 'View in Your Digital Wedding Book',
                desc: 'Track verified totals, browse your gift photo gallery, share access with family, and export Excel or PDF keepsake books.',
              },
            ].map((item, idx) => (
              <motion.div
                key={item.step}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-60px' }}
                transition={{ duration: 0.55, delay: idx * 0.08, ease: LUXURY_EASE }}
                className="group relative rounded-3xl border border-[#E4DFD2] bg-white p-7 shadow-sm transition duration-300 hover:-translate-y-1.5 hover:border-[#899889] hover:shadow-botanical"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#667765] text-[#F8F6EF] transition duration-300 group-hover:scale-105 group-hover:bg-[#777B55]">
                    <item.icon className="h-5 w-5" />
                  </div>
                  <span className="font-cormorant text-3xl font-semibold text-[#C5AD82]">
                    {item.step}
                  </span>
                </div>
                <h3 className="font-display mt-5 text-2xl font-semibold text-[#34372F]">
                  {item.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[#77776F]">{item.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Main Features — Deep Sage Botanical Band */}
      <section
        id="features"
        className="botanical-sage-gradient border-y border-[#E4DFD2] py-24 text-[#F8F6EF]"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 2xl:max-w-[1440px] min-[2400px]:max-w-[1680px]">
          <LuxuryReveal className="mx-auto max-w-2xl text-center">
            <span className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#F1EEE5]">
              Built for Indian Celebrations
            </span>
            <h2 className="font-display mt-3 text-4xl font-semibold text-white sm:text-5xl">
              Everything You Need to Preserve Every Blessing
            </h2>
          </LuxuryReveal>

          <div className="mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: BookOpenCheck,
                title: 'Digital Gift Records',
                desc: 'Organize every guest name, address, mobile, cash contribution, and physical gift in one searchable registry.',
              },
              {
                icon: ShieldCheck,
                title: '0%-Fee Direct UPI + AI OCR',
                desc: 'Guests pay straight into your personal UPI ID with zero commission, verified automatically via AI receipt OCR & unique UTR checks.',
              },
              {
                icon: Camera,
                title: 'Gift Photo Uploads',
                desc: 'Guests snap photos of lamps, sarees, silver, or boxed gifts right from their phone so you always remember who gave what.',
              },
              {
                icon: QrCode,
                title: 'Unique Wedding QR & Poster',
                desc: 'Instant personalized URL (e.g., /w/rahul-priya) and printable reception standee posters with safe QR regeneration.',
              },
              {
                icon: Lock,
                title: 'Secure Couple Dashboard',
                desc: 'Row-level privacy ensures only the couple and invited family members can view private guest records and analytics.',
              },
              {
                icon: FileSpreadsheet,
                title: 'Downloadable Reports',
                desc: 'One-click Excel guest lists, monetary ledgers, physical gift registers, and printable Wedding Gift Book PDFs.',
              },
            ].map((feat, idx) => (
              <motion.div
                key={feat.title}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-50px' }}
                transition={{ duration: 0.5, delay: idx * 0.06, ease: LUXURY_EASE }}
                className="group rounded-3xl border border-white/25 bg-white/10 p-7 backdrop-blur-md transition duration-300 hover:-translate-y-1 hover:border-[#C5AD82] hover:bg-white/15"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#C5AD82]/60 bg-[#F8F6EF] text-[#667765] transition-transform duration-300 group-hover:scale-105">
                  <feat.icon className="h-5 w-5" />
                </div>
                <h3 className="font-display mt-5 text-2xl font-semibold text-white">
                  {feat.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#F1EEE5]/90">{feat.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Why Wedding Book? — Warm Ivory Contrast Section */}
      <section className="bg-[#F8F6EF] py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 2xl:max-w-[1440px] min-[2400px]:max-w-[1680px]">
          <div className="grid items-center gap-10 lg:grid-cols-2">
            <LuxuryReveal>
              <span className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#777B55]">
                Why Wedding Book?
              </span>
              <h2 className="font-display mt-3 text-4xl font-semibold text-[#34372F] sm:text-5xl">
                From Fragile Paper Notebooks to a Timeless Digital Heirloom
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[#77776F] sm:text-base">
                At every Indian wedding, a family member sits at the gift counter juggling envelopes,
                handwriting names in a spiral notebook, and guessing which wrapped box came from which
                relative. Months later, pages tear, ink fades, and totals never quite match.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link
                  to="/register"
                  className="group inline-flex items-center gap-2 rounded-full bg-[#667765] px-7 py-3.5 text-xs font-bold uppercase tracking-[0.16em] text-white shadow-sage transition duration-300 hover:-translate-y-0.5 hover:bg-[#777B55]"
                >
                  Switch to Digital Today
                  <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 rounded-full border border-[#E4DFD2] bg-white px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#34372F] transition duration-300 hover:border-[#899889] hover:text-[#667765]"
                >
                  Couple Sign In
                </Link>
              </div>
            </LuxuryReveal>

            <div className="grid gap-5 sm:grid-cols-2">
              <LuxuryReveal delay={0.08}>
                <div className="h-full rounded-3xl border border-[#E4DFD2] bg-white p-7 shadow-sm">
                  <div className="flex items-center gap-2 text-[#777B55]">
                    <AlertTriangle className="h-5 w-5" />
                    <h3 className="font-display text-xl font-semibold text-[#34372F]">
                      Traditional Notebooks
                    </h3>
                  </div>
                  <ul className="mt-4 space-y-3 text-sm text-[#77776F]">
                    <li>• Misplaced, torn, or water-damaged pages</li>
                    <li>• Illegible handwriting &amp; missing addresses</li>
                    <li>• No record of which gift box belonged to whom</li>
                    <li>• Long queues at the reception gift desk</li>
                    <li>• Manual calculator errors when tallying cash</li>
                  </ul>
                </div>
              </LuxuryReveal>

              <LuxuryReveal delay={0.16}>
                <div className="botanical-sage-gradient h-full rounded-3xl border border-[#C5AD82]/60 p-7 text-white shadow-sage">
                  <div className="flex items-center gap-2 text-[#F1EEE5]">
                    <HeartHandshake className="h-5 w-5 text-[#C5AD82]" />
                    <h3 className="font-display text-xl font-semibold text-white">
                      Wedding Book Botanical
                    </h3>
                  </div>
                  <ul className="mt-4 space-y-3 text-sm text-[#F8F6EF]/95">
                    <li>• Permanently backed up &amp; accessible anywhere</li>
                    <li>• Clean guest directory in English, Malayalam &amp; Hindi</li>
                    <li>• High-res photographs attached to every physical gift</li>
                    <li>• Instant QR scan &amp; UPI payment from guest’s seat</li>
                    <li>• AI-verified Direct UPI totals + 1-click PDF/Excel export</li>
                  </ul>
                </div>
              </LuxuryReveal>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Pricing Plans — Cream Band */}
      <section id="pricing" className="botanical-cream-band border-y border-[#E4DFD2] py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 2xl:max-w-[1440px] min-[2400px]:max-w-[1680px]">
          <LuxuryReveal className="mx-auto max-w-2xl text-center">
            <span className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#777B55]">
              Transparent Wedding Pricing
            </span>
            <h2 className="font-display mt-3 text-4xl font-semibold text-[#34372F] sm:text-5xl">
              One Simple Celebration Plan. Zero Hidden Fees.
            </h2>
            <BotanicalDivider className="mt-4" />
          </LuxuryReveal>

          <div className="mt-14 grid gap-8 lg:grid-cols-3">
            {[
              {
                name: 'Starter',
                price: 'Free',
                subtitle: 'Ideal for intimate engagements & housewarmings',
                features: [
                  'Unique Wedding URL & QR Code',
                  'Up to 50 guest submissions',
                  'Physical gift registration',
                  'English & Malayalam guest view',
                  'CSV/Excel guest export',
                ],
                featured: false,
              },
              {
                name: 'Royal Wedding',
                price: '₹1,999',
                subtitle: 'Most popular for Indian & Kerala weddings',
                features: [
                  'Unlimited guests, gifts & photos',
                  '0%-fee Direct UPI + AI OCR verified contributions',
                  'Printable Reception QR Poster PDF',
                  'English, Malayalam & Hindi guest view',
                  'Family member access (Viewer & Admin)',
                  'Complete Wedding Gift Book PDF & Excel',
                ],
                featured: true,
              },
              {
                name: 'Heritage Suite',
                price: '₹4,999',
                subtitle: 'For multi-day weddings & multiple receptions',
                features: [
                  'Everything in Royal Wedding',
                  'Dedicated wedding concierge support',
                  'Custom slug & multi-event QR posters',
                  'Priority UPI & wedding setup assistance',
                  'Lifetime cloud archive guarantee',
                ],
                featured: false,
              },
            ].map((plan, idx) => (
              <motion.div
                key={plan.name}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-50px' }}
                transition={{ duration: 0.55, delay: idx * 0.08, ease: LUXURY_EASE }}
                className={`relative flex flex-col justify-between rounded-3xl p-8 transition duration-300 hover:-translate-y-1 ${
                  plan.featured
                    ? 'botanical-sage-gradient border-2 border-[#C5AD82] text-white shadow-sage lg:-translate-y-2'
                    : 'border border-[#E4DFD2] bg-white text-[#34372F] shadow-sm'
                }`}
              >
                {plan.featured && (
                  <span className="absolute -top-3.5 left-8 rounded-full border border-[#E4DFD2] bg-[#C5AD82] px-4 py-1 text-[11px] font-bold uppercase tracking-widest text-[#34372F]">
                    Recommended
                  </span>
                )}
                <div>
                  <h3 className="font-display text-3xl font-semibold">{plan.name}</h3>
                  <p
                    className={`mt-1 text-sm ${
                      plan.featured ? 'text-[#F1EEE5]/90' : 'text-[#77776F]'
                    }`}
                  >
                    {plan.subtitle}
                  </p>
                  <p className="font-dashboard mt-6 text-5xl font-semibold">
                    {plan.price}
                    {plan.price !== 'Free' && (
                      <span
                        className={`ml-2 font-sans text-xs font-normal ${
                          plan.featured ? 'text-[#F1EEE5]/80' : 'text-[#77776F]'
                        }`}
                      >
                        / per wedding
                      </span>
                    )}
                  </p>

                  <ul className="mt-6 space-y-3 text-sm">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-start gap-2.5">
                        <Check
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            plan.featured ? 'text-[#C5AD82]' : 'text-[#667765]'
                          }`}
                        />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  to="/register"
                  className={`mt-8 block rounded-full py-3.5 text-center text-xs font-bold uppercase tracking-[0.16em] transition duration-300 ${
                    plan.featured
                      ? 'bg-[#F8F6EF] text-[#34372F] hover:bg-white'
                      : 'border border-[#667765] bg-[#667765] text-white hover:bg-[#777B55]'
                  }`}
                >
                  Choose {plan.name}
                </Link>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Frequently Asked Questions — Warm Ivory Section */}
      <section className="bg-[#F8F6EF] py-24">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <LuxuryReveal className="text-center">
            <span className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#777B55]">
              Questions &amp; Answers
            </span>
            <h2 className="font-display mt-3 text-4xl font-semibold text-[#34372F] sm:text-5xl">
              Frequently Asked Questions
            </h2>
          </LuxuryReveal>

          <div className="mt-12 space-y-3">
            {faqs.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="overflow-hidden rounded-2xl border border-[#E4DFD2] bg-white transition duration-300 hover:border-[#899889]"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between px-6 py-4 text-left"
                  >
                    <span className="font-display text-lg font-semibold text-[#34372F] sm:text-xl">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`h-5 w-5 shrink-0 text-[#667765] transition-transform duration-300 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.3, ease: LUXURY_EASE }}
                        className="overflow-hidden"
                      >
                        <div className="border-t border-[#E4DFD2] bg-[#F8F6EF]/60 px-6 pb-5 pt-3 text-sm leading-relaxed text-[#77776F]">
                          {item.a}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
};

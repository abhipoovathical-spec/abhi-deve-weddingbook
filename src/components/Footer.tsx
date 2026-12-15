import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { BookHeart, Mail, MapPin, Phone, ShieldCheck, X } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { BotanicalSprig } from './BotanicalDecor';
import { LUXURY_EASE } from './PageTransition';

export const Footer: React.FC = () => {
  const [modal, setModal] = useState<'privacy' | 'terms' | 'support' | null>(null);
  const [issueForm, setIssueForm] = useState({
    reporterEmail: '',
    weddingCode: '',
    subject: '',
    description: '',
  });
  const [issueStatus, setIssueStatus] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  const submitIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setIssueStatus('');
    try {
      const res = await apiFetch<{ message: string }>('/api/public/issues', {
        method: 'POST',
        body: JSON.stringify(issueForm),
      });
      setIssueStatus(res.message);
      setIssueForm({ reporterEmail: '', weddingCode: '', subject: '', description: '' });
    } catch (err) {
      setIssueStatus(err instanceof Error ? err.message : 'Failed to submit report');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer className="relative overflow-hidden border-t border-[#E4DFD2] bg-[#667765] text-[#F8F6EF]">
      <div className="pointer-events-none absolute -right-10 top-6 opacity-20">
        <BotanicalSprig className="h-28 w-72 text-[#F8F6EF]" />
      </div>

      <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 2xl:max-w-[1440px] min-[2400px]:max-w-[1680px]">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#C5AD82]/60 bg-[#F8F6EF] text-[#667765]">
                <BookHeart className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-cormorant text-2xl font-semibold tracking-wide text-white">
                  Wedding Book
                </h3>
                <p className="text-[11px] uppercase tracking-[0.2em] text-[#F1EEE5]">
                  Every Gift Has a Story. Every Memory Deserves a Place.
                </p>
              </div>
            </div>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-[#F8F6EF]/85">
              Crafted for modern Indian weddings — from intimate Kerala celebrations to grand
              botanical receptions. Preserve every blessing, UPI contribution, and physical gift
              photograph securely in one timeless digital keepsake.
            </p>

            {/* Developer Details required by prompt */}
            <div className="mt-6 inline-flex flex-wrap items-center gap-3 rounded-xl border border-[#C5AD82]/50 bg-[#F8F6EF]/10 px-4 py-2.5 text-xs backdrop-blur-sm">
              <span className="font-semibold uppercase tracking-widest text-[#C5AD82]">
                Developer
              </span>
              <span className="font-bold text-white">ABHINAND</span>
              <span className="text-white/40">|</span>
              <a
                href="mailto:abhipvkl@gmail.com"
                className="inline-flex items-center gap-1.5 text-[#F8F6EF] underline-offset-4 hover:text-[#C5AD82] hover:underline"
              >
                <Mail className="h-3.5 w-3.5 text-[#C5AD82]" />
                abhipvkl@gmail.com
              </a>
            </div>
          </div>

          <div>
            <h4 className="font-display text-lg font-semibold text-white">Platform</h4>
            <ul className="mt-4 space-y-2.5 text-sm text-[#F8F6EF]/85">
              <li>
                <Link to="/register" className="transition hover:text-[#C5AD82]">
                  Create Wedding Book
                </Link>
              </li>
              <li>
                <Link to="/login" className="transition hover:text-[#C5AD82]">
                  Couple &amp; Admin Login
                </Link>
              </li>
              <li>
                <Link to="/cards" className="transition hover:text-[#C5AD82]">
                  Wedding Card Creator
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setModal('support')}
                  className="transition hover:text-[#C5AD82]"
                >
                  Report an Issue / Support
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-display text-lg font-semibold text-white">Contact &amp; Legal</h4>
            <ul className="mt-4 space-y-2.5 text-sm text-[#F8F6EF]/85">
              <li className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-[#C5AD82]" />
                <a href="mailto:abhipvkl@gmail.com" className="hover:text-[#C5AD82]">
                  abhipvkl@gmail.com
                </a>
              </li>
              <li className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-[#C5AD82]" />
                <a href="tel:+918590172882" className="hover:text-[#C5AD82]">
                  +91 85901 72882 (Support)
                </a>
              </li>
              <li className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#C5AD82]" />
                <span>Kochi, Kerala, India</span>
              </li>
              <li className="pt-2">
                <button
                  type="button"
                  onClick={() => setModal('privacy')}
                  className="mr-4 text-xs text-[#F1EEE5]/80 underline-offset-4 hover:text-[#C5AD82] hover:underline"
                >
                  Privacy Policy
                </button>
                <button
                  type="button"
                  onClick={() => setModal('terms')}
                  className="text-xs text-[#F1EEE5]/80 underline-offset-4 hover:text-[#C5AD82] hover:underline"
                >
                  Terms &amp; Conditions
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-3 border-t border-white/20 pt-6 text-xs text-[#F1EEE5]/80 sm:flex-row">
          <p>
            © {new Date().getFullYear()} Wedding Book. Designed &amp; Developed by{' '}
            <strong className="text-white">ABHINAND</strong> (abhipvkl@gmail.com).
          </p>
          <div className="flex items-center gap-1.5 text-[#F1EEE5]/90">
            <ShieldCheck className="h-4 w-4 text-[#C5AD82]" />
            <span>Server-Verified UPI • Private Couple Access • Row-Level Security</span>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {modal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#34372F]/60 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.3, ease: LUXURY_EASE }}
              className="relative max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#E4DFD2] bg-[#F8F6EF] p-6 text-[#34372F] shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setModal(null)}
                className="absolute right-4 top-4 rounded-full p-1.5 text-[#77776F] transition hover:bg-[#F1EEE5]"
              >
                <X className="h-5 w-5" />
              </button>

              {modal === 'privacy' && (
                <div>
                  <h3 className="font-display text-2xl font-bold text-[#34372F]">Privacy Policy</h3>
                  <div className="mt-4 space-y-3 text-sm leading-relaxed text-[#77776F]">
                    <p>
                      Wedding Book treats every family’s guest records, addresses, phone numbers,
                      photographs, and gift totals as strictly private.
                    </p>
                    <p>
                      Only the wedding couple and family members explicitly invited by the couple can
                      view private guest submissions. Platform administrators monitor platform health
                      without unrestricted access to private guest data.
                    </p>
                    <p>
                      We never store UPI PINs, bank passwords, or card numbers. Monetary payments are
                      processed and verified server-side via Razorpay APIs and signed webhooks.
                    </p>
                  </div>
                </div>
              )}

              {modal === 'terms' && (
                <div>
                  <h3 className="font-display text-2xl font-bold text-[#34372F]">
                    Terms &amp; Conditions
                  </h3>
                  <div className="mt-4 space-y-3 text-sm leading-relaxed text-[#77776F]">
                    <p>
                      Couples are responsible for ensuring accurate wedding profile details and UPI
                      configuration before distributing their Wedding QR code.
                    </p>
                    <p>
                      All verified monetary contributions are confirmed solely through server-side
                      Razorpay verification. Screenshots uploaded by guests serve only as optional
                      supporting evidence.
                    </p>
                    <p>
                      For assistance or account inquiries, contact developer ABHINAND at{' '}
                      <a href="mailto:abhipvkl@gmail.com" className="font-medium text-[#667765] underline">
                        abhipvkl@gmail.com
                      </a>
                      .
                    </p>
                  </div>
                </div>
              )}

              {modal === 'support' && (
                <div>
                  <h3 className="font-display text-2xl font-bold text-[#34372F]">
                    Report an Issue / Support
                  </h3>
                  <p className="mt-1 text-xs text-[#77776F]">
                    Need help with a wedding QR, payment verification, or dashboard access?
                  </p>
                  <form onSubmit={submitIssue} className="mt-4 space-y-3">
                    <input
                      type="email"
                      required
                      placeholder="Your Email *"
                      value={issueForm.reporterEmail}
                      onChange={(e) =>
                        setIssueForm((f) => ({ ...f, reporterEmail: e.target.value }))
                      }
                      className="w-full rounded-xl border border-[#E4DFD2] bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-[#899889]"
                    />
                    <input
                      type="text"
                      placeholder="Wedding ID (Optional, e.g. WB-2026-0001)"
                      value={issueForm.weddingCode}
                      onChange={(e) =>
                        setIssueForm((f) => ({ ...f, weddingCode: e.target.value }))
                      }
                      className="w-full rounded-xl border border-[#E4DFD2] bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-[#899889]"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Subject *"
                      value={issueForm.subject}
                      onChange={(e) => setIssueForm((f) => ({ ...f, subject: e.target.value }))}
                      className="w-full rounded-xl border border-[#E4DFD2] bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-[#899889]"
                    />
                    <textarea
                      required
                      rows={3}
                      placeholder="Describe the issue..."
                      value={issueForm.description}
                      onChange={(e) =>
                        setIssueForm((f) => ({ ...f, description: e.target.value }))
                      }
                      className="w-full rounded-xl border border-[#E4DFD2] bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-[#899889]"
                    />
                    {issueStatus && (
                      <p className="rounded-lg bg-[#EEF1EC] px-3 py-2 text-xs font-medium text-[#667765]">
                        {issueStatus}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full rounded-xl bg-[#667765] py-2.5 text-sm font-semibold text-white transition hover:bg-[#777B55] disabled:opacity-60"
                    >
                      {submitting ? 'Submitting...' : 'Submit Ticket'}
                    </button>
                  </form>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </footer>
  );
};

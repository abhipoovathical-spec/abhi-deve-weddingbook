import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { BookHeart, Menu, X, LayoutDashboard, ShieldCheck, LogOut } from 'lucide-react';
import { isAdminRole, useAuth } from '../context/AuthContext';
import { t } from '../i18n/translations';
import { LanguageSelector } from './LanguageSelector';
import { ThemeSwitcher } from './ThemeSwitcher';
import { LUXURY_EASE } from './PageTransition';

export const Navbar: React.FC = () => {
  const { user, language, logout } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const isHome = location.pathname === '/';

  const scrollToElement = (hash: string) => {
    const target = document.querySelector(hash);
    if (!target) return;
    const header = document.querySelector('header');
    const headerHeight = header ? header.getBoundingClientRect().height : 72;
    const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - headerHeight - 8);
    window.scrollTo({ top, behavior: 'smooth' });
  };

  const handleAnchor = (hash: string) => {
    const wasMobileOpen = mobileOpen;
    setMobileOpen(false);
    if (!isHome) {
      navigate(`/${hash}`);
      return;
    }
    if (wasMobileOpen) {
      // Wait for Android Chrome drawer collapse before scrolling so scroll isn't cancelled
      setTimeout(() => scrollToElement(hash), 120);
    } else {
      scrollToElement(hash);
    }
  };

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-500 ${
        scrolled || !isHome
          ? 'border-b border-[#E4DFD2] bg-[#F8F6EF]/92 shadow-sm backdrop-blur-xl'
          : 'border-b border-[#E4DFD2]/60 bg-[#F8F6EF]/75 backdrop-blur-md'
      }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8 2xl:max-w-[1440px] min-[2400px]:max-w-[1680px]">
        <Link to="/" className="group flex shrink-0 items-center gap-2.5 sm:gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#C5AD82]/60 bg-[#667765] text-[#F8F6EF] shadow-sm transition-transform duration-300 group-hover:scale-105 sm:h-10 sm:w-10">
            <BookHeart className="h-5 w-5" />
          </div>
          <div className="whitespace-nowrap">
            <span className="font-cormorant block text-xl font-semibold tracking-wide text-[#34372F] sm:text-2xl">
              Wedding Book
            </span>
            <span className="hidden text-[9px] font-medium uppercase tracking-[0.22em] text-[#777B55] xl:block">
              Sage &amp; Ivory Registry
            </span>
          </div>
        </Link>

        <nav className="hidden items-center gap-4 lg:flex xl:gap-6">
          {[
            { hash: '#showcase-top', label: t(language, 'navHome') },
            { hash: '#wedding-cards', label: 'Wedding Cards' },
            { hash: '#how-it-works', label: t(language, 'navHowItWorks') },
            { hash: '#features', label: t(language, 'navFeatures') },
            { hash: '#pricing', label: t(language, 'navPricing') },
          ].map((item) => (
            <button
              key={item.hash}
              type="button"
              onClick={() => handleAnchor(item.hash)}
              className="botanical-underline whitespace-nowrap text-[11px] font-medium uppercase tracking-[0.14em] text-[#34372F] transition-colors duration-300 hover:text-[#667765] xl:text-xs"
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="hidden shrink-0 items-center gap-2 lg:flex xl:gap-3">
          <ThemeSwitcher />
          <LanguageSelector variant="light" />
          {user ? (
            <>
              <Link
                to={isAdminRole(user.role) ? '/admin' : '/dashboard'}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#667765] bg-[#667765] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white shadow-sm transition duration-300 hover:border-[#899889] hover:bg-[#899889]"
              >
                {isAdminRole(user.role) ? (
                  <ShieldCheck className="h-4 w-4 text-[#F8F6EF]" />
                ) : (
                  <LayoutDashboard className="h-4 w-4 text-[#F8F6EF]" />
                )}
                {isAdminRole(user.role) ? 'Admin Panel' : 'Dashboard'}
              </Link>
              <button
                type="button"
                onClick={() => logout().then(() => navigate('/login'))}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[#E4DFD2] bg-white px-3.5 py-2 text-xs font-medium text-[#34372F] transition duration-300 hover:border-[#899889] hover:text-[#667765]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Logout
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-[#34372F] transition duration-300 hover:text-[#667765]"
              >
                {t(language, 'navLogin')}
              </Link>
              <Link
                to="/register"
                className="whitespace-nowrap rounded-full border border-[#667765] bg-[#667765] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white shadow-sm transition duration-300 hover:-translate-y-0.5 hover:border-[#777B55] hover:bg-[#777B55]"
              >
                {t(language, 'navGetStarted')}
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen(!mobileOpen)}
          className="rounded-lg p-2 text-[#34372F] transition hover:bg-[#F1EEE5] lg:hidden"
          aria-label="Toggle navigation"
        >
          {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3, ease: LUXURY_EASE }}
            className="max-h-[calc(100dvh-4.25rem)] overflow-y-auto border-t border-[#E4DFD2] bg-[#F8F6EF] px-4 py-5 pb-safe text-[#34372F] shadow-xl lg:hidden"
          >
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <LanguageSelector variant="light" />
                <ThemeSwitcher compact />
              </div>
              <button
                type="button"
                onClick={() => handleAnchor('#showcase-top')}
                className="py-2 text-left text-sm font-medium text-[#34372F]"
              >
                {t(language, 'navHome')}
              </button>
              <button
                type="button"
                onClick={() => handleAnchor('#wedding-cards')}
                className="py-2 text-left text-sm font-medium text-[#34372F]"
              >
                Wedding Cards
              </button>
              <button
                type="button"
                onClick={() => handleAnchor('#how-it-works')}
                className="py-2 text-left text-sm font-medium text-[#34372F]"
              >
                {t(language, 'navHowItWorks')}
              </button>
              <button
                type="button"
                onClick={() => handleAnchor('#features')}
                className="py-2 text-left text-sm font-medium text-[#34372F]"
              >
                {t(language, 'navFeatures')}
              </button>
              <button
                type="button"
                onClick={() => handleAnchor('#pricing')}
                className="py-2 text-left text-sm font-medium text-[#34372F]"
              >
                {t(language, 'navPricing')}
              </button>
              <div className="mt-2 flex flex-col gap-2 border-t border-[#E4DFD2] pt-3">
                {user ? (
                  <>
                    <Link
                      to={isAdminRole(user.role) ? '/admin' : '/dashboard'}
                      onClick={() => setMobileOpen(false)}
                      className="rounded-xl bg-[#667765] px-4 py-2.5 text-center text-sm font-semibold text-white"
                    >
                      Open {isAdminRole(user.role) ? 'Admin Panel' : 'Couple Dashboard'}
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileOpen(false);
                        logout().then(() => navigate('/login'));
                      }}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#E4DFD2] bg-white px-4 py-2.5 text-sm font-semibold text-[#34372F]"
                    >
                      <LogOut className="h-4 w-4" />
                      Logout
                    </button>
                  </>
                ) : (
                  <>
                    <Link
                      to="/login"
                      onClick={() => setMobileOpen(false)}
                      className="rounded-xl border border-[#899889] bg-white px-4 py-2.5 text-center text-sm font-semibold text-[#34372F]"
                    >
                      {t(language, 'navLogin')}
                    </Link>
                    <Link
                      to="/register"
                      onClick={() => setMobileOpen(false)}
                      className="rounded-xl bg-[#667765] px-4 py-2.5 text-center text-sm font-semibold text-white"
                    >
                      {t(language, 'navGetStarted')}
                    </Link>
                  </>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};

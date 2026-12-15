import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, MotionConfig } from 'framer-motion';
import { BookHeart } from 'lucide-react';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { HomePage } from './pages/HomePage';
import { PageTransition } from './components/PageTransition';

const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const ForgotPasswordPage = lazy(() =>
  import('./pages/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage }))
);
const ResetPasswordPage = lazy(() =>
  import('./pages/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage }))
);
const RegisterPage = lazy(() =>
  import('./pages/RegisterPage').then((m) => ({ default: m.RegisterPage }))
);
const SetupPage = lazy(() => import('./pages/SetupPage').then((m) => ({ default: m.SetupPage })));
const GuestWeddingPage = lazy(() =>
  import('./pages/GuestWeddingPage').then((m) => ({ default: m.GuestWeddingPage }))
);
const DashboardLayout = lazy(() =>
  import('./pages/dashboard/DashboardLayout').then((m) => ({ default: m.DashboardLayout }))
);
const OverviewTab = lazy(() =>
  import('./pages/dashboard/OverviewTab').then((m) => ({ default: m.OverviewTab }))
);
const GuestsTab = lazy(() =>
  import('./pages/dashboard/GuestsTab').then((m) => ({ default: m.GuestsTab }))
);
const MonetaryTab = lazy(() =>
  import('./pages/dashboard/MonetaryTab').then((m) => ({ default: m.MonetaryTab }))
);
const PhysicalGiftsTab = lazy(() =>
  import('./pages/dashboard/PhysicalGiftsTab').then((m) => ({ default: m.PhysicalGiftsTab }))
);
const PhotosGalleryTab = lazy(() =>
  import('./pages/dashboard/PhotosGalleryTab').then((m) => ({ default: m.PhotosGalleryTab }))
);
const QrCodeTab = lazy(() =>
  import('./pages/dashboard/QrCodeTab').then((m) => ({ default: m.QrCodeTab }))
);
const ReportsTab = lazy(() =>
  import('./pages/dashboard/ReportsTab').then((m) => ({ default: m.ReportsTab }))
);
const SettingsTab = lazy(() =>
  import('./pages/dashboard/SettingsTab').then((m) => ({ default: m.SettingsTab }))
);
const WeddingCardsTab = lazy(() =>
  import('./pages/dashboard/WeddingCardsTab').then((m) => ({ default: m.WeddingCardsTab }))
);
const InviteCardPage = lazy(() =>
  import('./pages/InviteCardPage').then((m) => ({ default: m.InviteCardPage }))
);
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));

const LuxuryLoader: React.FC = () => (
  <div className="botanical-ivory-bg flex min-h-screen items-center justify-center text-[#667765]">
    <div className="text-center">
      <BookHeart className="mx-auto h-9 w-9 animate-pulse" />
      <p className="font-cormorant mt-3 text-xl tracking-wide text-[#34372F]">
        Preparing Wedding Book...
      </p>
    </div>
  </div>
);

const AnimatedRoutes: React.FC = () => {
  const location = useLocation();
  // Keep dashboard nested route transitions smooth without remounting sidebar layout
  const topKey = location.pathname.startsWith('/dashboard') ? '/dashboard' : location.pathname;

  return (
    <Suspense fallback={<LuxuryLoader />}>
      <AnimatePresence mode="wait">
        <Routes location={location} key={topKey}>
          <Route
            path="/"
            element={
              <PageTransition>
                <HomePage />
              </PageTransition>
            }
          />
          <Route
            path="/login"
            element={
              <PageTransition>
                <LoginPage />
              </PageTransition>
            }
          />
          <Route
            path="/forgot-password"
            element={
              <PageTransition>
                <ForgotPasswordPage />
              </PageTransition>
            }
          />
          <Route
            path="/reset-password"
            element={
              <PageTransition>
                <ResetPasswordPage />
              </PageTransition>
            }
          />
          <Route
            path="/register"
            element={
              <PageTransition>
                <RegisterPage />
              </PageTransition>
            }
          />
          <Route
            path="/setup"
            element={
              <PageTransition>
                <SetupPage />
              </PageTransition>
            }
          />
          <Route
            path="/w/:slug"
            element={
              <PageTransition>
                <GuestWeddingPage />
              </PageTransition>
            }
          />
          <Route
            path="/invite/:slug"
            element={
              <PageTransition>
                <InviteCardPage />
              </PageTransition>
            }
          />
          <Route
            path="/cards"
            element={
              <PageTransition>
                <WeddingCardsTab standalone />
              </PageTransition>
            }
          />

          <Route path="/dashboard" element={<DashboardLayout />}>
            <Route index element={<OverviewTab />} />
            <Route path="guests" element={<GuestsTab />} />
            <Route path="monetary" element={<MonetaryTab />} />
            <Route path="physical" element={<PhysicalGiftsTab />} />
            <Route path="photos" element={<PhotosGalleryTab />} />
            <Route path="qr" element={<QrCodeTab />} />
            <Route path="cards" element={<WeddingCardsTab />} />
            <Route path="reports" element={<ReportsTab />} />
            <Route path="settings" element={<SettingsTab />} />
          </Route>

          <Route
            path="/admin"
            element={
              <PageTransition>
                <AdminPage />
              </PageTransition>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AnimatePresence>
    </Suspense>
  );
};

export const App: React.FC = () => {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <AnimatedRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </MotionConfig>
  );
};

export default App;

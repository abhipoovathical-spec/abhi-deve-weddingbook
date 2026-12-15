import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate, Link } from 'react-router-dom';
import {
  BookHeart,
  Camera,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Gift,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  Settings,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { isAdminRole, useAuth } from '../../context/AuthContext';
import { BotanicalCorner } from '../../components/BotanicalDecor';

const navItems = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/dashboard/guests', label: 'Guest Records', icon: Users },
  { to: '/dashboard/monetary', label: 'Monetary Contributions', icon: IndianRupee },
  { to: '/dashboard/physical', label: 'Physical Gifts', icon: Gift },
  { to: '/dashboard/photos', label: 'Gift Photographs', icon: Camera },
  { to: '/dashboard/qr', label: 'Wedding QR Code', icon: QrCode },
  { to: '/dashboard/cards', label: 'Wedding Cards', icon: Sparkles },
  { to: '/dashboard/reports', label: 'Reports & Downloads', icon: FileSpreadsheet },
  { to: '/dashboard/settings', label: 'Wedding Settings', icon: Settings },
];

export const DashboardLayout: React.FC = () => {
  const { user, weddings, activeWedding, setActiveWeddingId, loading, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      navigate('/login');
    } else if (!loading && user && isAdminRole(user.role) && weddings.length === 0) {
      navigate('/admin');
    } else if (!loading && user && weddings.length === 0) {
      navigate('/setup');
    }
  }, [loading, user, weddings, navigate]);

  if (loading || !user || !activeWedding) {
    return (
      <div className="botanical-ivory-bg flex min-h-screen items-center justify-center text-[#667765]">
        <div className="text-center">
          <BookHeart className="mx-auto h-10 w-10 animate-pulse" />
          <p className="font-cormorant mt-3 text-2xl">Loading Couple Dashboard...</p>
        </div>
      </div>
    );
  }

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="botanical-sage-gradient relative flex h-full flex-col justify-between overflow-y-auto border-r border-[#E4DFD2] p-5 pb-safe text-white">
      <BotanicalCorner className="pointer-events-none absolute -right-4 -top-4 h-28 w-28 text-white/15" />

      <div className="relative">
        <Link to="/" className="flex items-center gap-2.5 pb-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#C5AD82]/60 bg-[#F8F6EF] text-[#667765]">
            <BookHeart className="h-5 w-5" />
          </div>
          <div>
            <span className="font-cormorant block text-xl font-semibold tracking-wide text-white">
              Wedding Book
            </span>
            <span className="block text-[9px] uppercase tracking-[0.22em] text-[#F1EEE5]/90">
              Couple Dashboard
            </span>
          </div>
        </Link>

        {/* Active Wedding Badge / Switcher */}
        <div className="mb-6 rounded-2xl border border-white/25 bg-white/10 p-3.5 backdrop-blur-md">
          <p className="font-dashboard text-[10px] uppercase tracking-wider text-[#C5AD82]">
            {activeWedding.wedding_code}
            {activeWedding.is_demo === 1 ? ' • DEMO DATA' : ''}
          </p>
          {weddings.length > 1 ? (
            <select
              value={activeWedding.id}
              onChange={(e) => setActiveWeddingId(e.target.value)}
              className="mt-1 w-full rounded-lg bg-[#667765] px-2 py-1 text-sm font-semibold text-white outline-none"
            >
              {weddings.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.groom_name} &amp; {w.bride_name}
                </option>
              ))}
            </select>
          ) : (
            <p className="font-cormorant mt-0.5 text-xl font-semibold text-white">
              {activeWedding.groom_name} &amp; {activeWedding.bride_name}
            </p>
          )}
          <Link
            to={`/w/${activeWedding.slug}`}
            target="_blank"
            className="mt-2 inline-flex items-center gap-1 text-[11px] text-[#F8F6EF] hover:text-[#C5AD82] hover:underline"
          >
            Open Guest QR Page <ExternalLink className="h-3 w-3" />
          </Link>
        </div>

        <nav className="space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition duration-200 ${
                  isActive
                    ? 'bg-[#F8F6EF] text-[#34372F] shadow-sm'
                    : 'text-[#F8F6EF]/85 hover:bg-white/15 hover:text-white'
                }`
              }
            >
              <item.icon className="h-4 w-4 shrink-0 text-[#C5AD82]" />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="relative border-t border-white/20 pt-4">
        <div className="mb-3 px-2 text-xs text-[#F1EEE5]/85">
          <p className="font-semibold text-white">{user.full_name}</p>
          <p className="truncate">{user.email}</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#F8F6EF]/85 transition hover:bg-white/15 hover:text-white"
        >
          <LogOut className="h-4 w-4" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="font-dashboard flex min-h-screen bg-[#F8F6EF] text-[#34372F]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-72 shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex h-[100dvh] lg:hidden">
          <div className="h-full w-72">{sidebarContent}</div>
          <div
            className="flex-1 bg-[#34372F]/45 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="absolute right-4 top-4 rounded-full bg-white p-2 text-[#34372F] shadow"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4DFD2] bg-white/85 px-4 py-3.5 pt-safe backdrop-blur-md sm:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="shrink-0 rounded-lg border border-[#E4DFD2] p-2 text-[#667765] lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-cormorant truncate text-xl font-semibold text-[#34372F] sm:text-2xl">
                {activeWedding.groom_name} &amp; {activeWedding.bride_name}
              </h1>
              <p className="truncate text-xs text-[#77776F]">
                {activeWedding.wedding_date} • {activeWedding.venue}, {activeWedding.city}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {activeWedding.is_demo === 1 && (
              <span className="hidden rounded-full border border-[#C5AD82] bg-[#F1EEE5] px-3 py-1 text-[11px] font-semibold text-[#777B55] sm:inline-block">
                Demo Data
              </span>
            )}
            <Link
              to="/dashboard/reports"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#667765] bg-[#667765] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#777B55] sm:px-4"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden min-[380px]:inline">Export Gift Book</span>
              <span className="min-[380px]:hidden">Export</span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Logout"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E4DFD2] bg-white px-3 py-2 text-xs font-semibold text-[#34372F] transition hover:border-[#667765] hover:text-[#667765]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

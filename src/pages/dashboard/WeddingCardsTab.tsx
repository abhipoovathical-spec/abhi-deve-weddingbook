import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Heart,
  MapPin,
  Palette,
  Phone,
  Plus,
  Share2,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { checkPhoneClient, checkPlaceClient } from '../../lib/validators';
import { isAdminRole, useAuth } from '../../context/AuthContext';
import { Navbar } from '../../components/Navbar';

export interface ScheduleItem {
  title: string;
  time: string;
  description: string;
}

export interface WeddingCard {
  id: string;
  wedding_id: string | null;
  slug: string;
  groom_name: string;
  bride_name: string;
  marriage_date: string;
  wedding_time: string;
  venue_name: string;
  venue_address: string;
  maps_url: string | null;
  schedule: ScheduleItem[];
  invitation_message: string;
  rsvp_phone: string | null;
  theme: 'royal_gold' | 'floral_pastel' | 'traditional';
  created_at: string;
}

const THEME_OPTIONS = [
  {
    id: 'royal_gold' as const,
    name: 'Royal Gold',
    desc: 'Deep obsidian & warm champagne gold',
    swatch: 'from-[#1B1815] via-[#2C241B] to-[#C5AD82]',
  },
  {
    id: 'floral_pastel' as const,
    name: 'Floral Pastel',
    desc: 'Sage green, warm ivory & soft blush',
    swatch: 'from-[#667765] via-[#899889] to-[#F8F6EF]',
  },
  {
    id: 'traditional' as const,
    name: 'Traditional',
    desc: 'Heritage deep maroon & temple gold',
    swatch: 'from-[#702D3A] via-[#56202B] to-[#DFC48C]',
  },
];

export const WeddingCardsTab: React.FC<{ standalone?: boolean }> = ({ standalone = false }) => {
  const { activeWedding, user, loading: authLoading } = useAuth();
  const [cards, setCards] = useState<WeddingCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [form, setForm] = useState({
    groomName: activeWedding?.groom_name || '',
    brideName: activeWedding?.bride_name || '',
    marriageDate: activeWedding?.wedding_date || '2026-12-20',
    weddingTime: '10:30 AM',
    venueName: activeWedding?.venue || '',
    venueAddress: activeWedding?.city || '',
    mapsUrl: '',
    invitationMessage:
      'Together with our families, we joyfully invite you to share in our happiness as we unite in marriage.',
    rsvpPhone: user?.mobile || '',
    theme: 'floral_pastel' as WeddingCard['theme'],
  });

  const [schedule, setSchedule] = useState<ScheduleItem[]>([
    { title: 'Muhurtham Ceremony', time: '10:30 AM', description: 'Sacred wedding rituals & blessings' },
    { title: 'Wedding Sadhya & Reception', time: '12:30 PM', description: 'Grand feast & celebration' },
  ]);

  const loadCards = () => {
    setLoading(true);
    apiFetch<{ cards: WeddingCard[] }>('/api/cards')
      .then((res) => setCards(res.cards))
      .catch((err) => {
        setCards([]);
        setError(err instanceof Error ? err.message : 'Unable to load wedding cards');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadCards();
  }, []);

  const addScheduleRow = () => {
    setSchedule((prev) => [...prev, { title: '', time: '', description: '' }]);
  };

  const updateScheduleRow = (idx: number, field: keyof ScheduleItem, value: string) => {
    setSchedule((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item))
    );
  };

  const removeScheduleRow = (idx: number) => {
    setSchedule((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const venueErr = checkPlaceClient(form.venueName, 'Venue Name', true);
    if (venueErr) {
      setError(venueErr);
      return;
    }
    const addrErr = checkPlaceClient(form.venueAddress, 'Venue Address / City', true);
    if (addrErr) {
      setError(addrErr);
      return;
    }
    const phoneErr = checkPhoneClient(form.rsvpPhone, false);
    if (phoneErr) {
      setError(phoneErr);
      return;
    }
    setSaving(true);
    try {
      const cleanSchedule = schedule.filter((s) => s.title.trim() && s.time.trim());
      const payload = {
        ...form,
        weddingId: activeWedding?.id || null,
        schedule: cleanSchedule,
      };
      if (editingId) {
        await apiFetch(`/api/cards/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/api/cards', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setEditingId(null);
      loadCards();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save wedding card');
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (card: WeddingCard) => {
    setEditingId(card.id);
    setForm({
      groomName: card.groom_name,
      brideName: card.bride_name,
      marriageDate: card.marriage_date,
      weddingTime: card.wedding_time,
      venueName: card.venue_name,
      venueAddress: card.venue_address,
      mapsUrl: card.maps_url || '',
      invitationMessage: card.invitation_message,
      rsvpPhone: card.rsvp_phone || '',
      theme: card.theme,
    });
    setSchedule(
      card.schedule.length
        ? card.schedule.map((s) => ({
            title: s.title,
            time: s.time,
            description: s.description || '',
          }))
        : [{ title: 'Muhurtham', time: '10:30 AM', description: '' }]
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const deleteCard = async (cardId: string) => {
    await apiFetch(`/api/cards/${cardId}`, { method: 'DELETE' });
    loadCards();
  };

  const copyShareUrl = async (card: WeddingCard) => {
    const url = `${window.location.origin}/invite/${card.slug}`;
    await navigator.clipboard.writeText(url);
    setCopiedId(card.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const content = (
    <div className="font-dashboard space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E4DFD2] bg-white px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#667765]">
            <Heart className="h-3.5 w-3.5 text-[#C5AD82]" strokeWidth={1.75} />
            Animated Shareable Invitations
          </span>
          <h2 className="font-display mt-2 text-2xl font-bold text-[#34372F] sm:text-3xl">
            Wedding Card Creator
          </h2>
          <p className="text-xs text-[#77776F]">
            Design an interactive animated wedding invitation card and share its unique URL via WhatsApp or link.
          </p>
        </div>
        {standalone && (
          <Link
            to={isAdminRole(user?.role) ? '/admin' : '/dashboard'}
            className="rounded-full border border-[#E4DFD2] bg-white px-4 py-2 text-xs font-semibold text-[#34372F] hover:border-[#899889]"
          >
            Back to {isAdminRole(user?.role) ? 'Admin Console' : 'Dashboard'}
          </Link>
        )}
      </div>

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Form Column */}
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-3xl border border-[#E4DFD2] bg-white p-5 shadow-sm sm:p-7 lg:col-span-7"
        >
          <div className="flex items-center justify-between border-b border-[#E4DFD2] pb-3">
            <h3 className="font-display text-xl font-bold text-[#34372F]">
              {editingId ? 'Edit Wedding Card' : 'Create New Wedding Card'}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className="text-xs font-semibold text-[#667765] hover:underline"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                Groom&apos;s Name *
              </label>
              <input
                type="text"
                required
                value={form.groomName}
                onChange={(e) => setForm({ ...form, groomName: e.target.value })}
                placeholder="e.g., Arjun Menon"
                className="mt-1.5 w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-3.5 py-2.5 text-sm outline-none focus:border-[#899889] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                Bride&apos;s Name *
              </label>
              <input
                type="text"
                required
                value={form.brideName}
                onChange={(e) => setForm({ ...form, brideName: e.target.value })}
                placeholder="e.g., Meera Nair"
                className="mt-1.5 w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-3.5 py-2.5 text-sm outline-none focus:border-[#899889] focus:bg-white"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                <Calendar className="h-3.5 w-3.5 text-[#C5AD82]" /> Marriage Date *
              </label>
              <input
                type="date"
                required
                value={form.marriageDate}
                onChange={(e) => setForm({ ...form, marriageDate: e.target.value })}
                className="mt-1.5 w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-3.5 py-2.5 text-sm outline-none focus:border-[#899889] focus:bg-white"
              />
            </div>
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                <Clock className="h-3.5 w-3.5 text-[#C5AD82]" /> Wedding Time *
              </label>
              <input
                type="text"
                required
                value={form.weddingTime}
                onChange={(e) => setForm({ ...form, weddingTime: e.target.value })}
                placeholder="e.g., 10:30 AM"
                className="mt-1.5 w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-3.5 py-2.5 text-sm outline-none focus:border-[#899889] focus:bg-white"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                <MapPin className="h-3.5 w-3.5 text-[#C5AD82]" /> Venue Name *
              </label>
              <input
                type="text"
                required
                value={form.venueName}
                onChange={(e) => setForm({ ...form, venueName: e.target.value })}
                placeholder="e.g., Bolgatty Palace Convention"
                className="mt-1.5 w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-3.5 py-2.5 text-sm outline-none focus:border-[#899889] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                Venue Address / City *
              </label>
              <input
                type="text"
                required
                value={form.venueAddress}
                onChange={(e) => setForm({ ...form, venueAddress: e.target.value })}
                placeholder="e.g., Mulavukad, Kochi, Kerala"
                className="mt-1.5 w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-3.5 py-2.5 text-sm outline-none focus:border-[#899889] focus:bg-white"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                Google Maps Link (Optional)
              </label>
              <input
                type="url"
                value={form.mapsUrl}
                onChange={(e) => setForm({ ...form, mapsUrl: e.target.value })}
                placeholder="https://maps.google.com/?q=..."
                className="mt-1.5 w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-3.5 py-2.5 text-sm outline-none focus:border-[#899889] focus:bg-white"
              />
            </div>
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[#77776F]">
                <Phone className="h-3.5 w-3.5 text-[#C5AD82]" /> RSVP Contact Number
              </label>
              <input
                type="tel"
                value={form.rsvpPhone}
                onChange={(e) => setForm({ ...form, rsvpPhone: e.target.value })}
                placeholder="+91 98470 12345"
                className="mt-1.5 w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-3.5 py-2.5 text-sm outline-none focus:border-[#899889] focus:bg-white"
              />
            </div>
          </div>

          {/* Event Schedule / Itinerary */}
          <div className="rounded-2xl border border-[#E4DFD2] bg-[#F8F6EF] p-4">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-[#34372F]">
                Event Schedule / Itinerary
              </label>
              <button
                type="button"
                onClick={addScheduleRow}
                className="inline-flex items-center gap-1 rounded-full bg-[#667765] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#777B55]"
              >
                <Plus className="h-3 w-3" /> Add Event
              </button>
            </div>
            <div className="mt-3 space-y-2.5">
              {schedule.map((item, idx) => (
                <div
                  key={idx}
                  className="grid gap-2 rounded-xl border border-[#E4DFD2] bg-white p-3 sm:grid-cols-12"
                >
                  <input
                    type="text"
                    placeholder="Event (e.g., Muhurtham)"
                    value={item.title}
                    onChange={(e) => updateScheduleRow(idx, 'title', e.target.value)}
                    className="rounded-lg border border-[#E4DFD2] px-2.5 py-1.5 text-xs sm:col-span-4"
                  />
                  <input
                    type="text"
                    placeholder="Time (e.g., 10:30 AM)"
                    value={item.time}
                    onChange={(e) => updateScheduleRow(idx, 'time', e.target.value)}
                    className="rounded-lg border border-[#E4DFD2] px-2.5 py-1.5 text-xs sm:col-span-3"
                  />
                  <input
                    type="text"
                    placeholder="Short note"
                    value={item.description}
                    onChange={(e) => updateScheduleRow(idx, 'description', e.target.value)}
                    className="rounded-lg border border-[#E4DFD2] px-2.5 py-1.5 text-xs sm:col-span-4"
                  />
                  <button
                    type="button"
                    onClick={() => removeScheduleRow(idx)}
                    className="flex items-center justify-center rounded-lg bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100 sm:col-span-1"
                    aria-label="Remove event"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#77776F]">
              Custom Invitation Message *
            </label>
            <textarea
              rows={3}
              required
              value={form.invitationMessage}
              onChange={(e) => setForm({ ...form, invitationMessage: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] px-3.5 py-2.5 text-sm outline-none focus:border-[#899889] focus:bg-white"
            />
          </div>

          {/* Theme Selector */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#77776F]">
              <Palette className="h-3.5 w-3.5 text-[#C5AD82]" /> Card Theme / Color Palette
            </label>
            <div className="mt-2 grid gap-3 sm:grid-cols-3">
              {THEME_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setForm({ ...form, theme: opt.id })}
                  className={`rounded-2xl border-2 p-3 text-left transition ${
                    form.theme === opt.id
                      ? 'border-[#667765] bg-[#EEF1EC] shadow-sm'
                      : 'border-[#E4DFD2] bg-white hover:bg-[#F8F6EF]'
                  }`}
                >
                  <div className={`h-6 w-full rounded-lg bg-gradient-to-r ${opt.swatch}`} />
                  <p className="mt-2 text-xs font-bold text-[#34372F]">{opt.name}</p>
                  <p className="text-[11px] text-[#77776F]">{opt.desc}</p>
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-full bg-[#667765] py-3.5 text-xs font-bold uppercase tracking-[0.16em] text-white shadow-sage transition hover:bg-[#777B55] disabled:opacity-60"
          >
            {saving
              ? 'Generating Shareable Card...'
              : editingId
              ? 'Update Wedding Card'
              : 'Save & Generate Shareable Link'}
          </button>
        </form>

        {/* Saved Cards Column */}
        <div className="space-y-4 lg:col-span-5">
          <h3 className="font-display text-xl font-bold text-[#34372F]">
            Your Shareable Wedding Cards ({cards.length})
          </h3>

          {loading ? (
            <p className="text-sm text-[#77776F]">Loading cards...</p>
          ) : cards.length === 0 ? (
            <div className="rounded-3xl border border-[#E4DFD2] bg-white p-8 text-center text-sm text-[#77776F]">
              No wedding invitation cards created yet. Fill out the form to generate your first
              animated shareable invite!
            </div>
          ) : (
            cards.map((card) => {
              const shareUrl = `${window.location.origin}/invite/${card.slug}`;
              const waText = encodeURIComponent(
                `You're warmly invited to ${card.groom_name} & ${card.bride_name}'s Wedding on ${card.marriage_date}! Open our animated wedding invitation card: ${shareUrl}`
              );
              return (
                <div
                  key={card.id}
                  className="rounded-3xl border border-[#E4DFD2] bg-white p-5 shadow-sm transition hover:border-[#899889]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="rounded-full bg-[#F1EEE5] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#777B55]">
                        {card.theme.replace('_', ' ')}
                      </span>
                      <h4 className="font-cormorant mt-2 text-2xl font-semibold text-[#34372F]">
                        {card.groom_name} &amp; {card.bride_name}
                      </h4>
                      <p className="text-xs text-[#77776F]">
                        {card.marriage_date} at {card.wedding_time} • {card.venue_name}
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => startEdit(card)}
                        className="rounded-lg border border-[#E4DFD2] px-2.5 py-1 text-xs font-medium text-[#34372F] hover:bg-[#F8F6EF]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteCard(card.id)}
                        className="rounded-lg bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                        aria-label="Delete card"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 rounded-xl border border-[#E4DFD2] bg-[#F8F6EF] p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#77776F]">
                      Shareable Invite URL
                    </p>
                    <p className="mt-0.5 break-all font-mono text-xs font-semibold text-[#667765]">
                      {shareUrl}
                    </p>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <button
                      type="button"
                      onClick={() => copyShareUrl(card)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E4DFD2] bg-white py-2 text-xs font-semibold text-[#34372F] hover:bg-[#F8F6EF]"
                    >
                      {copiedId === card.id ? (
                        <Check className="h-3.5 w-3.5 text-[#667765]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedId === card.id ? 'Copied' : 'Copy Link'}
                    </button>
                    <a
                      href={`https://wa.me/?text=${waText}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#EEF1EC] py-2 text-xs font-semibold text-[#667765] hover:bg-[#E1E7DF]"
                    >
                      <Share2 className="h-3.5 w-3.5" /> WhatsApp
                    </a>
                    <Link
                      to={`/invite/${card.slug}`}
                      target="_blank"
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#667765] py-2 text-xs font-semibold text-white hover:bg-[#777B55]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Open Card
                    </Link>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );

  if (standalone && !authLoading && !user) {
    return (
      <div className="botanical-ivory-bg min-h-screen pb-16">
        <Navbar />
        <main className="mx-auto max-w-xl px-4 pt-32 text-center">
          <div className="rounded-3xl border border-[#E4DFD2] bg-white p-8 shadow-botanical sm:p-10">
            <Heart className="mx-auto h-10 w-10 text-[#C5AD82]" strokeWidth={1.75} />
            <h1 className="font-cormorant mt-4 text-3xl font-semibold text-[#34372F]">
              Wedding Card Creator
            </h1>
            <p className="mt-2 text-sm text-[#77776F]">
              Please sign in as a couple or administrator to create and manage animated shareable
              wedding invitation cards.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                to="/login"
                className="rounded-full bg-[#667765] px-7 py-3 text-xs font-bold uppercase tracking-wider text-white shadow-sage hover:bg-[#777B55]"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                className="rounded-full border border-[#E4DFD2] bg-[#F8F6EF] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-[#34372F] hover:border-[#899889]"
              >
                Register Couple
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (standalone) {
    return (
      <div className="botanical-ivory-bg min-h-screen pb-16">
        <Navbar />
        <main className="mx-auto max-w-7xl px-4 pt-24 sm:px-6 lg:px-8">{content}</main>
      </div>
    );
  }

  return content;
};

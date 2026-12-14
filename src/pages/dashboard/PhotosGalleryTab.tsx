import React, { useEffect, useState } from 'react';
import { Download, Eye, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';

interface GiftPhotoItem {
  id: string;
  file_url: string;
  file_name: string;
  created_at: string;
  guest_id: string;
  guest_name: string;
  guest_address: string | null;
  gift_name: string;
  gift_description: string | null;
  estimated_value: number | null;
  is_demo: number;
}

export const PhotosGalleryTab: React.FC = () => {
  const { activeWedding } = useAuth();
  const [photos, setPhotos] = useState<GiftPhotoItem[]>([]);
  const [guestFilter, setGuestFilter] = useState('all');
  const [activePhoto, setActivePhoto] = useState<GiftPhotoItem | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeWedding) return;
    setLoading(true);
    apiFetch<{ photos: GiftPhotoItem[] }>(`/api/dashboard/${activeWedding.id}/photos`)
      .then((res) => setPhotos(res.photos))
      .finally(() => setLoading(false));
  }, [activeWedding?.id]);

  const uniqueGuests = Array.from(
    new Map(photos.map((p) => [p.guest_id, p.guest_name])).entries()
  );

  const visible =
    guestFilter === 'all' ? photos : photos.filter((p) => p.guest_id === guestFilter);

  const downloadPhoto = async (url: string, fileName: string) => {
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = fileName || 'wedding-gift-photo.jpg';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
    } catch {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div className="font-dashboard space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#34372F]">Gift Photographs</h2>
          <p className="text-xs text-[#77776F]">
            Browse, filter by guest, inspect gift details, or download any photograph.
          </p>
        </div>
        <select
          value={guestFilter}
          onChange={(e) => setGuestFilter(e.target.value)}
          className="rounded-xl border border-[#E4DFD2] bg-white px-4 py-2 text-sm text-[#34372F] outline-none focus:border-[#899889]"
        >
          <option value="all">All Guests ({photos.length} photos)</option>
          {uniqueGuests.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <p className="py-12 text-center text-sm text-[#77776F]">Loading photo gallery...</p>
      ) : visible.length === 0 ? (
        <div className="rounded-3xl border border-[#E4DFD2] bg-white p-10 text-center text-sm text-[#77776F]">
          No gift photographs uploaded yet.
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visible.map((p) => (
            <div
              key={p.id}
              className="group overflow-hidden rounded-3xl border border-[#E4DFD2] bg-white shadow-sm transition duration-300 hover:-translate-y-0.5 hover:border-[#899889] hover:shadow-botanical"
            >
              <div className="relative h-52 overflow-hidden bg-[#F8F6EF]">
                <img
                  src={p.file_url}
                  alt={p.gift_name}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-end gap-2 bg-gradient-to-t from-[#34372F]/75 to-transparent p-3 opacity-0 transition duration-300 group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={() => setActivePhoto(p)}
                    className="rounded-full bg-white/95 p-2 text-[#667765] shadow transition hover:scale-105"
                    title="View Gift Info"
                  >
                    <Eye className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadPhoto(p.file_url, p.file_name)}
                    className="rounded-full bg-[#C5AD82] p-2 text-[#34372F] shadow transition hover:scale-105"
                    title="Download Photo"
                  >
                    <Download className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="p-4">
                <p className="font-display truncate text-base font-bold text-[#34372F]">
                  {p.gift_name}
                </p>
                <p className="mt-0.5 truncate text-xs text-[#667765]">From {p.guest_name}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {activePhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#34372F]/80 p-4 backdrop-blur-sm"
          onClick={() => setActivePhoto(null)}
        >
          <div
            className="relative w-full max-w-2xl overflow-hidden rounded-3xl border border-[#E4DFD2] bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setActivePhoto(null)}
              className="absolute right-4 top-4 rounded-full bg-[#34372F]/75 p-1.5 text-white"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={activePhoto.file_url}
              alt={activePhoto.gift_name}
              className="max-h-[60vh] w-full rounded-2xl bg-[#F8F6EF] object-contain"
            />
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-xl font-bold text-[#34372F]">
                  {activePhoto.gift_name}
                </h3>
                <p className="text-xs text-[#77776F]">
                  Gifted by <strong className="text-[#34372F]">{activePhoto.guest_name}</strong>
                  {activePhoto.guest_address ? ` (${activePhoto.guest_address})` : ''}
                </p>
                {activePhoto.gift_description && (
                  <p className="mt-1 text-xs text-[#34372F]">{activePhoto.gift_description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => downloadPhoto(activePhoto.file_url, activePhoto.file_name)}
                className="inline-flex items-center gap-2 rounded-full bg-[#667765] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#777B55]"
              >
                <Download className="h-4 w-4" /> Download Photo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

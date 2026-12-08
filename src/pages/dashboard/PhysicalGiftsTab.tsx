import React, { useEffect, useState } from 'react';
import { Camera, Gift, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';

interface PhysicalGift {
  id: string;
  guest_name: string;
  guest_address: string | null;
  gift_name: string;
  gift_description: string | null;
  estimated_value: number | null;
  created_at: string;
  is_demo: number;
  photos: Array<{ id: string; file_url: string; file_name: string }>;
}

export const PhysicalGiftsTab: React.FC = () => {
  const { activeWedding } = useAuth();
  const [gifts, setGifts] = useState<PhysicalGift[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewPhoto, setPreviewPhoto] = useState<{ url: string; title: string } | null>(null);

  useEffect(() => {
    if (!activeWedding) return;
    setLoading(true);
    apiFetch<{ gifts: PhysicalGift[] }>(`/api/dashboard/${activeWedding.id}/physical`)
      .then((res) => setGifts(res.gifts))
      .finally(() => setLoading(false));
  }, [activeWedding?.id]);

  return (
    <div className="font-dashboard space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#34372F]">Physical Gifts</h2>
          <p className="text-xs text-[#77776F]">
            Click any gift photograph to open and inspect it in full size.
          </p>
        </div>
        <span className="rounded-full border border-[#E4DFD2] bg-white px-4 py-1.5 text-xs font-semibold text-[#667765]">
          {gifts.length} Registered Gifts
        </span>
      </div>

      {loading ? (
        <p className="py-12 text-center text-sm text-[#77776F]">Loading physical gifts...</p>
      ) : gifts.length === 0 ? (
        <div className="rounded-3xl border border-[#E4DFD2] bg-white p-10 text-center text-sm text-[#77776F]">
          No physical gifts registered yet.
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {gifts.map((g) => (
            <div
              key={g.id}
              className="flex flex-col justify-between overflow-hidden rounded-3xl border border-[#E4DFD2] bg-white shadow-sm transition duration-300 hover:-translate-y-0.5 hover:border-[#899889] hover:shadow-botanical"
            >
              <div>
                {g.photos[0] ? (
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewPhoto({ url: g.photos[0].file_url, title: g.gift_name })
                    }
                    className="group relative block h-48 w-full overflow-hidden bg-[#F8F6EF]"
                  >
                    <img
                      src={g.photos[0].file_url}
                      alt={g.gift_name}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                    {g.photos.length > 1 && (
                      <span className="absolute bottom-2.5 right-2.5 rounded-full bg-[#34372F]/75 px-2.5 py-1 text-[11px] font-medium text-white">
                        +{g.photos.length - 1} more
                      </span>
                    )}
                  </button>
                ) : (
                  <div className="flex h-48 items-center justify-center bg-[#F8F6EF] text-[#C5AD82]">
                    <Gift className="h-10 w-10" />
                  </div>
                )}

                <div className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-lg font-bold text-[#34372F]">{g.gift_name}</h3>
                    {g.is_demo === 1 && (
                      <span className="rounded bg-[#F1EEE5] px-1.5 py-0.5 text-[10px] text-[#777B55]">
                        Demo
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs font-semibold text-[#667765]">
                    From {g.guest_name}
                    {g.guest_address ? ` • ${g.guest_address}` : ''}
                  </p>
                  {g.gift_description && (
                    <p className="mt-2 text-xs leading-relaxed text-[#77776F]">
                      {g.gift_description}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-[#E4DFD2] px-5 py-3 text-xs text-[#77776F]">
                <span>
                  Est. Value:{' '}
                  <strong className="text-[#34372F]">
                    {g.estimated_value
                      ? `₹${Number(g.estimated_value).toLocaleString('en-IN')}`
                      : 'Not specified'}
                  </strong>
                </span>
                <span>{g.created_at.slice(0, 10)}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {previewPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#34372F]/80 p-4 backdrop-blur-sm"
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            className="relative max-w-2xl overflow-hidden rounded-3xl border border-[#E4DFD2] bg-white p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewPhoto(null)}
              className="absolute right-4 top-4 rounded-full bg-[#34372F]/75 p-1.5 text-white"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={previewPhoto.url}
              alt={previewPhoto.title}
              className="max-h-[75vh] w-full rounded-2xl object-contain"
            />
            <p className="font-display mt-2 px-2 pb-1 text-base font-semibold text-[#34372F]">
              <Camera className="mr-1.5 inline h-4 w-4 text-[#C5AD82]" />
              {previewPhoto.title}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

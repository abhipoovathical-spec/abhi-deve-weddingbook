import React, { useEffect, useRef, useState } from 'react';
import { Check, Crop, Maximize2, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';

export type CropAspect = '16:9' | '4:3' | '1:1';

const ASPECT_RATIOS: Record<CropAspect, number> = {
  '16:9': 16 / 9,
  '4:3': 4 / 3,
  '1:1': 1,
};

interface ImageCropModalProps {
  open: boolean;
  file: File | null;
  title?: string;
  defaultAspect?: CropAspect;
  allowAspectChange?: boolean;
  onCancel: () => void;
  onConfirm: (croppedFile: File) => void;
}

export const ImageCropModal: React.FC<ImageCropModalProps> = ({
  open,
  file,
  title = 'Crop & Resize Photo',
  defaultAspect = '16:9',
  allowAspectChange = true,
  onCancel,
  onConfirm,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  const [imageUrl, setImageUrl] = useState('');
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 320, h: 180 });
  const [aspect, setAspect] = useState<CropAspect>(defaultAspect);
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    setAspect(defaultAspect);
  }, [defaultAspect, open]);

  useEffect(() => {
    if (!open || !file) {
      setImageUrl('');
      setNaturalSize({ w: 0, h: 0 });
      return;
    }
    const url = URL.createObjectURL(file);
    setImageUrl(url);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [open, file]);

  useEffect(() => {
    if (!open) return;
    const measure = () => {
      const el = viewportRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewportSize({ w: rect.width, h: rect.height });
      }
    };
    const id = requestAnimationFrame(measure);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener('resize', measure);
    };
  }, [open, aspect, imageUrl]);

  if (!open || !file) return null;

  const baseCoverScale =
    naturalSize.w > 0 && naturalSize.h > 0
      ? Math.max(viewportSize.w / naturalSize.w, viewportSize.h / naturalSize.h)
      : 1;
  const fitContainFactor =
    naturalSize.w > 0 && naturalSize.h > 0
      ? Math.min(viewportSize.w / naturalSize.w, viewportSize.h / naturalSize.h) / baseCoverScale
      : 0.5;
  const minZoom = Math.min(0.65, Number(fitContainFactor.toFixed(2)));
  const effectiveScale = baseCoverScale * zoom;
  const renderedWidth = naturalSize.w * effectiveScale;
  const renderedHeight = naturalSize.h * effectiveScale;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      ox: offset.x,
      oy: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    if (!start) return;
    setOffset({
      x: start.ox + (e.clientX - start.x),
      y: start.oy + (e.clientY - start.y),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartRef.current) {
      dragStartRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }
    }
  };

  const handleReset = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const handleFitAll = () => {
    setZoom(Math.max(minZoom, Number(fitContainFactor.toFixed(2))));
    setOffset({ x: 0, y: 0 });
  };

  const handleConfirm = async () => {
    const imgEl = imgRef.current;
    if (!imgEl || !naturalSize.w || !naturalSize.h) return;

    setApplying(true);
    try {
      const ratio = ASPECT_RATIOS[aspect];
      const outWidth = aspect === '1:1' ? 1024 : 1280;
      const outHeight = Math.round(outWidth / ratio);

      const canvas = document.createElement('canvas');
      canvas.width = outWidth;
      canvas.height = outHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // White background ensures clean margins when resized smaller ("Fit Whole")
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, outWidth, outHeight);

      const vpW = viewportSize.w || 320;
      const vpH = viewportSize.h || vpW / ratio;
      const ratioToOutput = outWidth / vpW;

      const drawW = renderedWidth * ratioToOutput;
      const drawH = renderedHeight * ratioToOutput;
      const drawX = (vpW / 2 - renderedWidth / 2 + offset.x) * ratioToOutput;
      const drawY = (vpH / 2 - renderedHeight / 2 + offset.y) * ratioToOutput;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(imgEl, drawX, drawY, drawW, drawH);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.9)
      );
      if (!blob) return;

      const baseName = file.name.replace(/\.[^.]+$/, '') || 'cropped-photo';
      const croppedFile = new File([blob], `${baseName}.jpg`, {
        type: 'image/jpeg',
        lastModified: Date.now(),
      });
      onConfirm(croppedFile);
    } finally {
      setApplying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-[#C5AD82]/60 bg-[#1e1a15] text-[#f6f1e6] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#3d3428] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Crop className="h-4 w-4 text-[#C5AD82]" />
            <h3 className="font-display text-lg font-semibold text-[#f6f1e6]">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-full p-1.5 text-[#bfb5a4] transition hover:bg-white/10 hover:text-white"
            aria-label="Close crop editor"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-4 sm:p-5">
          {allowAspectChange && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[#bfb5a4]">Frame Ratio:</span>
              <div className="flex items-center gap-1.5">
                {(['16:9', '4:3', '1:1'] as CropAspect[]).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      setAspect(opt);
                      setZoom(1);
                      setOffset({ x: 0, y: 0 });
                    }}
                    className={`rounded-lg border px-2.5 py-1 font-semibold transition ${
                      aspect === opt
                        ? 'border-[#C5AD82] bg-[#C5AD82] text-[#1e1a15]'
                        : 'border-[#3d3428] bg-[#141210] text-[#f6f1e6] hover:border-[#C5AD82]'
                    }`}
                  >
                    {opt === '16:9' ? '16:9 Banner' : opt === '1:1' ? '1:1 Square' : '4:3 Frame'}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Interactive Crop Viewport */}
          <div
            ref={viewportRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ aspectRatio: aspect === '16:9' ? '16 / 9' : aspect === '4:3' ? '4 / 3' : '1 / 1' }}
            className="relative mx-auto w-full max-h-[52vh] cursor-grab overflow-hidden rounded-2xl border-2 border-[#C5AD82] bg-black/90 touch-none select-none active:cursor-grabbing"
          >
            {imageUrl && (
              <img
                ref={imgRef}
                src={imageUrl}
                alt="Crop preview"
                draggable={false}
                onLoad={(e) => {
                  const el = e.currentTarget;
                  setNaturalSize({ w: el.naturalWidth, h: el.naturalHeight });
                }}
                style={{
                  width: naturalSize.w ? `${renderedWidth}px` : '100%',
                  height: naturalSize.h ? `${renderedHeight}px` : '100%',
                  maxWidth: 'none',
                  left: '50%',
                  top: '50%',
                  transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                }}
                className="pointer-events-none absolute object-contain"
              />
            )}

            {/* Rule-of-thirds guide grid */}
            <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
              <div className="border-b border-r border-white/20" />
              <div className="border-b border-r border-white/20" />
              <div className="border-b border-white/20" />
              <div className="border-b border-r border-white/20" />
              <div className="border-b border-r border-white/20" />
              <div className="border-b border-white/20" />
              <div className="border-r border-white/20" />
              <div className="border-r border-white/20" />
              <div />
            </div>
          </div>

          <p className="text-center text-[11px] text-[#bfb5a4]">
            Drag the photo to position the part you want inside the frame, and use Zoom to resize.
          </p>

          {/* Zoom & Quick Fit Controls */}
          <div className="flex items-center gap-3 rounded-2xl border border-[#3d3428] bg-[#141210] px-3.5 py-2.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(minZoom, Number((z - 0.1).toFixed(2))))}
              className="rounded-lg p-1 text-[#C5AD82] hover:bg-white/10"
              aria-label="Zoom out"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <input
              type="range"
              min={minZoom}
              max={3.5}
              step={0.02}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="h-1.5 flex-1 cursor-pointer accent-[#C5AD82]"
            />
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3.5, Number((z + 0.1).toFixed(2))))}
              className="rounded-lg p-1 text-[#C5AD82] hover:bg-white/10"
              aria-label="Zoom in"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleFitAll}
              title="Fit entire photo inside frame"
              className="inline-flex items-center gap-1 rounded-lg border border-[#3d3428] px-2 py-1 text-[11px] font-semibold text-[#f6f1e6] hover:border-[#C5AD82]"
            >
              <Maximize2 className="h-3 w-3" />
              Fit
            </button>
            <button
              type="button"
              onClick={handleReset}
              title="Reset crop"
              className="inline-flex items-center gap-1 rounded-lg border border-[#3d3428] px-2 py-1 text-[11px] font-semibold text-[#f6f1e6] hover:border-[#C5AD82]"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-xl border border-[#3d3428] px-4 py-2.5 text-xs font-semibold text-[#bfb5a4] transition hover:border-[#C5AD82] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={applying || !naturalSize.w}
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C5AD82] px-5 py-2.5 text-xs font-bold text-[#1e1a15] transition hover:bg-[#dcc292] disabled:opacity-60"
            >
              <Check className="h-4 w-4" />
              {applying ? 'Applying...' : 'Apply & Use Photo'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

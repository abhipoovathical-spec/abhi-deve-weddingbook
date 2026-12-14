import React, { useEffect, useRef, useState } from 'react';
import { Palette, Check, ChevronDown } from 'lucide-react';
import { WEBSITE_THEMES, useTheme } from '../context/ThemeContext';

interface ThemeSwitcherProps {
  compact?: boolean;
}

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({ compact = false }) => {
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const activeTheme = WEBSITE_THEMES.find((t) => t.id === theme) || WEBSITE_THEMES[1];

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Switch website color theme"
        title="Switch Website Color Theme"
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#E4DFD2] bg-white px-3 py-1.5 text-xs font-medium text-[#34372F] shadow-sm transition duration-200 hover:border-[#C5AD82] hover:text-[#667765]"
      >
        <span
          className="h-3 w-3 shrink-0 rounded-full border border-black/15"
          style={{ background: activeTheme.gradient }}
        />
        {!compact && <Palette className="h-3.5 w-3.5 text-[#777B55]" />}
        <span className={compact ? 'inline' : 'hidden xl:inline'}>{activeTheme.name}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-[#77776F] transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Website color themes"
          className="absolute right-0 z-50 mt-2 w-72 rounded-2xl border border-[#E4DFD2] bg-white p-2.5 shadow-xl"
        >
          <p className="px-2 pb-2 pt-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#77776F]">
            Website Colour Theme
          </p>
          <div className="space-y-2">
            {WEBSITE_THEMES.map((option) => {
              const selected = option.id === theme;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    setTheme(option.id);
                    setOpen(false);
                  }}
                  className={`w-full rounded-xl border p-2.5 text-left transition duration-200 ${
                    selected
                      ? 'border-[#667765] bg-[#EEF1EC] shadow-sm'
                      : 'border-[#E4DFD2] bg-white hover:border-[#C5AD82] hover:bg-[#F8F6EF]'
                  }`}
                >
                  <div
                    className="h-3.5 w-full rounded-full border border-black/10"
                    style={{ background: option.gradient }}
                  />
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[#34372F]">{option.name}</p>
                      <p className="text-[11px] text-[#77776F]">{option.description}</p>
                    </div>
                    {selected && <Check className="h-4 w-4 shrink-0 text-[#667765]" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

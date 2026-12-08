import React from 'react';

interface BotanicalProps {
  className?: string;
}

/** Fine-line 4K-crisp SVG botanical eucalyptus & olive sprig accent */
export const BotanicalSprig: React.FC<BotanicalProps> = ({ className = 'h-16 w-40 text-[#899889]' }) => (
  <svg
    viewBox="0 0 220 80"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M12 58 C 68 46, 132 38, 208 22"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
    />
    <path
      d="M44 51 C 38 35, 48 22, 62 20 C 62 34, 54 45, 44 51 Z"
      stroke="currentColor"
      strokeWidth="1.1"
      fill="currentColor"
      fillOpacity="0.08"
    />
    <path
      d="M68 47 C 78 60, 94 64, 102 53 C 92 43, 78 42, 68 47 Z"
      stroke="currentColor"
      strokeWidth="1.1"
      fill="currentColor"
      fillOpacity="0.08"
    />
    <path
      d="M102 41 C 98 25, 108 13, 122 12 C 121 26, 113 35, 102 41 Z"
      stroke="currentColor"
      strokeWidth="1.1"
      fill="currentColor"
      fillOpacity="0.08"
    />
    <path
      d="M132 36 C 142 49, 158 51, 166 40 C 155 31, 142 30, 132 36 Z"
      stroke="currentColor"
      strokeWidth="1.1"
      fill="currentColor"
      fillOpacity="0.08"
    />
    <path
      d="M164 30 C 162 17, 171 8, 184 9 C 182 20, 174 26, 164 30 Z"
      stroke="#C5AD82"
      strokeWidth="1.1"
      fill="#C5AD82"
      fillOpacity="0.16"
    />
    <circle cx="194" cy="24" r="2.2" fill="#C5AD82" />
    <circle cx="84" cy="30" r="1.8" fill="#C5AD82" />
  </svg>
);

/** Symmetrical botanical floral divider with champagne gold center */
export const BotanicalDivider: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`flex items-center justify-center gap-4 ${className}`} aria-hidden="true">
    <span className="h-px w-16 bg-gradient-to-r from-transparent to-[#C5AD82] sm:w-24" />
    <svg viewBox="0 0 64 24" className="h-5 w-14 text-[#899889]" fill="none">
      <path d="M4 12 H22" stroke="#C5AD82" strokeWidth="1" />
      <path d="M42 12 H60" stroke="#C5AD82" strokeWidth="1" />
      <path
        d="M32 4 C35 8, 35 16, 32 20 C29 16, 29 8, 32 4 Z"
        stroke="currentColor"
        strokeWidth="1.2"
        fill="currentColor"
        fillOpacity="0.15"
      />
      <path
        d="M23 12 C26 9, 29 9, 32 12 C29 15, 26 15, 23 12 Z"
        stroke="#C5AD82"
        strokeWidth="1.1"
        fill="#C5AD82"
        fillOpacity="0.2"
      />
      <path
        d="M41 12 C38 9, 35 9, 32 12 C35 15, 38 15, 41 12 Z"
        stroke="#C5AD82"
        strokeWidth="1.1"
        fill="#C5AD82"
        fillOpacity="0.2"
      />
    </svg>
    <span className="h-px w-16 bg-gradient-to-l from-transparent to-[#C5AD82] sm:w-24" />
  </div>
);

/** Subtle corner floral watermark for cards and invitations */
export const BotanicalCorner: React.FC<{ className?: string }> = ({
  className = 'pointer-events-none h-28 w-28 text-[#899889]/25',
}) => (
  <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
    <path d="M10 110 C 26 70, 58 38, 108 14" stroke="currentColor" strokeWidth="1.2" />
    <path
      d="M28 84 C 14 76, 12 60, 24 52 C 32 62, 33 74, 28 84 Z"
      stroke="currentColor"
      strokeWidth="1"
      fill="currentColor"
      fillOpacity="0.1"
    />
    <path
      d="M46 66 C 58 76, 74 72, 78 58 C 66 54, 54 57, 46 66 Z"
      stroke="currentColor"
      strokeWidth="1"
      fill="currentColor"
      fillOpacity="0.1"
    />
    <path
      d="M66 44 C 56 32, 59 18, 71 14 C 76 26, 74 37, 66 44 Z"
      stroke="#C5AD82"
      strokeWidth="1"
      fill="#C5AD82"
      fillOpacity="0.18"
    />
    <circle cx="92" cy="24" r="2.5" fill="#C5AD82" />
  </svg>
);

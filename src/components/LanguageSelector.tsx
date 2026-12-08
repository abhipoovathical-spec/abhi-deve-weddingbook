import React from 'react';
import { Globe } from 'lucide-react';
import { LANGUAGE_LABELS, Language } from '../i18n/translations';
import { useAuth } from '../context/AuthContext';

interface Props {
  variant?: 'light' | 'dark' | 'compact';
}

export const LanguageSelector: React.FC<Props> = ({ variant = 'light' }) => {
  const { language, setLanguage } = useAuth();

  return (
    <div
      className={`inline-flex max-w-full shrink-0 items-center gap-0.5 rounded-full border px-1.5 py-1 text-[11px] font-medium transition-all duration-300 sm:gap-1 sm:px-2 sm:text-xs ${
        variant === 'dark'
          ? 'border-[#E4DFD2]/30 bg-[#34372F]/25 text-white backdrop-blur-md'
          : 'border-[#E4DFD2] bg-white/95 text-[#34372F] shadow-sm'
      }`}
      role="group"
      aria-label="Language selector"
    >
      <Globe className="ml-0.5 hidden h-3.5 w-3.5 shrink-0 text-[#C5AD82] min-[370px]:block sm:ml-1" />
      {(['en', 'ml', 'hi'] as Language[]).map((lang) => (
        <button
          key={lang}
          type="button"
          onClick={() => setLanguage(lang)}
          className={`min-h-[30px] whitespace-nowrap rounded-full px-2 py-1 transition-all duration-300 sm:px-2.5 ${
            language === lang
              ? 'bg-[#667765] text-white shadow-sm'
              : variant === 'dark'
              ? 'text-white/85 hover:bg-white/15 hover:text-white'
              : 'text-[#77776F] hover:bg-[#F1EEE5] hover:text-[#34372F]'
          }`}
        >
          {LANGUAGE_LABELS[lang]}
        </button>
      ))}
    </div>
  );
};

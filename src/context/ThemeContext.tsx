import React, { createContext, useContext, useEffect, useState } from 'react';

export type WebsiteTheme = 'royal-gold' | 'floral-pastel' | 'traditional';

export interface ThemeOption {
  id: WebsiteTheme;
  name: string;
  description: string;
  gradient: string;
  dotColor: string;
}

export const WEBSITE_THEMES: ThemeOption[] = [
  {
    id: 'royal-gold',
    name: 'Royal Gold',
    description: 'Deep obsidian & warm champagne gold',
    gradient: 'linear-gradient(90deg, #1B1814 0%, #3E3325 50%, #C5AD82 100%)',
    dotColor: '#C5AD82',
  },
  {
    id: 'floral-pastel',
    name: 'Floral Pastel',
    description: 'Sage green, warm ivory & soft blush',
    gradient: 'linear-gradient(90deg, #667765 0%, #9EAB9C 55%, #F8F6EF 100%)',
    dotColor: '#667765',
  },
  {
    id: 'traditional',
    name: 'Traditional',
    description: 'Heritage deep maroon & temple gold',
    gradient: 'linear-gradient(90deg, #5F1B26 0%, #8A3940 50%, #D4B274 100%)',
    dotColor: '#7A2330',
  },
];

const STORAGE_KEY = 'wb_website_theme';

interface ThemeContextValue {
  theme: WebsiteTheme;
  setTheme: (theme: WebsiteTheme) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'floral-pastel',
  setTheme: () => {},
});

function getInitialTheme(): WebsiteTheme {
  if (typeof window === 'undefined') return 'floral-pastel';
  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (saved === 'royal-gold' || saved === 'floral-pastel' || saved === 'traditional') {
    return saved;
  }
  return 'floral-pastel';
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<WebsiteTheme>(getInitialTheme);

  const setTheme = (next: WebsiteTheme) => {
    setThemeState(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, next);
    }
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme() {
  return useContext(ThemeContext);
}

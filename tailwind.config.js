/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ivory: {
          DEFAULT: '#F8F6EF',
          cream: '#F1EEE5',
          border: '#E4DFD2',
        },
        sage: {
          DEFAULT: '#899889',
          deep: '#667765',
          olive: '#777B55',
          soft: '#EEF1EC',
        },
        champagne: {
          DEFAULT: '#C5AD82',
          light: '#DDD0B6',
          dark: '#A38B61',
        },
        botanical: {
          text: '#34372F',
          muted: '#77776F',
          border: '#E4DFD2',
        },
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', '"Playfair Display"', 'Georgia', 'serif'],
        display: ['"Playfair Display"', '"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['Montserrat', '"Noto Sans Malayalam"', '"Noto Sans Devanagari"', 'system-ui', 'sans-serif'],
        dashboard: ['"DM Sans"', 'Montserrat', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        botanical: '0 14px 40px -16px rgba(52, 55, 47, 0.12)',
        sage: '0 16px 40px -14px rgba(102, 119, 101, 0.25)',
        gold: '0 12px 32px -12px rgba(197, 173, 130, 0.35)',
      },
    },
  },
  plugins: [],
};

import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const fileEnv = loadEnv(mode, process.cwd(), '');
  const getVar = (key: string) => fileEnv[key] || process.env[key] || '';

  const resolvedPublicSupabaseUrl =
    getVar('VITE_SUPABASE_URL') ||
    getVar('NEXT_PUBLIC_SUPABASE_URL') ||
    getVar('SUPABASE_URL');

  const resolvedPublicSupabaseKey =
    getVar('VITE_SUPABASE_PUBLISHABLE_KEY') ||
    getVar('VITE_SUPABASE_ANON_KEY') ||
    getVar('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY') ||
    getVar('NEXT_PUBLIC_SUPABASE_ANON_KEY') ||
    getVar('SUPABASE_ANON_KEY');

  return {
    plugins: [react()],
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(resolvedPublicSupabaseUrl),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(resolvedPublicSupabaseKey),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(resolvedPublicSupabaseKey),
    },
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: 'http://localhost:4000',
          changeOrigin: true,
        },
        '/uploads': {
          target: 'http://localhost:4000',
          changeOrigin: true,
        },
      },
    },
    build: {
      outDir: 'dist',
      rollupOptions: {
        output: {
          manualChunks: {
            'vendor-react': ['react', 'react-dom', 'react-router-dom'],
            'vendor-motion': ['framer-motion'],
            'vendor-charts': ['recharts'],
          },
        },
      },
    },
  };
});

import dotenv from 'dotenv';
import path from 'node:path';
import os from 'node:os';

dotenv.config();

const isVercel = Boolean(process.env.VERCEL);

const resolvedJwtSecret = (
  process.env.JWT_SECRET ||
  process.env.JWT_SECRET_KEY ||
  ''
).trim();

if (!resolvedJwtSecret) {
  console.warn(
    'Warning: JWT_SECRET is not set in environment variables. Using fallback key; please set JWT_SECRET in .env or Vercel Environment Variables.'
  );
}

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isVercel,
  appUrl: process.env.APP_URL || 'http://localhost:5173',
  jwtSecret:
    resolvedJwtSecret ||
    'wedding-book-fallback-jwt-secret-please-configure-env-var',
  supabaseUrl:
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    '',
  supabaseAnonKey:
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    '',
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  geminiApiKey: (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim(),
  gmailUser: process.env.GMAIL_USER || process.env.SMTP_USER || '',
  gmailAppPassword: process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS || '',
  smtpHost: process.env.SMTP_HOST || 'smtp.gmail.com',
  smtpPort: Number(process.env.SMTP_PORT || 465),
  uploadsDir: isVercel
    ? path.join(os.tmpdir(), 'wedding-book-uploads')
    : path.resolve(process.cwd(), 'server', 'uploads'),
  dataDir: isVercel
    ? path.join(os.tmpdir(), 'wedding-book-data')
    : path.resolve(process.cwd(), 'server', 'data'),
};

export const isSupabaseConfigured = Boolean(
  env.supabaseUrl && env.supabaseServiceRoleKey
);

export const isGeminiConfigured = Boolean(env.geminiApiKey);

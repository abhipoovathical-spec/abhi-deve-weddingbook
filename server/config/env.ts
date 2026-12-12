import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config();

const resolvedJwtSecret = (
  process.env.JWT_SECRET ||
  process.env.JWT_SECRET_KEY ||
  ''
).trim();

if (!resolvedJwtSecret) {
  throw new Error('JWT_SECRET is not set in environment variables (.env).');
}

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  appUrl: process.env.APP_URL || 'http://localhost:5173',
  jwtSecret: resolvedJwtSecret,
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  uploadsDir: path.resolve(process.cwd(), 'server', 'uploads'),
  dataDir: path.resolve(process.cwd(), 'server', 'data'),
};

export const isSupabaseConfigured = Boolean(
  env.supabaseUrl && env.supabaseServiceRoleKey
);

export const isRazorpayConfigured = Boolean(
  env.razorpayKeyId && env.razorpayKeySecret
);

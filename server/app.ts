import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import fs from 'node:fs';
import { env, isSupabaseConfigured } from './config/env.js';
import { ensureDatabaseReady } from './db/database.js';
import { ensureSupabaseAdminSeed } from './services/supabaseSeed.js';
import authRoutes from './routes/auth.js';
import weddingRoutes from './routes/weddings.js';
import publicRoutes from './routes/public.js';
import paymentRoutes, { RawBodyRequest } from './routes/payments.js';
import dashboardRoutes from './routes/dashboard.js';
import reportRoutes from './routes/reports.js';
import adminRoutes from './routes/admin.js';
import cardRoutes from './routes/cards.js';

export const app = express();

let supabaseSeeded = false;
app.use(async (_req, _res, next) => {
  try {
    await ensureDatabaseReady();
    if (!supabaseSeeded) {
      supabaseSeeded = true;
      ensureSupabaseAdminSeed().catch((err) =>
        console.warn('Supabase seed skipped:', err instanceof Error ? err.message : err)
      );
    }
    next();
  } catch (err) {
    next(err);
  }
});

app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false,
  })
);
app.use(
  cors({
    origin: (origin, cb) => {
      if (
        !origin ||
        origin.includes('localhost') ||
        origin.includes('127.0.0.1') ||
        origin.endsWith('.vercel.app') ||
        origin === env.appUrl
      ) {
        cb(null, true);
        return;
      }
      cb(null, true);
    },
    credentials: true,
  })
);
app.use(cookieParser());

// Capture raw body for Razorpay webhook signature validation
app.use(
  express.json({
    limit: '2mb',
    verify: (req, _res, buf) => {
      if ((req as Request).originalUrl.startsWith('/api/payments/webhook')) {
        (req as RawBodyRequest).rawBody = buf;
      }
    },
  })
);
app.use(express.urlencoded({ extended: true }));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  skip: (req) => req.path === '/me' || req.path === '/logout',
  standardHeaders: true,
  legacyHeaders: false,
});

const publicSubmitLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
});

app.use('/uploads', express.static(env.uploadsDir));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'Wedding Book API',
    supabase: isSupabaseConfigured ? 'connected' : 'disabled',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/weddings', weddingRoutes);
app.use('/api/public', publicSubmitLimiter, publicRoutes);
app.use('/api/payments', publicSubmitLimiter, paymentRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/cards', cardRoutes);

// Serve built client when running Express directly (non-Vercel)
const clientDist = path.resolve(process.cwd(), 'dist');
if (!process.env.VERCEL && fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
      next();
      return;
    }
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

// Multer & API error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  res.status(400).json({ error: err.message || 'Request error' });
});

export default app;

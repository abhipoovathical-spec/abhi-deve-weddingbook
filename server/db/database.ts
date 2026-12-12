import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';

fs.mkdirSync(env.dataDir, { recursive: true });
fs.mkdirSync(path.join(env.uploadsDir, 'gifts'), { recursive: true });
fs.mkdirSync(path.join(env.uploadsDir, 'weddings'), { recursive: true });
fs.mkdirSync(path.join(env.uploadsDir, 'screenshots'), { recursive: true });

const dbPath = path.join(env.dataDir, 'weddingbook.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      bride_name TEXT NOT NULL,
      groom_name TEXT NOT NULL,
      full_name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      mobile TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'couple' CHECK (role IN ('couple', 'family_admin', 'family_viewer', 'admin')),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS weddings (
      id TEXT PRIMARY KEY,
      wedding_code TEXT UNIQUE NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      bride_name TEXT NOT NULL,
      groom_name TEXT NOT NULL,
      wedding_date TEXT NOT NULL,
      venue TEXT NOT NULL,
      city TEXT NOT NULL,
      welcome_message TEXT NOT NULL,
      cover_photo_url TEXT,
      couple_photo_url TEXT,
      upi_id TEXT,
      upi_payee_name TEXT,
      upi_note TEXT,
      subscription_tier TEXT NOT NULL DEFAULT 'royal' CHECK (subscription_tier IN ('starter', 'royal', 'heritage')),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'archived')),
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS wedding_members (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL REFERENCES weddings(id) ON DELETE CASCADE,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      invited_email TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'viewer')),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('pending', 'active', 'revoked')),
      invited_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (wedding_id, invited_email)
    );

    CREATE TABLE IF NOT EXISTS guests (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL REFERENCES weddings(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      address TEXT,
      mobile TEXT,
      preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'ml', 'hi')),
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS gifts (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL REFERENCES weddings(id) ON DELETE CASCADE,
      guest_id TEXT NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
      gift_type TEXT NOT NULL CHECK (gift_type IN ('monetary', 'physical')),
      gift_name TEXT,
      gift_description TEXT,
      estimated_value REAL,
      amount REAL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'recorded', 'failed')),
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL REFERENCES weddings(id) ON DELETE CASCADE,
      guest_id TEXT NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
      gift_id TEXT NOT NULL REFERENCES gifts(id) ON DELETE CASCADE,
      amount REAL NOT NULL CHECK (amount > 0),
      currency TEXT NOT NULL DEFAULT 'INR',
      idempotency_key TEXT UNIQUE NOT NULL,
      razorpay_order_id TEXT UNIQUE,
      razorpay_payment_id TEXT UNIQUE,
      razorpay_signature TEXT,
      transaction_ref TEXT,
      payment_method TEXT DEFAULT 'upi',
      provider_mode TEXT NOT NULL DEFAULT 'razorpay_live' CHECK (provider_mode IN ('razorpay_live', 'test_simulation')),
      supporting_screenshot_url TEXT,
      status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'pending', 'verified', 'failed', 'refunded')),
      verified_at TEXT,
      raw_payload TEXT,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS gift_photos (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL REFERENCES weddings(id) ON DELETE CASCADE,
      gift_id TEXT NOT NULL REFERENCES gifts(id) ON DELETE CASCADE,
      guest_id TEXT NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
      file_url TEXT NOT NULL,
      file_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size_bytes INTEGER NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS qr_codes (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL REFERENCES weddings(id) ON DELETE CASCADE,
      qr_token TEXT UNIQUE NOT NULL,
      target_url TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      scan_count INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY,
      wedding_id TEXT NOT NULL REFERENCES weddings(id) ON DELETE CASCADE,
      plan_name TEXT NOT NULL CHECK (plan_name IN ('starter', 'royal', 'heritage')),
      amount_inr REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('trial', 'active', 'past_due', 'cancelled')),
      started_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      wedding_id TEXT REFERENCES weddings(id) ON DELETE CASCADE,
      user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'gift' CHECK (type IN ('gift', 'payment', 'family', 'system')),
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS wedding_cards (
      id TEXT PRIMARY KEY,
      wedding_id TEXT REFERENCES weddings(id) ON DELETE SET NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      slug TEXT UNIQUE NOT NULL,
      groom_name TEXT NOT NULL,
      bride_name TEXT NOT NULL,
      marriage_date TEXT NOT NULL,
      wedding_time TEXT NOT NULL,
      venue_name TEXT NOT NULL,
      venue_address TEXT NOT NULL,
      maps_url TEXT,
      schedule_json TEXT NOT NULL DEFAULT '[]',
      invitation_message TEXT NOT NULL,
      rsvp_phone TEXT,
      theme TEXT NOT NULL DEFAULT 'royal_gold' CHECK (theme IN ('royal_gold', 'floral_pastel', 'traditional')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token TEXT UNIQUE NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reported_issues (
      id TEXT PRIMARY KEY,
      wedding_id TEXT REFERENCES weddings(id) ON DELETE SET NULL,
      reporter_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_review', 'resolved')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_weddings_slug ON weddings(slug);
    CREATE INDEX IF NOT EXISTS idx_guests_wedding ON guests(wedding_id);
    CREATE INDEX IF NOT EXISTS idx_gifts_wedding ON gifts(wedding_id);
    CREATE INDEX IF NOT EXISTS idx_payments_wedding_status ON payments(wedding_id, status);
    CREATE INDEX IF NOT EXISTS idx_gift_photos_wedding ON gift_photos(wedding_id);
    CREATE INDEX IF NOT EXISTS idx_wedding_cards_slug ON wedding_cards(slug);
    CREATE INDEX IF NOT EXISTS idx_wedding_cards_user ON wedding_cards(user_id);
  `);

  cleanupDemoAndSeedAdmin();
}

function cleanupDemoAndSeedAdmin(): void {
  // Remove any previously seeded demo accounts and demo wedding records
  db.prepare('DELETE FROM gift_photos WHERE is_demo = 1').run();
  db.prepare('DELETE FROM payments WHERE is_demo = 1').run();
  db.prepare('DELETE FROM gifts WHERE is_demo = 1').run();
  db.prepare('DELETE FROM guests WHERE is_demo = 1').run();
  db.prepare('DELETE FROM weddings WHERE is_demo = 1').run();
  db.prepare("DELETE FROM notifications WHERE id = 'notif-demo-01'").run();
  db.prepare("DELETE FROM reported_issues WHERE id = 'issue-demo-01'").run();
  db.prepare("DELETE FROM users WHERE email IN ('admin@weddingbook.in', 'rahul.priya@weddingbook.in')").run();

  // Ensure the real Platform Admin account exists with bcrypt-hashed password
  const adminEmail = 'abhipvkl@gmail.com';
  const adminHash = bcrypt.hashSync('10082006', 10);
  const existingAdmin = db
    .prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)')
    .get(adminEmail) as { id: string } | undefined;

  if (!existingAdmin) {
    db.prepare(`
      INSERT INTO users (id, bride_name, groom_name, full_name, email, mobile, password_hash, role, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'admin', 1)
    `).run(
      'user-admin-real',
      'Platform',
      'Admin',
      'ABHINAND (Admin)',
      adminEmail,
      '9847000001',
      adminHash
    );
  } else {
    db.prepare(`
      UPDATE users
      SET password_hash = ?, role = 'admin', is_active = 1, updated_at = datetime('now')
      WHERE id = ?
    `).run(adminHash, existingAdmin.id);
  }
}

export function generateId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

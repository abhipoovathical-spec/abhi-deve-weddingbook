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
  `);

  seedDemoData();
}

function createSampleSvgGiftAssets(): void {
  const giftsDir = path.join(env.uploadsDir, 'gifts');
  const weddingsDir = path.join(env.uploadsDir, 'weddings');

  const coupleSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600" viewBox="0 0 900 600">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#702D3A"/>
        <stop offset="100%" stop-color="#4A1A24"/>
      </linearGradient>
      <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#DFC48C"/>
        <stop offset="100%" stop-color="#C6A15B"/>
      </linearGradient>
    </defs>
    <rect width="900" height="600" fill="url(#bg)"/>
    <rect x="28" y="28" width="844" height="544" rx="24" fill="none" stroke="url(#gold)" stroke-width="2" opacity="0.7"/>
    <circle cx="450" cy="240" r="110" fill="#FAF7F0" opacity="0.12"/>
    <text x="450" y="220" text-anchor="middle" fill="#DFC48C" font-family="Georgia, serif" font-size="22" letter-spacing="6">DEMO WEDDING PORTRAIT</text>
    <text x="450" y="290" text-anchor="middle" fill="#FAF7F0" font-family="Georgia, serif" font-size="60" font-weight="bold">Rahul &amp; Priya</text>
    <text x="450" y="345" text-anchor="middle" fill="#C6A15B" font-family="sans-serif" font-size="20" letter-spacing="3">KOCHI • KERALA</text>
    <path d="M360 390 Q450 430 540 390" fill="none" stroke="#C6A15B" stroke-width="2"/>
  </svg>`;

  const brassLampSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
    <rect width="800" height="600" fill="#FAF7F0"/>
    <rect x="30" y="30" width="740" height="540" rx="20" fill="#FFFFFF" stroke="#C6A15B" stroke-width="2"/>
    <circle cx="400" cy="240" r="110" fill="#FCF9F2" stroke="#C6A15B" stroke-width="2"/>
    <ellipse cx="400" cy="390" rx="95" ry="18" fill="#C6A15B"/>
    <rect x="386" y="220" width="28" height="170" rx="8" fill="#A78440"/>
    <path d="M330 220 Q400 265 470 220 Z" fill="#C6A15B"/>
    <path d="M400 135 C418 165 418 195 400 205 C382 195 382 165 400 135 Z" fill="#702D3A"/>
    <text x="400" y="465" text-anchor="middle" fill="#292525" font-family="Georgia, serif" font-size="28">Nilavilakku Brass Lamp</text>
    <text x="400" y="502" text-anchor="middle" fill="#702D3A" font-family="sans-serif" font-size="16">Demo Gift Photograph</text>
  </svg>`;

  const dinnerSetSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
    <rect width="800" height="600" fill="#FAF7F0"/>
    <rect x="30" y="30" width="740" height="540" rx="20" fill="#FFFFFF" stroke="#C6A15B" stroke-width="2"/>
    <circle cx="340" cy="250" r="95" fill="#FDF6F7" stroke="#702D3A" stroke-width="4"/>
    <circle cx="340" cy="250" r="65" fill="none" stroke="#C6A15B" stroke-width="2"/>
    <circle cx="475" cy="275" r="70" fill="#FCF9F2" stroke="#C6A15B" stroke-width="4"/>
    <text x="400" y="455" text-anchor="middle" fill="#292525" font-family="Georgia, serif" font-size="28">Royal Bone China Dinner Set</text>
    <text x="400" y="492" text-anchor="middle" fill="#702D3A" font-family="sans-serif" font-size="16">Demo Gift Photograph</text>
  </svg>`;

  const silkSareeSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
    <rect width="800" height="600" fill="#FAF7F0"/>
    <rect x="30" y="30" width="740" height="540" rx="20" fill="#FFFFFF" stroke="#C6A15B" stroke-width="2"/>
    <rect x="240" y="130" width="320" height="230" rx="18" fill="#702D3A"/>
    <rect x="240" y="305" width="320" height="38" fill="#C6A15B"/>
    <path d="M270 175 L530 175 M270 215 L530 215 M270 255 L530 255" stroke="#DFC48C" stroke-width="2" stroke-dasharray="8 8"/>
    <text x="400" y="455" text-anchor="middle" fill="#292525" font-family="Georgia, serif" font-size="28">Kanchipuram Silk Gift Box</text>
    <text x="400" y="492" text-anchor="middle" fill="#702D3A" font-family="sans-serif" font-size="16">Demo Gift Photograph</text>
  </svg>`;

  const files: Array<[string, string]> = [
    [path.join(weddingsDir, 'demo-rahul-priya.svg'), coupleSvg],
    [path.join(giftsDir, 'demo-brass-lamp.svg'), brassLampSvg],
    [path.join(giftsDir, 'demo-dinner-set.svg'), dinnerSetSvg],
    [path.join(giftsDir, 'demo-silk-saree.svg'), silkSareeSvg],
  ];

  for (const [target, content] of files) {
    if (!fs.existsSync(target)) {
      fs.writeFileSync(target, content, 'utf8');
    }
  }
}

function seedDemoData(): void {
  createSampleSvgGiftAssets();

  const existingAdmin = db.prepare('SELECT id FROM users WHERE email = ?').get('admin@weddingbook.in');
  if (!existingAdmin) {
    const adminPass = bcrypt.hashSync('Admin@123', 10);
    db.prepare(`
      INSERT INTO users (id, bride_name, groom_name, full_name, email, mobile, password_hash, role)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'user-admin-001',
      'Platform',
      'Admin',
      'Wedding Book Administrator',
      'admin@weddingbook.in',
      '9847000000',
      adminPass,
      'admin'
    );
  }

  const existingCouple = db.prepare('SELECT id FROM users WHERE email = ?').get('rahul.priya@weddingbook.in');
  if (!existingCouple) {
    const couplePass = bcrypt.hashSync('Password@123', 10);
    db.prepare(`
      INSERT INTO users (id, bride_name, groom_name, full_name, email, mobile, password_hash, role)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'user-couple-demo-001',
      'Priya Nair',
      'Rahul Menon',
      'Rahul & Priya',
      'rahul.priya@weddingbook.in',
      '9847001122',
      couplePass,
      'couple'
    );

    const weddingId = 'wed-demo-001';
    db.prepare(`
      INSERT INTO weddings (
        id, wedding_code, slug, owner_user_id, bride_name, groom_name,
        wedding_date, venue, city, welcome_message, cover_photo_url, couple_photo_url,
        upi_id, upi_payee_name, upi_note, subscription_tier, status, is_demo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      weddingId,
      'WB-2026-0001',
      'rahul-priya',
      'user-couple-demo-001',
      'Priya',
      'Rahul',
      '2026-12-18',
      'Le Meridien Convention Centre, Maradu',
      'Kochi, Kerala',
      'Your blessings and presence mean the world to us as we begin our forever together. Thank you for celebrating our special day!',
      '/uploads/weddings/demo-rahul-priya.svg',
      '/uploads/weddings/demo-rahul-priya.svg',
      'rahulpriya@okaxis',
      'Rahul Menon & Priya Nair',
      'Wedding Blessings for Rahul & Priya',
      'royal',
      'active',
      1
    );

    db.prepare(`
      INSERT INTO wedding_members (id, wedding_id, user_id, invited_email, role, status, invited_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      'wm-demo-001',
      weddingId,
      'user-couple-demo-001',
      'rahul.priya@weddingbook.in',
      'owner',
      'active',
      'user-couple-demo-001'
    );

    db.prepare(`
      INSERT INTO qr_codes (id, wedding_id, qr_token, target_url, version, scan_count, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      'qr-demo-001',
      weddingId,
      crypto.randomBytes(12).toString('hex'),
      `${env.appUrl}/w/rahul-priya`,
      1,
      48,
      1
    );

    db.prepare(`
      INSERT INTO subscriptions (id, wedding_id, plan_name, amount_inr, status)
      VALUES (?, ?, ?, ?, ?)
    `).run('sub-demo-001', weddingId, 'royal', 1999, 'active');

    const demoEntries = [
      {
        guestId: 'guest-demo-01',
        name: 'Suresh & Meera Krishnan',
        address: 'Panampilly Nagar, Kochi',
        mobile: '9895112233',
        lang: 'en',
        type: 'monetary',
        amount: 5001,
        daysAgo: 4,
        payId: 'pay_demo_991801',
        ref: 'UPI-412098761231',
      },
      {
        guestId: 'guest-demo-02',
        name: 'Anandhu Vijayan',
        address: 'Thrissur East, Kerala',
        mobile: '9447123456',
        lang: 'ml',
        type: 'monetary',
        amount: 2001,
        daysAgo: 3,
        payId: 'pay_demo_991802',
        ref: 'UPI-412098764412',
      },
      {
        guestId: 'guest-demo-03',
        name: 'Divya & Karthik Sharma',
        address: 'Indiranagar, Bengaluru',
        mobile: '9900112244',
        lang: 'en',
        type: 'physical',
        giftName: 'Traditional Kerala Nilavilakku Brass Lamp',
        giftDesc: 'Handcrafted 5-wick brass ceremonial lamp from Mannar artisans.',
        estValue: 4500,
        photoUrl: '/uploads/gifts/demo-brass-lamp.svg',
        photoName: 'demo-brass-lamp.svg',
        daysAgo: 3,
      },
      {
        guestId: 'guest-demo-04',
        name: 'Arjun Nambiar',
        address: 'Calicut Beach Road, Kozhikode',
        mobile: '9846223344',
        lang: 'ml',
        type: 'monetary',
        amount: 1001,
        daysAgo: 2,
        payId: 'pay_demo_991803',
        ref: 'UPI-412098768899',
      },
      {
        guestId: 'guest-demo-05',
        name: 'Lakshmi & Mohan Kurup',
        address: 'Kowdiar, Thiruvananthapuram',
        mobile: '9446998877',
        lang: 'en',
        type: 'physical',
        giftName: 'Royal Bone China 32-Piece Dinner Set',
        giftDesc: 'Gold-rimmed porcelain dinnerware set wrapped in ivory ribbon.',
        estValue: 6800,
        photoUrl: '/uploads/gifts/demo-dinner-set.svg',
        photoName: 'demo-dinner-set.svg',
        daysAgo: 2,
      },
      {
        guestId: 'guest-demo-06',
        name: 'Sneha & Vivek Pillai',
        address: 'Edappally, Kochi',
        mobile: '9745889900',
        lang: 'en',
        type: 'monetary',
        amount: 5001,
        daysAgo: 1,
        payId: 'pay_demo_991804',
        ref: 'UPI-412098772201',
      },
      {
        guestId: 'guest-demo-07',
        name: 'Gopika Menon',
        address: 'Palarivattom, Kochi',
        mobile: '9847556677',
        lang: 'ml',
        type: 'physical',
        giftName: 'Kanchipuram Silk Saree Gift Box',
        giftDesc: 'Deep maroon & gold zari bridal gift box from Aunt Gopika.',
        estValue: 12000,
        photoUrl: '/uploads/gifts/demo-silk-saree.svg',
        photoName: 'demo-silk-saree.svg',
        daysAgo: 0,
      },
      {
        guestId: 'guest-demo-08',
        name: 'Rohan Deshmukh',
        address: 'Bandra West, Mumbai',
        mobile: '9820113355',
        lang: 'hi',
        type: 'monetary',
        amount: 10001,
        daysAgo: 0,
        payId: 'pay_demo_991805',
        ref: 'UPI-412098779955',
      },
    ];

    const insertGuest = db.prepare(`
      INSERT INTO guests (id, wedding_id, full_name, address, mobile, preferred_language, is_demo, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, datetime('now', ?))
    `);
    const insertGift = db.prepare(`
      INSERT INTO gifts (id, wedding_id, guest_id, gift_type, gift_name, gift_description, estimated_value, amount, status, is_demo, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, datetime('now', ?))
    `);
    const insertPayment = db.prepare(`
      INSERT INTO payments (
        id, wedding_id, guest_id, gift_id, amount, currency, idempotency_key,
        razorpay_order_id, razorpay_payment_id, transaction_ref, payment_method,
        provider_mode, status, verified_at, is_demo, created_at
      ) VALUES (?, ?, ?, ?, ?, 'INR', ?, ?, ?, ?, 'upi', 'test_simulation', 'verified', datetime('now', ?), 1, datetime('now', ?))
    `);
    const insertPhoto = db.prepare(`
      INSERT INTO gift_photos (id, wedding_id, gift_id, guest_id, file_url, file_name, mime_type, file_size_bytes, is_demo, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 'image/svg+xml', 1024, 1, datetime('now', ?))
    `);

    for (const item of demoEntries) {
      const offset = `-${item.daysAgo} days`;
      insertGuest.run(item.guestId, weddingId, item.name, item.address, item.mobile, item.lang, offset);
      const giftId = `gift-${item.guestId}`;
      if (item.type === 'monetary') {
        insertGift.run(giftId, weddingId, item.guestId, 'monetary', null, null, null, item.amount ?? 0, 'verified', offset);
        insertPayment.run(
          `pay-${item.guestId}`,
          weddingId,
          item.guestId,
          giftId,
          item.amount ?? 0,
          `idem-${item.guestId}`,
          `order_demo_${item.guestId}`,
          item.payId ?? `pay_${item.guestId}`,
          item.ref ?? `UPI-${item.guestId}`,
          offset,
          offset
        );
      } else {
        insertGift.run(
          giftId,
          weddingId,
          item.guestId,
          'physical',
          item.giftName ?? '',
          item.giftDesc ?? '',
          item.estValue ?? null,
          null,
          'recorded',
          offset
        );
        if (item.photoUrl) {
          insertPhoto.run(
            `photo-${item.guestId}`,
            weddingId,
            giftId,
            item.guestId,
            item.photoUrl,
            item.photoName ?? 'gift.svg',
            offset
          );
        }
      }
    }

    db.prepare(`
      INSERT INTO notifications (id, wedding_id, user_id, title, message, type, is_read)
      VALUES (?, ?, ?, ?, ?, ?, 0)
    `).run(
      'notif-demo-01',
      weddingId,
      'user-couple-demo-001',
      'Welcome to Your Demo Wedding Book',
      'Explore Rahul & Priya’s sample records (clearly marked as Demo Data) or create your own live wedding profile.',
      'system'
    );

    db.prepare(`
      INSERT INTO reported_issues (id, wedding_id, reporter_email, subject, description, status)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      'issue-demo-01',
      weddingId,
      'rahul.priya@weddingbook.in',
      'Sample Venue Update Query',
      'Demo support ticket: How do we add a second reception hall name on our QR poster?',
      'resolved'
    );
  }
}

export function generateId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';

export interface StatementLike {
  get(...params: unknown[]): unknown;
  all(...params: unknown[]): unknown[];
  run(...params: unknown[]): unknown;
}

export interface DbLike {
  exec(sql: string): void;
  prepare(sql: string): StatementLike;
}

fs.mkdirSync(env.dataDir, { recursive: true });
fs.mkdirSync(path.join(env.uploadsDir, 'gifts'), { recursive: true });
fs.mkdirSync(path.join(env.uploadsDir, 'weddings'), { recursive: true });
fs.mkdirSync(path.join(env.uploadsDir, 'screenshots'), { recursive: true });

const dbPath = path.join(env.dataDir, 'weddingbook.db');

let activeDb: DbLike | null = null;
let readyPromise: Promise<void> | null = null;

function createSqlJsAdapter(SQL: { Database: new (data?: Uint8Array) => unknown }): DbLike {
  const existingBytes = fs.existsSync(dbPath) ? new Uint8Array(fs.readFileSync(dbPath)) : undefined;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sqlDb = new SQL.Database(existingBytes) as any;

  const persist = () => {
    try {
      const data = sqlDb.export() as Uint8Array;
      fs.writeFileSync(dbPath, Buffer.from(data));
    } catch {
      // Ignore write errors in read-only edge cases
    }
  };

  return {
    exec(sql: string) {
      sqlDb.run(sql);
      persist();
    },
    prepare(sql: string): StatementLike {
      return {
        get(...params: unknown[]) {
          const stmt = sqlDb.prepare(sql);
          try {
            if (params.length > 0) stmt.bind(params);
            if (!stmt.step()) return undefined;
            return stmt.getAsObject();
          } finally {
            stmt.free();
          }
        },
        all(...params: unknown[]) {
          const stmt = sqlDb.prepare(sql);
          const rows: unknown[] = [];
          try {
            if (params.length > 0) stmt.bind(params);
            while (stmt.step()) {
              rows.push(stmt.getAsObject());
            }
            return rows;
          } finally {
            stmt.free();
          }
        },
        run(...params: unknown[]) {
          sqlDb.run(sql, params);
          persist();
          return { changes: sqlDb.getRowsModified?.() ?? 1 };
        },
      };
    },
  };
}

export const db: DbLike = {
  exec(sql: string) {
    if (!activeDb) throw new Error('Database not initialized yet.');
    activeDb.exec(sql);
  },
  prepare(sql: string) {
    if (!activeDb) throw new Error('Database not initialized yet.');
    return activeDb.prepare(sql);
  },
};

export async function ensureDatabaseReady(): Promise<void> {
  if (activeDb) return;
  if (!readyPromise) {
    readyPromise = (async () => {
      try {
        const { DatabaseSync } = require('node:sqlite') as {
          DatabaseSync: new (p: string) => DbLike;
        };
        const nativeDb = new DatabaseSync(dbPath);
        nativeDb.exec('PRAGMA foreign_keys = ON;');
        nativeDb.exec('PRAGMA journal_mode = WAL;');
        activeDb = nativeDb;
      } catch {
        // Fallback for Node 20/22 runtimes without node:sqlite (e.g. Vercel Serverless)
        const initSqlJs = require('sql.js') as (cfg?: {
          locateFile?: (f: string) => string;
        }) => Promise<{ Database: new (data?: Uint8Array) => unknown }>;
        const wasmPath = require.resolve('sql.js/dist/sql-wasm.wasm');
        const SQL = await initSqlJs({
          locateFile: () => wasmPath,
        });
        const adapter = createSqlJsAdapter(SQL);
        adapter.exec('PRAGMA foreign_keys = ON;');
        activeDb = adapter;
      }
      initSchemaAndAdmin();
    })();
  }
  await readyPromise;
}

export function initSchemaAndAdmin(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      bride_name TEXT NOT NULL,
      groom_name TEXT NOT NULL,
      full_name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      mobile TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'couple' CHECK (role IN ('couple', 'family_admin', 'family_viewer', 'sub_admin', 'admin')),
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
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'unverified', 'verified', 'recorded', 'failed')),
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
      upi_id TEXT,
      payment_method TEXT DEFAULT 'upi',
      provider_mode TEXT NOT NULL DEFAULT 'direct_upi' CHECK (provider_mode IN ('direct_upi', 'ai_ocr_upi', 'razorpay_live', 'test_simulation')),
      supporting_screenshot_url TEXT,
      status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'pending', 'unverified', 'verified', 'failed', 'refunded')),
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
    CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_unique_verified_utr ON payments(LOWER(transaction_ref)) WHERE transaction_ref IS NOT NULL AND transaction_ref <> '' AND status = 'verified';
    CREATE INDEX IF NOT EXISTS idx_gift_photos_wedding ON gift_photos(wedding_id);
    CREATE INDEX IF NOT EXISTS idx_wedding_cards_slug ON wedding_cards(slug);
    CREATE INDEX IF NOT EXISTS idx_wedding_cards_user ON wedding_cards(user_id);
  `);

  try {
    db.exec('ALTER TABLE payments ADD COLUMN upi_id TEXT');
  } catch {
    // column already exists
  }

  // Migrate existing SQLite payments/gifts tables if they still have older CHECK constraints
  try {
    const paySqlRow = db
      .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'payments'")
      .get() as { sql?: string } | undefined;
    if (paySqlRow?.sql && (!paySqlRow.sql.includes('ai_ocr_upi') || !paySqlRow.sql.includes('unverified'))) {
      db.exec(`
        PRAGMA foreign_keys = OFF;
        CREATE TABLE payments_new (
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
          upi_id TEXT,
          payment_method TEXT DEFAULT 'upi',
          provider_mode TEXT NOT NULL DEFAULT 'direct_upi' CHECK (provider_mode IN ('direct_upi', 'ai_ocr_upi', 'razorpay_live', 'test_simulation')),
          supporting_screenshot_url TEXT,
          status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'pending', 'unverified', 'verified', 'failed', 'refunded')),
          verified_at TEXT,
          raw_payload TEXT,
          is_demo INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO payments_new (id, wedding_id, guest_id, gift_id, amount, currency, idempotency_key, razorpay_order_id, razorpay_payment_id, razorpay_signature, transaction_ref, upi_id, payment_method, provider_mode, supporting_screenshot_url, status, verified_at, raw_payload, is_demo, created_at)
        SELECT id, wedding_id, guest_id, gift_id, amount, currency, idempotency_key, razorpay_order_id, razorpay_payment_id, razorpay_signature, transaction_ref, upi_id, payment_method, provider_mode, supporting_screenshot_url, status, verified_at, raw_payload, is_demo, created_at FROM payments;
        DROP TABLE payments;
        ALTER TABLE payments_new RENAME TO payments;
        CREATE INDEX IF NOT EXISTS idx_payments_wedding_status ON payments(wedding_id, status);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_unique_verified_utr ON payments(LOWER(transaction_ref)) WHERE transaction_ref IS NOT NULL AND transaction_ref <> '' AND status = 'verified';
        PRAGMA foreign_keys = ON;
      `);
    }
    const giftSqlRow = db
      .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'gifts'")
      .get() as { sql?: string } | undefined;
    if (giftSqlRow?.sql && !giftSqlRow.sql.includes('unverified')) {
      db.exec(`
        PRAGMA foreign_keys = OFF;
        CREATE TABLE gifts_new (
          id TEXT PRIMARY KEY,
          wedding_id TEXT NOT NULL REFERENCES weddings(id) ON DELETE CASCADE,
          guest_id TEXT NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
          gift_type TEXT NOT NULL CHECK (gift_type IN ('monetary', 'physical')),
          gift_name TEXT,
          gift_description TEXT,
          estimated_value REAL,
          amount REAL,
          status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'unverified', 'verified', 'recorded', 'failed')),
          is_demo INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO gifts_new SELECT * FROM gifts;
        DROP TABLE gifts;
        ALTER TABLE gifts_new RENAME TO gifts;
        CREATE INDEX IF NOT EXISTS idx_gifts_wedding ON gifts(wedding_id);
        PRAGMA foreign_keys = ON;
      `);
    }
    const userSqlRow = db
      .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'")
      .get() as { sql?: string } | undefined;
    if (userSqlRow?.sql && !userSqlRow.sql.includes('sub_admin')) {
      db.exec(`
        PRAGMA foreign_keys = OFF;
        CREATE TABLE users_new (
          id TEXT PRIMARY KEY,
          bride_name TEXT NOT NULL,
          groom_name TEXT NOT NULL,
          full_name TEXT NOT NULL,
          email TEXT UNIQUE NOT NULL,
          mobile TEXT UNIQUE NOT NULL,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'couple' CHECK (role IN ('couple', 'family_admin', 'family_viewer', 'sub_admin', 'admin')),
          is_active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO users_new SELECT id, bride_name, groom_name, full_name, email, mobile, password_hash, role, is_active, created_at, updated_at FROM users;
        DROP TABLE users;
        ALTER TABLE users_new RENAME TO users;
        PRAGMA foreign_keys = ON;
      `);
    }
  } catch (err) {
    console.warn('SQLite migration warning:', err);
  }

  normalizeLegacyIdsToUuids();
  cleanupDemoAndSeedAdmin();
}

const ADMIN_USER_UUID = '8b33b886-0b65-4a36-9622-80dc766aa665';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LEGACY_PREFIX_RE = /^(?:user|wed|wm|guest|gift|pay|photo|qr|sub|notif|card|rst|issue)-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

function toCanonicalUuid(raw: string | null | undefined): string | null {
  if (!raw) return null;
  if (raw === 'user-admin-real') return ADMIN_USER_UUID;
  if (UUID_RE.test(raw)) return raw;
  const match = LEGACY_PREFIX_RE.exec(raw);
  return match ? match[1] : raw;
}

function normalizeLegacyIdsToUuids(): void {
  const tableColumns: Array<{ table: string; cols: string[] }> = [
    { table: 'users', cols: ['id'] },
    { table: 'weddings', cols: ['id', 'owner_user_id'] },
    { table: 'wedding_members', cols: ['id', 'wedding_id', 'user_id', 'invited_by'] },
    { table: 'guests', cols: ['id', 'wedding_id'] },
    { table: 'gifts', cols: ['id', 'wedding_id', 'guest_id'] },
    { table: 'payments', cols: ['id', 'wedding_id', 'guest_id', 'gift_id'] },
    { table: 'gift_photos', cols: ['id', 'wedding_id', 'gift_id', 'guest_id'] },
    { table: 'qr_codes', cols: ['id', 'wedding_id'] },
    { table: 'subscriptions', cols: ['id', 'wedding_id'] },
    { table: 'notifications', cols: ['id', 'wedding_id', 'user_id'] },
    { table: 'wedding_cards', cols: ['id', 'wedding_id', 'user_id'] },
    { table: 'password_resets', cols: ['id', 'user_id'] },
    { table: 'reported_issues', cols: ['id', 'wedding_id'] },
  ];

  let needsMigration = false;
  for (const { table, cols } of tableColumns) {
    const rows = db.prepare(`SELECT ${cols.join(', ')} FROM ${table}`).all() as Array<Record<string, string | null>>;
    if (rows.some((r) => cols.some((c) => r[c] && toCanonicalUuid(r[c]) !== r[c]))) {
      needsMigration = true;
      break;
    }
  }
  if (!needsMigration) return;

  db.exec('PRAGMA foreign_keys = OFF;');
  try {
    for (const { table, cols } of tableColumns) {
      const rows = db.prepare(`SELECT rowid, ${cols.join(', ')} FROM ${table}`).all() as Array<
        Record<string, string | number | null>
      >;
      for (const row of rows) {
        const updates: string[] = [];
        const values: Array<string | number | null> = [];
        for (const col of cols) {
          const val = row[col] as string | null;
          const next = toCanonicalUuid(val);
          if (val && next && next !== val) {
            updates.push(`${col} = ?`);
            values.push(next);
          }
        }
        if (updates.length > 0) {
          values.push(row.rowid as number);
          db.prepare(`UPDATE ${table} SET ${updates.join(', ')} WHERE rowid = ?`).run(...values);
        }
      }
    }
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }
}

function cleanupDemoAndSeedAdmin(): void {
  db.prepare('DELETE FROM gift_photos WHERE is_demo = 1').run();
  db.prepare('DELETE FROM payments WHERE is_demo = 1').run();
  db.prepare('DELETE FROM gifts WHERE is_demo = 1').run();
  db.prepare('DELETE FROM guests WHERE is_demo = 1').run();
  db.prepare('DELETE FROM weddings WHERE is_demo = 1').run();
  db.prepare("DELETE FROM notifications WHERE id = 'notif-demo-01'").run();
  db.prepare("DELETE FROM reported_issues WHERE id = 'issue-demo-01'").run();
  db.prepare("DELETE FROM users WHERE email IN ('admin@weddingbook.in', 'rahul.priya@weddingbook.in')").run();

  const adminEmail = 'abhipvkl@gmail.com';
  const adminHash = bcrypt.hashSync('10082006', 10);

  // Only the Super Admin holds the main 'admin' role
  db.prepare("UPDATE users SET role = 'sub_admin' WHERE role = 'admin' AND LOWER(email) <> LOWER(?)").run(
    adminEmail
  );

  const existingAdmin = db
    .prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)')
    .get(adminEmail) as { id: string } | undefined;

  if (!existingAdmin) {
    db.prepare(`
      INSERT INTO users (id, bride_name, groom_name, full_name, email, mobile, password_hash, role, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'admin', 1)
    `).run(
      ADMIN_USER_UUID,
      'Platform',
      'Owner',
      'ABHINAND (Super Admin)',
      adminEmail,
      '8590172882',
      adminHash
    );
  } else {
    db.prepare(`
      UPDATE users
      SET full_name = 'ABHINAND (Super Admin)', mobile = '8590172882', password_hash = ?, role = 'admin', is_active = 1, updated_at = datetime('now')
      WHERE id = ?
    `).run(adminHash, existingAdmin.id);
  }
}

export function generateId(_prefix?: string): string {
  return crypto.randomUUID();
}

import bcrypt from 'bcryptjs';
import { isSupabaseConfigured } from '../config/env.js';
import { supabaseAdmin } from './supabase.js';
import { syncLocalSqliteToSupabase } from './supabaseSync.js';

export async function ensureSupabaseAdminSeed(): Promise<void> {
  if (!isSupabaseConfigured || !supabaseAdmin) return;

  const adminEmail = 'abhipvkl@gmail.com';
  const adminUuid = '8b33b886-0b65-4a36-9622-80dc766aa665';
  const passwordHash = bcrypt.hashSync('10082006', 10);

  const { data: existing, error: lookupError } = await supabaseAdmin
    .from('users')
    .select('id, email, role, auth_uid')
    .eq('email', adminEmail)
    .maybeSingle();

  if (lookupError) {
    console.warn('Supabase admin lookup warning:', lookupError.message);
    return;
  }

  if (!existing) {
    const { error: insertError } = await supabaseAdmin.from('users').insert({
      id: adminUuid,
      auth_uid: adminUuid,
      bride_name: 'Platform',
      groom_name: 'Owner',
      full_name: 'ABHINAND (Super Admin)',
      email: adminEmail,
      mobile: '8590172882',
      password_hash: passwordHash,
      role: 'admin',
      is_active: true,
    });
    if (insertError) {
      console.warn('Supabase admin seed insert warning:', insertError.message);
    } else {
      console.log('Supabase owner/admin account seeded:', adminEmail);
    }
  } else {
    await supabaseAdmin
      .from('users')
      .update({
        auth_uid: existing.auth_uid || adminUuid,
        full_name: 'ABHINAND (Super Admin)',
        mobile: '8590172882',
        role: 'admin',
        is_active: true,
        password_hash: passwordHash,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id);
  }

  // Ensure only the Super Admin holds the main 'admin' role
  await supabaseAdmin
    .from('users')
    .update({ role: 'sub_admin', updated_at: new Date().toISOString() })
    .eq('role', 'admin')
    .neq('email', adminEmail);

  await syncLocalSqliteToSupabase();
}

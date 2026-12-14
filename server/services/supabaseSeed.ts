import bcrypt from 'bcryptjs';
import { isSupabaseConfigured } from '../config/env.js';
import { supabaseAdmin } from './supabase.js';

export async function ensureSupabaseAdminSeed(): Promise<void> {
  if (!isSupabaseConfigured || !supabaseAdmin) return;

  const adminEmail = 'abhipvkl@gmail.com';
  const passwordHash = bcrypt.hashSync('10082006', 10);

  const { data: existing, error: lookupError } = await supabaseAdmin
    .from('users')
    .select('id, email, role')
    .eq('email', adminEmail)
    .maybeSingle();

  if (lookupError) {
    console.warn('Supabase admin lookup warning:', lookupError.message);
    return;
  }

  if (!existing) {
    const { error: insertError } = await supabaseAdmin.from('users').insert({
      bride_name: 'Platform',
      groom_name: 'Owner',
      full_name: 'ABHINAND (Owner & Admin)',
      email: adminEmail,
      mobile: '9847000001',
      password_hash: passwordHash,
      role: 'admin',
      is_active: true,
    });
    if (insertError) {
      console.warn('Supabase admin seed insert warning:', insertError.message);
    } else {
      console.log('Supabase owner/admin account seeded:', adminEmail);
    }
  }
}


import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const cloudConfigured = Boolean(url && anon && !url.includes('YOUR_PROJECT') && !anon.includes('YOUR_'));
export const supabase = cloudConfigured ? createClient(url, anon, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
}) : null;

export async function getCloudUser() {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session?.user ?? null;
}

export async function sendMagicLink(email) {
  if (!supabase) throw new Error('Add your Supabase URL and publishable/anon key to .env.local first.');
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: window.location.origin }
  });
  if (error) throw error;
}

export async function signOutCloud() {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function pullState(userId) {
  if (!supabase) return null;
  const { data, error } = await supabase.from('study_accounts')
    .select('app_state,updated_at').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return data?.app_state ?? null;
}

export async function pushState(userId, appState) {
  if (!supabase) return;
  const { error } = await supabase.from('study_accounts').upsert({
    user_id: userId, app_state: appState, updated_at: new Date().toISOString()
  }, { onConflict: 'user_id' });
  if (error) throw error;
}

export async function uploadProof(userId, dataUrl, dayNumber) {
  if (!supabase) throw new Error('Cloud storage is not configured.');
  const blob = await (await fetch(dataUrl)).blob();
  const ext = blob.type === 'image/png' ? 'png' : 'jpg';
  const path = `${userId}/${Date.now()}-day-${dayNumber}.${ext}`;
  const { error } = await supabase.storage.from('study-proofs').upload(path, blob, {
    contentType: blob.type, upsert: false
  });
  if (error) throw error;
  const { data, error: urlError } = await supabase.storage.from('study-proofs').createSignedUrl(path, 60*60*24*30);
  if (urlError) throw urlError;
  return { path, signedUrl: data.signedUrl };
}

import { createClient } from '@supabase/supabase-js';

// Public project settings. The publishable key is meant to ship in the browser:
// every table is protected by Row Level Security in the database
// (supabase/migrations). Never put the secret/service-role key here.
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL ?? 'https://xlsvgktnexruqlcwqxtw.supabase.co';
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_VflCSsszP4Y7gflG0GyQaA_CeEQokCD';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

export type Role = 'member' | 'expert' | 'admin';

export interface Profile {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  country: string | null;
  role: Role;
  created_at: string;
}

/** Sign-in providers switched on in the Supabase dashboard (public endpoint). */
export async function enabledProviders(): Promise<Record<string, boolean>> {
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY } });
    const j = await r.json();
    return (j.external ?? {}) as Record<string, boolean>;
  } catch {
    return {};
  }
}

/** Where sign-in links and OAuth return to. */
export const APP_URL = `${window.location.origin}/app/`;

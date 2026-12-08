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

/** Call an Edge Function; returns its JSON, or throws an Error with its message. */
export async function callFn<T = Record<string, unknown>>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    let msg = error.message;
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const j = await (error as any).context?.json?.();
      if (j?.error) msg = j.error;
    } catch {
      /* keep the generic message */
    }
    throw new Error(msg);
  }
  return data as T;
}

export const money = (cents: number, currency = 'usd') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: currency.toUpperCase(), maximumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);

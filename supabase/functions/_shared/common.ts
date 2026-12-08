// Shared helpers for pnlpro.fit Edge Functions.
// Secrets (set in Supabase dashboard -> Edge Functions -> Secrets):
//   STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET. SUPABASE_URL and
//   SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.
import Stripe from 'npm:stripe@17.4.0';
import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2.47.10';

export const SITE_URL = Deno.env.get('SITE_URL') ?? 'https://pnlpro.fit';

export const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? '', {
  apiVersion: '2024-11-20.acacia',
  httpClient: Stripe.createFetchHttpClient(),
});

/** Service-role client: bypasses RLS. Only use after checking who the caller is. */
export const admin: SupabaseClient = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false } },
);

const ALLOWED_ORIGINS = new Set([SITE_URL, 'http://localhost:5173']);
export function cors(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') ?? '';
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.has(origin) ? origin : SITE_URL,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

export function json(req: Request, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors(req), 'Content-Type': 'application/json' } });
}

/** The signed-in caller, from the Authorization header, or null. */
export async function caller(req: Request): Promise<User | null> {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { data } = await admin.auth.getUser(token);
  return data.user ?? null;
}

export async function isAdmin(uid: string): Promise<boolean> {
  const { data } = await admin.from('profiles').select('role').eq('id', uid).single();
  return data?.role === 'admin';
}

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, APP_URL, enabledProviders, type Profile, type Role } from './supabase';

type View = 'account' | 'admin';
const viewFromHash = (): View => (window.location.hash === '#/admin' ? 'admin' : 'account');

export function AccountApp() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<View>(viewFromHash());

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    const onHash = () => setView(viewFromHash());
    window.addEventListener('hashchange', onHash);
    return () => {
      sub.subscription.unsubscribe();
      window.removeEventListener('hashchange', onHash);
    };
  }, []);

  return (
    <div className="min-h-screen bg-bg-surface">
      <TopBar session={session} />
      <main className="mx-auto w-full max-w-3xl px-6 py-10 sm:py-16">
        {!ready ? <Spinner /> : !session ? <div className="mx-auto max-w-md"><SignIn /></div> : view === 'admin' ? <AdminPanel /> : <Account session={session} />}
      </main>
    </div>
  );
}

function TopBar({ session }: { session: Session | null }) {
  return (
    <header className="sticky top-0 z-10 border-b border-border-subtle bg-white/85 backdrop-blur-lg">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6 lg:px-8">
        <a href="/" className="flex items-center gap-2 font-bold tracking-tight text-ink">
          <img src="/logo-mark.png" alt="" width={32} height={32} className="h-8 w-8 object-contain" />
          <span>PnL Profit</span>
        </a>
        <nav className="flex items-center gap-1 text-sm text-slate-600">
          <a href="/encyclopedia/" className="hidden rounded-lg px-3 py-2 hover:bg-slate-100 hover:text-ink sm:inline-block">Encyclopedia</a>
          {session && (
            <button
              type="button"
              onClick={() => supabase.auth.signOut()}
              className="rounded-lg px-3 py-2 font-medium hover:bg-slate-100 hover:text-ink"
            >
              Sign out
            </button>
          )}
        </nav>
      </div>
    </header>
  );
}

// ---------------------------------------------------------------- sign in ----

function SignIn() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');
  const [googleOn, setGoogleOn] = useState(false);

  useEffect(() => {
    enabledProviders().then((p) => setGoogleOn(!!p.google));
  }, []);

  const sendLink = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setState('sending');
    const { error: err } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: APP_URL },
    });
    if (err) {
      setError(friendly(err.message));
      setState('idle');
    } else setState('sent');
  };

  const google = async () => {
    setError('');
    const { error: err } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: APP_URL } });
    if (err) setError(friendly(err.message));
  };

  return (
    <Card>
      <h1 className="text-2xl font-bold tracking-tight">Sign in to PnL Profit</h1>
      <p className="mt-2 text-slate-600">New here? Signing in creates your free account.</p>

      {state === 'sent' ? (
        <div className="mt-8 rounded-xl border border-indigo-200 bg-indigo-50 p-5">
          <div className="font-semibold text-ink">Check your email</div>
          <p className="mt-1 text-sm text-slate-600">
            We sent a sign-in link to <b className="text-ink">{email}</b>. Open it on this device to finish signing in.
          </p>
          <button type="button" onClick={() => setState('idle')} className="mt-3 text-sm font-medium text-indigo-600 hover:text-indigo-700">
            Use a different email
          </button>
        </div>
      ) : (
        <>
          {googleOn && (
            <>
              <button type="button" onClick={google} className="btn-secondary mt-8 w-full py-3">
                <GoogleIcon />
                Continue with Google
              </button>
              <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-wider text-slate-400">
                <span className="h-px flex-1 bg-border-subtle" />
                or
                <span className="h-px flex-1 bg-border-subtle" />
              </div>
            </>
          )}
          <form onSubmit={sendLink} className={`space-y-3 ${googleOn ? '' : 'mt-8'}`}>
            <label className="block text-sm font-medium text-ink" htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-lg border border-border-strong bg-white px-3.5 py-2.5 text-ink shadow-sm outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100"
            />
            <button type="submit" disabled={state === 'sending'} className="btn-primary w-full py-3 disabled:opacity-60">
              {state === 'sending' ? 'Sending…' : 'Email me a sign-in link'}
            </button>
          </form>
        </>
      )}

      {error && <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
      <p className="mt-8 text-xs leading-relaxed text-slate-500">
        Educational content only, not financial advice. By signing in you agree to receive a one-time sign-in email.
      </p>
    </Card>
  );
}

function friendly(msg: string): string {
  if (/provider is not enabled|Unsupported provider/i.test(msg)) return 'Google sign-in is not switched on yet. Please use the email link for now.';
  if (/rate limit|too many/i.test(msg)) return 'Too many sign-in emails were requested. Please wait a few minutes and try again.';
  return msg;
}

// ---------------------------------------------------------------- account ----

function Account({ session }: { session: Session }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [name, setName] = useState('');
  const [country, setCountry] = useState('');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const { data, error: err } = await supabase.from('profiles').select('*').eq('id', session.user.id).single();
    if (err) {
      setError(err.message);
      return;
    }
    setProfile(data as Profile);
    setName(data.display_name ?? '');
    setCountry(data.country ?? '');
  }, [session.user.id]);

  useEffect(() => {
    load();
  }, [load]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setStatus('saving');
    const { error: err } = await supabase
      .from('profiles')
      .update({ display_name: name.trim() || null, country: country.trim().toUpperCase() || null })
      .eq('id', session.user.id);
    if (err) {
      setError(err.message);
      setStatus('error');
    } else {
      setStatus('saved');
      load();
    }
  };

  if (error && !profile) return <Card><p className="text-rose-700">Could not load your profile: {error}</p></Card>;
  if (!profile) return <Spinner />;

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex items-center gap-4">
          <Avatar name={profile.display_name || session.user.email || '?'} url={profile.avatar_url} />
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold tracking-tight">{profile.display_name || 'Your account'}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600">
              <span className="truncate">{session.user.email}</span>
              <RoleBadge role={profile.role} />
            </div>
          </div>
        </div>

        <form onSubmit={save} className="mt-8 grid gap-5 sm:grid-cols-[1fr_140px]">
          <Field label="Display name">
            <input value={name} maxLength={80} onChange={(e) => { setName(e.target.value); setStatus('idle'); }} className={inputCls} />
          </Field>
          <Field label="Country (2 letters)">
            <input value={country} maxLength={2} onChange={(e) => { setCountry(e.target.value); setStatus('idle'); }} placeholder="US" className={`${inputCls} uppercase`} />
          </Field>
          <div className="flex items-center gap-3 sm:col-span-2">
            <button type="submit" disabled={status === 'saving'} className="btn-primary disabled:opacity-60">
              {status === 'saving' ? 'Saving…' : 'Save changes'}
            </button>
            {status === 'saved' && <span className="text-sm text-green-700">Saved</span>}
            {status === 'error' && <span className="text-sm text-rose-700">{error}</span>}
          </div>
        </form>
      </Card>

      {profile.role === 'admin' && (
        <Card>
          <h2 className="text-lg font-semibold">Admin</h2>
          <p className="mt-1 text-sm text-slate-600">Manage users and roles.</p>
          <a href="#/admin" className="btn-secondary mt-4">Open the admin panel →</a>
        </Card>
      )}

      <Card>
        <h2 className="text-lg font-semibold">Coming next</h2>
        <ul className="mt-3 space-y-2 text-sm text-slate-600">
          <li>• Apply to become an expert and sell bot builds, courses and workshops.</li>
          <li>• Browse experts and buy their services.</li>
          <li>• Memberships with members-only guides and group calls.</li>
        </ul>
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------ admin ----

interface AdminRow {
  id: string;
  email: string;
  display_name: string | null;
  role: Role;
  created_at: string;
}

function AdminPanel() {
  const [rows, setRows] = useState<AdminRow[] | null>(null);
  const [error, setError] = useState('');
  const [me, setMe] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: u } = await supabase.auth.getUser();
    setMe(u.user?.id ?? null);
    const { data, error: err } = await supabase.rpc('admin_list_users');
    if (err) setError(/admin only/i.test(err.message) ? 'You need the admin role to see this page.' : err.message);
    else setRows(data as AdminRow[]);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const setRole = async (id: string, role: Role) => {
    const { error: err } = await supabase.rpc('admin_set_role', { target: id, new_role: role });
    if (err) setError(err.message);
    else load();
  };

  return (
    <div className="space-y-6">
      <a href="#/" className="text-sm font-medium text-indigo-600 hover:text-indigo-700">← Your account</a>
      <Card>
        <h1 className="text-2xl font-bold tracking-tight">Users</h1>
        {error && <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
        {!rows && !error && <Spinner />}
        {rows && (
          <div className="mt-6 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wider text-slate-500">
                  <th className="py-2 pr-4 font-semibold">User</th>
                  <th className="py-2 pr-4 font-semibold">Joined</th>
                  <th className="py-2 font-semibold">Role</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-border-subtle last:border-0">
                    <td className="py-3 pr-4">
                      <div className="font-medium text-ink">{r.display_name || '—'}</div>
                      <div className="text-slate-500">{r.email}</div>
                    </td>
                    <td className="py-3 pr-4 text-slate-600">{new Date(r.created_at).toLocaleDateString()}</td>
                    <td className="py-3">
                      <select
                        value={r.role}
                        disabled={r.id === me}
                        onChange={(e) => setRole(r.id, e.target.value as Role)}
                        className="rounded-lg border border-border-strong bg-white px-2 py-1.5 text-ink disabled:opacity-60"
                      >
                        <option value="member">Member</option>
                        <option value="expert">Expert</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

// -------------------------------------------------------------- shared UI ----

const inputCls =
  'w-full rounded-lg border border-border-strong bg-white px-3.5 py-2.5 text-ink shadow-sm outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100';

function Card({ children }: { children: ReactNode }) {
  return <section className="rounded-2xl border border-border-subtle bg-white p-6 shadow-[0_1px_2px_rgba(16,24,40,0.05)] sm:p-8">{children}</section>;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-ink">{label}</span>
      {children}
    </label>
  );
}

function RoleBadge({ role }: { role: Role }) {
  const cls =
    role === 'admin'
      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
      : role === 'expert'
        ? 'bg-green-50 text-green-700 border-green-200'
        : 'bg-slate-50 text-slate-700 border-slate-200';
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${cls}`}>{role}</span>;
}

function Avatar({ name, url }: { name: string; url: string | null }) {
  if (url) return <img src={url} alt="" className="h-14 w-14 shrink-0 rounded-full object-cover" referrerPolicy="no-referrer" />;
  return (
    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-xl font-bold text-white">
      {name.trim().charAt(0).toUpperCase()}
    </div>
  );
}

function Spinner() {
  return (
    <div className="flex justify-center py-16" role="status" aria-label="Loading">
      <span className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-200 border-t-indigo-600" />
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

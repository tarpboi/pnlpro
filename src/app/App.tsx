import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, APP_URL, enabledProviders, type Profile, type Role } from './supabase';
import { Avatar, Card, ErrorNote, Field, RoleBadge, Spinner, StatusBadge, inputCls } from './ui';
import { ApplyForm, ExpertEditor, ExpertsDirectory, ExpertPage, type Application } from './experts';
import { AdminApplications } from './adminApplications';
import { AdminOrders, ListingEditor, ListingPage, Marketplace, MyOrders, OrderPage, RETURN_KEY, SellDashboard } from './market';

// Hash routes: #/ (account), #/admin, #/admin/applications, #/admin/orders,
// #/apply, #/expert, #/orders, #/orders/<id>, #/sell, #/sell/<id|new>,
// and public: #/experts, #/experts/<slug>, #/market, #/l/<listing id>.
type Route =
  | { name: 'account' }
  | { name: 'admin' }
  | { name: 'admin-apps' }
  | { name: 'admin-orders' }
  | { name: 'apply' }
  | { name: 'expert-edit' }
  | { name: 'experts' }
  | { name: 'expert'; slug: string }
  | { name: 'market' }
  | { name: 'listing'; id: string }
  | { name: 'orders' }
  | { name: 'order'; id: string }
  | { name: 'sell'; query: URLSearchParams }
  | { name: 'listing-edit'; id: string };

function parseRoute(): Route {
  const [path, qs = ''] = window.location.hash.replace(/^#\/?/, '').split('?');
  const [a, b] = path.split('/');
  if (a === 'admin') return b === 'applications' ? { name: 'admin-apps' } : b === 'orders' ? { name: 'admin-orders' } : { name: 'admin' };
  if (a === 'apply') return { name: 'apply' };
  if (a === 'expert') return { name: 'expert-edit' };
  if (a === 'experts') return b ? { name: 'expert', slug: decodeURIComponent(b) } : { name: 'experts' };
  if (a === 'market') return { name: 'market' };
  if (a === 'l' && b) return { name: 'listing', id: b };
  if (a === 'orders') return b ? { name: 'order', id: b } : { name: 'orders' };
  if (a === 'sell') return b ? { name: 'listing-edit', id: b } : { name: 'sell', query: new URLSearchParams(qs) };
  return { name: 'account' };
}
const WIDE_ROUTES = new Set<Route['name']>(['experts', 'expert', 'market', 'listing', 'admin-apps', 'admin-orders', 'sell']);

export function AccountApp() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [route, setRoute] = useState<Route>(parseRoute());

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      // Back to the page the visitor was on when they chose "Sign in to buy".
      const back = localStorage.getItem(RETURN_KEY);
      if (event === 'SIGNED_IN' && s && back) {
        localStorage.removeItem(RETURN_KEY);
        if (back.startsWith('#/')) window.location.hash = back;
      }
    });
    const onHash = () => {
      setRoute(parseRoute());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHash);
    return () => {
      sub.subscription.unsubscribe();
      window.removeEventListener('hashchange', onHash);
    };
  }, []);

  let page;
  if (!ready) page = <Spinner />;
  else if (route.name === 'experts') page = <ExpertsDirectory />;
  else if (route.name === 'expert') page = <ExpertPage slug={route.slug} />;
  else if (route.name === 'market') page = <Marketplace />;
  else if (route.name === 'listing') page = <ListingPage key={route.id} id={route.id} />;
  else if (!session) page = <div className="mx-auto max-w-md"><SignIn /></div>;
  else if (route.name === 'admin') page = <AdminUsers />;
  else if (route.name === 'admin-apps') page = <AdminApplications />;
  else if (route.name === 'apply') page = <ApplyForm />;
  else if (route.name === 'expert-edit') page = <ExpertEditor userId={session.user.id} />;
  else if (route.name === 'admin-orders') page = <AdminOrders />;
  else if (route.name === 'orders') page = <MyOrders userId={session.user.id} />;
  else if (route.name === 'order') page = <OrderPage key={route.id} id={route.id} />;
  else if (route.name === 'sell') page = <SellDashboard userId={session.user.id} query={route.query} />;
  else if (route.name === 'listing-edit') page = <ListingEditor key={route.id} userId={session.user.id} id={route.id} />;
  else page = <Account session={session} />;

  const wide = WIDE_ROUTES.has(route.name) && route.name !== 'expert';
  return (
    <div className="min-h-screen">
      <TopBar session={session} />
      <main className={`mx-auto w-full px-6 py-10 sm:py-14 ${wide ? 'max-w-6xl' : 'max-w-3xl'}`}>{page}</main>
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
          <a href="#/market" className="rounded-lg px-3 py-2 hover:bg-slate-100 hover:text-ink">Marketplace</a>
          <a href="#/experts" className="hidden rounded-lg px-3 py-2 hover:bg-slate-100 hover:text-ink sm:inline-block">Experts</a>
          <a href="/encyclopedia/" className="hidden rounded-lg px-3 py-2 hover:bg-slate-100 hover:text-ink md:inline-block">Encyclopedia</a>
          {session ? (
            <>
              <a href="#/" className="rounded-lg px-3 py-2 hover:bg-slate-100 hover:text-ink">Account</a>
              <button type="button" onClick={() => supabase.auth.signOut()} className="rounded-lg px-3 py-2 font-medium hover:bg-slate-100 hover:text-ink">
                Sign out
              </button>
            </>
          ) : (
            <a href="#/" className="btn-primary ml-1 px-4 py-2">Sign in</a>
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
    const { error: err } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: APP_URL } });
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
            <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className={inputCls} />
            <button type="submit" disabled={state === 'sending'} className="btn-primary w-full py-3 disabled:opacity-60">
              {state === 'sending' ? 'Sending…' : 'Email me a sign-in link'}
            </button>
          </form>
        </>
      )}

      {error && <ErrorNote>{error}</ErrorNote>}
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
  const [apps, setApps] = useState<Application[]>([]);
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
    const { data: a } = await supabase
      .from('expert_applications')
      .select('id, headline, status, admin_note, created_at, reviewed_at')
      .order('created_at', { ascending: false })
      .limit(5);
    setApps((a ?? []) as Application[]);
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

  const withdraw = async (id: string) => {
    const { error: err } = await supabase.rpc('withdraw_application', { app_id: id });
    if (err) setError(err.message);
    load();
  };

  if (error && !profile) return <Card><p className="text-rose-700">Could not load your profile: {error}</p></Card>;
  if (!profile) return <Spinner />;

  const pending = apps.find((a) => a.status === 'pending');
  const lastRejected = !pending ? apps.find((a) => a.status === 'rejected') : undefined;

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
          <Field label="Display name" hint="Shown on your public expert profile if you become an expert.">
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

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Purchases</h2>
            <p className="mt-1 text-sm text-slate-600">Builds, courses and workshops you bought, with their messages.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a href="#/orders" className="btn-secondary">Your orders</a>
            <a href="#/market" className="btn-primary">Marketplace</a>
          </div>
        </div>
      </Card>

      <ExpertCard role={profile.role} pending={pending} lastRejected={lastRejected} onWithdraw={withdraw} />

      {profile.role === 'admin' && (
        <Card>
          <h2 className="text-lg font-semibold">Admin</h2>
          <p className="mt-1 text-sm text-slate-600">Review expert applications and manage users.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <a href="#/admin/applications" className="btn-primary">Review applications</a>
            <a href="#/admin/orders" className="btn-secondary">Orders & listings</a>
            <a href="#/admin" className="btn-secondary">Users & roles</a>
          </div>
        </Card>
      )}
    </div>
  );
}

function ExpertCard({ role, pending, lastRejected, onWithdraw }: { role: Role; pending?: Application; lastRejected?: Application; onWithdraw: (id: string) => void }) {
  if (role === 'expert') {
    return (
      <Card>
        <h2 className="text-lg font-semibold">Your expert profile</h2>
        <p className="mt-1 text-sm text-slate-600">You are an approved expert. Keep your public profile up to date.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <a href="#/sell" className="btn-primary">Seller dashboard</a>
          <a href="#/expert" className="btn-secondary">Edit expert profile</a>
        </div>
      </Card>
    );
  }
  if (pending) {
    return (
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold">Your expert application</h2>
          <StatusBadge status="pending" />
        </div>
        <p className="mt-2 text-sm text-slate-600">
          “{pending.headline}”, submitted {new Date(pending.created_at).toLocaleDateString()}. We review applications by hand and will update you here.
        </p>
        <button type="button" onClick={() => onWithdraw(pending.id)} className="mt-4 text-sm font-medium text-rose-600 hover:text-rose-700">
          Withdraw application
        </button>
      </Card>
    );
  }
  return (
    <Card className="bg-gradient-to-br from-white to-indigo-50/60">
      <h2 className="text-lg font-semibold">Become an expert</h2>
      <p className="mt-1 text-sm text-slate-600">
        Sell bot and strategy builds, courses, workshops or a membership to traders who read PnL Profit.
      </p>
      {lastRejected && (
        <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          Your last application was not approved{lastRejected.admin_note ? `: ${lastRejected.admin_note}` : '.'} You can apply again.
        </div>
      )}
      <a href="#/apply" className="btn-primary mt-4">Apply to become an expert</a>
    </Card>
  );
}

// ------------------------------------------------------------- admin users ----

interface AdminRow {
  id: string;
  email: string;
  display_name: string | null;
  role: Role;
  created_at: string;
}

function AdminUsers() {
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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight">Users</h1>
          <a href="#/admin/applications" className="btn-secondary">Expert applications →</a>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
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
                      <select value={r.role} disabled={r.id === me} onChange={(e) => setRole(r.id, e.target.value as Role)} className="rounded-lg border border-border-strong bg-white px-2 py-1.5 text-ink disabled:opacity-60">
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

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { supabase, type Role } from './supabase';
import { CHAINS, addrUrl, fmtUsdc, short, wallet } from './chains';
import { AdminNav, Card, ErrorNote, Spinner } from './ui';
import { OrderBadge } from './market';

// Admin dashboard: #/admin (overview) and #/admin/users. The applications and
// orders pages live in adminApplications.tsx and market.tsx and share AdminNav.

const usd = (cents: number) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const ago = (s: string) => {
  const d = Math.floor((Date.now() - new Date(s).getTime()) / 86400000);
  return d <= 0 ? 'today' : d === 1 ? '1 day ago' : `${d} days ago`;
};
const adminOnly = (m: string) => (/admin only/i.test(m) ? 'You need the admin role to see this page.' : m);

interface Stats {
  users: number;
  users_7d: number;
  admins: number;
  experts: number;
  experts_no_wallet: number;
  apps_pending: number;
  listings_published: number;
  listings_suspended: number;
  orders: Record<string, number>;
  volume_cents: number;
  volume_30d_cents: number;
  escrow_units: number;
  escrow_cents: number;
  fees_cents: number;
  refunded_cents: number;
  settings: { fee_bps: number; currency: string; chain_id: number };
  attention: { id: string; title: string; status: string; amount_cents: number; since: string }[];
}

interface RecentOrder {
  id: string;
  title: string;
  amount_cents: number;
  status: string;
  buyer_email: string;
  expert_name: string | null;
  created_at: string;
}

type Chain = Awaited<ReturnType<Awaited<ReturnType<typeof wallet>>['escrowStatus']>>;

function Header({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
        {sub && <p className="mt-1 text-slate-600">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

function Stat({ label, value, note, href, tone }: { label: string; value: string; note?: string; href?: string; tone?: 'warn' }) {
  const body = (
    <>
      <div className="text-xs uppercase tracking-wider text-slate-500">{label}</div>
      <div className="mt-1 font-mono text-2xl font-bold text-ink">{value}</div>
      {note && <div className={`mt-1 text-xs ${tone === 'warn' ? 'font-medium text-amber-700' : 'text-slate-500'}`}>{note}</div>}
    </>
  );
  const cls = `block rounded-2xl border bg-white p-5 ${tone === 'warn' ? 'border-amber-300' : 'border-border-subtle'}`;
  return href ? <a href={href} className={`${cls} transition hover:border-indigo-300`}>{body}</a> : <div className={cls}>{body}</div>;
}

function Row({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border-subtle py-2.5 text-sm last:border-0">
      <span className="text-slate-500">{k}</span>
      <span className="text-right text-ink">{children}</span>
    </div>
  );
}

// ---------------------------------------------------------------- overview ----

export function AdminOverview() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [recent, setRecent] = useState<RecentOrder[]>([]);
  const [chain, setChain] = useState<Chain | null>(null);
  const [chainError, setChainError] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const { data, error: err } = await supabase.rpc('admin_stats');
    if (err) {
      setError(/admin_stats/.test(err.message) && /find|exist/i.test(err.message) ? 'Run migration 20261209000500_admin_stats.sql first.' : adminOnly(err.message));
      setLoading(false);
      return;
    }
    const s = data as Stats;
    setStats(s);
    const { data: o } = await supabase.rpc('admin_list_orders');
    setRecent(((o as RecentOrder[]) ?? []).slice(0, 8));
    setLoading(false);
    const cfg = CHAINS[s.settings.chain_id];
    if (!cfg?.escrow) return setChainError('No escrow contract is set for this network.');
    try {
      setChainError('');
      setChain(await (await wallet()).escrowStatus(s.settings.chain_id));
    } catch (e) {
      setChainError(`Could not read the contract: ${(e as Error).message.split('\n')[0]}`);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (error) {
    return (
      <div className="space-y-6">
        <AdminNav active="overview" />
        <Card><ErrorNote>{error}</ErrorNote></Card>
      </div>
    );
  }
  if (!stats) return <Spinner />;

  const cfg = CHAINS[stats.settings.chain_id];
  const n = (k: string) => stats.orders[k] ?? 0;
  const active = n('paid') + n('in_progress') + n('delivered');
  const feeMismatch = chain && chain.feeBps !== stats.settings.fee_bps;
  const shortfall = chain ? BigInt(stats.escrow_units) - chain.held : 0n;

  const alerts: ReactNode[] = [];
  if (chain?.paused) alerts.push(<>The escrow contract is <b>paused</b>: buyers cannot pay. Unpause it from the owner wallet.</>);
  if (shortfall > 0n) alerts.push(<>The contract holds <b>{fmtUsdc(chain!.held)} USDC</b> but open orders expect <b>{fmtUsdc(BigInt(stats.escrow_units))} USDC</b>. Check the orders below against the chain.</>);
  if (feeMismatch) alerts.push(<>The fee on the contract is <b>{chain!.feeBps / 100}%</b> but the site charges <b>{stats.settings.fee_bps / 100}%</b>. New payments will not be recognised until they match.</>);
  if (stats.apps_pending) alerts.push(<><a href="#/admin/applications" className="font-semibold underline">{stats.apps_pending} expert application{stats.apps_pending > 1 ? 's' : ''}</a> waiting for review.</>);
  if (stats.experts_no_wallet) alerts.push(<>{stats.experts_no_wallet} listed expert{stats.experts_no_wallet > 1 ? 's have' : ' has'} no payout wallet, so their listings cannot be bought.</>);
  for (const o of stats.attention) {
    alerts.push(
      <>
        <a href={`#/orders/${o.id}`} className="font-semibold underline">{o.title}</a> ({usd(o.amount_cents)}) has been <b>{o.status.replace('_', ' ')}</b> since {ago(o.since)}.
        {o.status === 'delivered' ? ' The buyer has not accepted; release or refund it if they stay silent.' : ' The expert has not delivered.'}
      </>,
    );
  }

  return (
    <div className="space-y-6">
      <AdminNav active="overview" />
      <Header title="Admin" sub={`Marketplace on ${cfg?.name ?? `chain ${stats.settings.chain_id}`} · ${stats.settings.fee_bps / 100}% fee`}>
        <button type="button" onClick={load} disabled={loading} className="btn-secondary disabled:opacity-60">{loading ? 'Refreshing…' : 'Refresh'}</button>
      </Header>

      <Card>
        <h2 className="text-lg font-semibold">Needs attention</h2>
        {alerts.length === 0 ? (
          <p className="mt-2 text-sm text-green-700">All clear. Nothing is waiting on you.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {alerts.map((a, i) => (
              <li key={i} className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">{a}</li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Users" value={String(stats.users)} note={`+${stats.users_7d} this week · ${stats.admins} admin`} href="#/admin/users" />
        <Stat label="Listed experts" value={String(stats.experts)} note={stats.experts_no_wallet ? `${stats.experts_no_wallet} without payout wallet` : 'all can be paid'} tone={stats.experts_no_wallet ? 'warn' : undefined} />
        <Stat label="Applications" value={String(stats.apps_pending)} note="waiting for review" href="#/admin/applications" tone={stats.apps_pending ? 'warn' : undefined} />
        <Stat label="Live listings" value={String(stats.listings_published)} note={`${stats.listings_suspended} suspended`} href="#/admin/orders" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Sales volume" value={usd(stats.volume_cents)} note={`${usd(stats.volume_30d_cents)} in the last 30 days`} />
        <Stat label="In escrow" value={usd(stats.escrow_cents)} note={`${active} open order${active === 1 ? '' : 's'}`} />
        <Stat label="Fees earned" value={usd(stats.fees_cents)} note={`from ${n('completed')} completed order${n('completed') === 1 ? '' : 's'}`} />
        <Stat label="Refunded" value={usd(stats.refunded_cents)} note={`${n('refunded')} order${n('refunded') === 1 ? '' : 's'}`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Escrow contract</h2>
            {cfg?.escrow && <a href={addrUrl(stats.settings.chain_id, cfg.escrow)} target="_blank" rel="noreferrer" className="text-sm font-medium text-indigo-600 hover:text-indigo-700">{short(cfg.escrow)} ↗</a>}
          </div>
          {chainError && <ErrorNote>{chainError}</ErrorNote>}
          {!chain && !chainError && <p className="mt-3 text-sm text-slate-500">Reading the chain…</p>}
          {chain && (
            <div className="mt-3">
              <Row k="Network">{cfg?.name}</Row>
              <Row k="Payments">{chain.paused ? <span className="font-semibold text-rose-700">Paused</span> : <span className="font-semibold text-green-700">Open</span>}</Row>
              <Row k="Fee (contract / site)">
                <span className={feeMismatch ? 'font-semibold text-rose-700' : ''}>{chain.feeBps / 100}% / {stats.settings.fee_bps / 100}%</span>
              </Row>
              <Row k="USDC held / expected">
                <span className={shortfall > 0n ? 'font-semibold text-rose-700' : ''}>{fmtUsdc(chain.held)} / {fmtUsdc(BigInt(stats.escrow_units))}</span>
              </Row>
              <Row k="Owner (release / refund)"><a href={addrUrl(stats.settings.chain_id, chain.owner)} target="_blank" rel="noreferrer" className="font-mono hover:text-indigo-700">{short(chain.owner)} ↗</a></Row>
              <Row k="Treasury (fees)"><a href={addrUrl(stats.settings.chain_id, chain.treasury)} target="_blank" rel="noreferrer" className="font-mono hover:text-indigo-700">{short(chain.treasury)} ↗</a></Row>
              <Row k="Treasury USDC balance"><span className="font-mono">{fmtUsdc(chain.treasuryBalance)}</span></Row>
            </div>
          )}
        </Card>

        <Card>
          <h2 className="text-lg font-semibold">Orders by status</h2>
          <div className="mt-3">
            {(['pending', 'paid', 'in_progress', 'delivered', 'completed', 'refunded', 'cancelled'] as const).map((s) => (
              <Row key={s} k={s === 'pending' ? 'pending (not paid)' : s.replace('_', ' ')}>
                <span className="font-mono">{n(s)}</span>
              </Row>
            ))}
          </div>
        </Card>
      </div>

      <Card>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Recent orders</h2>
          <a href="#/admin/orders" className="text-sm font-medium text-indigo-600 hover:text-indigo-700">All orders →</a>
        </div>
        {recent.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600">No paid orders yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border-subtle">
            {recent.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <a href={`#/orders/${o.id}`} className="font-medium text-ink hover:text-indigo-700">{o.title}</a>
                  <div className="truncate text-xs text-slate-500">{o.buyer_email} → {o.expert_name || '—'} · {ago(o.created_at)}</div>
                </div>
                <span className="font-mono">{usd(o.amount_cents)}</span>
                <OrderBadge status={o.status} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------- users ----

interface UserRow {
  id: string;
  email: string;
  display_name: string | null;
  role: Role;
  created_at: string;
}

export function AdminUsers() {
  const [rows, setRows] = useState<UserRow[] | null>(null);
  const [error, setError] = useState('');
  const [me, setMe] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [role, setRoleFilter] = useState<'' | Role>('');

  const load = useCallback(async () => {
    const { data: u } = await supabase.auth.getUser();
    setMe(u.user?.id ?? null);
    const { data, error: err } = await supabase.rpc('admin_list_users');
    if (err) setError(adminOnly(err.message));
    else setRows(data as UserRow[]);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const setRole = async (id: string, next: Role) => {
    const { error: err } = await supabase.rpc('admin_set_role', { target: id, new_role: next });
    if (err) setError(err.message);
    else load();
  };

  const needle = q.trim().toLowerCase();
  const shown = (rows ?? []).filter(
    (r) => (!role || r.role === role) && (!needle || r.email.toLowerCase().includes(needle) || (r.display_name ?? '').toLowerCase().includes(needle)),
  );

  return (
    <div className="space-y-6">
      <AdminNav active="users" />
      <Header title="Users" sub={rows ? `${rows.length} accounts` : undefined} />
      <Card>
        <div className="flex flex-wrap gap-3">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search email or name" className="min-w-0 flex-1 rounded-lg border border-border-strong bg-white px-3 py-2 text-sm text-ink" />
          <select value={role} onChange={(e) => setRoleFilter(e.target.value as '' | Role)} className="rounded-lg border border-border-strong bg-white px-3 py-2 text-sm text-ink">
            <option value="">All roles</option>
            <option value="member">Members</option>
            <option value="expert">Experts</option>
            <option value="admin">Admins</option>
          </select>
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
                {shown.map((r) => (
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
                        title={r.id === me ? 'You cannot change your own role' : undefined}
                        onChange={(e) => {
                          const next = e.target.value as Role;
                          if (next === 'admin' && !confirm(`Make ${r.email} an admin? Admins can see every order and change roles.`)) return;
                          setRole(r.id, next);
                        }}
                        className="rounded-lg border border-border-strong bg-white px-2 py-1.5 text-ink disabled:opacity-60"
                      >
                        <option value="member">Member</option>
                        <option value="expert">Expert</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                  </tr>
                ))}
                {shown.length === 0 && (
                  <tr><td colSpan={3} className="py-4 text-slate-500">No users match.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

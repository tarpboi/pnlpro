import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { Address } from 'viem';
import { supabase, callFn, type Role } from './supabase';
import { CHAINS, WALLET_KEY, addrUrl, hasWallet, short, txUrl, wallet, walletError } from './chains';
import { Avatar, BackLink, Card, ErrorNote, Field, Spinner, Tag, inputCls, OFFERINGS } from './ui';

// Marketplace (phase 3): listings, crypto checkout, orders, the seller dashboard
// and admin order tools. Buyers pay USDC on Polygon into the PnlEscrow contract
// from their own wallet; the sync-order Edge Function reads the contract and
// updates the order. The browser never writes an order's payment status.

export const RETURN_KEY = 'pnl-return';

/** Kinds that can be bought today. Memberships (subscriptions) come in phase 4. */
const BUYABLE: Record<string, string> = { build: 'Builds', course: 'Courses', workshop: 'Workshops' };

interface ListingCard {
  id: string;
  kind: string;
  title: string;
  summary: string;
  price_cents: number;
  currency: string;
  delivery_days: number | null;
  expert_slug: string;
  expert_name: string | null;
  expert_avatar: string | null;
  markets: string[];
  created_at: string;
}

interface ListingDetail {
  id: string;
  kind: string;
  title: string;
  summary: string;
  body: string;
  price_cents: number;
  currency: string;
  delivery_days: number | null;
  expert_slug: string;
  expert_name: string | null;
  expert_avatar: string | null;
  expert_headline: string;
  payouts_ready: boolean;
}

interface Order {
  id: string;
  buyer_id: string;
  expert_id: string;
  listing_id: string | null;
  kind: string;
  title: string;
  amount_cents: number;
  fee_cents: number;
  currency: string;
  requirements: string | null;
  status: string;
  fee_bps: number;
  chain_id: number;
  seller_wallet: string | null;
  amount_units: number;
  buyer_wallet: string | null;
  pay_tx: string | null;
  settle_tx: string | null;
  created_at: string;
  paid_at: string | null;
  delivered_at: string | null;
  completed_at: string | null;
}

interface Message {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
}

type Me = { id: string; role: Role } | null;

/** The signed-in user and their role; undefined while loading, null if signed out. */
export function useMe(): Me | undefined {
  const [me, setMe] = useState<Me | undefined>(undefined);
  useEffect(() => {
    let live = true;
    supabase.auth.getSession().then(async ({ data }) => {
      const u = data.session?.user;
      if (!u) {
        if (live) setMe(null);
        return;
      }
      const { data: p } = await supabase.from('profiles').select('role').eq('id', u.id).single();
      if (live) setMe({ id: u.id, role: ((p?.role as Role) ?? 'member') });
    });
    return () => {
      live = false;
    };
  }, []);
  return me;
}

const kindLabel = (k: string) => OFFERINGS[k]?.label ?? k;
/** Prices are stored in cents and paid 1:1 in USDC. */
const usdc = (cents: number) => `${(cents / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })} USDC`;
const fmtDate = (s: string | null) => (s ? new Date(s).toLocaleDateString() : '');

export function OrderBadge({ status }: { status: string }) {
  const cls =
    status === 'completed'
      ? 'bg-green-50 text-green-700 border-green-200'
      : status === 'delivered'
        ? 'bg-amber-50 text-amber-700 border-amber-200'
        : status === 'paid' || status === 'in_progress'
          ? 'bg-sky-50 text-sky-700 border-sky-200'
          : status === 'refunded'
            ? 'bg-rose-50 text-rose-700 border-rose-200'
            : 'bg-slate-50 text-slate-600 border-slate-200';
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${cls}`}>{status.replace('_', ' ')}</span>;
}

// ------------------------------------------------------------- browse ----

export function Marketplace() {
  const [kind, setKind] = useState<string>('');
  const [rows, setRows] = useState<ListingCard[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setRows(null);
    supabase.rpc('get_listings', { p_kind: kind || null, p_expert_slug: null }).then(({ data, error: err }) => {
      if (err) setError(/schema cache|does not exist/i.test(err.message) ? 'The marketplace opens soon.' : err.message);
      else setRows((data as ListingCard[]).filter((l) => l.kind in BUYABLE));
    });
  }, [kind]);

  return (
    <div className="space-y-8">
      <div>
        <div className="font-mono text-xs uppercase tracking-[0.2em] text-indigo-600">Marketplace</div>
        <h1 className="mt-2 text-4xl font-extrabold tracking-tight sm:text-5xl">Work with trading experts</h1>
        <p className="mt-3 max-w-2xl text-slate-600">
          Custom bot and strategy builds, self-paced courses and live workshops from vetted experts. Pay in USDC on Polygon; it is held
          in an escrow contract until you accept the delivery.
        </p>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist">
        {[['', 'All'], ...Object.entries(BUYABLE)].map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={kind === k}
            onClick={() => setKind(k)}
            className={`rounded-full border px-4 py-1.5 text-sm transition-colors ${
              kind === k ? 'border-indigo-600 bg-indigo-600 font-semibold text-bg-base' : 'border-border-strong text-ink-soft hover:border-indigo-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}
      {!rows && !error && <Spinner />}
      {rows && rows.length === 0 && (
        <Card>
          <h2 className="text-lg font-semibold">No listings here yet</h2>
          <p className="mt-1 text-sm text-slate-600">Experts are setting up their offers. Are you an experienced trader or bot builder?</p>
          <a href="#/apply" className="btn-primary mt-4">Apply to sell</a>
        </Card>
      )}
      {rows && rows.length > 0 && (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((l) => (
            <a key={l.id} href={`#/l/${l.id}`} className="group flex flex-col rounded-2xl border border-border-subtle bg-white p-6 transition-colors hover:border-indigo-300">
              <div className="flex items-center justify-between gap-2">
                <Tag>{kindLabel(l.kind)}</Tag>
                <span className="font-mono text-lg font-bold text-ink">{usdc(l.price_cents)}</span>
              </div>
              <h2 className="mt-4 text-lg font-semibold leading-snug group-hover:text-indigo-700">{l.title}</h2>
              <p className="mt-2 line-clamp-3 flex-1 text-sm text-slate-600">{l.summary}</p>
              <div className="mt-5 flex items-center gap-2.5 border-t border-border-subtle pt-4">
                <Avatar name={l.expert_name || '?'} url={l.expert_avatar} size={28} />
                <span className="truncate text-sm font-medium text-ink-soft">{l.expert_name || 'Expert'}</span>
                {l.delivery_days && <span className="ml-auto shrink-0 text-xs text-slate-500">{l.delivery_days}d delivery</span>}
              </div>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

/** Listings on an expert's public page. */
export function ExpertListings({ slug }: { slug: string }) {
  const [rows, setRows] = useState<ListingCard[] | null>(null);
  useEffect(() => {
    supabase.rpc('get_listings', { p_kind: null, p_expert_slug: slug }).then(({ data }) => setRows(((data as ListingCard[]) ?? []).filter((l) => l.kind in BUYABLE)));
  }, [slug]);
  if (!rows || rows.length === 0) return null;
  return (
    <Card>
      <h2 className="text-lg font-semibold">Services</h2>
      <ul className="mt-4 divide-y divide-border-subtle">
        {rows.map((l) => (
          <li key={l.id}>
            <a href={`#/l/${l.id}`} className="flex items-center gap-4 py-3 hover:text-indigo-700">
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium text-ink">{l.title}</div>
                <div className="text-xs text-slate-500">{kindLabel(l.kind)}{l.delivery_days ? ` · ${l.delivery_days} days` : ''}</div>
              </div>
              <span className="font-mono font-semibold text-ink">{usdc(l.price_cents)}</span>
            </a>
          </li>
        ))}
      </ul>
    </Card>
  );
}

// ------------------------------------------------------------- listing ----

export function ListingPage({ id }: { id: string }) {
  const me = useMe();
  const [l, setL] = useState<ListingDetail | null | undefined>(undefined);
  const [mine, setMine] = useState(false);
  const [brief, setBrief] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    supabase.rpc('get_listing', { p_id: id }).then(({ data }) => setL(((data as ListingDetail[]) ?? [])[0] ?? null));
  }, [id]);

  useEffect(() => {
    if (!me || !l) return;
    supabase.from('experts').select('slug').eq('user_id', me.id).maybeSingle().then(({ data }) => setMine(data?.slug === l.expert_slug));
  }, [me, l]);

  const buy = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const { data, error: err } = await supabase.rpc('create_order', { p_listing: id, p_requirements: brief.trim() || null });
      if (err) throw new Error(err.message);
      const row = ((data as { order_id: string }[]) ?? [])[0];
      if (!row) throw new Error('Could not start the order.');
      window.location.hash = `#/orders/${row.order_id}`;
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const signInFirst = () => {
    localStorage.setItem(RETURN_KEY, window.location.hash);
    window.location.hash = '#/';
  };

  if (l === undefined) return <Spinner />;
  if (l === null)
    return (
      <Card>
        <h1 className="text-2xl font-bold">This listing is not available</h1>
        <a href="#/market" className="btn-secondary mt-4">Back to the marketplace</a>
      </Card>
    );

  const buyable = l.kind in BUYABLE;
  return (
    <div className="space-y-6">
      <BackLink href="#/market">Marketplace</BackLink>
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <Card>
          <Tag>{kindLabel(l.kind)}</Tag>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight">{l.title}</h1>
          <p className="mt-3 text-lg text-ink-soft">{l.summary}</p>
          <div className="mt-8 whitespace-pre-line leading-relaxed text-slate-700">{l.body}</div>
          <a href={`#/experts/${encodeURIComponent(l.expert_slug)}`} className="mt-10 flex items-center gap-4 rounded-xl border border-border-subtle bg-bg-surface p-4 hover:border-indigo-300">
            <Avatar name={l.expert_name || '?'} url={l.expert_avatar} size={48} />
            <div className="min-w-0">
              <div className="font-semibold text-ink">{l.expert_name || 'Expert'}</div>
              <div className="truncate text-sm text-slate-500">{l.expert_headline}</div>
            </div>
          </a>
        </Card>

        <div className="lg:sticky lg:top-24 lg:self-start">
          <Card>
            <div className="font-mono text-3xl font-bold text-ink">{usdc(l.price_cents)}</div>
            {l.delivery_days && <div className="mt-1 text-sm text-slate-500">Delivered in about {l.delivery_days} days</div>}

            {!buyable ? (
              <p className="mt-6 text-sm text-slate-600">Memberships open soon.</p>
            ) : mine ? (
              <div className="mt-6 text-sm text-slate-600">
                This is your listing. <a href="#/sell" className="font-medium text-indigo-600 hover:text-indigo-700">Manage it</a>
              </div>
            ) : !l.payouts_ready ? (
              <p className="mt-6 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">This expert has not set a payout wallet yet. Check back soon.</p>
            ) : me === null ? (
              <button type="button" onClick={signInFirst} className="btn-primary mt-6 w-full py-3">Sign in to buy</button>
            ) : (
              <form onSubmit={buy} className="mt-6 space-y-4">
                <Field label={l.kind === 'build' ? 'What do you need built?' : 'Anything the expert should know? (optional)'}>
                  <textarea
                    value={brief}
                    onChange={(e) => setBrief(e.target.value)}
                    maxLength={4000}
                    rows={4}
                    required={l.kind === 'build'}
                    placeholder={l.kind === 'build' ? 'Market, venue, strategy idea, budget for fees…' : ''}
                    className={inputCls}
                  />
                </Field>
                <label className="flex items-start gap-2 text-xs leading-relaxed text-slate-600">
                  <input type="checkbox" required checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5" />
                  <span>I understand this is education or software, not personal investment advice, and no returns are promised.</span>
                </label>
                <button type="submit" disabled={busy || !me} className="btn-primary w-full py-3 disabled:opacity-60">
                  {busy ? 'Starting your order…' : `Continue to pay ${usdc(l.price_cents)}`}
                </button>
                {error && <ErrorNote>{error}</ErrorNote>}
              </form>
            )}
            <ul className="mt-6 space-y-2 border-t border-border-subtle pt-5 text-xs text-slate-500">
              <li>◆ Pay with USDC on Polygon from your own wallet</li>
              <li>🔒 Held in an escrow contract until you accept the delivery</li>
              <li>↩ Refunded from escrow if the work is not delivered</li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------- orders ----

export function MyOrders({ userId }: { userId: string }) {
  const [rows, setRows] = useState<Order[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    supabase
      .from('orders')
      .select('*')
      .eq('buyer_id', userId)
      .order('created_at', { ascending: false })
      .then(({ data, error: err }) => {
        if (err) return setError(err.message);
        // Unpaid orders stay visible for a week so a buyer can come back and pay.
        const week = Date.now() - 7 * 864e5;
        setRows((data as Order[]).filter((o) => o.status !== 'pending' || new Date(o.created_at).getTime() > week));
      });
  }, [userId]);

  return (
    <div className="space-y-6">
      <BackLink href="#/">Your account</BackLink>
      <Card>
        <h1 className="text-2xl font-bold tracking-tight">Your orders</h1>
        {error && <ErrorNote>{error}</ErrorNote>}
        {!rows && !error && <Spinner />}
        {rows && rows.length === 0 && (
          <p className="mt-4 text-slate-600">
            No orders yet. <a href="#/market" className="font-medium text-indigo-600 hover:text-indigo-700">Browse the marketplace</a>
          </p>
        )}
        {rows && rows.length > 0 && <OrderList rows={rows} />}
      </Card>
    </div>
  );
}

function OrderList({ rows, share = false }: { rows: Order[]; share?: boolean }) {
  return (
    <ul className="mt-6 divide-y divide-border-subtle">
      {rows.map((o) => (
        <li key={o.id}>
          <a href={`#/orders/${o.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 hover:text-indigo-700">
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium text-ink">{o.title}</div>
              <div className="text-xs text-slate-500">{kindLabel(o.kind)} · {fmtDate(o.created_at)}</div>
            </div>
            <span className="font-mono text-sm text-ink">
              {usdc(share ? o.amount_cents - o.fee_cents : o.amount_cents)}
              {share && <span className="ml-1 text-xs text-slate-500">your share</span>}
            </span>
            <OrderBadge status={o.status === 'pending' ? 'awaiting payment' : o.status} />
          </a>
        </li>
      ))}
    </ul>
  );
}

const STEPS: [string, string][] = [
  ['paid', 'Paid'],
  ['in_progress', 'In progress'],
  ['delivered', 'Delivered'],
  ['completed', 'Completed'],
];

export function OrderPage({ id }: { id: string }) {
  const me = useMe();
  const [o, setO] = useState<Order | null | undefined>(undefined);
  const [people, setPeople] = useState<Record<string, string>>({});
  const [msgs, setMsgs] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState('');
  const [step, setStep] = useState('');
  const [error, setError] = useState('');
  const [owner, setOwner] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from('orders').select('*').eq('id', id).maybeSingle();
    setO((data as Order) ?? null);
    if (!data) return;
    const [{ data: p }, { data: m }] = await Promise.all([
      supabase.rpc('order_people', { oid: id }),
      supabase.from('order_messages').select('id, sender_id, body, created_at').eq('order_id', id).order('created_at'),
    ]);
    setPeople(Object.fromEntries(((p as { id: string; display_name: string | null }[]) ?? []).map((x) => [x.id, x.display_name || ''])));
    setMsgs((m as Message[]) ?? []);
  }, [id]);

  /** Ask the server to re-read the escrow contract for this order. */
  const sync = useCallback(
    async (wallet?: string, tx?: string) => {
      try {
        await callFn('sync-order', { order_id: id, wallet: wallet ?? localStorage.getItem(WALLET_KEY) ?? undefined, tx });
      } catch {
        /* chain not reachable or payments off: the page still shows the stored status */
      }
      await load();
    },
    [id, load],
  );

  useEffect(() => {
    load().then(() => sync());
  }, [load, sync]);

  useEffect(() => {
    if (!o) return;
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, [o, load]);

  useEffect(() => {
    if (me?.role !== 'admin' || !o || !CHAINS[o.chain_id]?.escrow) return;
    wallet().then((w) => w.escrowInfo(o.chain_id)).then((i) => setOwner(i.owner)).catch(() => setOwner(null));
  }, [me, o]);

  const run = async (label: string, fn: () => Promise<unknown>) => {
    setError('');
    setStep('');
    setBusy(label);
    try {
      await fn();
      await load();
    } catch (err) {
      setError(walletError(err));
    }
    setBusy('');
    setStep('');
  };

  const rpc = async (next: string) => {
    const { error: err } = await supabase.rpc('expert_update_order', { oid: id, next_status: next });
    if (err) throw new Error(err.message);
  };

  const pay = () =>
    run('pay', async () => {
      const r = await (await wallet()).payOrder({ chainId: o!.chain_id, orderId: o!.id, seller: o!.seller_wallet as Address, amount: BigInt(o!.amount_units) }, setStep);
      setStep('Payment confirmed. Updating your order…');
      await sync(r.account, r.tx);
    });

  const settle = (action: 'release' | 'refund', expect: string[]) =>
    run(action, async () => {
      const tx = await (await wallet()).settleOrder({ chainId: o!.chain_id, orderId: o!.id, buyer: o!.buyer_wallet as Address, action, expect }, setStep);
      setStep('Confirmed. Updating the order…');
      await sync(undefined, tx);
    });

  const send = (e: FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    run('send', async () => {
      const { error: err } = await supabase.from('order_messages').insert({ order_id: id, body });
      if (err) throw new Error(err.message);
      setText('');
    });
  };

  if (o === undefined || me === undefined) return <Spinner />;
  if (o === null || !me)
    return (
      <Card>
        <h1 className="text-2xl font-bold">Order not found</h1>
        <a href="#/orders" className="btn-secondary mt-4">Your orders</a>
      </Card>
    );

  const chain = CHAINS[o.chain_id];
  const isBuyer = o.buyer_id === me.id;
  const isExpert = o.expert_id === me.id;
  const isAdmin = me.role === 'admin';
  const open = ['paid', 'in_progress', 'delivered'].includes(o.status);
  const stepIdx = STEPS.findIndex(([s]) => s === o.status);
  const nameOf = (uid: string) => (uid === me.id ? 'You' : people[uid] || (uid === o.expert_id ? 'Expert' : uid === o.buyer_id ? 'Buyer' : 'PnL Profit support'));
  const isOwner = !!owner && !!localStorage.getItem(WALLET_KEY) && owner.toLowerCase() === localStorage.getItem(WALLET_KEY)!.toLowerCase();

  return (
    <div className="space-y-6">
      <BackLink href={isExpert ? '#/sell' : '#/orders'}>{isExpert ? 'Seller dashboard' : 'Your orders'}</BackLink>
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-slate-500">Order {o.id.slice(0, 8)} · {kindLabel(o.kind)} · {fmtDate(o.created_at)}</div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight">{o.title}</h1>
          </div>
          <OrderBadge status={o.status === 'pending' ? 'awaiting payment' : o.status} />
        </div>

        {o.status === 'pending' ? (
          isBuyer ? (
            <div className="mt-6 rounded-xl border border-indigo-200 bg-indigo-50 p-5">
              <div className="font-semibold text-ink">Pay {usdc(o.amount_cents)} with USDC on {chain?.name ?? 'Polygon'}</div>
              <p className="mt-1 text-sm text-slate-600">
                The USDC goes into the PnL Profit escrow contract, not to the expert. It is paid out only when you accept the delivery,
                or refunded if the work is not delivered. You also need a few cents of POL for network fees.
              </p>
              {!chain?.escrow ? (
                <p className="mt-4 text-sm font-medium text-amber-700">Crypto checkout opens soon.</p>
              ) : !hasWallet() ? (
                <p className="mt-4 text-sm text-slate-600">
                  No browser wallet found. Install <a className="font-medium text-indigo-600" href="https://metamask.io" target="_blank" rel="noreferrer">MetaMask</a> or{' '}
                  <a className="font-medium text-indigo-600" href="https://rabby.io" target="_blank" rel="noreferrer">Rabby</a>, or open this page inside your wallet app’s browser.
                </p>
              ) : (
                <button type="button" onClick={pay} disabled={!!busy} className="btn-primary mt-4 disabled:opacity-60">
                  {busy === 'pay' ? 'Paying…' : 'Connect wallet & pay'}
                </button>
              )}
              {chain?.faucet && <p className="mt-3 text-xs text-slate-500">Testnet: get free test USDC at <a className="text-indigo-600" href={chain.faucet} target="_blank" rel="noreferrer">faucet.circle.com</a>.</p>}
              <div className="mt-4 grid gap-1 text-xs text-slate-500 sm:grid-cols-2">
                <div>Escrow: {chain?.escrow ? <a className="font-mono text-indigo-600" href={addrUrl(o.chain_id, chain.escrow)} target="_blank" rel="noreferrer">{short(chain.escrow)}</a> : '—'}</div>
                <div>Expert wallet: <span className="font-mono">{o.seller_wallet ? short(o.seller_wallet) : '—'}</span></div>
              </div>
            </div>
          ) : (
            <p className="mt-6 rounded-lg bg-bg-surface p-4 text-sm text-slate-600">Waiting for the buyer’s payment.</p>
          )
        ) : stepIdx >= 0 ? (
          <ol className="mt-6 grid grid-cols-4 gap-2">
            {STEPS.map(([s, label], i) => (
              <li key={s} className="text-center">
                <div className={`h-1.5 rounded-full ${i <= stepIdx ? 'bg-indigo-600' : 'bg-slate-200'}`} />
                <div className={`mt-2 text-xs ${i <= stepIdx ? 'font-semibold text-ink' : 'text-slate-500'}`}>{label}</div>
              </li>
            ))}
          </ol>
        ) : null}

        <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-slate-500">Price</dt>
            <dd className="font-mono font-semibold text-ink">{usdc(o.amount_cents)}</dd>
          </div>
          {(isExpert || isAdmin) && (
            <div>
              <dt className="text-slate-500">Expert share (after {o.fee_bps / 100}% fee)</dt>
              <dd className="font-mono font-semibold text-ink">{usdc(o.amount_cents - o.fee_cents)}</dd>
            </div>
          )}
          <div>
            <dt className="text-slate-500">{isExpert ? 'Buyer' : 'Expert'}</dt>
            <dd className="font-semibold text-ink">{nameOf(isExpert ? o.buyer_id : o.expert_id)}</dd>
          </div>
          {o.pay_tx && (
            <div>
              <dt className="text-slate-500">Payment</dt>
              <dd><a className="font-mono text-indigo-600" href={txUrl(o.chain_id, o.pay_tx)} target="_blank" rel="noreferrer">{short(o.pay_tx)} ↗</a></dd>
            </div>
          )}
          {o.settle_tx && (
            <div>
              <dt className="text-slate-500">{o.status === 'refunded' ? 'Refund' : 'Payout'}</dt>
              <dd><a className="font-mono text-indigo-600" href={txUrl(o.chain_id, o.settle_tx)} target="_blank" rel="noreferrer">{short(o.settle_tx)} ↗</a></dd>
            </div>
          )}
        </dl>

        {o.requirements && (
          <div className="mt-6">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Brief from the buyer</div>
            <p className="mt-2 whitespace-pre-line rounded-lg border border-border-subtle bg-bg-surface p-4 text-sm text-slate-700">{o.requirements}</p>
          </div>
        )}

        <div className="mt-6 flex flex-wrap gap-3">
          {isExpert && o.status === 'paid' && (
            <button type="button" disabled={!!busy} onClick={() => run('start', () => rpc('in_progress'))} className="btn-secondary disabled:opacity-60">
              {busy === 'start' ? 'Saving…' : 'Start work'}
            </button>
          )}
          {isExpert && (o.status === 'paid' || o.status === 'in_progress') && (
            <button
              type="button"
              disabled={!!busy}
              onClick={() => confirm('Mark as delivered? Post the delivery (links, files, notes) in the messages first.') && run('deliver', () => rpc('delivered'))}
              className="btn-primary disabled:opacity-60"
            >
              {busy === 'deliver' ? 'Saving…' : 'Mark as delivered'}
            </button>
          )}
          {isBuyer && o.status === 'delivered' && o.buyer_wallet && (
            <button
              type="button"
              disabled={!!busy}
              onClick={() => confirm('Accept the delivery? Your wallet will release the payment to the expert. This cannot be undone.') && settle('release', [o.buyer_wallet!])}
              className="btn-primary disabled:opacity-60"
            >
              {busy === 'release' ? 'Releasing…' : 'Accept delivery & release payment'}
            </button>
          )}
          {isExpert && open && o.buyer_wallet && o.seller_wallet && (
            <button
              type="button"
              disabled={!!busy}
              onClick={() => confirm('Refund the buyer in full from escrow? You will not be paid for this order.') && settle('refund', [o.seller_wallet!])}
              className="rounded-lg border border-border-strong px-4 py-2 text-sm font-medium text-slate-600 hover:text-ink disabled:opacity-60"
            >
              {busy === 'refund' ? 'Refunding…' : 'Refund the buyer'}
            </button>
          )}
          {isAdmin && !isExpert && open && o.buyer_wallet && (
            <>
              <button type="button" disabled={!!busy} onClick={() => confirm('Release the expert share now (escrow owner wallet)?') && settle('release', owner ? [owner] : [])} className="btn-secondary disabled:opacity-60">
                {busy === 'release' ? 'Releasing…' : 'Admin: release payout'}
              </button>
              <button type="button" disabled={!!busy} onClick={() => confirm('Refund the buyer in full (escrow owner wallet)?') && settle('refund', owner ? [owner] : [])} className="rounded-lg border border-rose-200 px-4 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-60">
                {busy === 'refund' ? 'Refunding…' : 'Admin: refund buyer'}
              </button>
            </>
          )}
        </div>
        {isAdmin && !isExpert && open && owner && !isOwner && (
          <p className="mt-3 text-xs text-slate-500">Admin actions need the escrow owner wallet {short(owner)} connected.</p>
        )}
        {isBuyer && o.status === 'delivered' && (
          <p className="mt-3 text-xs text-slate-500">
            Use the wallet that paid ({o.buyer_wallet ? short(o.buyer_wallet) : '—'}). Not what was agreed? Say so in the messages; PnL Profit support can step in before the payment is released.
          </p>
        )}
        {step && <p className="mt-4 flex items-center gap-2 text-sm text-slate-600"><span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600" />{step}</p>}
        {error && <ErrorNote>{error}</ErrorNote>}
      </Card>

      {o.status !== 'pending' && (
        <Card>
          <h2 className="text-lg font-semibold">Messages</h2>
          <p className="mt-1 text-xs text-slate-500">
            Share deliveries as links (GitHub, Google Drive, video). Never share passwords, seed phrases, or exchange API keys that can withdraw funds.
          </p>
          <ul className="mt-5 space-y-3">
            {msgs.length === 0 && <li className="text-sm text-slate-500">No messages yet.</li>}
            {msgs.map((m) => (
              <li key={m.id} className={`max-w-[85%] rounded-xl border p-3 ${m.sender_id === me.id ? 'ml-auto border-indigo-200 bg-indigo-50' : 'border-border-subtle bg-bg-surface'}`}>
                <div className="text-xs text-slate-500">
                  {nameOf(m.sender_id)} · {new Date(m.created_at).toLocaleString()}
                </div>
                <div className="mt-1 whitespace-pre-line break-words text-sm text-ink-soft">{m.body}</div>
              </li>
            ))}
          </ul>
          <form onSubmit={send} className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end">
            <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} rows={2} placeholder="Write a message…" className={`${inputCls} flex-1`} />
            <button type="submit" disabled={busy === 'send' || !text.trim()} className="btn-primary disabled:opacity-60">
              {busy === 'send' ? 'Sending…' : 'Send'}
            </button>
          </form>
        </Card>
      )}
    </div>
  );
}

// ------------------------------------------------------------- seller ----

interface OwnListing {
  id: string;
  kind: string;
  title: string;
  summary: string;
  body: string;
  price_cents: number;
  delivery_days: number | null;
  status: 'draft' | 'published' | 'suspended';
  updated_at: string;
}

interface ExpertRow {
  slug: string;
  payout_wallet: string | null;
}

export function SellDashboard({ userId }: { userId: string }) {
  const [ex, setEx] = useState<ExpertRow | null | undefined>(undefined);
  const [listings, setListings] = useState<OwnListing[]>([]);
  const [sales, setSales] = useState<Order[]>([]);
  const [fee, setFee] = useState(1500);
  const [wallet, setWallet] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const { data } = await supabase.from('experts').select('slug, payout_wallet').eq('user_id', userId).maybeSingle();
    setEx((data as ExpertRow) ?? null);
    if (!data) return;
    setWallet(data.payout_wallet ?? '');
    const [{ data: l }, { data: s }, { data: st }] = await Promise.all([
      supabase.from('listings').select('*').eq('expert_id', userId).order('created_at', { ascending: false }),
      supabase.from('orders').select('*').eq('expert_id', userId).neq('status', 'pending').order('created_at', { ascending: false }),
      supabase.from('platform_settings').select('fee_bps').eq('id', 1).maybeSingle(),
    ]);
    setListings((l as OwnListing[]) ?? []);
    setSales((s as Order[]) ?? []);
    if (st?.fee_bps != null) setFee(st.fee_bps);
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  const useConnected = async () => {
    setError('');
    try {
      if (!window.ethereum) throw new Error('No browser wallet found. Paste your Polygon address instead.');
      const [a] = (await window.ethereum.request({ method: 'eth_requestAccounts' })) as string[];
      if (a) {
        setWallet(a);
        setSaved(false);
      }
    } catch (err) {
      setError(walletError(err));
    }
  };

  const saveWallet = async (e: FormEvent) => {
    e.preventDefault();
    const w = wallet.trim();
    if (w && !/^0x[0-9a-fA-F]{40}$/.test(w)) return setError('That is not a valid Polygon (EVM) address.');
    setError('');
    setSaving(true);
    const { error: err } = await supabase.from('experts').update({ payout_wallet: w ? w.toLowerCase() : null }).eq('user_id', userId);
    setSaving(false);
    if (err) setError(err.message);
    else {
      setSaved(true);
      load();
    }
  };

  if (ex === undefined) return <Spinner />;
  if (ex === null)
    return (
      <Card>
        <h1 className="text-2xl font-bold">Sell on PnL Profit</h1>
        <p className="mt-2 text-slate-600">Only approved experts can create listings. Apply first; we review every application by hand.</p>
        <a href="#/apply" className="btn-primary mt-4">Apply to become an expert</a>
      </Card>
    );

  const earned = sales.filter((s) => s.status === 'completed').reduce((t, s) => t + s.amount_cents - s.fee_cents, 0);
  const held = sales.filter((s) => ['paid', 'in_progress', 'delivered'].includes(s.status)).reduce((t, s) => t + s.amount_cents - s.fee_cents, 0);
  const todo = sales.filter((s) => s.status === 'paid' || s.status === 'in_progress').length;

  return (
    <div className="space-y-6">
      <BackLink href="#/">Your account</BackLink>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Seller dashboard</h1>
          <p className="mt-1 text-slate-600">Buyers pay in USDC on Polygon into escrow. You receive {100 - fee / 100}% when they accept; PnL Profit keeps {fee / 100}%.</p>
        </div>
        <a href={`#/experts/${encodeURIComponent(ex.slug)}`} className="btn-secondary">View public profile</a>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          ['Paid out', usdc(earned)],
          ['In escrow', usdc(held)],
          ['Orders to work on', String(todo)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl border border-border-subtle bg-white p-5">
            <div className="text-xs uppercase tracking-wider text-slate-500">{k}</div>
            <div className="mt-1 font-mono text-2xl font-bold text-ink">{v}</div>
          </div>
        ))}
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-semibold">Payout wallet</h2>
          {ex.payout_wallet ? (
            <span className="inline-flex items-center rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-xs font-semibold text-green-700">Set</span>
          ) : (
            <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">Needed to sell</span>
          )}
        </div>
        <p className="mt-1 text-sm text-slate-600">
          The Polygon address that receives your USDC. Use a self-custody wallet you control (MetaMask, Rabby, a hardware wallet); some exchanges do not
          credit Polygon USDC deposits. A change applies to new orders only.
        </p>
        <form onSubmit={saveWallet} className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input value={wallet} onChange={(e) => { setWallet(e.target.value); setSaved(false); }} placeholder="0x…" spellCheck={false} className={`${inputCls} font-mono sm:flex-1`} />
          <button type="button" onClick={useConnected} className="btn-secondary">Use connected wallet</button>
          <button type="submit" disabled={saving} className="btn-primary disabled:opacity-60">{saving ? 'Saving…' : 'Save'}</button>
        </form>
        {saved && <p className="mt-2 text-sm text-green-700">Saved.</p>}
        {error && <ErrorNote>{error}</ErrorNote>}
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Your listings</h2>
          <a href="#/sell/new" className="btn-primary">New listing</a>
        </div>
        {listings.length === 0 ? (
          <p className="mt-4 text-sm text-slate-600">No listings yet. Create one for each build, course or workshop you offer.</p>
        ) : (
          <ul className="mt-4 divide-y divide-border-subtle">
            {listings.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-ink">{l.title}</div>
                  <div className="text-xs text-slate-500">{kindLabel(l.kind)} · {usdc(l.price_cents)}</div>
                </div>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${
                    l.status === 'published' ? 'border-green-200 bg-green-50 text-green-700' : l.status === 'suspended' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-slate-200 bg-slate-50 text-slate-600'
                  }`}
                >
                  {l.status}
                </span>
                {l.status === 'published' && <a href={`#/l/${l.id}`} className="text-sm text-slate-500 hover:text-ink">View</a>}
                {l.status !== 'suspended' && <a href={`#/sell/${l.id}`} className="text-sm font-medium text-indigo-600 hover:text-indigo-700">Edit</a>}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Sales</h2>
        {sales.length === 0 ? <p className="mt-4 text-sm text-slate-600">No sales yet.</p> : <OrderList rows={sales} share />}
      </Card>
    </div>
  );
}

interface ListingForm {
  kind: string;
  title: string;
  summary: string;
  body: string;
  price: string;
  delivery_days: string;
  status: 'draft' | 'published';
}

const EMPTY: ListingForm = { kind: 'build', title: '', summary: '', body: '', price: '', delivery_days: '', status: 'draft' };

function checkListing(f: ListingForm): string {
  const len = (s: string) => s.trim().length;
  if (len(f.title) < 5 || len(f.title) > 100) return 'The title needs 5 to 100 characters.';
  if (len(f.summary) < 20 || len(f.summary) > 280) return 'The summary needs 20 to 280 characters.';
  if (len(f.body) < 50 || len(f.body) > 8000) return 'The description needs 50 to 8,000 characters.';
  const p = Number(f.price);
  if (!Number.isFinite(p) || p < 5 || p > 100000) return 'The price must be between $5 and $100,000.';
  if (f.delivery_days) {
    const d = Number(f.delivery_days);
    if (!Number.isInteger(d) || d < 1 || d > 365) return 'Delivery time must be 1 to 365 days, or empty.';
  }
  return '';
}

export function ListingEditor({ userId, id }: { userId: string; id: string }) {
  const isNew = id === 'new';
  const [f, setF] = useState<ListingForm | null>(isNew ? EMPTY : null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fee, setFee] = useState(1500);

  useEffect(() => {
    supabase.from('platform_settings').select('fee_bps').eq('id', 1).maybeSingle().then(({ data }) => data && setFee(data.fee_bps));
  }, []);

  useEffect(() => {
    if (isNew) return;
    supabase
      .from('listings')
      .select('*')
      .eq('id', id)
      .eq('expert_id', userId)
      .maybeSingle()
      .then(({ data }) => {
        if (!data || data.status === 'suspended') return setError('Listing not found, or suspended by an admin.');
        setF({
          kind: data.kind,
          title: data.title,
          summary: data.summary,
          body: data.body,
          price: String(data.price_cents / 100),
          delivery_days: data.delivery_days ? String(data.delivery_days) : '',
          status: data.status,
        });
      });
  }, [id, isNew, userId]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!f) return;
    const bad = checkListing(f);
    if (bad) return setError(bad);
    setError('');
    setSaving(true);
    const row = {
      kind: f.kind,
      title: f.title.trim(),
      summary: f.summary.trim(),
      body: f.body.trim(),
      price_cents: Math.round(Number(f.price) * 100),
      delivery_days: f.delivery_days ? Number(f.delivery_days) : null,
      status: f.status,
    };
    const { error: err } = isNew ? await supabase.from('listings').insert(row) : await supabase.from('listings').update(row).eq('id', id);
    setSaving(false);
    if (err) setError(err.message);
    else window.location.hash = '#/sell';
  };

  const remove = async () => {
    if (!confirm('Delete this draft?')) return;
    const { error: err } = await supabase.from('listings').delete().eq('id', id);
    if (err) setError(err.message);
    else window.location.hash = '#/sell';
  };

  if (!f) return error ? <Card><ErrorNote>{error}</ErrorNote></Card> : <Spinner />;
  const set = (patch: Partial<ListingForm>) => setF({ ...f, ...patch });

  return (
    <div className="space-y-6">
      <BackLink href="#/sell">Seller dashboard</BackLink>
      <Card>
        <h1 className="text-2xl font-bold tracking-tight">{isNew ? 'New listing' : 'Edit listing'}</h1>
        <form onSubmit={save} className="mt-8 space-y-5">
          <Field label="Type">
            <select value={f.kind} onChange={(e) => set({ kind: e.target.value })} className={inputCls}>
              {Object.keys(BUYABLE).map((k) => (
                <option key={k} value={k}>{OFFERINGS[k].label} — {OFFERINGS[k].hint}</option>
              ))}
            </select>
          </Field>
          <Field label="Title" hint={`${f.title.trim().length}/100`}>
            <input value={f.title} maxLength={100} onChange={(e) => set({ title: e.target.value })} placeholder="Custom Polymarket market-making bot" className={inputCls} />
          </Field>
          <Field label="Summary" hint={`Shown on the marketplace card. ${f.summary.trim().length}/280`}>
            <textarea value={f.summary} maxLength={280} rows={2} onChange={(e) => set({ summary: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Full description" hint="What is included, what the buyer must provide, how delivery works, and what is NOT included. No promised returns.">
            <textarea value={f.body} maxLength={8000} rows={10} onChange={(e) => set({ body: e.target.value })} className={inputCls} />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Price (USD)" hint={f.price && Number(f.price) >= 5 ? `Paid in USDC. You receive about ${usdc(Math.round(Number(f.price) * 100 * (1 - fee / 10000)))} after the ${fee / 100}% fee.` : 'From $5'}>
              <input type="number" min={5} max={100000} step="0.01" value={f.price} onChange={(e) => set({ price: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Delivery time (days)" hint="Leave empty for instant-access courses.">
              <input type="number" min={1} max={365} value={f.delivery_days} onChange={(e) => set({ delivery_days: e.target.value })} className={inputCls} />
            </Field>
          </div>
          <Field label="Visibility">
            <select value={f.status} onChange={(e) => set({ status: e.target.value as ListingForm['status'] })} className={inputCls}>
              <option value="draft">Draft (only you can see it)</option>
              <option value="published">Published (listed on the marketplace)</option>
            </select>
          </Field>
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={saving} className="btn-primary disabled:opacity-60">{saving ? 'Saving…' : 'Save listing'}</button>
            {!isNew && f.status === 'draft' && (
              <button type="button" onClick={remove} className="text-sm font-medium text-rose-600 hover:text-rose-700">Delete draft</button>
            )}
          </div>
          {error && <ErrorNote>{error}</ErrorNote>}
        </form>
      </Card>
    </div>
  );
}

// ------------------------------------------------------------- admin ----

interface AdminOrderRow {
  id: string;
  title: string;
  kind: string;
  amount_cents: number;
  fee_cents: number;
  currency: string;
  status: string;
  buyer_email: string;
  expert_name: string | null;
  created_at: string;
}

interface AdminListingRow {
  id: string;
  title: string;
  kind: string;
  price_cents: number;
  status: string;
}

export function AdminOrders() {
  const [rows, setRows] = useState<AdminOrderRow[] | null>(null);
  const [listings, setListings] = useState<AdminListingRow[]>([]);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const { data, error: err } = await supabase.rpc('admin_list_orders');
    if (err) return setError(/admin only/i.test(err.message) ? 'You need the admin role to see this page.' : err.message);
    setRows(data as AdminOrderRow[]);
    const { data: l } = await supabase.from('listings').select('id, title, kind, price_cents, status').neq('status', 'draft').order('created_at', { ascending: false });
    setListings((l as AdminListingRow[]) ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const setStatus = async (lid: string, s: 'suspended' | 'draft') => {
    const { error: err } = await supabase.rpc('admin_set_listing_status', { lid, new_status: s });
    if (err) setError(err.message);
    load();
  };

  const fees = (rows ?? []).filter((r) => r.status === 'completed').reduce((t, r) => t + r.fee_cents, 0);

  return (
    <div className="space-y-6">
      <BackLink href="#/">Your account</BackLink>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight">Orders</h1>
          <div className="text-sm text-slate-600">Fees earned: <b className="font-mono text-ink">{usdc(fees)}</b></div>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        {!rows && !error && <Spinner />}
        {rows && rows.length === 0 && <p className="mt-4 text-slate-600">No orders yet.</p>}
        {rows && rows.length > 0 && (
          <div className="mt-6 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border-subtle text-left text-xs uppercase tracking-wider text-slate-500">
                  <th className="py-2 pr-4 font-semibold">Order</th>
                  <th className="py-2 pr-4 font-semibold">Buyer → expert</th>
                  <th className="py-2 pr-4 font-semibold">Amount</th>
                  <th className="py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-border-subtle last:border-0">
                    <td className="py-3 pr-4">
                      <a href={`#/orders/${r.id}`} className="font-medium text-ink hover:text-indigo-700">{r.title}</a>
                      <div className="text-xs text-slate-500">{kindLabel(r.kind)} · {fmtDate(r.created_at)}</div>
                    </td>
                    <td className="py-3 pr-4 text-slate-600">{r.buyer_email} → {r.expert_name || '—'}</td>
                    <td className="py-3 pr-4 font-mono">{usdc(r.amount_cents)}</td>
                    <td className="py-3"><OrderBadge status={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Listings</h2>
        <p className="mt-1 text-sm text-slate-600">Suspend a listing that breaks the rules (promised returns, signals, custody). Restoring it puts it back to draft.</p>
        <ul className="mt-4 divide-y divide-border-subtle">
          {listings.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium text-ink">{l.title}</div>
                <div className="text-xs text-slate-500">{kindLabel(l.kind)} · {usdc(l.price_cents)} · {l.status}</div>
              </div>
              {l.status === 'published' && <a href={`#/l/${l.id}`} className="text-sm text-slate-500 hover:text-ink">View</a>}
              {l.status === 'suspended' ? (
                <button type="button" onClick={() => setStatus(l.id, 'draft')} className="text-sm font-medium text-indigo-600 hover:text-indigo-700">Restore</button>
              ) : (
                <button type="button" onClick={() => confirm(`Suspend “${l.title}”?`) && setStatus(l.id, 'suspended')} className="text-sm font-medium text-rose-600 hover:text-rose-700">Suspend</button>
              )}
            </li>
          ))}
          {listings.length === 0 && <li className="py-3 text-sm text-slate-500">No published listings.</li>}
        </ul>
      </Card>
    </div>
  );
}

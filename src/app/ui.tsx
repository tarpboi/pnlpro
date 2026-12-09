import type { ReactNode } from 'react';
import type { Role } from './supabase';

export const MARKETS: Record<string, string> = {
  stocks: 'Stocks',
  forex: 'Forex',
  futures: 'Futures',
  options: 'Options',
  crypto: 'Crypto',
  'meme-coins': 'Meme coins',
  'prediction-markets': 'Prediction markets',
  'algorithmic-trading': 'Algo & quant',
  commodities: 'Commodities',
};

export const OFFERINGS: Record<string, { label: string; hint: string }> = {
  build: { label: 'Bot & strategy builds', hint: 'Custom bots, backtests and automation built for a client' },
  course: { label: 'Courses', hint: 'Self-paced lessons' },
  workshop: { label: 'Workshops', hint: 'Live group sessions' },
  membership: { label: 'Membership', hint: 'Monthly community, guides and Q&A calls' },
};

export const inputCls =
  'w-full rounded-lg border border-border-strong bg-white px-3.5 py-2.5 text-ink shadow-sm outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100';

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-border-subtle bg-white p-6 shadow-[0_1px_2px_rgba(16,24,40,0.05)] sm:p-8 ${className}`}>
      {children}
    </section>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export function Chips({ options, value, onChange }: { options: Record<string, string>; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {Object.entries(options).map(([k, label]) => {
        const on = value.includes(k);
        return (
          <button
            key={k}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== k) : [...value, k])}
            className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${
              on ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-border-strong bg-white text-ink-soft hover:border-indigo-300'
            }`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

export function Tag({ children }: { children: ReactNode }) {
  return <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">{children}</span>;
}

export function RoleBadge({ role }: { role: Role }) {
  const cls =
    role === 'admin'
      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
      : role === 'expert'
        ? 'bg-green-50 text-green-700 border-green-200'
        : 'bg-slate-50 text-slate-700 border-slate-200';
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${cls}`}>{role}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  const cls =
    status === 'approved'
      ? 'bg-green-50 text-green-700 border-green-200'
      : status === 'pending'
        ? 'bg-amber-50 text-amber-700 border-amber-200'
        : status === 'rejected'
          ? 'bg-rose-50 text-rose-700 border-rose-200'
          : 'bg-slate-50 text-slate-600 border-slate-200';
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${cls}`}>{status}</span>;
}

export function Avatar({ name, url, size = 56 }: { name: string; url: string | null; size?: number }) {
  const style = { width: size, height: size };
  if (url) return <img src={url} alt="" style={style} className="shrink-0 rounded-full object-cover" referrerPolicy="no-referrer" />;
  return (
    <div style={{ ...style, fontSize: size * 0.4 }} className="flex shrink-0 items-center justify-center rounded-full bg-indigo-600 font-bold text-white">
      {(name.trim().charAt(0) || '?').toUpperCase()}
    </div>
  );
}

export function Spinner() {
  return (
    <div className="flex justify-center py-16" role="status" aria-label="Loading">
      <span className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-200 border-t-indigo-600" />
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{children}</p>;
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className="text-sm font-medium text-indigo-600 hover:text-indigo-700">
      ← {children}
    </a>
  );
}

/** Only https links are stored; render them safely. */
export function SafeLink({ url }: { url: string }) {
  let host = url;
  try {
    host = new URL(url).host.replace(/^www\./, '');
  } catch {
    return null;
  }
  return (
    <a href={url} target="_blank" rel="noreferrer nofollow ugc" className="inline-flex items-center gap-1 text-sm font-medium text-indigo-600 hover:text-indigo-700">
      {host} ↗
    </a>
  );
}

const ADMIN_TABS = [
  ['overview', 'Overview', '#/admin'],
  ['users', 'Users', '#/admin/users'],
  ['applications', 'Applications', '#/admin/applications'],
  ['orders', 'Orders & listings', '#/admin/orders'],
] as const;

/** Tab bar shared by the admin pages. */
export function AdminNav({ active }: { active: (typeof ADMIN_TABS)[number][0] }) {
  return (
    <nav className="flex flex-wrap gap-1 rounded-xl border border-border-subtle bg-white p-1 text-sm" aria-label="Admin">
      {ADMIN_TABS.map(([key, label, href]) => (
        <a
          key={key}
          href={href}
          aria-current={key === active ? 'page' : undefined}
          className={`rounded-lg px-3 py-1.5 font-medium ${key === active ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-ink'}`}
        >
          {label}
        </a>
      ))}
    </nav>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import { BackLink, Card, ErrorNote, MARKETS, OFFERINGS, SafeLink, Spinner, StatusBadge, Tag, inputCls } from './ui';

interface Row {
  id: string;
  user_id: string;
  email: string;
  display_name: string | null;
  headline: string;
  bio: string;
  markets: string[];
  offerings: string[];
  years_experience: number;
  links: string[];
  status: 'pending' | 'approved' | 'rejected' | 'withdrawn';
  admin_note: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export function AdminApplications() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'pending' | 'all'>('pending');

  const load = useCallback(async () => {
    const { data, error: err } = await supabase.rpc('admin_list_applications');
    if (err) setError(/admin only/i.test(err.message) ? 'You need the admin role to see this page.' : err.message);
    else setRows(data as Row[]);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const shown = (rows ?? []).filter((r) => filter === 'all' || r.status === 'pending');
  const pendingCount = (rows ?? []).filter((r) => r.status === 'pending').length;

  return (
    <div className="space-y-6">
      <BackLink href="#/admin">Users & roles</BackLink>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Expert applications</h1>
          <p className="mt-1 text-slate-600">{pendingCount} waiting for review.</p>
        </div>
        <div className="inline-flex rounded-lg border border-border-strong bg-white p-1 text-sm">
          {(['pending', 'all'] as const).map((k) => (
            <button key={k} type="button" onClick={() => setFilter(k)} className={`rounded-md px-3 py-1.5 capitalize ${filter === k ? 'bg-indigo-600 text-white' : 'text-ink-soft'}`}>{k}</button>
          ))}
        </div>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      {!rows && !error && <Spinner />}
      {rows && shown.length === 0 && <Card><p className="text-slate-600">Nothing here. New applications show up as soon as members submit them.</p></Card>}
      {shown.map((r) => <ApplicationCard key={r.id} r={r} onDone={load} />)}
    </div>
  );
}

function ApplicationCard({ r, onDone }: { r: Row; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const review = async (approve: boolean) => {
    if (!approve && !note.trim()) return setError('Add a short note so the applicant knows why.');
    setBusy(true);
    setError('');
    const { error: err } = await supabase.rpc('admin_review_application', { app_id: r.id, approve, note: note.trim() || null });
    setBusy(false);
    if (err) setError(err.message);
    else onDone();
  };

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">{r.display_name || r.email}</h2>
            <StatusBadge status={r.status} />
          </div>
          <div className="text-sm text-slate-500">{r.email} · applied {new Date(r.created_at).toLocaleDateString()} · {r.years_experience} yrs trading</div>
        </div>
      </div>
      <p className="mt-4 font-medium text-ink">{r.headline}</p>
      <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700">{r.bio}</p>
      <div className="mt-4 flex flex-wrap gap-1.5">
        {r.markets.map((m) => <Tag key={m}>{MARKETS[m] ?? m}</Tag>)}
        {r.offerings.map((o) => <Tag key={o}>{OFFERINGS[o]?.label ?? o}</Tag>)}
      </div>
      {r.links.length > 0 && <div className="mt-3 flex flex-wrap gap-4">{r.links.map((l) => <SafeLink key={l} url={l} />)}</div>}

      {r.status === 'pending' ? (
        <div className="mt-6 border-t border-border-subtle pt-5">
          <label className="block text-sm font-medium text-ink">
            Note to the applicant <span className="font-normal text-slate-500">(required when rejecting)</span>
            <textarea value={note} maxLength={1000} rows={2} onChange={(e) => setNote(e.target.value)} className={`${inputCls} mt-1.5`} />
          </label>
          {error && <ErrorNote>{error}</ErrorNote>}
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" disabled={busy} onClick={() => review(true)} className="btn-primary disabled:opacity-60">Approve</button>
            <button type="button" disabled={busy} onClick={() => review(false)} className="btn-secondary text-rose-700 disabled:opacity-60">Reject</button>
          </div>
        </div>
      ) : (
        r.admin_note && <p className="mt-4 rounded-lg bg-bg-surface p-3 text-sm text-slate-600">Note: {r.admin_note}</p>
      )}
    </Card>
  );
}

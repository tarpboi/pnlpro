import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ExpertListings } from './market';
import { supabase } from './supabase';
import { Avatar, BackLink, Card, Chips, ErrorNote, Field, MARKETS, OFFERINGS, SafeLink, Spinner, Tag, inputCls } from './ui';

export interface Application {
  id: string;
  headline: string;
  status: 'pending' | 'approved' | 'rejected' | 'withdrawn';
  admin_note: string | null;
  created_at: string;
  reviewed_at: string | null;
}

interface ExpertForm {
  headline: string;
  bio: string;
  markets: string[];
  offerings: string[];
  years_experience: number;
  links: string[];
}

const OFFER_LABELS = Object.fromEntries(Object.entries(OFFERINGS).map(([k, v]) => [k, v.label]));
const cleanLinks = (links: string[]) => links.map((l) => l.trim()).filter(Boolean);
const badLink = (l: string) => !/^https:\/\/[^\s<>"]+$/.test(l) || l.length < 11 || l.length > 300;

function validate(f: ExpertForm): string {
  if (f.headline.trim().length < 10) return 'The headline needs at least 10 characters.';
  if (f.bio.trim().length < 100) return `The bio needs at least 100 characters (now ${f.bio.trim().length}).`;
  if (!f.markets.length) return 'Pick at least one market.';
  if (!f.offerings.length) return 'Pick at least one thing you want to sell.';
  if (f.years_experience < 0 || f.years_experience > 60) return 'Years of experience must be between 0 and 60.';
  const bad = cleanLinks(f.links).find(badLink);
  if (bad) return `Links must start with https:// (check “${bad}”).`;
  return '';
}

function ExpertFields({ f, set }: { f: ExpertForm; set: (f: ExpertForm) => void }) {
  return (
    <div className="space-y-6">
      <Field label="Headline" hint="One line traders will see first, e.g. “Futures trader building execution bots since 2016”.">
        <input value={f.headline} maxLength={120} onChange={(e) => set({ ...f, headline: e.target.value })} className={inputCls} />
      </Field>
      <Field label="About you" hint={`What you trade, how long, what you have built or taught, and who you help. ${f.bio.trim().length}/4000, at least 100.`}>
        <textarea value={f.bio} maxLength={4000} rows={7} onChange={(e) => set({ ...f, bio: e.target.value })} className={inputCls} />
      </Field>
      <div>
        <div className="mb-2 text-sm font-medium text-ink">Markets you specialise in</div>
        <Chips options={MARKETS} value={f.markets} onChange={(markets) => set({ ...f, markets })} />
      </div>
      <div>
        <div className="mb-2 text-sm font-medium text-ink">What you want to sell</div>
        <Chips options={OFFER_LABELS} value={f.offerings} onChange={(offerings) => set({ ...f, offerings })} />
      </div>
      <div className="grid gap-5 sm:grid-cols-[160px_1fr]">
        <Field label="Years trading">
          <input type="number" min={0} max={60} value={f.years_experience} onChange={(e) => set({ ...f, years_experience: Number(e.target.value) })} className={inputCls} />
        </Field>
        <Field label="Links (optional)" hint="Up to 3: track record, GitHub, X, YouTube. Must start with https://">
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <input
                key={i}
                value={f.links[i] ?? ''}
                placeholder="https://"
                onChange={(e) => {
                  const links = [...f.links];
                  links[i] = e.target.value;
                  set({ ...f, links });
                }}
                className={inputCls}
              />
            ))}
          </div>
        </Field>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- apply ----

export function ApplyForm() {
  const [f, setF] = useState<ExpertForm>({ headline: '', bio: '', markets: [], offerings: [], years_experience: 1, links: [] });
  const [agree, setAgree] = useState(false);
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle');
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const v = validate(f);
    if (v) return setError(v);
    if (!agree) return setError('Please confirm the expert rules.');
    setError('');
    setState('sending');
    const { error: err } = await supabase.from('expert_applications').insert({
      headline: f.headline.trim(),
      bio: f.bio.trim(),
      markets: f.markets,
      offerings: f.offerings,
      years_experience: f.years_experience,
      links: cleanLinks(f.links),
      agreed_terms: true,
    });
    if (err) {
      setError(/one_pending|duplicate/i.test(err.message) ? 'You already have an application under review.' : err.message);
      setState('idle');
    } else setState('done');
  };

  if (state === 'done') {
    return (
      <Card>
        <h1 className="text-2xl font-bold tracking-tight">Application sent</h1>
        <p className="mt-2 text-slate-600">Thanks. We review every application by hand. You will see the decision on your account page.</p>
        <a href="#/" className="btn-primary mt-6">Back to your account</a>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <BackLink href="#/">Your account</BackLink>
      <Card>
        <h1 className="text-2xl font-bold tracking-tight">Apply to become an expert</h1>
        <p className="mt-2 text-slate-600">Tell traders what you know and what you would like to offer. Approved experts get a public profile in the directory.</p>
        <form onSubmit={submit} className="mt-8 space-y-8">
          <ExpertFields f={f} set={setF} />
          <div className="rounded-xl border border-border-subtle bg-bg-surface p-5 text-sm text-slate-700">
            <div className="font-semibold text-ink">Expert rules</div>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>You sell education, coaching and software only. No personal buy or sell recommendations.</li>
              <li>You never hold client money, wallets or withdrawal-enabled API keys.</li>
              <li>No guaranteed returns or misleading performance claims.</li>
              <li>Everything in your profile is accurate and your own work.</li>
            </ul>
            <label className="mt-4 flex items-start gap-3">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-4 w-4 accent-indigo-600" />
              <span>I agree to the expert rules.</span>
            </label>
          </div>
          {error && <ErrorNote>{error}</ErrorNote>}
          <button type="submit" disabled={state === 'sending'} className="btn-primary px-6 py-3 disabled:opacity-60">
            {state === 'sending' ? 'Sending…' : 'Submit application'}
          </button>
        </form>
      </Card>
    </div>
  );
}

// ------------------------------------------------------- edit own profile ----

export function ExpertEditor({ userId }: { userId: string }) {
  const [f, setF] = useState<ExpertForm | null>(null);
  const [isPublic, setIsPublic] = useState(true);
  const [slug, setSlug] = useState('');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [error, setError] = useState('');

  useEffect(() => {
    supabase
      .from('experts')
      .select('slug, headline, bio, markets, offerings, years_experience, links, is_public')
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data, error: err }) => {
        if (err) return setError(err.message);
        if (!data) return setError('You do not have an expert profile yet.');
        setSlug(data.slug);
        setIsPublic(data.is_public);
        setF({ headline: data.headline, bio: data.bio, markets: data.markets, offerings: data.offerings, years_experience: data.years_experience, links: data.links ?? [] });
      });
  }, [userId]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!f) return;
    const v = validate(f);
    if (v) return setError(v);
    setError('');
    setStatus('saving');
    const { error: err } = await supabase
      .from('experts')
      .update({ headline: f.headline.trim(), bio: f.bio.trim(), markets: f.markets, offerings: f.offerings, years_experience: f.years_experience, links: cleanLinks(f.links), is_public: isPublic })
      .eq('user_id', userId);
    if (err) {
      setError(err.message);
      setStatus('idle');
    } else setStatus('saved');
  };

  return (
    <div className="space-y-6">
      <BackLink href="#/">Your account</BackLink>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight">Your expert profile</h1>
          {slug && <a href={`#/experts/${slug}`} className="btn-secondary">View public page</a>}
        </div>
        {!f && !error && <Spinner />}
        {error && !f && <ErrorNote>{error}</ErrorNote>}
        {f && (
          <form onSubmit={save} className="mt-8 space-y-8">
            <ExpertFields f={f} set={(x) => { setF(x); setStatus('idle'); }} />
            <label className="flex items-center gap-3 text-sm text-ink">
              <input type="checkbox" checked={isPublic} onChange={(e) => { setIsPublic(e.target.checked); setStatus('idle'); }} className="h-4 w-4 accent-indigo-600" />
              Show my profile in the public directory
            </label>
            {error && <ErrorNote>{error}</ErrorNote>}
            <div className="flex items-center gap-3">
              <button type="submit" disabled={status === 'saving'} className="btn-primary disabled:opacity-60">{status === 'saving' ? 'Saving…' : 'Save profile'}</button>
              {status === 'saved' && <span className="text-sm text-green-700">Saved</span>}
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}

// --------------------------------------------------------- public directory ----

interface ExpertSummary {
  slug: string;
  display_name: string | null;
  avatar_url: string | null;
  country: string | null;
  headline: string;
  markets: string[];
  offerings: string[];
  years_experience: number;
}

export function ExpertsDirectory() {
  const [rows, setRows] = useState<ExpertSummary[] | null>(null);
  const [market, setMarket] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    supabase.rpc('get_experts').then(({ data, error: err }) => {
      if (err) setError(err.message);
      else setRows(data as ExpertSummary[]);
    });
  }, []);

  const shown = (rows ?? []).filter((r) => !market || r.markets.includes(market));

  return (
    <div>
      <div className="max-w-3xl">
        <div className="text-sm font-semibold uppercase tracking-wider text-indigo-600">Experts</div>
        <h1 className="mt-2 text-4xl font-extrabold tracking-tight">Learn from traders who build</h1>
        <p className="mt-3 text-lg text-slate-600">Vetted experts selling bot and strategy builds, courses, workshops and memberships. Education and software only, never personal investment advice.</p>
      </div>

      <div className="mt-8 flex flex-wrap gap-2">
        <button type="button" onClick={() => setMarket('')} className={`rounded-full border px-3 py-1.5 text-sm ${!market ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-border-strong bg-white text-ink-soft'}`}>All markets</button>
        {Object.entries(MARKETS).map(([k, label]) => (
          <button key={k} type="button" onClick={() => setMarket(k)} className={`rounded-full border px-3 py-1.5 text-sm ${market === k ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-border-strong bg-white text-ink-soft hover:border-indigo-300'}`}>{label}</button>
        ))}
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}
      {!rows && !error && <Spinner />}
      {rows && shown.length === 0 && (
        <Card className="mt-8 text-center">
          <h2 className="text-lg font-semibold">No experts here yet</h2>
          <p className="mt-1 text-slate-600">We are onboarding the first experts now. Know your market? Apply to be one of them.</p>
          <a href="#/apply" className="btn-primary mt-5">Apply to become an expert</a>
        </Card>
      )}
      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((x) => (
          <a key={x.slug} href={`#/experts/${x.slug}`} className="card block p-6 hover:no-underline">
            <div className="flex items-center gap-3">
              <Avatar name={x.display_name || '?'} url={x.avatar_url} size={48} />
              <div className="min-w-0">
                <div className="truncate font-semibold text-ink">{x.display_name || 'Expert'}</div>
                <div className="text-xs text-slate-500">{x.years_experience} yrs trading{x.country ? ` · ${x.country}` : ''}</div>
              </div>
            </div>
            <p className="mt-4 line-clamp-2 text-sm font-medium text-ink-soft">{x.headline}</p>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {x.markets.slice(0, 4).map((m) => <Tag key={m}>{MARKETS[m] ?? m}</Tag>)}
            </div>
            <div className="mt-3 text-xs text-slate-500">{x.offerings.map((o) => OFFERINGS[o]?.label ?? o).join(' · ')}</div>
          </a>
        ))}
      </div>
    </div>
  );
}

interface ExpertDetail extends ExpertSummary {
  bio: string;
  links: string[];
  created_at: string;
}

export function ExpertPage({ slug }: { slug: string }) {
  const [x, setX] = useState<ExpertDetail | null | undefined>(undefined);

  const load = useCallback(async () => {
    const { data } = await supabase.rpc('get_expert', { p_slug: slug });
    setX(((data as ExpertDetail[]) ?? [])[0] ?? null);
  }, [slug]);

  useEffect(() => {
    load();
  }, [load]);

  if (x === undefined) return <Spinner />;
  if (x === null)
    return (
      <Card>
        <h1 className="text-2xl font-bold">Expert not found</h1>
        <a href="#/experts" className="btn-secondary mt-4">Back to experts</a>
      </Card>
    );

  return (
    <div className="space-y-6">
      <BackLink href="#/experts">All experts</BackLink>
      <Card>
        <div className="flex flex-wrap items-center gap-5">
          <Avatar name={x.display_name || '?'} url={x.avatar_url} size={80} />
          <div className="min-w-0">
            <h1 className="text-3xl font-extrabold tracking-tight">{x.display_name || 'Expert'}</h1>
            <p className="mt-1 text-lg text-ink-soft">{x.headline}</p>
            <div className="mt-2 text-sm text-slate-500">{x.years_experience} years trading{x.country ? ` · ${x.country}` : ''} · Expert since {new Date(x.created_at).toLocaleDateString()}</div>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap gap-1.5">{x.markets.map((m) => <Tag key={m}>{MARKETS[m] ?? m}</Tag>)}</div>
        <div className="mt-8 grid gap-8 md:grid-cols-[1fr_260px]">
          <div className="whitespace-pre-line leading-relaxed text-slate-700">{x.bio}</div>
          <div className="space-y-6">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Offers</div>
              <ul className="mt-2 space-y-2">
                {x.offerings.map((o) => (
                  <li key={o} className="rounded-lg border border-border-subtle bg-bg-surface p-3">
                    <div className="text-sm font-semibold text-ink">{OFFERINGS[o]?.label ?? o}</div>
                    <div className="text-xs text-slate-500">{OFFERINGS[o]?.hint}</div>
                  </li>
                ))}
              </ul>
            </div>
            {x.links.length > 0 && (
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Links</div>
                <div className="mt-2 flex flex-col gap-1.5">{x.links.map((l) => <SafeLink key={l} url={l} />)}</div>
              </div>
            )}
            <div className="rounded-lg bg-indigo-50 p-3 text-xs text-indigo-900">Education and software only, not personal investment advice.</div>
          </div>
        </div>
      </Card>
      <ExpertListings slug={x.slug} />
    </div>
  );
}

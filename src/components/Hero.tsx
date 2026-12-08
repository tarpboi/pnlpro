import { useLang } from '../i18n';
import { homeCopy, fill } from '../home-copy';
import { encyclopediaHome, encyclopediaTopics, encyclopediaTotals } from './EncyclopediaSection';

export function Hero() {
  const { lang } = useLang();
  const h = homeCopy(lang);
  const topics = encyclopediaTopics(lang, 6);
  const stats = [
    { value: String(encyclopediaTotals.articles), label: h.statGuides },
    { value: '493', label: h.statTerms },
    { value: String(encyclopediaTotals.langs), label: h.statLangs },
    { value: '10', label: h.statBots },
  ];
  return (
    <section id="top" className="relative -mt-16 flex min-h-screen min-h-[100svh] flex-col overflow-hidden">
      {/* light background: soft brand glows + faint grid */}
      <div className="absolute inset-0 -z-20 bg-gradient-to-b from-indigo-50/70 via-white to-white" aria-hidden />
      <div
        className="absolute inset-0 -z-10 opacity-[0.5] [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]"
        style={{ backgroundImage: 'linear-gradient(#E4E7EC 1px, transparent 1px), linear-gradient(90deg, #E4E7EC 1px, transparent 1px)', backgroundSize: '44px 44px' }}
        aria-hidden
      />
      <div className="pointer-events-none absolute -right-32 -top-24 -z-10 h-[560px] w-[560px] rounded-full bg-indigo-200/50 blur-[120px]" aria-hidden />
      <div className="pointer-events-none absolute -left-40 top-1/2 -z-10 h-[420px] w-[420px] rounded-full bg-emerald-100/60 blur-[120px]" aria-hidden />

      <div className="container-x relative flex w-full flex-1 flex-col justify-center pb-8 pt-24 sm:pb-12 sm:pt-28">
        <div className="max-w-4xl">
          <span className="mb-5 inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 shadow-sm">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-500" />
            {fill(h.badge, { articles: encyclopediaTotals.articles, langs: encyclopediaTotals.langs })}
          </span>

          <h1 className="text-[2.6rem] font-extrabold leading-[1.05] tracking-tight sm:text-6xl lg:text-[4.25rem]">
            {h.line1}
            <br />
            <span className="gradient-text">{h.line2}</span>
          </h1>

          <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-700 sm:text-lg md:text-xl">{h.description}</p>

          <div className="mt-7 flex flex-wrap items-center gap-2.5 sm:gap-3">
            <a href={encyclopediaHome(lang)} className="btn-primary px-4 py-2.5 text-sm sm:px-6 sm:py-3 sm:text-base">
              <BookIcon />
              <span>{h.ctaLearn}</span>
            </a>
            <a href="#strategies" className="btn-secondary px-4 py-2.5 text-sm sm:px-6 sm:py-3 sm:text-base">
              <span>{h.ctaBots}</span>
              <span aria-hidden>→</span>
            </a>
          </div>

          <div className="mt-8 hidden sm:block">
            <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">{h.popular}</div>
            <div className="flex flex-wrap gap-2">
              {topics.map((c) => (
                <a
                  key={c.slug}
                  href={c.url}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm text-ink-soft shadow-sm transition-colors hover:border-indigo-300 hover:text-indigo-700"
                >
                  <span aria-hidden>{c.icon}</span>
                  {c.name}
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* stats strip along the bottom edge of the banner */}
      <div className="relative border-t border-slate-200 bg-white/80 backdrop-blur-md">
        <div className="container-x grid w-full grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="px-1 py-3 sm:px-2 sm:py-5 md:px-5">
              <div className="text-xl font-extrabold tracking-tight text-ink sm:text-3xl md:text-4xl">{s.value}</div>
              <div className="mt-0.5 text-[11px] leading-tight text-slate-600 sm:mt-1 sm:text-sm">{s.label}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function BookIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
    </svg>
  );
}

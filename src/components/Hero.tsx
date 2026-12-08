import { useLang } from '../i18n';
import { homeCopy, fill } from '../home-copy';
import { encyclopediaHome, encyclopediaTotals } from './EncyclopediaSection';

export function Hero() {
  const { lang } = useLang();
  const h = homeCopy(lang);
  const stats = [
    { value: String(encyclopediaTotals.articles), label: h.statGuides },
    { value: '493', label: h.statTerms },
    { value: String(encyclopediaTotals.langs), label: h.statLangs },
    { value: '10', label: h.statBots },
  ];
  return (
    <section
      id="top"
      data-fx="logo"
      data-fx-side="right"
      data-fx-label="PnL Profit"
      className="relative -mt-[95px] flex min-h-screen min-h-[100svh] flex-col overflow-hidden"
    >
      {/* soft glow behind the headline; the 3D particle logo floats on the right (fx.js) */}
      <div className="pointer-events-none absolute -left-40 top-1/4 -z-10 h-[520px] w-[520px] rounded-full bg-indigo-500/10 blur-[140px]" aria-hidden />

      <div className="container-x relative flex w-full flex-1 flex-col justify-center pb-8 pt-32 sm:pb-10 sm:pt-36">
        <div className="max-w-[56rem]">
          <div className="mb-6 flex flex-wrap items-center gap-3 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
            <span className="inline-flex items-center gap-2 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-indigo-700">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-600" />
              {fill(h.badge, { articles: encyclopediaTotals.articles, langs: encyclopediaTotals.langs })}
            </span>
          </div>

          <h1 className="font-display text-[2.7rem] font-black uppercase leading-[0.95] tracking-[-0.03em] [font-stretch:125%] sm:text-[3.4rem] lg:text-[4.1rem]">
            {h.line1}
            <br />
            <span className="text-indigo-600 [text-shadow:0_0_40px_rgba(43,232,140,0.35)]">{h.line2}</span>
          </h1>

          <p className="mt-7 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">{h.description}</p>

          <div className="mt-8 flex flex-wrap items-center gap-2.5 sm:gap-3">
            <a href={encyclopediaHome(lang)} className="btn-primary px-5 py-3 font-mono text-xs uppercase tracking-[0.14em] sm:px-7 sm:py-3.5">
              <BookIcon />
              <span>{h.ctaLearn}</span>
              <span aria-hidden>→</span>
            </a>
            <a href="#strategies" className="btn-secondary px-5 py-3 font-mono text-xs uppercase tracking-[0.14em] sm:px-7 sm:py-3.5">
              <span>{h.ctaBots}</span>
            </a>
          </div>

        </div>
      </div>

      {/* stats strip along the bottom edge of the first screen */}
      <div className="relative border-t border-border-subtle bg-bg-base/60 backdrop-blur-md">
        <div className="container-x grid w-full grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="px-1 py-3 sm:px-2 sm:py-5 md:px-5">
              <div className="font-display text-xl font-black tracking-tight text-ink [font-stretch:120%] sm:text-3xl md:text-4xl">{s.value}</div>
              <div className="mt-0.5 font-mono text-[10px] uppercase leading-tight tracking-[0.12em] text-slate-500 sm:mt-1 sm:text-[11px]">{s.label}</div>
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

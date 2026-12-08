import { useT } from '../messages';
import { useLang } from '../i18n';
// Written by ../../generate-encyclopedia.mjs; counts only articles that exist.
import encyclopedia from '../encyclopedia.generated.json';

type Localized = Record<string, string>;
const pick = (m: Localized, lang: string): string => m[lang] ?? m.en;

/** Encyclopedia home for the visitor's language, or the English one if it isn't translated. */
export function encyclopediaHome(lang: string): string {
  return pick(encyclopedia.home as Localized, lang);
}

export function EncyclopediaSection() {
  const t = useT();
  const { lang } = useLang();
  const e = t.encyclopedia;
  const translated = (encyclopedia.langs as string[]).includes(lang);

  return (
    <section data-fx="book" data-fx-side="right" data-fx-label="Encyclopedia" id="encyclopedia" className="py-24 border-t border-border-subtle">
      <div className="container-x">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between mb-10">
          <div className="max-w-3xl">
            <div className="text-sm font-semibold text-indigo-600 uppercase tracking-wider mb-3">{e.eyebrow}</div>
            <h2 className="text-4xl md:text-5xl font-bold tracking-tight mb-5">{e.headline}</h2>
            <p className="text-lg text-slate-600 leading-relaxed">
              {e.description}
              {!translated && e.note ? <span className="block mt-2 text-sm text-slate-500">{e.note}</span> : null}
            </p>
          </div>
          <a href={encyclopediaHome(lang)} className="btn-primary shrink-0 self-start md:self-auto">
            {e.cta}
          </a>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {encyclopedia.categories.map((c) => (
            <a
              key={c.slug}
              href={pick(c.url as Localized, lang)}
              className="group flex items-center gap-3 rounded-xl border border-border-subtle bg-bg-elevated px-4 py-3.5 transition-colors hover:border-indigo-300"
            >
              <span className="w-8 shrink-0 text-center text-2xl" aria-hidden>
                {c.icon}
              </span>
              <span className="min-w-0">
                <span className="block font-semibold text-ink group-hover:text-ink leading-snug">
                  {pick(c.name as Localized, lang)}
                </span>
                <span className="block text-xs text-slate-500">📄 {c.count}</span>
              </span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Glossary page for the visitor's language (falls back to English with the home page). */
export function glossaryHref(lang: string): string {
  return `${encyclopediaHome(lang)}reference/trading-glossary/`;
}

/** Totals for the hero stats, from the generated encyclopedia data. */
export const encyclopediaTotals = {
  articles: encyclopedia.categories.reduce((n, c) => n + c.count, 0),
  langs: (encyclopedia.langs as string[]).length,
};

/** Categories with localized name and URL, for the hero's topic chips. */
export function encyclopediaTopics(lang: string, limit = 6) {
  return encyclopedia.categories.slice(0, limit).map((c) => ({
    slug: c.slug,
    icon: c.icon,
    name: pick(c.name as Localized, lang),
    url: pick(c.url as Localized, lang),
  }));
}

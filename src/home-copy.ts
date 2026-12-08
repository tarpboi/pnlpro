// Copy for the learning-first homepage (hero, mobile menu, compact bots/venues).
// One entry per locale; missing keys fall back to English via homeCopy().
import type { Lang } from './i18n';

export interface HomeCopy {
  glossary: string;
  bots: string;
  menu: string;
  signIn: string;
  badge: string; // {articles} {langs}
  line1: string;
  line2: string;
  description: string;
  ctaLearn: string;
  ctaBots: string;
  popular: string;
  statGuides: string;
  statTerms: string;
  statLangs: string;
  statBots: string;
  details: string;
  hide: string;
  showAll: string; // {n}
  showLess: string;
}

const en: HomeCopy = {
  glossary: 'Glossary',
  bots: 'Trading bots',
  menu: 'Menu',
  signIn: 'Sign in',
  badge: 'Free · {articles} guides · {langs} languages',
  line1: 'Learn to trade any market.',
  line2: 'Then automate it safely.',
  description:
    'Clear, free guides to stocks, forex, futures, options, crypto, meme coins and prediction markets, plus the risk management and psychology that decide who lasts. When you are ready, test strategies with our open-source bot engine in dry run.',
  ctaLearn: 'Start learning',
  ctaBots: 'Explore the bots',
  popular: 'Popular topics',
  statGuides: 'in-depth guides',
  statTerms: 'glossary terms',
  statLangs: 'languages',
  statBots: 'open-source bot strategies',
  details: 'Details',
  hide: 'Hide',
  showAll: 'Show all {n} venues',
  showLess: 'Show fewer',
};

const copies: Partial<Record<Lang, Partial<HomeCopy>>> = {
  en,
  zh: {
    glossary: '术语表', bots: '交易机器人', menu: '菜单', signIn: '登录',
    badge: '免费 · {articles} 篇指南 · {langs} 种语言',
    line1: '学会交易任何市场。', line2: '再安全地实现自动化。',
    description: '免费、清晰的指南，涵盖股票、外汇、期货、期权、加密货币、Meme 币和预测市场，以及决定谁能长期生存的风险管理与交易心理。准备好之后，可以用我们的开源机器人引擎在模拟模式下测试策略。',
    ctaLearn: '开始学习', ctaBots: '了解交易机器人', popular: '热门主题',
    statGuides: '篇深度指南', statTerms: '个术语', statLangs: '种语言', statBots: '个开源机器人策略',
    details: '详情', hide: '收起', showAll: '显示全部 {n} 个平台', showLess: '收起',
  },
  ru: {
    glossary: 'Глоссарий', bots: 'Торговые боты', menu: 'Меню', signIn: 'Войти',
    badge: 'Бесплатно · {articles} руководств · {langs} языков',
    line1: 'Научитесь торговать на любом рынке.', line2: 'Затем автоматизируйте это безопасно.',
    description: 'Понятные бесплатные руководства по акциям, форексу, фьючерсам, опционам, криптовалютам, мемкоинам и рынкам предсказаний, а также по риск-менеджменту и психологии, которые решают, кто останется в игре. Когда будете готовы, проверьте стратегии в нашем открытом движке ботов в режиме симуляции.',
    ctaLearn: 'Начать обучение', ctaBots: 'Посмотреть ботов', popular: 'Популярные темы',
    statGuides: 'подробных руководств', statTerms: 'терминов в глоссарии', statLangs: 'языков', statBots: 'стратегий ботов с открытым кодом',
    details: 'Подробнее', hide: 'Скрыть', showAll: 'Показать все {n} площадки', showLess: 'Свернуть',
  },
  es: {
    glossary: 'Glosario', bots: 'Bots de trading', menu: 'Menú', signIn: 'Iniciar sesión',
    badge: 'Gratis · {articles} guías · {langs} idiomas',
    line1: 'Aprende a operar en cualquier mercado.', line2: 'Luego automatízalo con seguridad.',
    description: 'Guías gratuitas y claras sobre acciones, forex, futuros, opciones, cripto, meme coins y mercados de predicción, además de la gestión del riesgo y la psicología que deciden quién aguanta. Cuando estés listo, prueba estrategias con nuestro motor de bots de código abierto en modo simulación.',
    ctaLearn: 'Empieza a aprender', ctaBots: 'Ver los bots', popular: 'Temas populares',
    statGuides: 'guías a fondo', statTerms: 'términos del glosario', statLangs: 'idiomas', statBots: 'estrategias de bots de código abierto',
    details: 'Detalles', hide: 'Ocultar', showAll: 'Ver las {n} plataformas', showLess: 'Ver menos',
  },
  pt: {
    glossary: 'Glossário', bots: 'Robôs de trading', menu: 'Menu', signIn: 'Entrar',
    badge: 'Grátis · {articles} guias · {langs} idiomas',
    line1: 'Aprenda a operar em qualquer mercado.', line2: 'Depois, automatize com segurança.',
    description: 'Guias gratuitos e claros sobre ações, forex, futuros, opções, cripto, memecoins e mercados de previsão, além da gestão de risco e da psicologia que decidem quem sobrevive. Quando estiver pronto, teste estratégias com nosso motor de robôs de código aberto em modo simulado.',
    ctaLearn: 'Comece a aprender', ctaBots: 'Conheça os robôs', popular: 'Temas populares',
    statGuides: 'guias completos', statTerms: 'termos no glossário', statLangs: 'idiomas', statBots: 'estratégias de robôs de código aberto',
    details: 'Detalhes', hide: 'Ocultar', showAll: 'Ver todas as {n} plataformas', showLess: 'Ver menos',
  },
  fr: {
    glossary: 'Glossaire', bots: 'Bots de trading', menu: 'Menu', signIn: 'Se connecter',
    badge: 'Gratuit · {articles} guides · {langs} langues',
    line1: 'Apprenez à trader sur tous les marchés.', line2: 'Puis automatisez en toute sécurité.',
    description: 'Des guides gratuits et clairs sur les actions, le forex, les futures, les options, la crypto, les memecoins et les marchés prédictifs, ainsi que sur la gestion du risque et la psychologie qui décident de qui tient sur la durée. Quand vous êtes prêt, testez des stratégies avec notre moteur de bots open source en mode simulation.',
    ctaLearn: 'Commencer à apprendre', ctaBots: 'Découvrir les bots', popular: 'Thèmes populaires',
    statGuides: 'guides détaillés', statTerms: 'termes du glossaire', statLangs: 'langues', statBots: 'stratégies de bots open source',
    details: 'Détails', hide: 'Masquer', showAll: 'Voir les {n} plateformes', showLess: 'Voir moins',
  },
  de: {
    glossary: 'Glossar', bots: 'Trading-Bots', menu: 'Menü', signIn: 'Anmelden',
    badge: 'Kostenlos · {articles} Leitfäden · {langs} Sprachen',
    line1: 'Lernen Sie, an jedem Markt zu handeln.', line2: 'Dann automatisieren Sie es sicher.',
    description: 'Kostenlose, verständliche Leitfäden zu Aktien, Forex, Futures, Optionen, Krypto, Memecoins und Prognosemärkten, dazu Risikomanagement und Psychologie, die entscheiden, wer durchhält. Wenn Sie so weit sind, testen Sie Strategien mit unserer Open-Source-Bot-Engine im Simulationsmodus.',
    ctaLearn: 'Jetzt lernen', ctaBots: 'Bots ansehen', popular: 'Beliebte Themen',
    statGuides: 'ausführliche Leitfäden', statTerms: 'Glossarbegriffe', statLangs: 'Sprachen', statBots: 'Open-Source-Bot-Strategien',
    details: 'Details', hide: 'Ausblenden', showAll: 'Alle {n} Handelsplätze anzeigen', showLess: 'Weniger anzeigen',
  },
};

export function homeCopy(lang: Lang): HomeCopy {
  return { ...en, ...(copies[lang] ?? {}) };
}

export const fill = (s: string, vars: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));

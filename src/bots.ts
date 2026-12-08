export type BotStatus = 'production' | 'development';

export type BotAccent =
  | 'purple'
  | 'pink'
  | 'cyan'
  | 'amber'
  | 'emerald'
  | 'rose'
  | 'sky'
  | 'indigo'
  | 'fuchsia'
  | 'orange';

export interface BotMeta {
  id: string;
  emoji: string;
  status: BotStatus;
  accent: BotAccent;
}

// 'development' shows the "Dry run" pill. No strategy has sent a live order yet, so
// none is 'production' until one has.
export const bots: BotMeta[] = [
  { id: 'copy-trading', emoji: '🎯', status: 'development', accent: 'purple' },
  { id: 'btc-arb', emoji: '⚡', status: 'development', accent: 'amber' },
  { id: 'cross-arb', emoji: '💰', status: 'development', accent: 'emerald' },
  { id: 'directional-arb', emoji: '🎯', status: 'development', accent: 'cyan' },
  { id: 'spread-farming', emoji: '📈', status: 'development', accent: 'pink' },
  { id: 'sports', emoji: '🏆', status: 'development', accent: 'orange' },
  { id: 'resolution-sniper', emoji: '🎯', status: 'development', accent: 'rose' },
  { id: 'orderbook-imbalance', emoji: '📊', status: 'development', accent: 'sky' },
  { id: 'market-making', emoji: '💰', status: 'development', accent: 'indigo' },
  { id: 'whale-signal', emoji: '⚡', status: 'development', accent: 'fuchsia' },
];

export const TELEGRAM_URL = 'https://t.me/tarpboi';
export const GITHUB_OWNER = 'tarpboi';
export const GITHUB_URL = `https://github.com/${GITHUB_OWNER}/Prediction-Markets-Trading-Bot-Toolkits`;

export interface VenueMeta {
  repo: string; // exact spoke repo name under GITHUB_OWNER
  name: string;
  domain: string; // for favicon logo
  strategies: string[]; // bot ids that run on this venue (see `bots`)
  type: { en: string; zh: string; ru: string };
}

export const venueRepoUrl = (repo: string) => `https://github.com/${GITHUB_OWNER}/${repo}`;
export const venueLogo = (domain: string) => `https://www.google.com/s2/favicons?domain=${domain}&sz=64`;

const ALL_STRATS = bots.map((b) => b.id);

export const botById: Record<string, BotMeta> = Object.fromEntries(bots.map((b) => [b.id, b]));

// Mirrors the hub README venue coverage tables + the per-venue spoke repos.
export const venues: VenueMeta[] = [
  { repo: 'Predict.fun', name: 'Predict.fun', domain: 'predict.fun', strategies: ALL_STRATS,
    type: { en: 'Decentralized (BNB Chain / USDT)', zh: '去中心化（BNB Chain / USDT）', ru: 'Децентрализованная (BNB Chain / USDT)' } },
  { repo: 'Polymarket', name: 'Polymarket', domain: 'polymarket.com', strategies: ['copy-trading'],
    type: { en: 'Decentralized (Polygon / pUSD)', zh: '去中心化（Polygon / pUSD）', ru: 'Децентрализованная (Polygon / pUSD)' } },
  { repo: 'Kalshi', name: 'Kalshi', domain: 'kalshi.com',
    strategies: ['cross-arb', 'resolution-sniper', 'orderbook-imbalance', 'market-making', 'directional-arb', 'spread-farming', 'sports'],
    type: { en: 'CFTC-regulated (US)', zh: '受 CFTC 监管（美国）', ru: 'Регулируется CFTC (США)' } },
  { repo: 'Limitless-Exchange', name: 'Limitless', domain: 'limitless.exchange',
    strategies: ['resolution-sniper', 'orderbook-imbalance', 'spread-farming'],
    type: { en: 'On-chain order book', zh: '链上订单簿', ru: 'Ончейн-стакан заявок' } },

  { repo: 'Robinhood-Predictions', name: 'Robinhood Predictions', domain: 'robinhood.com',
    strategies: ['directional-arb', 'sports'],
    type: { en: 'Brokerage-integrated', zh: '券商集成', ru: 'Брокерская интеграция' } },
  { repo: 'Crypto.com-Predictions', name: 'Crypto.com Predictions', domain: 'crypto.com',
    strategies: ['btc-arb', 'directional-arb'],
    type: { en: 'Crypto-integrated', zh: '加密集成', ru: 'Крипто-интеграция' } },
  { repo: 'OG.com', name: 'OG.com', domain: 'og.com',
    strategies: ['sports', 'orderbook-imbalance', 'market-making'],
    type: { en: 'Social / multi-outcome', zh: '社交 / 多结果', ru: 'Социальная / мультиисход' } },
  { repo: 'DraftKings-Predictions', name: 'DraftKings Predictions', domain: 'draftkings.com',
    strategies: ['sports'],
    type: { en: 'Sports', zh: '体育', ru: 'Спорт' } },
  { repo: 'FanDuel-Predicts', name: 'FanDuel Predicts', domain: 'fanduel.com',
    strategies: ['sports'],
    type: { en: 'Sports', zh: '体育', ru: 'Спорт' } },
  { repo: 'Fanatics-Markets', name: 'Fanatics Markets', domain: 'fanatics.com',
    strategies: ['sports'],
    type: { en: 'Sports / entertainment', zh: '体育 / 娱乐', ru: 'Спорт / развлечения' } },
  { repo: 'Interactive-Brokers-ForecastTrader', name: 'Interactive Brokers ForecastTrader', domain: 'interactivebrokers.com',
    strategies: ['resolution-sniper', 'spread-farming', 'market-making'],
    type: { en: 'Financial events', zh: '金融事件', ru: 'Финансовые события' } },
  { repo: 'PredictIt', name: 'PredictIt', domain: 'predictit.org',
    strategies: ['cross-arb', 'resolution-sniper'],
    type: { en: 'Academic / US politics', zh: '学术 / 美国政治', ru: 'Академическая / политика США' } },

  { repo: 'Drift-BET', name: 'Drift BET', domain: 'drift.trade',
    strategies: ['btc-arb', 'orderbook-imbalance', 'market-making', 'whale-signal'],
    type: { en: 'Solana', zh: 'Solana', ru: 'Solana' } },
  { repo: 'Azuro', name: 'Azuro', domain: 'azuro.org',
    strategies: ['sports', 'orderbook-imbalance'],
    type: { en: 'Decentralized protocol', zh: '去中心化协议', ru: 'Децентрализованный протокол' } },
  { repo: 'Hedgehog-Markets', name: 'Hedgehog Markets', domain: 'hedgehog.markets',
    strategies: ['copy-trading', 'directional-arb'],
    type: { en: 'Solana / social', zh: 'Solana / 社交', ru: 'Solana / социальная' } },
  { repo: 'Augur', name: 'Augur', domain: 'augur.net',
    strategies: ['resolution-sniper', 'orderbook-imbalance'],
    type: { en: 'Ethereum', zh: '以太坊', ru: 'Ethereum' } },
  { repo: 'Zeitgeist', name: 'Zeitgeist', domain: 'zeitgeist.pm',
    strategies: ['orderbook-imbalance', 'market-making'],
    type: { en: 'Polkadot', zh: 'Polkadot', ru: 'Polkadot' } },
  { repo: 'Myriad-Markets', name: 'Myriad Markets', domain: 'myriad.markets',
    strategies: ['orderbook-imbalance', 'directional-arb'],
    type: { en: 'Crypto', zh: '加密', ru: 'Крипто' } },
  { repo: 'Projection-Finance', name: 'Projection Finance', domain: 'projection.finance',
    strategies: ['directional-arb', 'spread-farming'],
    type: { en: 'Volatility / sims', zh: '波动率 / 模拟', ru: 'Волатильность / симуляции' } },
  { repo: 'Better-Fan', name: 'Better Fan', domain: 'better.fan',
    strategies: ['sports'],
    type: { en: 'Sports / esports', zh: '体育 / 电竞', ru: 'Спорт / киберспорт' } },
  { repo: 'Manifold-Markets', name: 'Manifold Markets', domain: 'manifold.markets',
    strategies: ['directional-arb'],
    type: { en: 'Play-money · consensus signal', zh: '虚拟币 · 共识信号', ru: 'Игровые деньги · сигнал консенсуса' } },
];

export interface AccentSet {
  ring: string;
  text: string;
  bg: string;
  glow: string;
  border: string;
}

export const accentClasses: Record<BotAccent, AccentSet> = {
  purple: {
    ring: 'ring-indigo-200',
    text: 'text-indigo-600',
    bg: 'bg-indigo-50',
    glow: 'shadow-indigo-100',
    border: 'border-indigo-200',
  },
  pink: {
    ring: 'ring-indigo-200',
    text: 'text-indigo-600',
    bg: 'bg-indigo-50',
    glow: 'shadow-indigo-100',
    border: 'border-indigo-200',
  },
  cyan: {
    ring: 'ring-cyan-200',
    text: 'text-cyan-700',
    bg: 'bg-cyan-50',
    glow: 'shadow-cyan-100',
    border: 'border-cyan-200',
  },
  amber: {
    ring: 'ring-amber-200',
    text: 'text-amber-700',
    bg: 'bg-amber-50',
    glow: 'shadow-amber-100',
    border: 'border-amber-200',
  },
  emerald: {
    ring: 'ring-indigo-200',
    text: 'text-indigo-600',
    bg: 'bg-indigo-50',
    glow: 'shadow-indigo-100',
    border: 'border-indigo-200',
  },
  rose: {
    ring: 'ring-rose-200',
    text: 'text-rose-600',
    bg: 'bg-rose-50',
    glow: 'shadow-rose-100',
    border: 'border-rose-200',
  },
  sky: {
    ring: 'ring-sky-200',
    text: 'text-sky-700',
    bg: 'bg-sky-50',
    glow: 'shadow-sky-100',
    border: 'border-sky-200',
  },
  indigo: {
    ring: 'ring-indigo-200',
    text: 'text-indigo-600',
    bg: 'bg-indigo-50',
    glow: 'shadow-indigo-100',
    border: 'border-indigo-200',
  },
  fuchsia: {
    ring: 'ring-indigo-200',
    text: 'text-indigo-600',
    bg: 'bg-indigo-50',
    glow: 'shadow-indigo-100',
    border: 'border-indigo-200',
  },
  orange: {
    ring: 'ring-orange-200',
    text: 'text-orange-600',
    bg: 'bg-orange-50',
    glow: 'shadow-orange-100',
    border: 'border-orange-200',
  },
};

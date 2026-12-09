// Escrow deployments. KEEP IN SYNC with supabase/functions/_shared/chains.ts.
// An empty escrow address means "not deployed yet": checkout is switched off.
import { polygon, polygonAmoy } from 'viem/chains';
import type { Address, Chain, EIP1193Provider } from 'viem';

export interface ChainConfig {
  chain: Chain;
  name: string;
  rpc: string;
  usdc: Address;
  escrow: Address | '';
  explorer: string;
  faucet?: string;
}

export const CHAINS: Record<number, ChainConfig> = {
  137: {
    chain: polygon,
    name: 'Polygon',
    rpc: 'https://polygon.drpc.org',
    usdc: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359',
    escrow: '0x4bFa3492AE703DC32B774cb4Aa89c9D1AA6682eB',
    explorer: 'https://polygonscan.com',
  },
  80002: {
    chain: polygonAmoy,
    name: 'Polygon Amoy (testnet)',
    rpc: 'https://polygon-amoy.drpc.org',
    usdc: '0x41E94Eb019C0762f9Bfcf9Fb1E58725BfB0e7582',
    escrow: '',
    explorer: 'https://amoy.polygonscan.com',
    faucet: 'https://faucet.circle.com',
  },
};

export const txUrl = (chainId: number, hash: string) => `${CHAINS[chainId]?.explorer ?? 'https://polygonscan.com'}/tx/${hash}`;
export const addrUrl = (chainId: number, a: string) => `${CHAINS[chainId]?.explorer ?? 'https://polygonscan.com'}/address/${a}`;
export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

// Light wallet helpers (no viem runtime), so pages load fast; the payment code
// in wallet.ts is loaded only when someone pays.
declare global {
  interface Window {
    ethereum?: EIP1193Provider;
  }
}

export const WALLET_KEY = 'pnl-wallet';
export const hasWallet = () => typeof window !== 'undefined' && !!window.ethereum;
export const wallet = () => import('./wallet');

export const fmtUsdc = (units: bigint) => (Number(units) / 1e6).toLocaleString('en-US', { maximumFractionDigits: 2 });

/** Short, human error text from wallet / viem errors. */
export function walletError(e: unknown): string {
  const err = e as { shortMessage?: string; message?: string; name?: string; code?: number };
  const m = err?.shortMessage || err?.message || String(e);
  if (err?.code === 4001 || /User (rejected|denied)|rejected the request/i.test(m)) return 'You cancelled the request in your wallet.';
  if (/DealExists/.test(m)) return 'This wallet already paid for this order. Reload the page.';
  if (/NotAllowed/.test(m)) return 'This wallet is not allowed to do that for this order.';
  if (/NotFunded/.test(m)) return 'This order is already settled on-chain. Reload the page.';
  if (/Paused/.test(m)) return 'Payments are paused for maintenance. Please try again later.';
  if (/insufficient funds/i.test(m)) return 'Not enough POL in this wallet to pay the network fee (a few cents).';
  return m.split('\n')[0];
}

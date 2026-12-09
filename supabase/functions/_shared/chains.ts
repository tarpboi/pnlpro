// Escrow deployments. KEEP IN SYNC with src/app/chains.ts in the website.
// An empty escrow address means "not deployed yet" and payments are switched off.
export interface ChainConfig {
  name: string;
  rpc: string;
  usdc: `0x${string}`;
  escrow: `0x${string}` | '';
}

export const CHAINS: Record<number, ChainConfig> = {
  137: {
    name: 'Polygon',
    rpc: Deno.env.get('POLYGON_RPC') ?? 'https://polygon.drpc.org',
    usdc: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359',
    escrow: '0x4bFa3492AE703DC32B774cb4Aa89c9D1AA6682eB',
  },
  80002: {
    name: 'Polygon Amoy (testnet)',
    rpc: Deno.env.get('AMOY_RPC') ?? 'https://polygon-amoy.drpc.org',
    usdc: '0x41E94Eb019C0762f9Bfcf9Fb1E58725BfB0e7582',
    escrow: '',
  },
};

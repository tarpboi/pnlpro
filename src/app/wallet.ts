// Browser-wallet payments to the PnlEscrow contract (USDC on Polygon).
// Uses whichever wallet the browser injects (MetaMask, Rabby, Coinbase Wallet,
// a wallet app's built-in browser). The site never sees a private key.
import {
  createPublicClient,
  createWalletClient,
  custom,
  http,
  parseAbi,
  type Address,
  type Hex,
} from 'viem';
import { CHAINS, WALLET_KEY, fmtUsdc } from './chains';

const ESCROW_ABI = parseAbi([
  'function pay(bytes32 orderId, address seller, uint256 amount)',
  'function release(address buyer, bytes32 orderId)',
  'function refund(address buyer, bytes32 orderId)',
  'function owner() view returns (address)',
  'function paused() view returns (bool)',
  'function treasury() view returns (address)',
  'function feeBps() view returns (uint16)',
  'function getDeal(address buyer, bytes32 orderId) view returns ((address seller, uint96 amount, uint16 feeBps, uint8 status))',
  'error Paused()',
  'error BadInput()',
  'error DealExists()',
  'error NotFunded()',
  'error NotAllowed()',
  'error FeeOnTransfer()',
]);
const ERC20_ABI = parseAbi([
  'function balanceOf(address) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
]);

export const orderKey = (uuid: string): Hex => `0x${uuid.replace(/-/g, '').padStart(64, '0')}`;

function cfg(chainId: number) {
  const c = CHAINS[chainId];
  if (!c || !c.escrow) throw new Error('Crypto payments are not switched on yet.');
  return c as typeof c & { escrow: Address };
}

export function reader(chainId: number) {
  return createPublicClient({ chain: CHAINS[chainId].chain, transport: http(CHAINS[chainId].rpc) });
}

/** Ask the wallet for an account and make sure it is on the right chain. */
export async function connect(chainId: number): Promise<{ account: Address; wallet: ReturnType<typeof createWalletClient> }> {
  if (!window.ethereum) throw new Error('No browser wallet found. Install MetaMask or Rabby, or open this page in your wallet app’s browser.');
  const c = CHAINS[chainId];
  const wallet = createWalletClient({ chain: c.chain, transport: custom(window.ethereum) });
  const [account] = await wallet.requestAddresses();
  if (!account) throw new Error('The wallet did not share an account.');
  if ((await wallet.getChainId()) !== chainId) {
    try {
      await wallet.switchChain({ id: chainId });
    } catch {
      await wallet.addChain({ chain: c.chain });
      await wallet.switchChain({ id: chainId });
    }
  }
  localStorage.setItem(WALLET_KEY, account);
  return { account, wallet };
}

export async function usdcBalance(chainId: number, who: Address): Promise<bigint> {
  return reader(chainId).readContract({ address: CHAINS[chainId].usdc, abi: ERC20_ABI, functionName: 'balanceOf', args: [who] });
}

export async function escrowInfo(chainId: number): Promise<{ owner: Address; paused: boolean }> {
  const c = cfg(chainId);
  const r = reader(chainId);
  const [owner, paused] = await Promise.all([
    r.readContract({ address: c.escrow, abi: ESCROW_ABI, functionName: 'owner' }),
    r.readContract({ address: c.escrow, abi: ESCROW_ABI, functionName: 'paused' }),
  ]);
  return { owner, paused };
}

/** Everything the admin dashboard shows about the contract, read straight from the chain. */
export async function escrowStatus(chainId: number): Promise<{
  owner: Address; treasury: Address; paused: boolean; feeBps: number; held: bigint; treasuryBalance: bigint;
}> {
  const c = cfg(chainId);
  const r = reader(chainId);
  const [owner, treasury, paused, feeBps, held] = await Promise.all([
    r.readContract({ address: c.escrow, abi: ESCROW_ABI, functionName: 'owner' }),
    r.readContract({ address: c.escrow, abi: ESCROW_ABI, functionName: 'treasury' }),
    r.readContract({ address: c.escrow, abi: ESCROW_ABI, functionName: 'paused' }),
    r.readContract({ address: c.escrow, abi: ESCROW_ABI, functionName: 'feeBps' }),
    usdcBalance(chainId, c.escrow),
  ]);
  return { owner, treasury, paused, feeBps: Number(feeBps), held, treasuryBalance: await usdcBalance(chainId, treasury) };
}

/** Approve (if needed) and pay the order into escrow. Returns the pay transaction hash. */
export async function payOrder(
  p: { chainId: number; orderId: string; seller: Address; amount: bigint },
  onStep: (s: string) => void,
): Promise<{ account: Address; tx: Hex }> {
  const c = cfg(p.chainId);
  const { account, wallet } = await connect(p.chainId);
  const r = reader(p.chainId);

  onStep('Checking your USDC balance…');
  const bal = await usdcBalance(p.chainId, account);
  if (bal < p.amount) throw new Error(`This wallet has ${fmtUsdc(bal)} USDC on ${c.name}; the order needs ${fmtUsdc(p.amount)}.`);

  const allowance = await r.readContract({ address: c.usdc, abi: ERC20_ABI, functionName: 'allowance', args: [account, c.escrow] });
  if (allowance < p.amount) {
    onStep('Step 1 of 2: approve exactly this amount of USDC in your wallet…');
    const { request } = await r.simulateContract({ account, address: c.usdc, abi: ERC20_ABI, functionName: 'approve', args: [c.escrow, p.amount] });
    const h = await wallet.writeContract({ ...request, account, chain: c.chain });
    onStep('Waiting for the approval to confirm…');
    await r.waitForTransactionReceipt({ hash: h });
  }

  onStep(allowance < p.amount ? 'Step 2 of 2: confirm the payment in your wallet…' : 'Confirm the payment in your wallet…');
  const { request } = await r.simulateContract({ account, address: c.escrow, abi: ESCROW_ABI, functionName: 'pay', args: [orderKey(p.orderId), p.seller, p.amount] });
  const tx = await wallet.writeContract({ ...request, account, chain: c.chain });
  onStep('Waiting for the payment to confirm…');
  const rc = await r.waitForTransactionReceipt({ hash: tx });
  if (rc.status !== 'success') throw new Error('The payment transaction failed.');
  return { account, tx };
}

/** release (buyer or owner) or refund (seller or owner). Returns the transaction hash. */
export async function settleOrder(
  p: { chainId: number; orderId: string; buyer: Address; action: 'release' | 'refund'; expect?: string[] },
  onStep: (s: string) => void,
): Promise<Hex> {
  const c = cfg(p.chainId);
  const { account, wallet } = await connect(p.chainId);
  if (p.expect && !p.expect.some((a) => a.toLowerCase() === account.toLowerCase())) {
    throw new Error(`Switch your wallet to ${p.expect.map((a) => a.slice(0, 6) + '…' + a.slice(-4)).join(' or ')}; the connected account ${account.slice(0, 6)}…${account.slice(-4)} cannot do this.`);
  }
  const r = reader(p.chainId);
  const { request } = await r.simulateContract({ account, address: c.escrow, abi: ESCROW_ABI, functionName: p.action, args: [p.buyer, orderKey(p.orderId)] });
  onStep('Confirm in your wallet…');
  const tx = await wallet.writeContract({ ...request, account, chain: c.chain });
  onStep('Waiting for confirmation…');
  const rc = await r.waitForTransactionReceipt({ hash: tx });
  if (rc.status !== 'success') throw new Error('The transaction failed.');
  return tx;
}

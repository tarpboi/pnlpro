// POST { order_id, wallet? } -> { status }
// Reads the order's deal from the PnlEscrow contract and brings the order's
// status in line with it: Funded -> paid, Released -> completed,
// Refunded -> refunded. `wallet` (the paying address) is only needed the
// first time, from the buyer; after that the stored buyer_wallet is used.
// Anyone in the order (buyer, expert, admin) may call it; it only reads the chain.
import { createPublicClient, http, isAddress, getAddress, type Hex } from 'npm:viem@2.21.55';
import { admin, caller, cors, isAdmin, json } from '../_shared/common.ts';
import { CHAINS } from '../_shared/chains.ts';

const ESCROW_ABI = [
  {
    type: 'function',
    name: 'getDeal',
    stateMutability: 'view',
    inputs: [{ name: 'buyer', type: 'address' }, { name: 'orderId', type: 'bytes32' }],
    outputs: [{
      type: 'tuple',
      components: [
        { name: 'seller', type: 'address' },
        { name: 'amount', type: 'uint96' },
        { name: 'feeBps', type: 'uint16' },
        { name: 'status', type: 'uint8' },
      ],
    }],
  },
] as const;

const orderKey = (uuid: string): Hex => `0x${uuid.replace(/-/g, '').padStart(64, '0')}`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors(req) });
  if (req.method !== 'POST') return json(req, { error: 'POST only' }, 405);
  try {
    const user = await caller(req);
    if (!user) return json(req, { error: 'Please sign in first.' }, 401);
    const { order_id, wallet, tx } = await req.json();
    if (typeof order_id !== 'string') return json(req, { error: 'order_id is required' }, 400);

    const { data: o } = await admin.from('orders').select('*').eq('id', order_id).single();
    if (!o) return json(req, { error: 'Order not found.' }, 404);
    const isBuyer = o.buyer_id === user.id;
    if (!isBuyer && o.expert_id !== user.id && !(await isAdmin(user.id))) return json(req, { error: 'Order not found.' }, 404);

    const chain = CHAINS[o.chain_id];
    if (!chain?.escrow) return json(req, { error: 'Crypto payments are not switched on yet.' }, 409);

    let buyer: string | null = o.buyer_wallet;
    if (!buyer) {
      if (!isBuyer || typeof wallet !== 'string' || !isAddress(wallet)) return json(req, { status: o.status });
      buyer = wallet;
    }

    const client = createPublicClient({ transport: http(chain.rpc) });
    const d = await client.readContract({
      address: chain.escrow,
      abi: ESCROW_ABI,
      functionName: 'getDeal',
      args: [getAddress(buyer), orderKey(o.id)],
    });
    const STATUS = ['none', 'funded', 'released', 'refunded'] as const;
    const onchain = STATUS[d.status] ?? 'none';
    if (onchain === 'none') return json(req, { status: o.status });

    // The deal must match what the buyer agreed to pay, to the expert's wallet.
    const matches =
      d.seller.toLowerCase() === String(o.seller_wallet).toLowerCase() &&
      BigInt(d.amount) === BigInt(o.amount_units) &&
      d.feeBps <= o.fee_bps;
    if (!matches) {
      console.warn('deal mismatch', o.id, d);
      return json(req, { error: 'The payment found on-chain does not match this order. Contact support; an admin can refund it.' }, 409);
    }

    const now = new Date().toISOString();
    const patch: Record<string, unknown> = {};
    if (!o.buyer_wallet) patch.buyer_wallet = buyer.toLowerCase();
    // Keep a transaction hash only if it really is a successful call to the escrow.
    let txHash: Hex | null = null;
    if (typeof tx === 'string' && /^0x[0-9a-fA-F]{64}$/.test(tx)) {
      const r = await client.getTransactionReceipt({ hash: tx as Hex }).catch(() => null);
      if (r?.status === 'success' && r.to?.toLowerCase() === chain.escrow.toLowerCase()) txHash = tx as Hex;
    }
    if (o.status === 'pending') {
      patch.status = 'paid';
      patch.paid_at = now;
      patch.fee_bps = d.feeBps;
      patch.fee_cents = Math.floor((o.amount_cents * d.feeBps) / 10000);
      if (txHash) patch.pay_tx = txHash;
    }
    if (onchain === 'released' && o.status !== 'completed') {
      patch.status = 'completed';
      patch.completed_at = now;
      if (txHash && o.status !== 'pending') patch.settle_tx = txHash;
    }
    if (onchain === 'refunded' && o.status !== 'refunded') {
      patch.status = 'refunded';
      if (txHash && o.status !== 'pending') patch.settle_tx = txHash;
    }
    if (Object.keys(patch).length) await admin.from('orders').update(patch).eq('id', o.id);
    return json(req, { status: (patch.status as string) ?? o.status });
  } catch (e) {
    console.error(e);
    return json(req, { error: 'Could not check the payment right now. Try again in a minute.' }, 500);
  }
});

# PnlEscrow — marketplace escrow (USDC on Polygon)

Holds a buyer's USDC for one marketplace order until the buyer accepts the delivery.

- **pay(orderId, seller, amount)** — the buyer pays from their own wallet (after `approve`).
- **release(buyer, orderId)** — the buyer (accepting delivery) or the owner (dispute) pays out:
  seller gets `amount − fee`, treasury gets the fee (fee fixed at payment time, capped at 30%).
- **refund(buyer, orderId)** — the seller (voluntarily) or the owner returns the full amount.
- Nobody, including the owner, can send escrowed funds anywhere else. `pause` only stops new payments.
- Deals are keyed by `keccak256(buyer, orderId)`, so nobody can block an order by front-running it.

The website reads deals through the `sync-order` Edge Function; it never holds a key.

## Test

```
npm install
npx hardhat test                       # 12 unit tests
FORK=1 npx hardhat test test/fork.polygon.test.js   # against real Polygon USDC on a local fork
```

## Deploy (on your own machine, with your own key)

1. Put `DEPLOYER_KEY=0x…` in `contracts/.env` (gitignored). Use a fresh wallet with a little POL; never share it.
2. Choose `OWNER` (resolves disputes; a hardware wallet or a Safe) and `TREASURY` (receives the fee).
3. Testnet first (free test USDC at faucet.circle.com, test POL at faucet.polygon.technology):
   `TREASURY=0x… OWNER=0x… npm run deploy:amoy`
4. Mainnet: `TREASURY=0x… OWNER=0x… npm run deploy:polygon`
5. Put the printed address in `src/app/chains.ts` and `supabase/functions/_shared/chains.ts`
   (field `escrow` for chain 80002 or 137), rebuild the site and redeploy `sync-order`.
6. Choose which chain new orders use (SQL Editor):
   `update public.platform_settings set chain_id = 80002 where id = 1;` (testnet) or `137` (Polygon).

Unaudited. Have it reviewed before holding meaningful amounts.

## Deployments

| Network | PnlEscrow | Token | Fee | Owner / treasury |
|---|---|---|---|---|
| Polygon (137) | [`0x4bFa3492AE703DC32B774cb4Aa89c9D1AA6682eB`](https://polygonscan.com/address/0x4bFa3492AE703DC32B774cb4Aa89c9D1AA6682eB) | native USDC `0x3c49…3359` | 15% | `0x8F9A3D81f12A8b3ECdacc795f70B67ce4057f6b5` (pilot wallet; move to a Safe/hardware wallet with `setTreasury` and `transferOwnership` + `acceptOwnership`) |

The address is also set in `src/app/chains.ts` and `supabase/functions/_shared/chains.ts`.

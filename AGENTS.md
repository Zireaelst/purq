# Purq: guide for coding agents

Purq gives an AI agent a purse instead of the treasury. An offline owner approves a schedule once, a vault keeps the money in
Blend and sends the agent its allowance, and the agent pays x402 APIs. Every signature that can move the money is ML-DSA-65.

Read [README.md](README.md) for the product and flowcharts, [docs/DECISIONS.md](docs/DECISIONS.md) for why it is built this way
and what is open, and [BRAND.md](BRAND.md) before touching the site's look or words.

State: working on Stellar **testnet only**, not audited. Live at https://purq.vercel.app.

## Commands

```sh
npm install
npm run dev                 # site on http://localhost:3000, no environment variables needed
npm run build               # production build, also run by CI
npm test                    # 20 contract tests (cargo test)
npm run build:contracts     # needs the wasm32v1-none Rust target; run before any script below
npm run demo:vault          # testnet: schedule, due payment, refusals
npm run demo:agent          # testnet: vault -> agent -> shop, local facilitator, test XLM
npm run demo:agent:public   # testnet: same purchase through x402.org with Circle test USDC
npm run measure:fee         # testnet: what a payment costs the fee sponsor
```

The demo scripts create throwaway accounts with friendbot, send real testnet transactions and overwrite `testnet-*.json`.

## Where things are

| Path | What |
|---|---|
| `contracts/vault` | schedules, Blend deposits and withdrawals, due payments; `calendar.rs` does the dates |
| `contracts/agent-wallet` | the purse: one transfer per signature, limit, paid-once check, stop |
| `contracts/offline-key` | account that accepts only ML-DSA-65, one or two keys; used for the owner and the shop |
| `src/agent.mjs` | x402 client side: `payer()`, `agentSigner()`, `purchaseId()` |
| `src/chain.mjs` | Stellar helpers shared by browser and scripts |
| `src/purse.mjs` | the browser demo's steps, without UI |
| `src/site.mjs` | testnet addresses, contract code hashes, price |
| `src/exit-check.mjs` | the paid answer, from live mainnet prices |
| `app/api/exit-check/route.js` | the live paid API; `src/shop.mjs` is the same shop for scripts |
| `app/`, `components/` | Next.js site; `components/purse-demo.jsx` is the demo UI |
| `scripts/` | testnet demos; `lib.mjs` adds deploying from the local build |

## Rules that must not break

1. **No classic key may move the money.** Vault, purse and shop accounts accept ML-DSA-65 only. Ed25519 is for paying fees.
2. **A payment is all or nothing.** Blend can return less than asked without failing, so measure what arrived by balance.
3. **A purchase name is paid once.** The signature covers the network payload plus the purchase id. Do not invent a new name on retry.
4. **The agent can only make one plain transfer** of the wallet's token per signature. Do not widen what `__check_auth` accepts.
5. **Official x402 packages stay unmodified.** Working with any x402 shop is the point.
6. **Permissionless only.** No feature may depend on a company approving us or the user.
7. **Keys are never printed, logged or saved.** They live in memory, in scripts and in the browser tab.
8. **Claims stay exact.** Every number must be reproducible from this repository. Say "every key that can move your money is
   post-quantum", never "fully quantum-safe" or "unhackable", and never claim to be the first.

## Things that cost time before

- **Simulate twice.** The first simulation skips `__check_auth`, so its resources are too low. Simulate the signed transaction
  again with `'enforce'`, as `sendAs` does.
- **First payment to a contract account** creates a balance entry, and that rent is above the facilitator's fee ceiling
  (50,000 stroops). Send a new shop the smallest amount once, as `agent-demo.mjs` does.
- **Changed a contract used by the site?** Its code hash changes. Run `npm run build:contracts`, then
  `npm run demo:agent:public`, which uploads the new code, and put the SHA-256 of each `.wasm` in `CODE` in `src/site.mjs`.
  Always build with the npm script: it pins `STELLAR_CLI_VERSION`.
- **Testnet was reset?** Stellar wipes testnet from time to time. Then the code, the shop and the README's transaction links are
  gone. Do the step above and set `SHOP` in `src/site.mjs` to the `sellerAccount` the script prints.
- **Two different test USDCs.** Blend's testnet pool does not use Circle's, so the USDC demo skips the vault.
- **`cargo test` rewrites `test_snapshots/`.** Commit those changes only when behaviour was meant to change.
- **x402 settles only after a successful answer,** so an API error must return 4xx or 5xx to stay free.
- A full Rust and Node build needs about 2 GB of disk.

## Shipping

Every push to `main` runs CI and deploys to production on Vercel. `.env.local` only holds a Vercel token and is not needed.
Before pushing, run `npm test` and `npm run build`. After a change to the payment path, also open `/demo` and do one purchase and
the three refusals.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

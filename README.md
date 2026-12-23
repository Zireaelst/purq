# Purq

**Payments for AI agents where every key that can move your money is post-quantum.**

*Purq* sounds like "perk": a **pur**se for your agent, safe against **q**uantum computers. You hand over a purse, not the treasury.

Built for Stellar Hacks: Full Orbit (December 2026). Testnet only, not audited.

**Try it in the browser: [purq.vercel.app](https://purq.vercel.app)**. You open a test purse, pay a paid API from it and then try to break it.

Stellar can check ML-DSA signatures (FIPS 204) in contracts since Protocol 30. Many agent wallets use that for the owner's
admin key and still give the agent, the key that pays all day, a classic Ed25519 key. Purq uses ML-DSA for both, and it
pays through **x402**, the open standard for paid APIs, so any x402 shop can be paid without changing anything.

[Kikko](https://github.com/FatihX1X/Kikko) also gives agents ML-DSA keys, inside its own wallet and relayer. Purq's focus is
different: standard x402 purchases, each paid once, from an allowance that a yield-earning vault refills.

| Key | What it can do | Signature |
|---|---|---|
| Owner, kept offline | schedule money, stop the agent, take money back | ML-DSA-65 |
| Agent, always online | one payment at a time, up to a limit, from its own wallet | ML-DSA-65 |
| Shop | receives into a contract account | ML-DSA-65 |
| Fee sponsor | pays the network fee, cannot touch the money | Ed25519 |

It works with the **unmodified official x402 packages**, and the **public x402.org facilitator** settled its payments on testnet.

## How it works

```
owner (offline) ──schedule once──▶ Vault ──daily allowance──▶ Agent wallet ──x402──▶ any paid API
                                    │  ▲
                                    ▼  │ earns while it waits
                                Blend pool
```

- **The budget is the balance.** The vault refills the agent on a schedule. A hijacked agent can lose what is in its wallet, not the treasury.
- **Named purchases.** Each signature names what it buys. Retrying the same purchase does not pay twice while the network remembers it (about a day).
- **No key online on payday.** Anyone can trigger a due payment. It can only go to the approved recipient, in full or not at all.
- **RWA exit check.** The demo shop sells one useful thing: what selling a tokenized treasury on Stellar would really bring at your size, from live mainnet prices.

```js
const pay = payer({ wallet, secretKey, network: 'stellar:testnet', rpcUrl })
const res = await pay('https://api.example/report', { purchase: 'order-42' })
```

## Run it

Needs Rust with the `wasm32v1-none` target and Node 22.

```sh
npm install
npm test
npm run dev                 # the website and live demo on localhost:3000

npm run build:contracts     # needed once before the scripts below
npm run demo:agent          # vault -> agent -> paid API, all on testnet
npm run demo:agent:public   # same purchase with Circle's test USDC through x402.org
npm run demo:vault
npm run measure:fee
```

The `testnet-*.json` files hold the contract IDs and transaction hashes of the last runs.

## What it costs

A post-quantum agent payment is about 3.9 KB. In our testnet runs its sponsor paid about 20,000 stroops (0.002 XLM), and
the simulated fee of about 26,000 fits the official facilitator's default ceiling of 50,000. We have not measured it on mainnet, where rent is higher.
The first time a shop's contract account receives a token, rent takes the fee over that ceiling, so the shop opens its balance once beforehand.

## What "post-quantum" covers here

Covered: every signature that authorizes moving money out of the vault, the agent wallet or the shop's account.

Not covered, because nobody can do it on Stellar yet or it is not ours: the fee sponsor's own account, the validators, the
token issuer's keys (an issuer that can freeze a token still can), Blend's administrators and the HTTPS connection.
Stellar plans post-quantum classic accounts for 2027.

## Real and simulated

- Real: testnet contracts, Blend's testnet pool, official x402 packages, x402.org's facilitator, mainnet prices in the exit check.
- The Blend demo uses test XLM. The USDC demo skips the vault, because Blend's testnet pool uses a different test USDC.
- Unit tests use `MockPool`, a small stand-in for Blend, to create a dry or frozen pool on demand.
- The website's demo runs real testnet transactions from your browser and skips the vault. Its keys live only in that tab, so a reload loses the purse. You play the agent.
- In the demos the "owner", "agent" and "shop" are throwaway keys in one script. There is no AI model in them.

## Limits

- Money in Blend can lose value and the pool can be short of cash. Returns are not guaranteed.
- An agent key can be stolen like any online key. The limit per payment and the allowance bound the loss.
- If both owner keys are lost, scheduled payments continue but nothing can be changed or withdrawn.

## Layout

- `contracts/vault`, `contracts/agent-wallet`, `contracts/offline-key`
- `src/agent.mjs`: the x402 client side. `src/shop.mjs`, `src/exit-check.mjs`: the demo shop
- `src/purse.mjs`, `src/chain.mjs`: the steps behind the browser demo
- `app/`, `components/`: the Next.js site. `app/api/exit-check`: the paid API. [BRAND.md](BRAND.md): name, mark, colours
- `scripts/`: testnet demos

MIT licensed.

<p><img src="public/brand/purq-mark.svg" width="88" alt="Purq mark: a dotted purse that is also a Q"></p>

# Purq

**Payments for AI agents where every key that can move your money is post-quantum.**

*Purq* sounds like "perk": a **pur**se for your agent, safe against **q**uantum computers. You hand over a purse, not the treasury.

Built for Stellar Hacks: Full Orbit (December 2026). Testnet only, not audited.

**Try it in the browser: [purq.vercel.app](https://purq.vercel.app)**. You open a test purse, pay a paid API from it and then try to break it.

[![Purq home page: Pocket money for your AI agent](docs/images/home.jpg)](https://purq.vercel.app)

## Who it is for

Developers and small teams whose agents pay for data, inference or other APIs, and who want to fund them without handing over
the main wallet. API sellers change nothing.

## What is different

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

## See it work

| The agent buys an answer for $0.01 | Then you try to break it |
|---|---|
| ![Demo after one purchase: $0.99 left and an answer](docs/images/demo-paid.jpg) | ![Demo log: repeated order, forged key and stopped agent are refused](docs/images/demo-refused.jpg) |

Both pictures are one real run on testnet from the live site.

<img src="docs/images/home-mobile.jpg" width="240" alt="Purq home page on a phone">

## How it works

![The four steps, the key table and what is not covered](docs/images/how.jpg)

```mermaid
flowchart TD
    owner["Owner<br>key kept offline<br>ML-DSA-65"]
    vault["Vault contract"]
    blend["Blend pool"]
    wallet["Agent wallet contract<br>the purse"]
    agent["AI agent<br>key always online<br>ML-DSA-65"]
    api["Any x402 API"]
    anyone["Anyone"]

    owner -->|"1. approves a schedule once"| vault
    vault <-->|"2. money earns while it waits"| blend
    anyone -.->|"triggers the due payment"| vault
    vault -->|"3. allowance on the due date"| wallet
    agent -->|"4. signs one purchase"| wallet
    wallet -->|"pays over x402"| api
    owner -.->|"can stop it or take money back"| wallet
```

- **The budget is the balance.** The vault refills the agent on a schedule. A hijacked agent can lose what is in its wallet, not the treasury.
- **Named purchases.** Each signature names what it buys. Retrying the same purchase does not pay twice while the network remembers it (about a day).
- **No key online on payday.** Anyone can trigger a due payment. It can only go to the approved recipient, in full or not at all.
- **RWA exit check.** The demo shop sells one useful thing: what selling a tokenized treasury on Stellar would really bring at your size, from live mainnet prices.

### One purchase, step by step

```mermaid
sequenceDiagram
    participant A as Agent
    participant S as Shop (x402 API)
    participant F as Facilitator (x402.org)
    participant W as Agent wallet on Stellar

    A->>S: GET /report
    S-->>A: 402 Payment Required, with price and address
    A->>A: Sign payment and purchase id with ML-DSA-65
    A->>S: Same request with the signed payment
    S->>F: Verify
    F-->>S: Valid
    S->>S: Prepare the answer
    S->>F: Settle
    F->>W: Submit the transfer and pay the network fee
    W->>W: Check the rules below
    W-->>F: Paid
    F-->>S: Transaction hash
    S-->>A: 200, the answer and the receipt
```

### What the agent wallet checks

```mermaid
%%{init: {"flowchart": {"rankSpacing": 28, "nodeSpacing": 30}}}%%
flowchart TD
    start(["Payment request"]) --> stopped["Did the owner stop the agent?"]
    stopped -->|yes| no["Refused, no money moves"]
    stopped -->|no| plain["Exactly one transfer of the wallet's token?"]
    plain -->|no| no
    plain -->|yes| limit["Within the limit per payment?"]
    limit -->|no| no
    limit -->|yes| sig["Valid ML-DSA-65 signature by this agent?"]
    sig -->|no| no
    sig -->|yes| seen["Purchase already paid?"]
    seen -->|yes| no
    seen -->|no| ok(["Paid, purchase id remembered"])
```

### How the vault pays on the due date

```mermaid
%%{init: {"flowchart": {"rankSpacing": 28, "nodeSpacing": 30}}}%%
flowchart TD
    call(["Anyone calls pay(plan, number)"]) --> num["Is this the plan's next payment?"]
    num -->|no| no["Refused, can be retried"]
    num -->|yes| due["Is it due?"]
    due -->|no| no
    due -->|yes| cash["Enough cash in the vault?"]
    cash -->|yes| pay(["Exact amount goes to the approved recipient"])
    cash -->|no| pull["Withdraw the rest from Blend"]
    pull --> got["Did enough arrive?"]
    got -->|yes| pay
    got -->|no| no
```

### Use it in code

```js
const pay = payer({ wallet, secretKey, network: 'stellar:testnet', rpcUrl })
const res = await pay('https://api.example/report', { purchase: 'order-42' })
```

### The contracts

| Contract | Owner only | Agent only | Anyone |
|---|---|---|---|
| [Vault](contracts/vault/src/lib.rs) | `schedule`, `cancel`, `withdraw`, `leave_pool`, `resume` | | `fund`, `pay` when due, `prepare`, `invest`, `status`, `due` |
| [Agent wallet](contracts/agent-wallet/src/lib.rs) | `set_agent`, `stop`, `take_back` | one payment per signature | `config`, `keep_alive` |
| [Offline key](contracts/offline-key/src/lib.rs) | `set_keys` | | `keys` |

The offline key is an account that accepts only ML-DSA-65 signatures. The owner and the shop each use one.

### What it is built with

Rust and the Soroban SDK 30, `@noble/post-quantum` for ML-DSA in JavaScript, the official x402 packages, Blend for yield, and
Next.js on Vercel. Exact versions are in [package.json](package.json) and [Cargo.toml](Cargo.toml).

## How to run

The website and live demo need only Node 22. There are no environment variables and no keys to set up.

```sh
git clone https://github.com/Zireaelst/purq && cd purq
npm install
npm run dev                 # open http://localhost:3000/demo
```

The contract tests and scripts also need Rust with the `wasm32v1-none` target
(`rustup target add wasm32v1-none`) and about 2 GB of free disk space.

```sh
npm test                    # 20 contract tests
npm run build:contracts     # needed once before the scripts below
npm run demo:agent          # vault -> agent -> paid API, all on testnet
npm run demo:agent:public   # same purchase with Circle's test USDC through x402.org
npm run demo:vault
npm run measure:fee
```

## On-chain proof

All on Stellar testnet.

| What happened | Transaction |
|---|---|
| Owner schedules payments with ML-DSA | [`eb94dc09…`](https://stellar.expert/explorer/testnet/tx/eb94dc094cce19794dda6166ad21553eaea1020c727fa1421f8e31e38745733f) |
| A stranger triggers the due payment, and it goes to the approved recipient | [`5f4fb5a4…`](https://stellar.expert/explorer/testnet/tx/5f4fb5a484b9b89a73422274694228f41a3b39ccce6650468608826598a7cd03) |
| Agent buys through the public x402.org facilitator | [`cd4073da…`](https://stellar.expert/explorer/testnet/tx/cd4073dad4969471430b81600c827d7bd1ca6cd511239436cdc20a969b2dc7b4) |
| Purchase made from the live website | [`3ca23b41…`](https://stellar.expert/explorer/testnet/tx/3ca23b413a5763f7dfbade98c6df1ff3e98da2b39b39fa8f8604153c3cc7d529) |
| Owner stops the agent from the live website | [`01ec1d95…`](https://stellar.expert/explorer/testnet/tx/01ec1d95f997fa8ec7052fb96b39f698e8111670014f0ad013a9063a59e40de8) |

Contracts: vault [`CA3P2O…6JZ5`](https://stellar.expert/explorer/testnet/contract/CA3P2O2CNOWQRAVSYO6T77FIUQUYNBZWHQMSCGTNA34MPTDGMI6O6JZ5), agent wallet [`CCPBJX…EVLG`](https://stellar.expert/explorer/testnet/contract/CCPBJXU57K7WWQCJAP7T6KT7BK7ORB7REHRUMF5WLVPUNLXVJAPNEVLG), owner account [`CBQZIE…RZSQ`](https://stellar.expert/explorer/testnet/contract/CBQZIEWAYMV3MM6SV2FV46H3NPCWQIAMGAKP7K5JKAVDG6EDCFQERZSQ), shop account [`CD2TAO…7F7W`](https://stellar.expert/explorer/testnet/contract/CD2TAOU5MSN4BN3VLBJBBFG5MLXLQKQRKSTLULDARAZE3JWKQ67X7F7W).

Refused payments fail in simulation and never reach the chain, so they have no transaction.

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
- [AGENTS.md](AGENTS.md): commands, rules and known traps for coding agents and new contributors
- `docs/`: [decisions and open questions](docs/DECISIONS.md), [submission text](docs/SUBMISSION.md), [video script](docs/VIDEO.md) and screenshots

MIT licensed.

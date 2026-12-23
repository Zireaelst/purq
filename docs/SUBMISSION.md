# Hackathon submission

Text for the DoraHacks form of [Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail).

| Field | Value |
|---|---|
| Name | Purq |
| Tagline | Pocket money for your AI agent. Every key that can spend it is post-quantum. |
| Repository | https://github.com/Zireaelst/purq |
| Live demo | https://purq.vercel.app/demo |
| Logo | [`public/brand/purq-mark.svg`](../public/brand/purq-mark.svg) |
| Tags | Soroban, Rust, Payments, Stablecoins, AI Agents |

## Description

**The problem.** An agent that buys things needs a key that is online all day. If that key opens the whole treasury, one bad prompt or one leaked server empties it. And most agent keys are Ed25519, which a large enough quantum computer could forge.

**What Purq does.** Purq gives the agent a purse instead of the treasury. An offline owner approves a schedule once. A vault keeps the treasury earning in Blend and sends the agent its allowance on the due date. The agent then pays any x402 API from its own wallet: one order at a time, up to a limit, never the same order twice while the network remembers it (about a day). The owner can stop it with one signature.

Every signature that can move the money is ML-DSA-65, the post-quantum standard that Stellar contracts can verify since Protocol 30.

**Who it is for.** Developers and small teams whose agents pay for data, inference or other APIs, and who want to fund them without handing over the main wallet. API sellers change nothing: Purq pays through the unmodified official x402 packages.

**What is new.** Post-quantum keys on both sides of the budget, the owner's and the agent's, used for standard x402 purchases that the public x402.org facilitator settles. The vault refills the purse without a signing key being online on payday.

**Try it in a minute.** Open https://purq.vercel.app/demo, open a test purse and buy an answer for $0.01 of test USDC. Then try to pay the same order again, sign with a forged key, and stop the agent. The contract refuses each attack.

**What it uses from 2026.** Post-quantum signature verification, x402 payments, Blend, and tokenized treasuries. The API in the demo sells one useful answer: how much you would really get for a tokenized treasury on Stellar's built-in exchange right now.

**What is not done.** Testnet only and not audited. The browser demo skips the vault, which runs in `npm run demo:vault` with test XLM. No AI model is connected: you, or a script, play the agent. The fee sponsor, validators, token issuers and HTTPS still use today's cryptography.

## Proof on testnet

See [On-chain proof](../README.md#on-chain-proof) in the README.

## Before you submit

- [ ] Register on the hackathon page and accept its rules
- [ ] Record the optional video with [VIDEO.md](VIDEO.md) and add its link
- [ ] Open the live demo once and check that it still pays
- [ ] Submit before 29 December 2026, 23:00 (UTC+3)

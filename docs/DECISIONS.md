# Decisions and open questions

Why Purq looks the way it does. Written from the project's working notes of 22 and 23 December 2026; facts about other
projects are from those days and may have changed.

## How the idea got here

| Idea | Why it was dropped or changed |
|---|---|
| Routing payouts to bank accounts | Works technically, but every licensed provider must approve us or the user. Research and prototype are in [Codex-Claude-Research](https://github.com/Zireaelst/Codex-Claude-Research/tree/research/stellar-payout-routing) |
| Group gold gifts by link | Too consumer-focused for what we wanted |
| Wallet that never pays twice | Works, but about 40 of 194 hackathon repositories were agent limits or guards. Kept as a feature |
| Emergency exit from DeFi | Rarely needed, and close rivals exist |
| Paying from tokenized treasuries | Holder restrictions and KYC on the token. Kept only as the exit check |
| Vault for scheduled payments | Worked on testnet. Became the part that refills the agent |
| **Purq** | The vault plus an agent wallet, with post-quantum keys on both sides, paying over x402 |

The hard filter throughout: it must work as open source without waiting for anyone's approval.

## Design choices

- **The budget is the balance.** Instead of complex spending rules, the agent can lose only what is in its wallet.
- **Paid once is enforced in the wallet.** The shop changes nothing. In an early test with a normal wallet, a retry paid the
  shop twice; with this wallet it paid once, also when two payments ran at the same time.
- **The memory of a purchase is temporary storage.** It keeps payments cheap for the sponsor, and lasts about a day.
- **Anyone can trigger a due payment.** So no key is online on payday. The recipient and amount are fixed by the owner.
- **Payments move in full or not at all.** An early prototype could mark a payment as made when Blend returned too little.
- **`prepare` and the window** pull money out of the pool before the due date, because a lending pool can be short of cash.
  This is covered by unit tests, not yet tried against a real dry pool.
- **The owner account holds up to two keys** so that one can be a backup kept elsewhere.
- **The demo shop sells an exit check** because it is a real, useful answer about tokenized assets that needs no partner.

## Closest projects

[Kikko](https://github.com/FatihX1X/Kikko) also gives agents ML-DSA keys, so Purq is not the first. Purq's difference is the
combination: open x402 with unmodified packages, each purchase paid once, and an allowance from a vault that earns.

## Known weak points

- **Demand is unproven.** No user has been interviewed. In one sample, 356 x402 payments on Stellar added up to $3.67.
- **The agent in the demos is a script or the visitor.** No AI model is connected.
- **The full path with USDC has not run.** The vault ran with test XLM, the USDC purchase without the vault.
- **Mainnet cost is not measured,** and the contracts are not audited.

## Open questions and next steps

1. Connect a real AI model as the agent, for example through a small MCP server around `payer()`.
2. Publish `src/agent.mjs` as an npm package.
3. Add the vault to the browser demo.
4. Run a keeper that calls `prepare` and `pay`, and `keep_alive` on agent wallets every few months.
5. Measure fees on mainnet and get an audit before any real money.
6. Talk to developers whose agents already pay for APIs.
7. Check the domain name and trademark for "Purq". Only token lists, npm, GitHub and the hackathon and SCF lists were checked.
8. The background video loads from an external CDN and its licence was not confirmed. Replace it or confirm it before a launch.
   Without it the site falls back to a gradient.

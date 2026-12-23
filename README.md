# Purq

**Payments for AI agents where every key that can move your money is post-quantum.**

*Purq* sounds like "perk": a **pur**se for your agent, safe against **q**uantum computers. You hand over a purse, not the treasury.

Built for Stellar Hacks: Full Orbit (December 2026). Testnet only, not audited.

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


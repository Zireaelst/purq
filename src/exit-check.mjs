// The paid product in the demo: what selling a tokenized asset on Stellar would really bring, at your size, right now.
// Reads live MAINNET prices from Horizon's path finder. Covers Stellar's built-in exchange and its pools only:
// not Soroban AMMs such as Aquarius, and not redemption with the issuer.
const USDC = 'GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN'
const ISSUER_DOMAINS = { USTRY: 'etherfuse.com', CETES: 'etherfuse.com', TESOURO: 'etherfuse.com', USDY: 'ondo.finance' }

async function horizon(path, query) {
  const r = await fetch(`https://horizon.stellar.org${path}?${new URLSearchParams(query)}`, { signal: AbortSignal.timeout(15_000) })
  if (!r.ok) throw Error(`Horizon ${r.status}`)
  return r.json()
}

const issuers = new Map()
/** Token codes are not unique, so the issuer must also claim the right home domain. */
async function issuerOf(code) {
  if (issuers.has(code)) return issuers.get(code)
  const { _embedded: { records } } = await horizon('/assets', { asset_code: code, limit: '50' })
  for (const r of records.sort((a, b) => b.accounts.authorized - a.accounts.authorized).slice(0, 3)) {
    if ((await horizon(`/accounts/${r.asset_issuer}`, {})).home_domain === ISSUER_DOMAINS[code]) {
      issuers.set(code, r)
      return r
    }
  }
  throw Error(`no verified issuer for ${code}`)
}

export async function exitCheck(code, amount) {
  if (!Object.hasOwn(ISSUER_DOMAINS, code)) throw Error(`unknown asset, use one of ${Object.keys(ISSUER_DOMAINS).join(', ')}`)
  if (!(amount >= 1 && amount <= 1e9)) throw Error('amount must be between 1 and 1000000000')
  const asset = await issuerOf(code)
  const receive = async n => {
    const { _embedded: { records } } = await horizon('/paths/strict-send', {
      source_asset_type: code.length > 4 ? 'credit_alphanum12' : 'credit_alphanum4', source_asset_code: code, source_asset_issuer: asset.asset_issuer,
      source_amount: n.toFixed(7), destination_assets: `USDC:${USDC}`,
    })
    return Math.max(0, ...records.map(r => Number(r.destination_amount)))
  }
  const [small, full] = await Promise.all([receive(1), receive(amount)])
  return {
    asset: code, issuer: asset.asset_issuer, amount, usdc_received: full,
    lost_to_thin_market_percent: small ? Math.round((1 - full / amount / small) * 10_000) / 100 : null,
    issuer_can_freeze: asset.flags.auth_revocable, issuer_can_claw_back: asset.flags.auth_clawback_enabled,
    source: 'Stellar mainnet order books and classic pools', at: new Date().toISOString(),
  }
}

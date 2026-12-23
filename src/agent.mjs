// Pay x402 APIs from a Purq agent wallet. Works with the unmodified official x402 packages.
import { authorizeEntry, xdr } from '@stellar/stellar-sdk'
import { sha256 } from '@noble/hashes/sha2.js'
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js'
import { x402Client } from '@x402/core/client'
import { wrapFetchWithPayment } from '@x402/fetch'
import { ExactStellarScheme } from '@x402/stellar/exact/client'

/** The same method, URL and purchase name always give the same id, so a retry is recognised even after a crash. */
export const purchaseId = (method, url, name) => sha256(new TextEncoder().encode(JSON.stringify(['purq-purchase-v1', method.toUpperCase(), url, name])))

/** Signer for the official x402 Stellar client: every payment is signed with ML-DSA-65 and tied to one purchase. */
export function agentSigner({ wallet, secretKey, purchase }) {
  return {
    address: wallet,
    signAuthEntry: async () => { throw Error('agent wallets sign through authorizeEntry') },
    authorizeEntry: (entry, _signer, validUntil, passphrase) => authorizeEntry(entry, async (_, payload) => {
      const sig = ml_dsa65.sign(Uint8Array.from([...payload, ...purchase]), secretKey)
      const field = (name, value) => new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(name), val: xdr.ScVal.scvBytes(value) })
      return { signatureScVal: xdr.ScVal.scvMap([field('purchase', purchase), field('sig', sig)]), address: wallet }
    }, validUntil, passphrase, wallet),
  }
}

/**
 * `spendControls` is passed to the official client. By default it allows known stablecoins up to $1 a payment.
 * `const pay = payer({ wallet, secretKey, network, rpcUrl }); await pay(url, { purchase: 'report-42' })`
 */
export function payer({ wallet, secretKey, network, rpcUrl, spendControls, fetch: baseFetch = fetch }) {
  return (url, { purchase, ...init } = {}) => {
    if (!purchase) throw Error('name the purchase, for example an order number: retries with the same name pay once')
    const signer = agentSigner({ wallet, secretKey, purchase: purchaseId(init.method ?? 'GET', String(url), purchase) })
    const client = new x402Client().register(network, new ExactStellarScheme(signer, { url: rpcUrl }))
    if (spendControls) client.setSpendControls(spendControls)
    return wrapFetchWithPayment(baseFetch, client)(url, init)
  }
}

// TESTNET ONLY. What one post-quantum agent payment costs its fee sponsor, by case. Nothing is submitted except setup.
import { randomBytes } from 'node:crypto'
import { authorizeEntry, inspectAuthEntry, xdr } from '@stellar/stellar-sdk'
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js'
import { agentSigner } from '../src/agent.mjs'
import { XLM, addr, build, bytes, deploy, i128, invoke, net, newAccount, send, server } from './lib.mjs'

const key = ml_dsa65.keygen(randomBytes(32))
const [me, shop] = await Promise.all([newAccount(), newAccount()])
const wallet = await deploy(me, 'purq_agent_wallet', [addr(me.publicKey()), addr(XLM), i128(1), bytes(key.publicKey)])
const fresh = await deploy(me, 'purq_offline_key', [xdr.ScVal.scvVec([bytes(key.publicKey)])])
await send(me, invoke(XLM, 'transfer', [addr(me.publicKey()), addr(wallet), i128(5)]))
export async function cost(to) {
  const args = [addr(wallet), addr(to), i128(0.01)]
  const first = await server.simulateTransaction(await build(me, invoke(XLM, 'transfer', args)))
  const until = (await server.getLatestLedger()).sequence + 60
  const signer = agentSigner({ wallet, secretKey: key.secretKey, purchase: randomBytes(32) })
  const auth = await Promise.all(first.result.auth.map(e => inspectAuthEntry(e).address === wallet ? signer.authorizeEntry(e, null, until, net) : e))
  const tx = await build(me, invoke(XLM, 'transfer', args, auth))
  const sim = await server.simulateTransaction(tx, undefined, 'enforce')
  if (sim.error) throw Error(sim.error.slice(0, 300))
  const r = sim.transactionData.build().resources
  return { fee: Number(sim.minResourceFee), instructions: r.instructions, read: r.diskReadBytes, write: r.writeBytes, txBytes: tx.toEnvelope().toXdr().length }
}
console.log('existing G shop ', await cost(shop.publicKey()))
console.log('first time C shop', await cost(fresh))
await send(me, invoke(XLM, 'transfer', [addr(me.publicKey()), addr(fresh), i128(1)]))
console.log('existing C shop ', await cost(fresh))

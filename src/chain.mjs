// TESTNET ONLY. Small Stellar helpers shared by the scripts and the browser demo. Keys stay in memory.
import { Address, Keypair, Networks, Operation, TransactionBuilder, authorizeEntry, inspectAuthEntry, nativeToScVal, rpc, scValToNative, xdr } from '@stellar/stellar-sdk'
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js'

export const net = Networks.TESTNET
export const server = new rpc.Server('https://soroban-testnet.stellar.org')
export const XLM = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC' // test XLM
export const POOL = 'CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF' // Blend TestnetV2

export const addr = a => Address.fromString(a).toScVal()
export const i128 = n => nativeToScVal(BigInt(Math.round(n * 1e7)), { type: 'i128' })
export const u64 = n => nativeToScVal(BigInt(n), { type: 'u64' })
export const u32 = n => xdr.ScVal.scvU32(n)
export const repeat = (name, ...rest) => xdr.ScVal.scvVec([xdr.ScVal.scvSymbol(name), ...rest])
export const bytes = b => xdr.ScVal.scvBytes(b)
export const sleep = ms => new Promise(r => setTimeout(r, ms))
export const invoke = (contract, fn, args, auth) => Operation.invokeContractFunction({ contract, function: fn, args, ...(auth && { auth }) })
export const build = async (payer, op) => new TransactionBuilder(await server.getAccount(payer.publicKey()), { fee: '1000000', networkPassphrase: net }).addOperation(op).setTimeout(60).build()

export async function newAccount() {
  const k = Keypair.random()
  const r = await fetch(`https://friendbot.stellar.org?addr=${k.publicKey()}`)
  if (!r.ok) throw Error(`friendbot ${r.status}`)
  for (let i = 0; i < 20; i++) { try { await server.getAccount(k.publicKey()); return k } catch { await sleep(500) } }
  throw Error('account not visible')
}
export async function submit(payer, tx, sim) {
  const ready = rpc.assembleTransaction(tx, sim).build()
  ready.sign(payer)
  return confirm(await server.sendTransaction(ready))
}
async function confirm(sent) {
  if (sent.status !== 'PENDING') throw Error(`send ${sent.status}`)
  for (let i = 0; i < 60; i++) {
    const got = await server.getTransaction(sent.hash)
    if (got.status === 'SUCCESS') return { hash: sent.hash, value: got.returnValue }
    if (got.status === 'FAILED') throw Error(`failed on chain ${sent.hash}`)
    await sleep(500)
  }
  throw Error(`timeout ${sent.hash}`)
}
export async function send(payer, op) {
  const tx = await build(payer, op)
  const sim = await server.simulateTransaction(tx)
  if (sim.error) throw Error(sim.error.split('\n')[0])
  return submit(payer, tx, sim)
}
/** Same, for calls that `account` (an offline-key contract) must approve with ML-DSA. */
export async function sendAs(payer, account, secretKey, contract, fn, args) {
  const first = await server.simulateTransaction(await build(payer, invoke(contract, fn, args)))
  if (first.error) throw Error(first.error.split('\n')[0])
  const until = (await server.getLatestLedger()).sequence + 60
  const auth = await Promise.all(first.result.auth.map(entry => inspectAuthEntry(entry).address !== account ? entry
    : authorizeEntry(entry, async (_, payload) => ({ signatureScVal: xdr.ScVal.scvMap([
        new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol('key'), val: u32(0) }),
        new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol('sig'), val: bytes(ml_dsa65.sign(payload, secretKey)) }),
      ]) }), until, net)))
  const tx = await build(payer, invoke(contract, fn, args, auth))
  // The first simulation does not run the signature check, so resources must come from this one.
  const sim = await server.simulateTransaction(tx, undefined, 'enforce')
  if (sim.error) throw Error(sim.error.split('\n')[0])
  return submit(payer, tx, sim)
}
export const refusal = async p => { try { await p } catch (e) { return [...new Set(e.message.match(/Error\(\w+, #?\w+\)/g))].join(' ') || e.message.slice(0, 200) } throw Error('expected a refusal but it worked') }
export const read = async (payer, contract, fn, ...args) => {
  const sim = await server.simulateTransaction(await build(payer, invoke(contract, fn, args)))
  if (sim.error) throw Error(sim.error.split('\n')[0])
  return scValToNative(sim.result.retval)
}
/** New contract from code that is already on the network. */
export async function instantiate(payer, wasmHash, constructorArgs) {
  const salt = crypto.getRandomValues(new Uint8Array(32))
  const { value } = await send(payer, Operation.createCustomContract({ address: Address.fromString(payer.publicKey()), wasmHash, salt, constructorArgs }))
  return Address.fromScVal(value).toString()
}
/** For classic operations, which need no simulation. */
export async function sendClassic(payer, ...ops) {
  const builder = new TransactionBuilder(await server.getAccount(payer.publicKey()), { fee: '10000', networkPassphrase: net })
  const tx = ops.reduce((b, op) => b.addOperation(op), builder).setTimeout(60).build()
  tx.sign(payer)
  return confirm(await server.sendTransaction(tx))
}
/** A shop's or agent's ML-DSA-65 key as the constructor of an offline-key account. */
export const keyList = key => [xdr.ScVal.scvVec([bytes(key.publicKey)])]

// TESTNET ONLY. Throwaway keys live in memory and are never printed or saved.
// Treasury -> agent -> API, where every key that can move this money is ML-DSA-65:
// a Purq vault pays the agent's allowance, the agent buys RWA data over x402, and the shop is paid into a post-quantum account.
// `--public` also pays through the public x402.org facilitator with Circle's test USDC.
import { writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { Asset, Networks, Operation, scValToNative } from '@stellar/stellar-sdk'
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js'
import { x402Facilitator } from '@x402/core/facilitator'
import { HTTPFacilitatorClient } from '@x402/core/server'
import { decodePaymentResponseHeader } from '@x402/fetch'
import { createEd25519Signer } from '@x402/stellar'
import { ExactStellarScheme as Facilitator } from '@x402/stellar/exact/facilitator'
import { payer } from '../src/agent.mjs'
import { shop } from '../src/shop.mjs'
import { POOL, XLM, addr, bytes, deploy, i128, invoke, keyList, newAccount, read, refusal, repeat, send, sendAs, sendClassic, server, sleep, u32, u64 } from './lib.mjs'

const network = 'stellar:testnet'
const rpcUrl = 'https://soroban-testnet.stellar.org'
const usePublic = process.argv.includes('--public')
const out = { network: 'testnet', facilitator: usePublic ? 'https://x402.org/facilitator' : 'local, official @x402/stellar 2.35.0, default settings', steps: {} }
const step = (name, v) => { out.steps[name] = v; console.log(`${name}: ${typeof v === 'string' ? v : JSON.stringify(v)}`) }
const pqKey = () => ml_dsa65.keygen(randomBytes(32))
const [owner, agent, seller, thief] = [pqKey(), pqKey(), pqKey(), pqKey()]

const [helper, sponsor, stranger] = await Promise.all([newAccount(), newAccount(), newAccount()])
const usdc = new Asset('USDC', 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5') // Circle, testnet
const token = usePublic ? usdc.contractId(Networks.TESTNET) : XLM
out.token = usePublic ? 'Circle test USDC' : 'test XLM'

const ownerAccount = await deploy(helper, 'purq_offline_key', keyList(owner))
const sellerAccount = await deploy(helper, 'purq_offline_key', keyList(seller))
const wallet = await deploy(helper, 'purq_agent_wallet', [addr(ownerAccount), addr(token), i128(1), bytes(agent.publicKey)])
Object.assign(out, { owner: ownerAccount, agent_wallet: wallet, seller: sellerAccount })
console.log({ ownerAccount, wallet, sellerAccount })

if (usePublic) {
  await sendClassic(helper, Operation.changeTrust({ asset: usdc }), Operation.pathPaymentStrictSend({ sendAsset: Asset.native(), sendAmount: '10', destination: helper.publicKey(), destAsset: usdc, destMin: '5' }))
  step('allowance', (await send(helper, invoke(token, 'transfer', [addr(helper.publicKey()), addr(wallet), i128(2)]))).hash)
} else {
  const vault = out.vault = await deploy(helper, 'purq_vault', [addr(ownerAccount), addr(token), addr(POOL), u64(5)])
  await send(helper, invoke(vault, 'fund', [addr(helper.publicKey()), i128(100)]))
  const due = Math.floor(Date.now() / 1000) + 20
  const plan = await sendAs(helper, ownerAccount, owner.secretKey, vault, 'schedule', [addr(wallet), i128(2), u64(due), repeat('Days', u32(1)), u32(30)])
  step('owner_schedules_daily_allowance', plan.hash)
  let paid
  for (let i = 0; i < 40 && !paid; i++) { try { paid = await send(stranger, invoke(vault, 'pay', [u32(scValToNative(plan.value)), u32(0)])) } catch (e) { if (!e.message.includes('Contract, #5')) throw e; await sleep(1500) } }
  step('allowance_arrives', paid.hash)
}

// A contract account's first receipt of a token creates a balance entry, and that one-off rent is above what facilitators sponsor.
// So the shop opens its balance once, with the smallest possible amount.
await send(helper, invoke(token, 'transfer', [addr(helper.publicKey()), addr(sellerAccount), i128(0.0000001)]))
const local = new x402Facilitator().register(network, new Facilitator([createEd25519Signer(sponsor.secret(), network)], { rpcConfig: { url: rpcUrl } }))
const facilitator = usePublic ? new HTTPFacilitatorClient({ url: 'https://x402.org/facilitator' }) : { verify: (...a) => local.verify(...a), settle: (...a) => local.settle(...a), getSupported: async () => local.getSupported() }
const http = shop({ facilitator, payTo: sellerAccount, asset: token, amount: '100000', network }).listen(0, '127.0.0.1')
await new Promise(r => http.once('listening', r))
const url = `http://127.0.0.1:${http.address().port}/exit-check?asset=USDY&amount=10000`
const balance = async who => Number(BigInt(await read(helper, token, 'balance', addr(who)))) / 1e7
try {
  step('without_payment', (await fetch(url)).status)
  const spendControls = { allowedAssets: [{ network, asset: token, maxAmountPerPayment: '1000000' }] }
  const before = await balance(sellerAccount)
  const pay = payer({ wallet, secretKey: agent.secretKey, network, rpcUrl, spendControls })
  const t0 = Date.now()
  const answer = await pay(url, { purchase: 'order-1' })
  if (!answer.ok) throw Error(`purchase failed ${answer.status} ${answer.headers.get('payment-required') && Buffer.from(answer.headers.get('payment-required'), 'base64')}`)
  const receipt = decodePaymentResponseHeader(answer.headers.get('payment-response'))
  step('bought', { tx: receipt.transaction, seconds: (Date.now() - t0) / 1000, data: await answer.json() })
  const got = await server.getTransaction(receipt.transaction)
  const fee = got.resultXdr?.feeCharged ?? got.resultXdr?.feeCharged?.()
  step('network_fee_paid_by_sponsor_stroops', String(fee))
  step('same_purchase_again', await refusal(pay(url, { purchase: 'order-1' }).then(r => { if (!r.ok) throw Error(`HTTP ${r.status}`) })))
  const forged = payer({ wallet, secretKey: thief.secretKey, network, rpcUrl, spendControls })
  step('forged_agent', await refusal(forged(url, { purchase: 'order-2' }).then(r => { if (!r.ok) throw Error(`HTTP ${r.status}`) })))
  step('second_purchase', decodePaymentResponseHeader((await pay(url, { purchase: 'order-2' })).headers.get('payment-response')).transaction)
  step('seller_received', Math.round((await balance(sellerAccount) - before) * 1e7) / 1e7)
  await sendAs(helper, ownerAccount, owner.secretKey, wallet, 'stop', [])
  step('after_owner_stops_agent', await refusal(pay(url, { purchase: 'order-3' }).then(r => { if (!r.ok) throw Error(`HTTP ${r.status}`) })))
  if (out.steps.seller_received !== 0.02) throw Error('the seller should have exactly two payments')
} finally { http.close(); http.closeAllConnections() }
writeFileSync(new URL(`../testnet-agent-${usePublic ? 'public' : 'local'}.json`, import.meta.url), JSON.stringify(out, null, 2) + '\n')

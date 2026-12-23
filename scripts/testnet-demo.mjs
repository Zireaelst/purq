// TESTNET ONLY. Throwaway keys live in memory and are never printed or saved.
// An ML-DSA-65 key schedules a payment and is then deleted; a stranger triggers it on its due date;
// a retry and a forged owner are refused. Uses the real Blend testnet pool.
import { writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { scValToNative, xdr } from '@stellar/stellar-sdk'
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js'
import { POOL, XLM, addr, bytes, deploy, i128, invoke, newAccount, read, refusal, repeat, send, sendAs, sleep, u32, u64 } from './lib.mjs'

const WINDOW = 5n
const out = { network: 'testnet', token: 'test XLM', pool: POOL, steps: {} }
const step = (name, v) => { out.steps[name] = v; console.log(`${name}: ${v}`) }

const [alice, bob, stranger, payee] = await Promise.all([newAccount(), newAccount(), newAccount(), newAccount()])
let offline = ml_dsa65.keygen(randomBytes(32))
out.owner = await deploy(alice, 'purq_offline_key', [xdr.ScVal.scvVec([bytes(offline.publicKey)])])
out.vault = await deploy(alice, 'purq_vault', [addr(out.owner), addr(XLM), addr(POOL), u64(WINDOW)])
console.log('owner', out.owner, '\nvault', out.vault)

step('funded_100', (await send(alice, invoke(out.vault, 'fund', [addr(alice.publicKey()), i128(100)]))).hash)
step('cash_left_idle', Number((await read(alice, out.vault, 'status')).cash) / 1e7)
const plan = due => [addr(payee.publicKey()), i128(25), u64(due), repeat('Monthly'), u32(12)]
const due = Math.floor(Date.now() / 1000) + 30
const forged = ml_dsa65.keygen(randomBytes(32))
step('forged_owner_refused', await refusal(sendAs(bob, out.owner, forged.secretKey, out.vault, 'schedule', plan(due))))
const scheduled = await sendAs(alice, out.owner, offline.secretKey, out.vault, 'schedule', plan(due))
step('scheduled_with_ml_dsa', scheduled.hash)
const id = u32(scValToNative(scheduled.value))
offline.secretKey.fill(0); offline = null // the owner key is gone; payday still happens

const before = BigInt(await read(bob, XLM, 'balance', addr(payee.publicKey())))
step('early_payment_refused', await refusal(send(stranger, invoke(out.vault, 'pay', [id, u32(0)]))))
let paid
for (let i = 0; i < 40 && !paid; i++) { try { paid = await send(stranger, invoke(out.vault, 'pay', [id, u32(0)])) } catch (e) { if (!e.message.includes('Contract, #5')) throw e; await sleep(1500) } }
step('paid_by_stranger', paid.hash)
step('payee_received', Number(BigInt(await read(bob, XLM, 'balance', addr(payee.publicKey()))) - before) / 1e7)
step('retry_refused', await refusal(send(stranger, invoke(out.vault, 'pay', [id, u32(0)]))))
step('next_due', new Date(Number(await read(bob, out.vault, 'due', id)) * 1000).toISOString())
if (out.steps.payee_received !== 25 || out.steps.cash_left_idle !== 0) throw Error('unexpected balances')
writeFileSync(new URL('../testnet-run.json', import.meta.url), JSON.stringify(out, null, 2) + '\n')

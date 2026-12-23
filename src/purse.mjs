// The live demo's steps, free of UI. TESTNET ONLY: every key is made here, in the visitor's browser, and never leaves it.
import { Asset, Operation } from '@stellar/stellar-sdk'
import { decodePaymentResponseHeader } from '@x402/fetch'
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js'
import { hexToBytes } from '@noble/hashes/utils.js'
import { payer } from './agent.mjs'
import { addr, bytes, i128, instantiate, invoke, keyList, net, newAccount, read, send, sendAs, sendClassic } from './chain.mjs'
import { CODE, NETWORK, RPC_URL, USDC } from './site.mjs'

const usdc = new Asset(USDC.code, USDC.issuer)
const token = usdc.contractId(net)

/** An owner account and an agent purse holding 1 test USDC, each behind its own ML-DSA-65 key. */
export async function openPurse() {
  const [owner, agent] = [ml_dsa65.keygen(), ml_dsa65.keygen()]
  // Two helper accounts, so that deploying and buying test USDC can run side by side. They pay fees and own nothing here.
  const [deployer, buyer] = await Promise.all([newAccount(), newAccount()])
  const deploy = async () => {
    const ownerAccount = await instantiate(deployer, hexToBytes(CODE.offlineKey), keyList(owner))
    const wallet = await instantiate(deployer, hexToBytes(CODE.agentWallet), [addr(ownerAccount), addr(token), i128(1), bytes(agent.publicKey)])
    return { ownerAccount, wallet }
  }
  const buy = () => sendClassic(buyer, Operation.changeTrust({ asset: usdc }),
    Operation.pathPaymentStrictSend({ sendAsset: Asset.native(), sendAmount: '10', destination: buyer.publicKey(), destAsset: usdc, destMin: '1' }))
  const [accounts] = await Promise.all([deploy(), buy()])
  const { hash } = await send(buyer, invoke(token, 'transfer', [addr(buyer.publicKey()), addr(accounts.wallet), i128(1)]))
  return { ...accounts, owner, agent, helper: deployer, fundedBy: hash }
}

export const balance = async purse => Number(await read(purse.helper, token, 'balance', addr(purse.wallet))) / 1e7

/** `forged` signs with a key the purse has never seen. */
export async function purchase(purse, { url, order, forged = false }) {
  const { secretKey } = forged ? ml_dsa65.keygen() : purse.agent
  const response = await payer({ wallet: purse.wallet, secretKey, network: NETWORK, rpcUrl: RPC_URL })(url, { purchase: order })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw Error(body.error ?? `The shop answered ${response.status}`)
  return { answer: body, tx: decodePaymentResponseHeader(response.headers.get('payment-response')).transaction }
}

export const stopAgent = async purse => (await sendAs(purse.helper, purse.ownerAccount, purse.owner.secretKey, purse.wallet, 'stop', [])).hash

/** True when Stellar refused the payment, as opposed to a network or shop problem. */
export const refusedByContract = error => /Error\((Auth|Contract|Crypto), /.test(error.message)

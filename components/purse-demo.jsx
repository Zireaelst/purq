'use client'
import { useRef, useState } from 'react'
import { contractUrl, txUrl } from '@/src/site.mjs'

const ASSETS = [['USTRY', 'US Treasury notes'], ['USDY', 'Ondo dollar yield'], ['CETES', 'Mexican treasury bills'], ['TESOURO', 'Brazilian treasury bonds']]
const steps = () => import('@/src/purse.mjs') // Stellar and ML-DSA code loads only when someone starts the demo.
const number = n => n.toLocaleString('en-US', { maximumFractionDigits: 2 })

export default function PurseDemo() {
  const purse = useRef(null)
  const orders = useRef(0)
  const [money, setMoney] = useState(null)
  const [busy, setBusy] = useState('')
  const [stopped, setStopped] = useState(false)
  const [last, setLast] = useState(null)
  const [asset, setAsset] = useState('USDY')
  const [amount, setAmount] = useState('10000')
  const [answer, setAnswer] = useState(null)
  const [log, setLog] = useState([])
  const note = (kind, text, href) => setLog(l => [{ id: l.length, kind, text, href }, ...l])

  async function run(label, action) {
    setBusy(label)
    try { await action(await steps()) } catch (e) { note('bad', `Something went wrong: ${e.message.split('\n')[0].slice(0, 160)}`) }
    setBusy('')
  }
  const open = () => run('Opening', async s => {
    purse.current = await s.openPurse()
    setMoney(await s.balance(purse.current))
    note('ok', 'Purse opened with 1 test USDC. Owner and agent each have their own ML-DSA-65 key.', txUrl(purse.current.fundedBy))
  })
  const buy = event => {
    event.preventDefault()
    const order = { url: `${location.origin}/api/exit-check?asset=${asset}&amount=${Number(amount)}`, order: `order-${++orders.current}` }
    return run('Paying', async s => {
      try {
        const { answer, tx } = await s.purchase(purse.current, order)
        setAnswer(answer)
        setLast(order)
        setMoney(await s.balance(purse.current))
        note('ok', `Paid $0.01 for ${order.order}.`, txUrl(tx))
      } catch (e) {
        if (!stopped || !s.refusedByContract(e)) throw e
        note('no', 'Refused: the owner stopped this agent.')
      }
    })
  }
  /** Something that must fail. If it goes through, say so. */
  const attack = (label, details, refused) => run(label, async s => {
    try { await s.purchase(purse.current, details()) } catch (e) {
      if (!s.refusedByContract(e)) throw e
      note('no', refused)
      return
    }
    note('bad', 'This should have been refused but went through.')
  })
  const stop = () => run('Stopping', async s => {
    const hash = await s.stopAgent(purse.current)
    setStopped(true)
    note('ok', 'The owner stopped the agent with one post-quantum signature.', txUrl(hash))
  })

  const Button = ({ label, children, ...rest }) => <button type="button" disabled={Boolean(busy)} {...rest}>{busy === label ? `${label}…` : children}</button>
  if (money === null) {
    return (
      <section className="panel start">
        <p>This makes two post-quantum keys, puts two contracts on testnet and fills the purse with 1 test USDC. It takes about 20 seconds.</p>
        <Button label="Opening" className="solid" onClick={open}>Open a test purse</Button>
        <Log log={log} />
      </section>
    )
  }
  return (
    <div className="demo">
      <section className="panel">
        <div className="money"><span>In the purse</span><strong>${money.toFixed(2)}</strong>
          <a href={contractUrl(purse.current.wallet)} target="_blank" rel="noreferrer">See the contract</a></div>
        <form onSubmit={buy}>
          <h2>Buy an answer for $0.01</h2>
          <p>If I sold this tokenized treasury on Stellar right now, how much would I really get?</p>
          <div className="fields">
            <label>Asset<select id="asset" value={asset} onChange={e => setAsset(e.target.value)}>{ASSETS.map(([code, name]) => <option key={code} value={code}>{code} · {name}</option>)}</select></label>
            <label>Units<input id="amount" type="number" inputMode="numeric" min="1" max="1000000000" step="1" required value={amount} onChange={e => setAmount(e.target.value)} /></label>
          </div>
          <Button label="Paying" type="submit" className="solid">Pay and ask</Button>
        </form>
        {answer && (
          <div className="answer" aria-live="polite">
            {answer.usdc_received
              ? <><strong>{number(answer.usdc_received)} USDC</strong><p>for {number(answer.amount)} {answer.asset}. {answer.lost_to_thin_market_percent >= 1 ? `A thin market would cost you ${answer.lost_to_thin_market_percent}%.` : 'The market is deep enough at this size.'}</p></>
              : <><strong>No buyer</strong><p>Nobody on Stellar’s built-in exchange would take {number(answer.amount)} {answer.asset}.</p></>}
            <small>Live mainnet prices from Stellar’s built-in exchange. Other exchanges and the issuer are not included.</small>
          </div>
        )}
      </section>
      <section className="panel">
        <h2>Now try to break it</h2>
        <div className="attacks">
          <Button label="Charging again" disabled={Boolean(busy) || !last} onClick={() => attack('Charging again', () => last, 'Refused: this order is already paid.')}>Pay the same order again</Button>
          <Button label="Forging" onClick={() => attack('Forging', () => ({ url: `${location.origin}/api/exit-check?asset=USTRY&amount=100`, order: `forged-${++orders.current}`, forged: true }), 'Refused: the signature is not the agent’s.')}>Sign with a forged key</Button>
          <Button label="Stopping" disabled={Boolean(busy) || stopped} onClick={stop}>{stopped ? 'Agent stopped' : 'Stop the agent as its owner'}</Button>
        </div>
        <Log log={log} />
      </section>
    </div>
  )
}

function Log({ log }) {
  return <ol className="log" aria-live="polite">{log.map(({ id, kind, text, href }) => <li key={id} className={kind}>{text}{href && <> <a href={href} target="_blank" rel="noreferrer">Transaction</a></>}</li>)}</ol>
}

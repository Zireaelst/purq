import Link from 'next/link'
import { REPO } from '@/src/site.mjs'

export const metadata = { title: 'How it works' }

const FLOW = [
  ['Owner', 'Approves a schedule once, then puts the key away.'],
  ['Vault', 'Keeps the treasury earning in a Blend pool and sends the allowance on its due date.'],
  ['Agent purse', 'Pays one order at a time, up to a limit. A repeated order is refused for about a day.'],
  ['Any x402 API', 'Gets paid the standard way. It does not need to know about Purq.'],
]
const KEYS = [
  ['Owner', 'Schedule, stop, take money back', 'ML-DSA-65'],
  ['Agent', 'Spend what is in the purse', 'ML-DSA-65'],
  ['Shop account', 'Move what it earned', 'ML-DSA-65'],
  ['Fee sponsor', 'Pay network fees, nothing else', 'Ed25519'],
]

export default function Page() {
  return (
    <main className="inner how">
      <h1>The budget is the balance</h1>
      <p className="lede">A hijacked agent can lose what is in its purse. It cannot reach the treasury behind it.</p>
      <ol className="flow">{FLOW.map(([name, text]) => <li key={name}><h2>{name}</h2><p>{text}</p></li>)}</ol>
      <div className="split">
        <section className="panel">
          <h2>Who can do what</h2>
          <table><thead><tr><th>Key</th><th>Can</th><th>Signature</th></tr></thead>
            <tbody>{KEYS.map(([key, can, sig]) => <tr key={key}><td>{key}</td><td>{can}</td><td>{sig}</td></tr>)}</tbody></table>
        </section>
        <section className="panel">
          <h2>What is not covered</h2>
          <p>Stellar’s validators, the fee sponsor, Circle’s USDC keys, Blend’s administrators and HTTPS still use today’s cryptography. Purq covers the signatures that move your money.</p>
          <p>Purq runs on testnet and has not been audited. Money in Blend can lose value, and this website’s demo skips the vault.</p>
        </section>
      </div>
      <div className="actions"><Link className="solid" href="/demo">Try the demo</Link><a href={REPO}>Read the code</a></div>
    </main>
  )
}

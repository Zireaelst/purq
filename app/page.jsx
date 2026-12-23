import Link from 'next/link'
import CountUp from '@/components/count-up'

// Every number here can be checked in the repository: `npm run demo:agent:public`, FIPS 204, the agent wallet, `npm test`.
const STATS = [
  { icon: '<', to: 0.002, decimals: 3, suffix: ' XLM', label: 'Network fee per payment' },
  { icon: '#', to: 3309, suffix: ' bytes', label: 'Post-quantum signature' },
  { icon: '*', to: 1, suffix: '×', label: 'Charge per order' },
  { icon: '%', to: 20, suffix: '/20', label: 'Contract tests passing' },
]
const RINGS = [
  'M8 1.5a3.5 3.5 0 0 0-3.4 4.4L1 9.500V12.500h3V11h1.500V9.500H7l.6-.6A3.500 3.500 0 1 0 8 1.500Zm1 2.500a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z',
  'M8 1 2.500 3v4.200C2.500 10.600 4.800 13.400 8 14.500c3.200-1.100 5.500-3.900 5.500-7.300V3L8 1Zm-.8 9.300L4.700 7.800l1.100-1.100 1.400 1.400 3-3 1.100 1.100-4.100 4.100Z',
  'M9 1 3 9h4l-1 6 7-9H8.500L9 1Z',
]

export default function Home() {
  return (
    <>
      <main className="hero">
        <div className="trust anim" style={{ '--d': '0.05s' }}>
          {RINGS.map(d => <span key={d} className="ring"><span><svg viewBox="0 0 16 16" aria-hidden="true"><path d={d} /></svg></span></span>)}
          <span className="trust-pill">Live on Stellar testnet</span>
        </div>
        <h1 className="headline"><span>Pocket Money</span><span>For Your AI Agent</span></h1>
        <p className="sub anim" style={{ '--d': '0.28s' }}>Give your agent a purse, not the treasury. It pays for APIs over x402, and every key that can spend is post-quantum.</p>
        <Link href="/demo" className="cta" style={{ '--d': '0.4s' }}>Watch it pay</Link>
      </main>
      <footer className="stats">
        {STATS.map(({ icon, label, suffix, ...n }, i) => (
          <div key={label} className="stat anim" style={{ '--d': `${0.5 + i * 0.08}s` }}>
            <b aria-hidden="true">{icon}</b>
            <strong><CountUp {...n} index={i} />{suffix}</strong>
            <span>{label}</span>
          </div>
        ))}
      </footer>
    </>
  )
}

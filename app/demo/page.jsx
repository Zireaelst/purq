import PurseDemo from '@/components/purse-demo'

export const metadata = { title: 'Live demo' }

export default function Page() {
  return (
    <main className="inner">
      <h1>Give an agent a purse</h1>
      <p className="lede">Real post-quantum payments on Stellar testnet, signed in this browser tab. The money is test money and you play the agent.</p>
      <PurseDemo />
    </main>
  )
}

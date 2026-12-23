import { ImageResponse } from 'next/og'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

export const alt = 'Purq: pocket money for your AI agent'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default async function Image() {
  const mark = await readFile(join(process.cwd(), 'public/brand/purq-mark.svg'), 'base64')
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 72, color: '#fff', background: 'linear-gradient(180deg, #000 0%, #17131f 45%, #6f5f86 78%, #c98a94 92%, #e0785c 100%)' }}>
      <img src={`data:image/svg+xml;base64,${mark}`} width={120} height={120} alt="" />
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ fontSize: 88, letterSpacing: -3 }}>Pocket money for your AI agent</div>
        <div style={{ fontSize: 34, marginTop: 20 }}>Purq. Post-quantum payments over x402 on Stellar.</div>
      </div>
    </div>, size)
}

import { Inter } from 'next/font/google'
import { GeistPixelCircle } from 'geist/font/pixel/circle'
import Backdrop from '@/components/backdrop'
import Header from '@/components/header'
import './globals.css'

const inter = Inter({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--inter' })
const site = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000'
const description = 'Give your AI agent a purse, not the treasury. Purq pays for APIs over x402 on Stellar, and every key that can spend is post-quantum.'

export const metadata = {
  metadataBase: new URL(site),
  title: { default: 'Purq: pocket money for your AI agent', template: '%s · Purq' },
  description,
  openGraph: { title: 'Purq', description, type: 'website' },
  twitter: { card: 'summary_large_image' },
}
export const viewport = { themeColor: '#000000' }

export default function Layout({ children }) {
  return (
    <html lang="en" className={`${inter.variable} ${GeistPixelCircle.variable}`}>
      <body>
        <Backdrop />
        <div className="page">
          <Header />
          {children}
        </div>
      </body>
    </html>
  )
}

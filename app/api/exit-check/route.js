// A real x402 shop: official packages, public facilitator, no knowledge of post-quantum keys.
import { NextResponse } from 'next/server'
import { withX402, x402ResourceServer } from '@x402/next'
import { HTTPFacilitatorClient } from '@x402/core/server'
import { ExactStellarScheme } from '@x402/stellar/exact/server'
import { exitCheck } from '@/src/exit-check.mjs'
import { NETWORK, PRICE, SHOP } from '@/src/site.mjs'

export const maxDuration = 60

async function answer(request) {
  const query = request.nextUrl.searchParams
  // x402 only settles after a successful answer, so errors are free.
  try {
    return NextResponse.json(await exitCheck(query.get('asset'), Number(query.get('amount'))))
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: /amount|unknown/.test(e.message) ? 400 : 502 })
  }
}

const resources = new x402ResourceServer(new HTTPFacilitatorClient({ url: 'https://x402.org/facilitator' })).register(NETWORK, new ExactStellarScheme())

export const GET = withX402(answer, {
  accepts: { scheme: 'exact', network: NETWORK, payTo: SHOP, price: PRICE },
  description: 'What selling a tokenized treasury on Stellar would really bring',
  mimeType: 'application/json',
}, resources)

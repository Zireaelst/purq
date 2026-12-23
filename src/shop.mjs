// A paid API built only from the official x402 packages. It knows nothing about post-quantum keys, and does not need to.
import express from 'express'
import { paymentMiddleware, x402ResourceServer } from '@x402/express'
import { ExactStellarScheme } from '@x402/stellar/exact/server'
import { exitCheck } from './exit-check.mjs'

export function shop({ facilitator, payTo, asset, amount, network }) {
  const app = express()
  const resources = new x402ResourceServer(facilitator).register(network, new ExactStellarScheme())
  app.use(paymentMiddleware({
    'GET /exit-check': { accepts: { scheme: 'exact', network, payTo, price: { asset, amount } }, description: 'What selling a tokenized treasury would really bring', mimeType: 'application/json' },
  }, resources))
  app.get('/exit-check', async (req, res) => {
    // Errors are sent as 4xx/5xx, and x402 does not charge for those.
    try { res.json(await exitCheck(String(req.query.asset), Number(req.query.amount))) } catch (e) { res.status(/amount|unknown/.test(e.message) ? 400 : 502).json({ error: e.message }) }
  })
  return app
}

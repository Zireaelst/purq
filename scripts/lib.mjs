// Adds deploying from the local build to the shared helpers.
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { Operation } from '@stellar/stellar-sdk'
import { instantiate, send } from '../src/chain.mjs'

export * from '../src/chain.mjs'

export async function deploy(payer, name, constructorArgs) {
  const wasm = readFileSync(new URL(`../target/wasm32v1-none/release/${name}.wasm`, import.meta.url))
  await send(payer, Operation.uploadContractWasm({ wasm }))
  return instantiate(payer, createHash('sha256').update(wasm).digest(), constructorArgs)
}

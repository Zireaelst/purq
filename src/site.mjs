// Testnet facts the website relies on. Contract code is the build in this repository, already uploaded to testnet.
export const NETWORK = 'stellar:testnet'
export const RPC_URL = 'https://soroban-testnet.stellar.org'
export const PRICE = '$0.01'
/** Post-quantum shop account from scripts/agent-demo.mjs --public. Its throwaway key is gone, so its test money stays there. */
export const SHOP = 'CDOHK4ASGDQKQFOZYHYY6B6FOLJIUXTUTRM7EEL42GBWA5TG76HW6PKN'
export const CODE = {
  offlineKey: 'ee20c6d8f0162f656bd72d0b6f44f7d21ee72963181e0c7a5f3377fcccfc4428',
  agentWallet: '40f81a21b7d6ac14e113a651038e45fed58319335b4bce2a5958d29f34018d0d',
}
export const USDC = { code: 'USDC', issuer: 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5' } // Circle, testnet
export const REPO = 'https://github.com/Zireaelst/purq'
export const txUrl = hash => `https://stellar.expert/explorer/testnet/tx/${hash}`
export const contractUrl = id => `https://stellar.expert/explorer/testnet/contract/${id}`

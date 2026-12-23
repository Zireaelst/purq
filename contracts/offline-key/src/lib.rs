#![no_std]
//! An account that only accepts ML-DSA-65 (post-quantum, FIPS 204) signatures. It owns a Purq vault while its key stays offline.
//! It holds one or two keys and either one is enough, so the second can be a backup kept somewhere else.
//! There is no Ed25519 or passkey path. Signing uses pure ML-DSA with an empty context, like the official Stellar example.
use soroban_sdk::{
    auth::{Context, CustomAccountInterface},
    contract, contracterror, contractimpl, contracttype,
    crypto::Hash,
    Bytes, BytesN, Env, Vec,
};

pub type PublicKey = BytesN<1952>;

#[contracttype]
#[derive(Clone)]
pub struct Signature {
    /// Which stored key signed: 0 or 1.
    pub key: u32,
    pub sig: BytesN<3309>,
}

#[contracttype]
enum Store {
    Keys,
}

#[contracterror]
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Error {
    BadKeys = 1,
    UnknownKey = 2,
}

#[contract]
pub struct OfflineKey;

#[contractimpl]
impl OfflineKey {
    pub fn __constructor(e: Env, keys: Vec<PublicKey>) -> Result<(), Error> {
        save(&e, keys)
    }

    /// Replaces all keys. Needs a signature from one of the current keys.
    pub fn set_keys(e: Env, keys: Vec<PublicKey>) -> Result<(), Error> {
        e.current_contract_address().require_auth();
        save(&e, keys)
    }

    pub fn keys(e: Env) -> Vec<PublicKey> {
        e.storage().instance().get(&Store::Keys).unwrap()
    }
}

fn save(e: &Env, keys: Vec<PublicKey>) -> Result<(), Error> {
    if keys.is_empty() || keys.len() > 2 || (keys.len() == 2 && keys.get(0) == keys.get(1)) {
        return Err(Error::BadKeys);
    }
    e.storage().instance().set(&Store::Keys, &keys);
    Ok(())
}

#[contractimpl]
impl CustomAccountInterface for OfflineKey {
    type Signature = Signature;
    type Error = Error;

    #[allow(non_snake_case)]
    fn __check_auth(e: Env, payload: Hash<32>, signature: Signature, _contexts: Vec<Context>) -> Result<(), Error> {
        let key = Self::keys(e.clone()).get(signature.key).ok_or(Error::UnknownKey)?;
        e.storage().instance().extend_ttl(60 * 17_280, 120 * 17_280);
        // Traps on a bad signature, which refuses the authorization.
        e.crypto().ml_dsa_65_verify(&key, &payload.into(), &signature.sig, &Bytes::new(&e));
        Ok(())
    }
}

#[cfg(test)]
mod test;

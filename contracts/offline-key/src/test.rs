#![cfg(test)]
use super::*;
use ml_dsa::{ExpandedSigningKey, MlDsa65};
use soroban_sdk::{
    testutils::BytesN as _,
    vec,
    xdr::{ScErrorCode, ScErrorType},
    Address, IntoVal, Val,
};

type Key = ExpandedSigningKey<MlDsa65>;

fn key(seed: u8) -> Key {
    ExpandedSigningKey::from_seed(&[seed; 32].into())
}
fn public(e: &Env, k: &Key) -> PublicKey {
    BytesN::from_array(e, &k.verifying_key().encode().into())
}
fn account(e: &Env, keys: &[&Key]) -> Address {
    let mut v = Vec::new(e);
    keys.iter().for_each(|k| v.push_back(public(e, k)));
    e.register(OfflineKey, OfflineKeyArgs::__constructor(&v))
}
fn check(e: &Env, a: &Address, signer: &Key, index: u32, signed: &BytesN<32>, asked: &BytesN<32>, context: &[u8]) -> Result<(), Result<soroban_sdk::Error, soroban_sdk::InvokeError>> {
    let sig = BytesN::from_array(e, &signer.sign_deterministic(&signed.to_array(), context).unwrap().encode().into());
    let val: Val = Signature { key: index, sig }.into_val(e);
    e.try_invoke_contract_check_auth::<soroban_sdk::Error>(a, asked, val, &vec![e])
}
fn refused() -> Result<(), Result<soroban_sdk::Error, soroban_sdk::InvokeError>> {
    Err(Ok(soroban_sdk::Error::from_type_and_code(ScErrorType::Crypto, ScErrorCode::InvalidInput)))
}

#[test]
fn main_and_backup_keys_both_work() {
    let e = Env::default();
    let (main, backup) = (key(1), key(2));
    let a = account(&e, &[&main, &backup]);
    let p = BytesN::random(&e);
    assert_eq!(check(&e, &a, &main, 0, &p, &p, b""), Ok(()));
    assert_eq!(check(&e, &a, &backup, 1, &p, &p, b""), Ok(()));
}

#[test]
fn another_key_payload_or_context_is_refused() {
    let e = Env::default();
    let a = account(&e, &[&key(1)]);
    let (p, other) = (BytesN::random(&e), BytesN::random(&e));
    assert_eq!(check(&e, &a, &key(9), 0, &p, &p, b""), refused());
    assert_eq!(check(&e, &a, &key(1), 0, &other, &p, b""), refused());
    assert_eq!(check(&e, &a, &key(1), 0, &p, &p, b"x"), refused());
    assert_eq!(check(&e, &a, &key(1), 1, &p, &p, b""), Err(Ok(Error::UnknownKey.into())));
}

#[test]
fn keys_change_only_with_the_accounts_own_approval_and_never_to_an_unusable_set() {
    let e = Env::default();
    let a = account(&e, &[&key(1)]);
    let c = OfflineKeyClient::new(&e, &a);
    let new = vec![&e, public(&e, &key(3))];
    assert!(c.try_set_keys(&new).is_err());
    e.mock_all_auths();
    assert_eq!(c.try_set_keys(&Vec::new(&e)), Err(Ok(Error::BadKeys)));
    assert_eq!(c.try_set_keys(&vec![&e, public(&e, &key(3)), public(&e, &key(3))]), Err(Ok(Error::BadKeys)));
    c.set_keys(&new);
    let p = BytesN::random(&e);
    assert_eq!(check(&e, &a, &key(3), 0, &p, &p, b""), Ok(()));
    assert_eq!(check(&e, &a, &key(1), 0, &p, &p, b""), refused());
}

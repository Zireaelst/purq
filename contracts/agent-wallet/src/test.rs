#![cfg(test)]
use super::*;
use ml_dsa::{ExpandedSigningKey, MlDsa65};
use soroban_sdk::{
    auth::ContractContext,
    testutils::{Address as _, BytesN as _},
    token::{StellarAssetClient, TokenClient},
    vec,
    xdr::{ScErrorCode, ScErrorType},
    IntoVal, InvokeError, Symbol, Val,
};

type AgentKey = ExpandedSigningKey<MlDsa65>;
type Checked = Result<(), Result<soroban_sdk::Error, InvokeError>>;

fn key(seed: u8) -> AgentKey {
    ExpandedSigningKey::from_seed(&[seed; 32].into())
}
fn public(e: &Env, k: &AgentKey) -> PublicKey {
    BytesN::from_array(e, &k.verifying_key().encode().into())
}
fn no(e: Error) -> Checked {
    Err(Ok(e.into()))
}

struct T {
    e: Env,
    wallet: Address,
    owner: Address,
    token: Address,
}
fn setup() -> T {
    let e = Env::default();
    e.mock_all_auths();
    let owner = Address::generate(&e);
    let token = e.register_stellar_asset_contract_v2(owner.clone()).address();
    let wallet = e.register(AgentWallet, AgentWalletArgs::__constructor(&owner, &token, &100, &public(&e, &key(1))));
    StellarAssetClient::new(&e, &token).mint(&wallet, &500);
    T { e, wallet, owner, token }
}
impl T {
    fn call(&self, contract: &Address, name: &str, amount: i128) -> Context {
        let args = (self.wallet.clone(), self.owner.clone(), amount).into_val(&self.e);
        Context::Contract(ContractContext { contract: contract.clone(), fn_name: Symbol::new(&self.e, name), args })
    }
    fn sign(&self, k: &AgentKey, purchase: u8, contexts: &Vec<Context>) -> Checked {
        let (payload, purchase) = (BytesN::<32>::random(&self.e), BytesN::from_array(&self.e, &[purchase; 32]));
        let message = [payload.to_array(), purchase.to_array()].concat();
        let sig = BytesN::from_array(&self.e, &k.sign_deterministic(&message, b"").unwrap().encode().into());
        let val: Val = Signature { purchase, sig }.into_val(&self.e);
        self.e.try_invoke_contract_check_auth::<soroban_sdk::Error>(&self.wallet, &payload, val, contexts)
    }
    fn pay(&self, k: &AgentKey, purchase: u8, amount: i128) -> Checked {
        self.sign(k, purchase, &vec![&self.e, self.call(&self.token, "transfer", amount)])
    }
}

#[test]
fn a_purchase_is_paid_once_and_another_purchase_still_works() {
    let t = setup();
    assert_eq!(t.pay(&key(1), 1, 100), Ok(()));
    assert_eq!(t.pay(&key(1), 1, 100), no(Error::AlreadyPaid));
    assert_eq!(t.pay(&key(1), 2, 100), Ok(()));
}

#[test]
fn a_refused_payment_does_not_use_up_the_purchase() {
    let t = setup();
    assert_eq!(t.pay(&key(1), 1, 101), no(Error::OverLimit));
    assert_eq!(t.pay(&key(1), 1, 100), Ok(()));
}

#[test]
fn a_forged_key_is_refused_and_the_purchase_id_cannot_be_swapped() {
    let t = setup();
    let bad = Err(Ok(soroban_sdk::Error::from_type_and_code(ScErrorType::Crypto, ScErrorCode::InvalidInput)));
    assert_eq!(t.pay(&key(9), 1, 1), bad);
    // A real signature for purchase 1, replayed as purchase 2.
    let payload = BytesN::<32>::random(&t.e);
    let message = [payload.to_array(), [1u8; 32]].concat();
    let sig = BytesN::from_array(&t.e, &key(1).sign_deterministic(&message, b"").unwrap().encode().into());
    let swapped: Val = Signature { purchase: BytesN::from_array(&t.e, &[2; 32]), sig }.into_val(&t.e);
    let ctx = vec![&t.e, t.call(&t.token, "transfer", 1)];
    assert_eq!(t.e.try_invoke_contract_check_auth::<soroban_sdk::Error>(&t.wallet, &payload, swapped, &ctx), bad);
}

#[test]
fn the_agent_can_only_make_one_plain_payment_at_a_time() {
    let t = setup();
    let other = Address::generate(&t.e);
    let pay = t.call(&t.token, "transfer", 1);
    for contexts in [
        vec![&t.e],
        vec![&t.e, pay.clone(), pay.clone()],
        vec![&t.e, t.call(&t.token, "approve", 1)],
        vec![&t.e, t.call(&t.token, "burn", 1)],
        vec![&t.e, t.call(&other, "transfer", 1)],
        vec![&t.e, t.call(&t.wallet, "set_agent", 1)],
    ] {
        assert_eq!(t.sign(&key(1), 1, &contexts), no(Error::NotAPayment));
    }
}

#[test]
fn the_owner_can_stop_replace_and_recover() {
    let t = setup();
    let c = AgentWalletClient::new(&t.e, &t.wallet);
    c.stop();
    assert_eq!(t.pay(&key(1), 1, 1), no(Error::Stopped));
    c.take_back(&t.token, &500);
    assert_eq!(TokenClient::new(&t.e, &t.token).balance(&t.owner), 500);
    c.set_agent(&public(&t.e, &key(2)), &50);
    assert!(t.pay(&key(1), 1, 1).is_err());
    assert_eq!(t.pay(&key(2), 1, 50), Ok(()));
    assert_eq!(c.try_set_agent(&public(&t.e, &key(2)), &0), Err(Ok(Error::BadLimit)));

    t.e.set_auths(&[]);
    assert!(c.try_stop().is_err());
    assert!(c.try_take_back(&t.token, &1).is_err());
    assert!(c.try_set_agent(&public(&t.e, &key(3)), &1).is_err());
}

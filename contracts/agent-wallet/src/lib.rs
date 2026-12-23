#![no_std]
//! A wallet for an AI agent in which every payment, not only the owner's admin calls, needs an ML-DSA-65 (post-quantum) signature.
//!
//! * The agent can do one thing: send one token, up to a limit per payment. What it can lose is what is in this wallet,
//!   so the budget is simply how much the owner (or a Purq vault, on schedule) puts in.
//! * Every signature names the purchase it pays for. The same purchase cannot be paid twice while the network remembers it
//!   (about a day), even if the agent retries or two copies of it run at once.
//! * The owner can stop the agent, replace its key and take the money back. The owner can itself be a post-quantum account.
use soroban_sdk::{
    auth::{Context, CustomAccountInterface},
    contract, contracterror, contractimpl, contracttype,
    crypto::Hash,
    symbol_short, token, Address, Bytes, BytesN, Env, TryFromVal, Vec,
};

pub type PublicKey = BytesN<1952>;
const DAY_LEDGERS: u32 = 17_280;

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Config {
    pub owner: Address,
    pub token: Address,
    pub max_payment: i128,
    pub agent: PublicKey,
    pub stopped: bool,
}

/// Pure ML-DSA-65, empty context, over the 32-byte network payload followed by the 32-byte purchase id.
#[contracttype]
#[derive(Clone)]
pub struct Signature {
    pub purchase: BytesN<32>,
    pub sig: BytesN<3309>,
}

#[contracttype]
enum Key {
    Config,
    Purchase(BytesN<32>),
}

#[contracterror]
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Error {
    AlreadyPaid = 1,
    /// The agent tried something other than one transfer of the wallet's token.
    NotAPayment = 2,
    OverLimit = 3,
    Stopped = 4,
    BadLimit = 5,
}

#[contract]
pub struct AgentWallet;

#[contractimpl]
impl AgentWallet {
    pub fn __constructor(e: Env, owner: Address, token: Address, max_payment: i128, agent: PublicKey) -> Result<(), Error> {
        if max_payment <= 0 {
            return Err(Error::BadLimit);
        }
        save(&e, &Config { owner, token, max_payment, agent, stopped: false });
        Ok(())
    }

    /// Owner only. New agent key and limit; also starts a stopped agent again.
    pub fn set_agent(e: Env, agent: PublicKey, max_payment: i128) -> Result<(), Error> {
        let mut c = owned(&e);
        if max_payment <= 0 {
            return Err(Error::BadLimit);
        }
        (c.agent, c.max_payment, c.stopped) = (agent, max_payment, false);
        save(&e, &c);
        Ok(())
    }

    /// Owner only. The agent can pay nothing until `set_agent`.
    pub fn stop(e: Env) {
        let mut c = owned(&e);
        c.stopped = true;
        save(&e, &c);
    }

    /// Owner only. Takes money back, to the owner. Works for any token that ended up here.
    pub fn take_back(e: Env, token: Address, amount: i128) {
        let c = owned(&e);
        token::Client::new(&e, &token).transfer(&e.current_contract_address(), &c.owner, &amount);
    }

    pub fn config(e: Env) -> Config {
        load(&e)
    }

    /// Anyone. Payments leave this out to stay cheap for whoever sponsors the fee, so call it every few months.
    pub fn keep_alive(e: Env) {
        e.storage().instance().extend_ttl(60 * DAY_LEDGERS, 120 * DAY_LEDGERS);
    }
}

fn load(e: &Env) -> Config {
    e.storage().instance().get(&Key::Config).unwrap()
}

fn owned(e: &Env) -> Config {
    let c = load(e);
    c.owner.require_auth();
    c
}

fn save(e: &Env, c: &Config) {
    e.storage().instance().set(&Key::Config, c);
    AgentWallet::keep_alive(e.clone());
}

fn check_payment(e: &Env, c: &Config, contexts: &Vec<Context>) -> Result<(), Error> {
    if contexts.len() != 1 {
        return Err(Error::NotAPayment);
    }
    let Context::Contract(call) = contexts.get_unchecked(0) else { return Err(Error::NotAPayment) };
    if call.contract != c.token || call.fn_name != symbol_short!("transfer") || call.args.len() != 3 {
        return Err(Error::NotAPayment);
    }
    let amount = i128::try_from_val(e, &call.args.get_unchecked(2)).map_err(|_| Error::NotAPayment)?;
    if amount > c.max_payment {
        return Err(Error::OverLimit);
    }
    Ok(())
}

#[contractimpl]
impl CustomAccountInterface for AgentWallet {
    type Signature = Signature;
    type Error = Error;

    #[allow(non_snake_case)]
    fn __check_auth(e: Env, payload: Hash<32>, signature: Signature, contexts: Vec<Context>) -> Result<(), Error> {
        let c = load(&e);
        if c.stopped {
            return Err(Error::Stopped);
        }
        check_payment(&e, &c, &contexts)?;
        let mut message = Bytes::from(payload.to_bytes());
        message.append(&Bytes::from(signature.purchase.clone()));
        // Traps on a bad signature, which refuses the payment.
        e.crypto().ml_dsa_65_verify(&c.agent, &message, &signature.sig, &Bytes::new(&e));
        let (seen, id) = (e.storage().temporary(), Key::Purchase(signature.purchase));
        if seen.has(&id) {
            return Err(Error::AlreadyPaid);
        }
        seen.set(&id, &());
        Ok(())
    }
}

#[cfg(test)]
mod test;

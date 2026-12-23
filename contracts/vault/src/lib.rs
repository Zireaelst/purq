#![no_std]
//! Purq vault: money set aside for future payments earns in a Blend pool and leaves on its due date.
//!
//! * Only the owner can schedule, cancel or take money out, and money it takes out goes only to the owner.
//! * Anyone can trigger a payment that is due, so no key has to be online on payday.
//! * A payment is all or nothing: the recipient gets the exact amount or the call fails and can be retried.
//! * The owner is any Stellar address, including an account that only accepts post-quantum signatures.
mod calendar;

use soroban_sdk::{
    auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation},
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype, token, vec,
    Address, Env, IntoVal, Symbol, Val, Vec,
};

pub const MAX_PLANS: u32 = 25;
const DAY_LEDGERS: u32 = 17_280;
const SUPPLY: u32 = 0;
const WITHDRAW: u32 = 1;

/// Blend's `Request`, field for field.
#[contracttype]
#[derive(Clone)]
pub struct Request {
    pub address: Address,
    pub amount: i128,
    pub request_type: u32,
}

#[contractclient(name = "BlendClient")]
pub trait Blend {
    fn submit(e: Env, from: Address, spender: Address, to: Address, requests: Vec<Request>) -> Val;
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub enum Repeat {
    Once,
    /// Same day every month; a 31st falls on the last day of shorter months.
    Monthly,
    /// Every N days.
    Days(u32),
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Plan {
    pub id: u32,
    pub to: Address,
    pub amount: i128,
    pub first_due: u64,
    pub repeat: Repeat,
    /// How many payments in total.
    pub count: u32,
    /// How many were already made. The next payment has this number.
    pub paid: u32,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Config {
    pub owner: Address,
    pub token: Address,
    pub pool: Address,
    /// Seconds before a due date from which its money may wait in the vault instead of the pool.
    pub window: u64,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Status {
    pub config: Config,
    pub plans: Vec<Plan>,
    pub cash: i128,
    /// Money the vault should hold in cash right now for payments inside the window.
    pub needed: i128,
    pub earning: bool,
}

#[contracttype]
enum Key {
    Config,
    Plans,
    NextId,
    Earning,
}

#[contracterror]
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Error {
    BadAmount = 1,
    BadSchedule = 2,
    TooManyPlans = 3,
    NoPlan = 4,
    NotDue = 5,
    /// This payment number was already made, or an earlier one is still open.
    WrongNumber = 6,
    /// Blend returned less than asked. Nothing is paid; try again later.
    NotEnough = 7,
    NothingToDo = 8,
}

#[contractevent]
pub struct Scheduled {
    #[topic]
    pub id: u32,
    pub to: Address,
    pub amount: i128,
    pub first_due: u64,
    pub count: u32,
}

#[contractevent]
pub struct Paid {
    #[topic]
    pub id: u32,
    #[topic]
    pub to: Address,
    pub number: u32,
    pub amount: i128,
}

#[contractevent]
pub struct Cancelled {
    #[topic]
    pub id: u32,
}

#[contract]
pub struct Vault;

#[contractimpl]
impl Vault {
    pub fn __constructor(e: Env, owner: Address, token: Address, pool: Address, window: u64) {
        let s = e.storage().instance();
        s.set(&Key::Config, &Config { owner, token, pool, window });
        s.set(&Key::Plans, &Vec::<Plan>::new(&e));
        s.set(&Key::NextId, &1u32);
        s.set(&Key::Earning, &true);
    }

    /// Add money. Whatever is not needed soon starts earning. If the pool refuses it, it stays as cash.
    pub fn fund(e: Env, from: Address, amount: i128) -> Result<(), Error> {
        keep_alive(&e);
        if amount <= 0 {
            return Err(Error::BadAmount);
        }
        from.require_auth();
        let c = config(&e);
        token::Client::new(&e, &c.token).transfer(&from, e.current_contract_address(), &amount);
        put_to_work(&e, &c);
        Ok(())
    }

    /// Owner only. Returns the plan's id.
    pub fn schedule(e: Env, to: Address, amount: i128, first_due: u64, repeat: Repeat, count: u32) -> Result<u32, Error> {
        keep_alive(&e);
        config(&e).owner.require_auth();
        if amount <= 0 {
            return Err(Error::BadAmount);
        }
        let shape_ok = match repeat {
            Repeat::Once => count == 1,
            Repeat::Monthly => (1..=1200).contains(&count),
            Repeat::Days(n) => (1..=3660).contains(&n) && (1..=3660).contains(&count),
        };
        if !shape_ok || first_due < e.ledger().timestamp() || first_due > calendar::MAX_TIME || to == e.current_contract_address() {
            return Err(Error::BadSchedule);
        }
        let mut all = plans(&e);
        if all.len() >= MAX_PLANS {
            return Err(Error::TooManyPlans);
        }
        let s = e.storage().instance();
        let id: u32 = s.get(&Key::NextId).unwrap();
        s.set(&Key::NextId, &(id + 1));
        all.push_back(Plan { id, to: to.clone(), amount, first_due, repeat, count, paid: 0 });
        s.set(&Key::Plans, &all);
        Scheduled { id, to, amount, first_due, count }.publish(&e);
        Ok(id)
    }

    /// Owner only. Payments already made stay made.
    pub fn cancel(e: Env, id: u32) -> Result<(), Error> {
        keep_alive(&e);
        config(&e).owner.require_auth();
        let mut all = plans(&e);
        let i = find(&all, id)?;
        all.remove(i);
        e.storage().instance().set(&Key::Plans, &all);
        Cancelled { id }.publish(&e);
        Ok(())
    }

    /// Anyone, once it is due. `number` is the payment being made (0 first), so a retry can never pay the next one early
    /// or the same one twice.
    pub fn pay(e: Env, id: u32, number: u32) -> Result<(), Error> {
        keep_alive(&e);
        let mut all = plans(&e);
        let i = find(&all, id)?;
        let mut p = all.get(i).unwrap();
        if number != p.paid {
            return Err(Error::WrongNumber);
        }
        if e.ledger().timestamp() < next_due(&p) {
            return Err(Error::NotDue);
        }
        p.paid += 1;
        if p.paid == p.count {
            all.remove(i);
        } else {
            all.set(i, p.clone());
        }
        e.storage().instance().set(&Key::Plans, &all);

        let c = config(&e);
        raise_cash(&e, &c, p.amount)?;
        token::Client::new(&e, &c.token).transfer(&e.current_contract_address(), &p.to, &p.amount);
        Paid { id, to: p.to, number, amount: p.amount }.publish(&e);
        Ok(())
    }

    /// Anyone. Moves money for payments inside the window from the pool to cash, at most `max` at a time,
    /// so a busy pool on payday does not hold up the payment. Returns how much moved.
    pub fn prepare(e: Env, max: i128) -> Result<i128, Error> {
        keep_alive(&e);
        let c = config(&e);
        let gap = (needed(&e, &c) - cash(&e, &c)).min(max);
        if gap <= 0 {
            return Err(Error::NothingToDo);
        }
        Ok(from_pool(&e, &c, gap))
    }

    /// Anyone. Puts cash that is not needed soon to work. Returns how much moved.
    pub fn invest(e: Env) -> Result<i128, Error> {
        keep_alive(&e);
        match put_to_work(&e, &config(&e)) {
            0 => Err(Error::NothingToDo),
            moved => Ok(moved),
        }
    }

    /// Owner only. Takes money out, to the owner.
    pub fn withdraw(e: Env, amount: i128) -> Result<(), Error> {
        keep_alive(&e);
        let c = config(&e);
        c.owner.require_auth();
        if amount <= 0 {
            return Err(Error::BadAmount);
        }
        raise_cash(&e, &c, amount)?;
        token::Client::new(&e, &c.token).transfer(&e.current_contract_address(), &c.owner, &amount);
        Ok(())
    }

    /// Owner only. Leaves the pool: pulls up to `max` into cash and stops earning. Scheduled payments go on from cash.
    pub fn leave_pool(e: Env, max: i128) -> Result<i128, Error> {
        keep_alive(&e);
        let c = config(&e);
        c.owner.require_auth();
        if max < 0 {
            return Err(Error::BadAmount);
        }
        e.storage().instance().set(&Key::Earning, &false);
        Ok(if max == 0 { 0 } else { from_pool(&e, &c, max) })
    }

    /// Owner only. Starts earning again after `leave_pool`.
    pub fn resume(e: Env) {
        keep_alive(&e);
        let c = config(&e);
        c.owner.require_auth();
        e.storage().instance().set(&Key::Earning, &true);
        put_to_work(&e, &c);
    }

    pub fn status(e: Env) -> Status {
        let c = config(&e);
        Status { plans: plans(&e), cash: cash(&e, &c), needed: needed(&e, &c), earning: earning(&e), config: c }
    }

    /// When the plan's next payment is due.
    pub fn due(e: Env, id: u32) -> Result<u64, Error> {
        let all = plans(&e);
        Ok(next_due(&all.get(find(&all, id)?).unwrap()))
    }
}

fn config(e: &Env) -> Config {
    e.storage().instance().get(&Key::Config).unwrap()
}

fn plans(e: &Env) -> Vec<Plan> {
    e.storage().instance().get(&Key::Plans).unwrap()
}

fn earning(e: &Env) -> bool {
    e.storage().instance().get(&Key::Earning).unwrap()
}

/// Everything lives in instance storage, so one bump keeps the whole vault readable for months.
fn keep_alive(e: &Env) {
    e.storage().instance().extend_ttl(60 * DAY_LEDGERS, 120 * DAY_LEDGERS);
}

fn find(all: &Vec<Plan>, id: u32) -> Result<u32, Error> {
    all.iter().position(|p| p.id == id).map(|i| i as u32).ok_or(Error::NoPlan)
}

fn next_due(p: &Plan) -> u64 {
    match p.repeat {
        Repeat::Once => p.first_due,
        Repeat::Monthly => calendar::add_months(p.first_due, p.paid),
        Repeat::Days(n) => p.first_due + p.paid as u64 * n as u64 * calendar::DAY,
    }
}

fn cash(e: &Env, c: &Config) -> i128 {
    token::Client::new(e, &c.token).balance(&e.current_contract_address())
}

/// The next payment of every plan that falls due inside the window.
fn needed(e: &Env, c: &Config) -> i128 {
    let until = e.ledger().timestamp().saturating_add(c.window);
    plans(e).iter().filter(|p| next_due(p) <= until).fold(0i128, |sum, p| sum.saturating_add(p.amount))
}

fn raise_cash(e: &Env, c: &Config, amount: i128) -> Result<(), Error> {
    let have = cash(e, c);
    // Blend caps a withdrawal at the position without failing, so check what really arrived.
    if have < amount && have + from_pool(e, c, amount - have) < amount {
        return Err(Error::NotEnough);
    }
    Ok(())
}

/// Returns what arrived, measured by balance.
fn from_pool(e: &Env, c: &Config, amount: i128) -> i128 {
    let before = cash(e, c);
    let me = e.current_contract_address();
    BlendClient::new(e, &c.pool).submit(&me, &me, &me, &request(e, c, WITHDRAW, amount));
    cash(e, c) - before
}

fn put_to_work(e: &Env, c: &Config) -> i128 {
    let before = cash(e, c);
    let spare = before - needed(e, c);
    if spare <= 0 || !earning(e) {
        return 0;
    }
    let me = e.current_contract_address();
    e.authorize_as_current_contract(vec![
        e,
        InvokerContractAuthEntry::Contract(SubContractInvocation {
            context: ContractContext {
                contract: c.token.clone(),
                fn_name: Symbol::new(e, "transfer"),
                args: (me.clone(), c.pool.clone(), spare).into_val(e),
            },
            sub_invocations: vec![e],
        }),
    ]);
    // A frozen pool must not block funding: on failure the money simply stays here.
    let _ = BlendClient::new(e, &c.pool).try_submit(&me, &me, &me, &request(e, c, SUPPLY, spare));
    before - cash(e, c)
}

fn request(e: &Env, c: &Config, request_type: u32, amount: i128) -> Vec<Request> {
    vec![e, Request { address: c.token.clone(), amount, request_type }]
}

#[cfg(test)]
mod test;

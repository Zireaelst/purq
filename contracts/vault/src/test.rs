#![cfg(test)]
extern crate std;
use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger as _, MockAuth, MockAuthInvoke},
    token::{StellarAssetClient, TokenClient},
};

/// Stand-in for Blend with the behaviours the vault depends on: withdrawals are capped at the position without failing,
/// fail when the pool lacks cash, and supplies fail while frozen. The real pool is covered by the testnet script.
#[contract]
struct MockPool;
#[contractimpl]
impl MockPool {
    pub fn submit(e: Env, from: Address, spender: Address, to: Address, requests: Vec<Request>) -> Val {
        spender.require_auth();
        let s = e.storage().instance();
        for r in requests.iter() {
            let t = TokenClient::new(&e, &r.address);
            let pos: i128 = s.get(&from).unwrap_or(0);
            if r.request_type == SUPPLY {
                assert!(!s.has(&true), "frozen");
                t.transfer(&spender, e.current_contract_address(), &r.amount);
                s.set(&from, &(pos + r.amount));
            } else {
                let out = r.amount.min(pos);
                t.transfer(&e.current_contract_address(), &to, &out);
                s.set(&from, &(pos - out));
            }
        }
        ().into_val(&e)
    }
    pub fn freeze(e: Env) {
        e.storage().instance().set(&true, &true);
    }
    pub fn position(e: Env, who: Address) -> i128 {
        e.storage().instance().get(&who).unwrap_or(0)
    }
    pub fn lend_out(e: Env, asset: Address, to: Address, amount: i128) {
        TokenClient::new(&e, &asset).transfer(&e.current_contract_address(), &to, &amount);
    }
}

const NOW: u64 = 1_800_000_000;
const WINDOW: u64 = 3 * calendar::DAY;

struct T {
    e: Env,
    vault: VaultClient<'static>,
    pool: MockPoolClient<'static>,
    token: TokenClient<'static>,
    owner: Address,
    payee: Address,
}

fn setup() -> T {
    let e = Env::default();
    e.mock_all_auths();
    e.ledger().set_timestamp(NOW);
    let [owner, payee, admin] = [(); 3].map(|_| Address::generate(&e));
    let asset = e.register_stellar_asset_contract_v2(admin).address();
    StellarAssetClient::new(&e, &asset).mint(&owner, &1_000);
    let pool = e.register(MockPool, ());
    let vault = e.register(Vault, VaultArgs::__constructor(&owner, &asset, &pool, &WINDOW));
    T { vault: VaultClient::new(&e, &vault), pool: MockPoolClient::new(&e, &pool), token: TokenClient::new(&e, &asset), owner, payee, e }
}

impl T {
    fn at(&self, t: u64) {
        self.e.ledger().set_timestamp(t);
    }
    fn invested(&self) -> i128 {
        self.pool.position(&self.vault.address)
    }
}

#[test]
fn money_works_until_the_due_date_then_arrives_in_full_without_any_signature() {
    let t = setup();
    let due = NOW + 30 * calendar::DAY;
    t.vault.fund(&t.owner, &1_000);
    let id = t.vault.schedule(&t.payee, &400, &due, &Repeat::Once, &1);
    assert_eq!((t.vault.status().cash, t.invested()), (0, 1_000));

    t.e.set_auths(&[]); // from here on nobody signs anything
    t.at(due - 1);
    assert_eq!(t.vault.try_pay(&id, &0), Err(Ok(Error::NotDue)));
    t.at(due);
    t.vault.pay(&id, &0);
    assert_eq!((t.token.balance(&t.payee), t.invested()), (400, 600));
    assert_eq!(t.vault.try_pay(&id, &0), Err(Ok(Error::NoPlan)));
}

#[test]
fn a_retry_cannot_pay_twice_or_pay_the_next_month_early() {
    let t = setup();
    let due = NOW + 10 * calendar::DAY;
    t.vault.fund(&t.owner, &1_000);
    let id = t.vault.schedule(&t.payee, &100, &due, &Repeat::Monthly, &3);
    // Three months late: every payment is overdue, and each number still pays exactly once.
    t.at(due + 100 * calendar::DAY);
    t.vault.pay(&id, &0);
    assert_eq!(t.vault.try_pay(&id, &0), Err(Ok(Error::WrongNumber)));
    assert_eq!(t.vault.try_pay(&id, &2), Err(Ok(Error::WrongNumber)));
    t.vault.pay(&id, &1);
    t.vault.pay(&id, &2);
    assert_eq!(t.vault.try_pay(&id, &3), Err(Ok(Error::NoPlan)));
    assert_eq!(t.token.balance(&t.payee), 300);
}

#[test]
fn monthly_and_daily_plans_move_to_the_right_next_date() {
    let t = setup();
    t.vault.fund(&t.owner, &1_000);
    let jan31 = 1_801_389_600;
    let monthly = t.vault.schedule(&t.payee, &1, &jan31, &Repeat::Monthly, &12);
    let weekly = t.vault.schedule(&t.payee, &1, &jan31, &Repeat::Days(7), &4);
    t.at(jan31);
    t.vault.pay(&monthly, &0);
    t.vault.pay(&weekly, &0);
    assert_eq!(t.vault.due(&monthly), 1_803_808_800); // 28 February
    assert_eq!(t.vault.due(&weekly), jan31 + 7 * calendar::DAY);
    assert_eq!(t.vault.try_pay(&monthly, &1), Err(Ok(Error::NotDue)));
}

#[test]
fn a_short_balance_pays_nothing_and_stays_due() {
    let t = setup();
    t.vault.fund(&t.owner, &300);
    let id = t.vault.schedule(&t.payee, &400, &(NOW + 1), &Repeat::Once, &1);
    t.at(NOW + 1);
    assert_eq!(t.vault.try_pay(&id, &0), Err(Ok(Error::NotEnough)));
    assert_eq!((t.token.balance(&t.payee), t.invested(), t.vault.status().plans.len()), (0, 300, 1));
    t.vault.fund(&t.owner, &100);
    t.vault.pay(&id, &0);
    assert_eq!(t.token.balance(&t.payee), 400);
}

#[test]
fn preparing_early_saves_the_payment_when_the_pool_is_dry_on_payday() {
    let t = setup();
    let due = NOW + 30 * calendar::DAY;
    t.vault.fund(&t.owner, &1_000);
    let id = t.vault.schedule(&t.payee, &400, &due, &Repeat::Once, &1);
    assert_eq!(t.vault.try_prepare(&i128::MAX), Err(Ok(Error::NothingToDo))); // too early
    t.at(due - WINDOW);
    assert_eq!(t.vault.prepare(&150), 150);
    assert_eq!(t.vault.prepare(&i128::MAX), 250);
    assert_eq!(t.vault.try_prepare(&i128::MAX), Err(Ok(Error::NothingToDo)));
    assert_eq!(t.vault.try_invest(), Err(Ok(Error::NothingToDo))); // nobody can push it back
    t.pool.lend_out(&t.token.address, &t.owner, &600); // borrowers take every last coin
    t.at(due);
    t.vault.pay(&id, &0);
    assert_eq!(t.token.balance(&t.payee), 400);
}

#[test]
fn a_dry_pool_delays_an_unprepared_payment_but_does_not_lose_it() {
    let t = setup();
    t.vault.fund(&t.owner, &1_000);
    let id = t.vault.schedule(&t.payee, &400, &(NOW + 1), &Repeat::Once, &1);
    t.pool.lend_out(&t.token.address, &t.owner, &1_000);
    t.at(NOW + 1);
    assert!(t.vault.try_pay(&id, &0).is_err());
    assert_eq!(t.vault.status().plans.get(0).unwrap().paid, 0);
    t.token.transfer(&t.owner, &t.pool.address, &1_000);
    t.vault.pay(&id, &0);
    assert_eq!(t.token.balance(&t.payee), 400);
}

#[test]
fn a_frozen_pool_does_not_block_funding_or_payments() {
    let t = setup();
    t.pool.freeze();
    t.vault.fund(&t.owner, &500);
    assert_eq!((t.vault.status().cash, t.invested()), (500, 0));
    let id = t.vault.schedule(&t.payee, &500, &(NOW + 1), &Repeat::Once, &1);
    t.at(NOW + 1);
    t.vault.pay(&id, &0);
    assert_eq!(t.token.balance(&t.payee), 500);
}

#[test]
fn leaving_the_pool_keeps_payments_going_until_the_owner_resumes() {
    let t = setup();
    t.vault.fund(&t.owner, &900);
    assert_eq!(t.vault.leave_pool(&(i64::MAX as i128)), 900);
    t.vault.fund(&t.owner, &100);
    assert_eq!(t.vault.try_invest(), Err(Ok(Error::NothingToDo)));
    assert_eq!((t.vault.status().cash, t.invested()), (1_000, 0));
    t.vault.resume();
    assert_eq!((t.vault.status().cash, t.invested()), (0, 1_000));
    t.vault.withdraw(&1_000);
    assert_eq!(t.token.balance(&t.owner), 1_000);
}

#[test]
fn only_the_owner_can_change_plans_or_take_money() {
    let t = setup();
    t.vault.fund(&t.owner, &1_000);
    let id = t.vault.schedule(&t.payee, &1, &(NOW + 1), &Repeat::Once, &1);
    let thief = Address::generate(&t.e);
    t.e.set_auths(&[]);
    let attempts: [(&str, Vec<Val>); 5] = [
        ("schedule", (thief.clone(), 9i128, NOW + 1, Repeat::Once, 1u32).into_val(&t.e)),
        ("cancel", (id,).into_val(&t.e)),
        ("withdraw", (9i128,).into_val(&t.e)),
        ("leave_pool", (9i128,).into_val(&t.e)),
        ("resume", ().into_val(&t.e)),
    ];
    for (name, args) in attempts {
        // The thief signs the exact call; it still is not the owner's signature.
        t.e.mock_auths(&[MockAuth { address: &thief, invoke: &MockAuthInvoke { contract: &t.vault.address, fn_name: name, args: args.clone(), sub_invokes: &[] } }]);
        let r = t.e.try_invoke_contract::<Val, soroban_sdk::Error>(&t.vault.address, &Symbol::new(&t.e, name), args);
        assert!(r.is_err(), "{name} worked without the owner");
    }
    assert_eq!((t.vault.status().plans.len(), t.invested()), (1, 1_000));
}

#[test]
fn cancelled_plans_never_pay_and_bad_input_is_refused() {
    let t = setup();
    t.vault.fund(&t.owner, &1_000);
    let id = t.vault.schedule(&t.payee, &100, &(NOW + 1), &Repeat::Once, &1);
    t.vault.cancel(&id);
    t.at(NOW + 1);
    assert_eq!(t.vault.try_pay(&id, &0), Err(Ok(Error::NoPlan)));

    let later = NOW + 9;
    let bad = |amount: i128, due: u64, r: Repeat, n: u32| t.vault.try_schedule(&t.payee, &amount, &due, &r, &n).unwrap_err().unwrap();
    assert_eq!(bad(0, later, Repeat::Once, 1), Error::BadAmount);
    assert_eq!(bad(1, NOW, Repeat::Once, 1), Error::BadSchedule);
    assert_eq!(bad(1, u64::MAX, Repeat::Once, 1), Error::BadSchedule);
    assert_eq!(bad(1, later, Repeat::Once, 2), Error::BadSchedule);
    assert_eq!(bad(1, later, Repeat::Monthly, 0), Error::BadSchedule);
    assert_eq!(bad(1, later, Repeat::Days(0), 2), Error::BadSchedule);
    assert_eq!(t.vault.try_fund(&t.owner, &-1), Err(Ok(Error::BadAmount)));
    assert_eq!(t.vault.try_withdraw(&-1), Err(Ok(Error::BadAmount)));
    for _ in 0..MAX_PLANS {
        t.vault.schedule(&t.payee, &1, &later, &Repeat::Once, &1);
    }
    assert_eq!(bad(1, later, Repeat::Once, 1), Error::TooManyPlans);
}

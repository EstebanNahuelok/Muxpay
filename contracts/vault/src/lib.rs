//! Muxpay vault: a merchant's deposit account.
//!
//! Customers pay SEP-41 tokens to `W...` addresses of this contract (CAP-84). The token
//! contract credits this contract and reports the muxed id in its `transfer` event, so
//! deposits need no code here. This contract only decides how funds leave:
//!
//! - the operator (a hot key) can sweep to the treasury and refund within a daily limit;
//! - the owner (a cold key) can withdraw anywhere and change the configuration.
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, Env,
    MuxedAddress,
};

const DAY_IN_SECONDS: u64 = 86_400;
const TTL_THRESHOLD: u32 = 518_400;
const TTL_EXTEND_TO: u32 = 1_555_200;

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Owner,
    Operator,
    Treasury,
    RefundLimit(Address),
    RefundSpent(Address),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    pub owner: Address,
    pub operator: Address,
    pub treasury: Address,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    InvalidAmount = 1,
    RefundLimitExceeded = 2,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Swept {
    #[topic]
    pub token: Address,
    pub to: Address,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Refunded {
    #[topic]
    pub token: Address,
    #[topic]
    pub ref_id: u64,
    pub to: Address,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Withdrawn {
    #[topic]
    pub token: Address,
    pub to: Address,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct OperatorChanged {
    pub operator: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct TreasuryChanged {
    pub treasury: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RefundLimitChanged {
    #[topic]
    pub token: Address,
    pub daily_limit: i128,
}

#[contract]
pub struct Vault;

#[contractimpl]
impl Vault {
    pub fn __constructor(env: Env, owner: Address, operator: Address, treasury: Address) {
        let storage = env.storage().instance();
        storage.set(&DataKey::Owner, &owner);
        storage.set(&DataKey::Operator, &operator);
        storage.set(&DataKey::Treasury, &treasury);
    }

    /// Moves `amount` of `token` to the treasury. Operator only.
    pub fn sweep(env: Env, token: Address, amount: i128) -> Result<(), Error> {
        authorize(&env, &DataKey::Operator);
        ensure_positive(amount)?;
        let treasury = role(&env, &DataKey::Treasury);
        pay(&env, &token, &MuxedAddress::from(&treasury), amount);
        Swept {
            token,
            to: treasury,
            amount,
        }
        .publish(&env);
        Ok(())
    }

    /// Returns `amount` of `token` to `to`, counted against the token's daily refund
    /// limit. `ref_id` is the muxed id of the deposit being refunded. Operator only.
    pub fn refund(
        env: Env,
        token: Address,
        to: MuxedAddress,
        amount: i128,
        ref_id: u64,
    ) -> Result<(), Error> {
        authorize(&env, &DataKey::Operator);
        ensure_positive(amount)?;
        let today = today(&env);
        let spent = spent_on(&env, &token, today)
            .checked_add(amount)
            .filter(|total| *total <= refund_limit(&env, &token))
            .ok_or(Error::RefundLimitExceeded)?;
        env.storage()
            .instance()
            .set(&DataKey::RefundSpent(token.clone()), &(today, spent));
        pay(&env, &token, &to, amount);
        Refunded {
            token,
            ref_id,
            to: to.address(),
            amount,
        }
        .publish(&env);
        Ok(())
    }

    /// Moves `amount` of `token` to any address. Owner only.
    pub fn withdraw(env: Env, token: Address, to: MuxedAddress, amount: i128) -> Result<(), Error> {
        authorize(&env, &DataKey::Owner);
        ensure_positive(amount)?;
        pay(&env, &token, &to, amount);
        Withdrawn {
            token,
            to: to.address(),
            amount,
        }
        .publish(&env);
        Ok(())
    }

    /// Replaces the operator. Owner only.
    pub fn set_operator(env: Env, operator: Address) {
        authorize(&env, &DataKey::Owner);
        env.storage().instance().set(&DataKey::Operator, &operator);
        OperatorChanged { operator }.publish(&env);
    }

    /// Replaces the treasury. Owner only.
    pub fn set_treasury(env: Env, treasury: Address) {
        authorize(&env, &DataKey::Owner);
        env.storage().instance().set(&DataKey::Treasury, &treasury);
        TreasuryChanged { treasury }.publish(&env);
    }

    /// Sets how much of `token` the operator may refund per UTC day. Zero disables
    /// refunds, which is the default. Owner only.
    pub fn set_refund_limit(env: Env, token: Address, daily_limit: i128) -> Result<(), Error> {
        authorize(&env, &DataKey::Owner);
        if daily_limit < 0 {
            return Err(Error::InvalidAmount);
        }
        env.storage()
            .instance()
            .set(&DataKey::RefundLimit(token.clone()), &daily_limit);
        RefundLimitChanged { token, daily_limit }.publish(&env);
        Ok(())
    }

    pub fn config(env: Env) -> Config {
        Config {
            owner: role(&env, &DataKey::Owner),
            operator: role(&env, &DataKey::Operator),
            treasury: role(&env, &DataKey::Treasury),
        }
    }

    pub fn refund_limit(env: Env, token: Address) -> i128 {
        refund_limit(&env, &token)
    }

    /// How much of `token` the operator can still refund today.
    pub fn refund_available(env: Env, token: Address) -> i128 {
        (refund_limit(&env, &token) - spent_on(&env, &token, today(&env))).max(0)
    }
}

fn role(env: &Env, key: &DataKey) -> Address {
    env.storage().instance().get(key).unwrap()
}

fn authorize(env: &Env, key: &DataKey) {
    role(env, key).require_auth();
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
}

fn ensure_positive(amount: i128) -> Result<(), Error> {
    if amount > 0 {
        Ok(())
    } else {
        Err(Error::InvalidAmount)
    }
}

fn pay(env: &Env, token: &Address, to: &MuxedAddress, amount: i128) {
    token::Client::new(env, token).transfer(&env.current_contract_address(), to, &amount);
}

fn today(env: &Env) -> u64 {
    env.ledger().timestamp() / DAY_IN_SECONDS
}

fn refund_limit(env: &Env, token: &Address) -> i128 {
    env.storage()
        .instance()
        .get(&DataKey::RefundLimit(token.clone()))
        .unwrap_or(0)
}

fn spent_on(env: &Env, token: &Address, day: u64) -> i128 {
    env.storage()
        .instance()
        .get::<_, (u64, i128)>(&DataKey::RefundSpent(token.clone()))
        .filter(|(spent_day, _)| *spent_day == day)
        .map_or(0, |(_, spent)| spent)
}

#[cfg(test)]
mod test;

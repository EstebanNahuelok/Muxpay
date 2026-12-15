extern crate std;

use soroban_sdk::{
    testutils::{
        Address as _, Events as _, Ledger as _, MockAuth, MockAuthInvoke, MuxedAddress as _,
    },
    token::{StellarAssetClient, TokenClient},
    xdr, Address, Env, Event as _, IntoVal, MuxedAddress, Val, Vec,
};

use crate::{
    Config, Error, OperatorChanged, RefundLimitChanged, Refunded, Swept, TreasuryChanged, Vault,
    VaultClient, Withdrawn,
};

const DAY: u64 = 86_400;

struct Fixture {
    env: Env,
    vault: VaultClient<'static>,
    token: TokenClient<'static>,
    owner: Address,
    operator: Address,
    treasury: Address,
    payer: Address,
}

fn setup() -> Fixture {
    let env = Env::default();
    env.ledger().set_timestamp(1_800_000_000);
    let owner = Address::generate(&env);
    let operator = Address::generate(&env);
    let treasury = Address::generate(&env);
    let payer = Address::generate(&env);
    let vault = env.register(Vault, (&owner, &operator, &treasury));
    let token = env
        .register_stellar_asset_contract_v2(Address::generate(&env))
        .address();
    env.mock_all_auths();
    StellarAssetClient::new(&env, &token).mint(&payer, &1_000);
    Fixture {
        vault: VaultClient::new(&env, &vault),
        token: TokenClient::new(&env, &token),
        env,
        owner,
        operator,
        treasury,
        payer,
    }
}

/// Pays `amount` to the vault's `W...` address with the given muxed id.
fn deposit(f: &Fixture, muxed_id: u64, amount: i128) {
    f.env.mock_all_auths();
    let to = MuxedAddress::new(&f.vault.address, muxed_id);
    f.token.transfer(&f.payer, &to, &amount);
}

/// Makes `signer` the only address that authorizes the next vault call.
fn sign_as(f: &Fixture, signer: &Address, fn_name: &str, args: impl IntoVal<Env, Vec<Val>>) {
    f.env.mock_auths(&[MockAuth {
        address: signer,
        invoke: &MockAuthInvoke {
            contract: &f.vault.address,
            fn_name,
            args: args.into_val(&f.env),
            sub_invokes: &[],
        },
    }]);
}

/// The `to_muxed_id` reported by the token's last transfer event.
fn last_muxed_id(f: &Fixture) -> Option<u64> {
    let events = f.env.events().all().filter_by_contract(&f.token.address);
    let xdr::ContractEventBody::V0(body) = &events.events().last()?.body;
    let xdr::ScVal::Map(Some(data)) = &body.data else {
        return None;
    };
    data.iter()
        .find_map(|entry| match (&entry.key, &entry.val) {
            (xdr::ScVal::Symbol(key), xdr::ScVal::U64(id))
                if key.0.to_utf8_string_lossy() == "to_muxed_id" =>
            {
                Some(*id)
            }
            _ => None,
        })
}

fn vault_events(f: &Fixture) -> soroban_sdk::testutils::ContractEvents {
    f.env.events().all().filter_by_contract(&f.vault.address)
}

#[test]
fn constructor_stores_roles() {
    let f = setup();
    assert_eq!(
        f.vault.config(),
        Config {
            owner: f.owner.clone(),
            operator: f.operator.clone(),
            treasury: f.treasury.clone(),
        }
    );
}

#[test]
fn deposit_to_muxed_address_credits_vault_and_reports_id() {
    let f = setup();
    deposit(&f, 1001, 400);
    assert_eq!(last_muxed_id(&f), Some(1001));
    deposit(&f, 1002, 100);
    assert_eq!(last_muxed_id(&f), Some(1002));
    assert_eq!(f.token.balance(&f.vault.address), 500);
}

#[test]
fn deposit_to_plain_address_reports_no_id() {
    let f = setup();
    f.token.transfer(&f.payer, &f.vault.address, &400);
    assert_eq!(last_muxed_id(&f), None);
    assert_eq!(f.token.balance(&f.vault.address), 400);
}

#[test]
fn operator_sweeps_to_treasury() {
    let f = setup();
    deposit(&f, 1, 500);
    sign_as(&f, &f.operator, "sweep", (&f.token.address, 300i128));
    f.vault.sweep(&f.token.address, &300);
    assert_eq!(
        vault_events(&f),
        [Swept {
            token: f.token.address.clone(),
            to: f.treasury.clone(),
            amount: 300,
        }
        .to_xdr(&f.env, &f.vault.address)]
    );
    assert_eq!(f.token.balance(&f.treasury), 300);
    assert_eq!(f.token.balance(&f.vault.address), 200);
}

#[test]
fn only_operator_sweeps() {
    let f = setup();
    deposit(&f, 1, 500);
    let attacker = Address::generate(&f.env);
    for signer in [&f.owner, &attacker] {
        sign_as(&f, signer, "sweep", (&f.token.address, 300i128));
        assert!(f.vault.try_sweep(&f.token.address, &300).is_err());
    }
    assert_eq!(f.token.balance(&f.vault.address), 500);
}

#[test]
fn sweep_rejects_bad_amounts() {
    let f = setup();
    deposit(&f, 1, 500);
    for amount in [0i128, -1] {
        sign_as(&f, &f.operator, "sweep", (&f.token.address, amount));
        assert_eq!(
            f.vault.try_sweep(&f.token.address, &amount),
            Err(Ok(Error::InvalidAmount))
        );
    }
    sign_as(&f, &f.operator, "sweep", (&f.token.address, 501i128));
    assert!(f.vault.try_sweep(&f.token.address, &501).is_err());
    assert_eq!(f.token.balance(&f.vault.address), 500);
}

#[test]
fn refunds_are_disabled_by_default() {
    let f = setup();
    deposit(&f, 1, 500);
    let to = MuxedAddress::from(&f.payer);
    sign_as(
        &f,
        &f.operator,
        "refund",
        (&f.token.address, &to, 1i128, 1u64),
    );
    assert_eq!(
        f.vault.try_refund(&f.token.address, &to, &1, &1),
        Err(Ok(Error::RefundLimitExceeded))
    );
}

#[test]
fn refund_respects_daily_limit_and_resets() {
    let f = setup();
    deposit(&f, 1, 500);
    let token = &f.token.address;
    let to = MuxedAddress::from(&f.payer);
    let refund = |amount: i128| {
        sign_as(&f, &f.operator, "refund", (token, &to, amount, 1u64));
        f.vault.try_refund(token, &to, &amount, &1)
    };

    sign_as(&f, &f.owner, "set_refund_limit", (token, 150i128));
    f.vault.set_refund_limit(token, &150);
    assert_eq!(f.vault.refund_limit(token), 150);

    assert_eq!(refund(100), Ok(Ok(())));
    assert_eq!(f.vault.refund_available(token), 50);
    assert_eq!(refund(60), Err(Ok(Error::RefundLimitExceeded)));
    assert_eq!(refund(50), Ok(Ok(())));
    assert_eq!(refund(1), Err(Ok(Error::RefundLimitExceeded)));

    f.env.ledger().with_mut(|ledger| ledger.timestamp += DAY);
    assert_eq!(f.vault.refund_available(token), 150);
    assert_eq!(refund(150), Ok(Ok(())));
    assert_eq!(f.token.balance(&f.vault.address), 200);
    assert_eq!(f.token.balance(&f.payer), 800);
}

#[test]
fn refund_to_muxed_address_reports_ids() {
    let f = setup();
    deposit(&f, 42, 500);
    let token = &f.token.address;
    sign_as(&f, &f.owner, "set_refund_limit", (token, 500i128));
    f.vault.set_refund_limit(token, &500);

    let to = MuxedAddress::new(&f.payer, 77);
    sign_as(&f, &f.operator, "refund", (token, &to, 120i128, 42u64));
    f.vault.refund(token, &to, &120, &42);

    assert_eq!(last_muxed_id(&f), Some(77));
    assert_eq!(
        vault_events(&f),
        [Refunded {
            token: token.clone(),
            ref_id: 42,
            to: f.payer.clone(),
            amount: 120,
        }
        .to_xdr(&f.env, &f.vault.address)]
    );
}

#[test]
fn only_operator_refunds() {
    let f = setup();
    deposit(&f, 1, 500);
    let token = &f.token.address;
    sign_as(&f, &f.owner, "set_refund_limit", (token, 500i128));
    f.vault.set_refund_limit(token, &500);

    let attacker = Address::generate(&f.env);
    let to = MuxedAddress::from(&attacker);
    for signer in [&f.owner, &attacker] {
        sign_as(&f, signer, "refund", (token, &to, 100i128, 1u64));
        assert!(f.vault.try_refund(token, &to, &100, &1).is_err());
    }
    assert_eq!(f.token.balance(&f.vault.address), 500);
}

#[test]
fn only_owner_withdraws() {
    let f = setup();
    deposit(&f, 1, 500);
    let token = &f.token.address;
    let recipient = Address::generate(&f.env);
    let to = MuxedAddress::from(&recipient);

    sign_as(&f, &f.operator, "withdraw", (token, &to, 500i128));
    assert!(f.vault.try_withdraw(token, &to, &500).is_err());

    sign_as(&f, &f.owner, "withdraw", (token, &to, 500i128));
    f.vault.withdraw(token, &to, &500);
    assert_eq!(
        vault_events(&f),
        [Withdrawn {
            token: token.clone(),
            to: recipient.clone(),
            amount: 500,
        }
        .to_xdr(&f.env, &f.vault.address)]
    );
    assert_eq!(f.token.balance(&recipient), 500);
}

#[test]
fn owner_rotates_operator_and_treasury() {
    let f = setup();
    deposit(&f, 1, 500);
    let token = &f.token.address;
    let new_operator = Address::generate(&f.env);
    let new_treasury = Address::generate(&f.env);

    sign_as(&f, &f.owner, "set_operator", (&new_operator,));
    f.vault.set_operator(&new_operator);
    assert_eq!(
        vault_events(&f),
        [OperatorChanged {
            operator: new_operator.clone()
        }
        .to_xdr(&f.env, &f.vault.address)]
    );

    sign_as(&f, &f.owner, "set_treasury", (&new_treasury,));
    f.vault.set_treasury(&new_treasury);
    assert_eq!(
        vault_events(&f),
        [TreasuryChanged {
            treasury: new_treasury.clone()
        }
        .to_xdr(&f.env, &f.vault.address)]
    );

    sign_as(&f, &f.operator, "sweep", (token, 500i128));
    assert!(f.vault.try_sweep(token, &500).is_err());

    sign_as(&f, &new_operator, "sweep", (token, 500i128));
    f.vault.sweep(token, &500);
    assert_eq!(f.token.balance(&new_treasury), 500);
    assert_eq!(f.token.balance(&f.treasury), 0);
}

#[test]
fn only_owner_changes_configuration() {
    let f = setup();
    let token = &f.token.address;
    let attacker = Address::generate(&f.env);
    for signer in [&f.operator, &attacker] {
        sign_as(&f, signer, "set_operator", (&attacker,));
        assert!(f.vault.try_set_operator(&attacker).is_err());
        sign_as(&f, signer, "set_treasury", (&attacker,));
        assert!(f.vault.try_set_treasury(&attacker).is_err());
        sign_as(&f, signer, "set_refund_limit", (token, 1_000i128));
        assert!(f.vault.try_set_refund_limit(token, &1_000).is_err());
    }
    assert_eq!(f.vault.config().operator, f.operator);
    assert_eq!(f.vault.config().treasury, f.treasury);
    assert_eq!(f.vault.refund_limit(token), 0);
}

#[test]
fn refund_limit_is_validated_and_reported() {
    let f = setup();
    let token = &f.token.address;
    sign_as(&f, &f.owner, "set_refund_limit", (token, -1i128));
    assert_eq!(
        f.vault.try_set_refund_limit(token, &-1),
        Err(Ok(Error::InvalidAmount))
    );

    sign_as(&f, &f.owner, "set_refund_limit", (token, 250i128));
    f.vault.set_refund_limit(token, &250);
    assert_eq!(
        vault_events(&f),
        [RefundLimitChanged {
            token: token.clone(),
            daily_limit: 250,
        }
        .to_xdr(&f.env, &f.vault.address)]
    );
}

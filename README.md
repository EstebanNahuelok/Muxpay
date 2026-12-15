# Muxpay (working title)

Memo-less deposits for Stellar contract accounts. One vault contract per merchant, unlimited
`W...` deposit addresses (muxed contract addresses, CAP-84, Protocol 30), automatic
reconciliation from SAC transfer events, and sweeps that can only go to the treasury.

Built for Stellar Hacks: Full Orbit (December 14-29, 2026).

## Status

Work in progress.

| Part | State |
| --- | --- |
| Vault contract (`contracts/vault`) | Done, 14 unit tests, deployed on testnet. Unaudited. |
| Feasibility script (`scripts/spike.py`) | Done |
| Reconciliation backend (Django) | Not started |
| Merchant panel and checkout (React) | Not started |
| One-command end-to-end demo | Not started |

## How it works

1. A merchant deploys a vault with three roles: owner (cold key), operator (hot key) and
   treasury.
2. Each invoice or customer gets a `W...` address: the vault's `C...` address plus a 64-bit
   id. Creating one needs no transaction.
3. The payer sends a normal token `transfer` to the `W...` address. The token contract
   credits the vault and reports the id as `to_muxed_id` in its event.
4. The operator can only sweep to the treasury and refund within a daily limit set by the
   owner (zero by default). The owner can withdraw anywhere and rotate the other roles.

## Vault contract

| Function | Who | What |
| --- | --- | --- |
| `sweep(token, amount)` | operator | Sends funds to the treasury |
| `refund(token, to, amount, ref_id)` | operator | Refunds within the token's daily limit |
| `withdraw(token, to, amount)` | owner | Sends funds anywhere |
| `set_operator`, `set_treasury`, `set_refund_limit` | owner | Configuration |
| `config`, `refund_limit`, `refund_available` | anyone | Read-only |

## How to run

The feasibility script needs Python 3.10 or later and no secrets; it funds a throwaway
testnet account with friendbot.

```sh
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt   # Windows
# .venv/bin/python -m pip install -r requirements.txt     # macOS / Linux
.venv/Scripts/python scripts/spike.py CDKOD7DVXJ4FECCFR23FZ3Q4XDMFEFQU3Y5FL4HSYS7P3SZNOI5ABU6Z 1001
```

The contract needs Rust (stable) and Stellar CLI 30.0.1 or later.

```sh
cargo test
stellar contract build
```

A prebuilt copy is in `contracts/wasm/muxpay_vault.wasm`.

## Testnet evidence

Vault: `CDKOD7DVXJ4FECCFR23FZ3Q4XDMFEFQU3Y5FL4HSYS7P3SZNOI5ABU6Z`
(wasm hash `d8d79bd6bd1501f20320f58474261d7ded2758e0e63f2134088f69488486d9c7`)

| Step | Transaction |
| --- | --- |
| Deploy | `d99c23e01d01fc8ecbac0f06b774fdcc0fe4900dc0998c909390f421e877f3b7` |
| 5 XLM paid to the vault's `W...` address, id 1001 | `b0c01bc26fd655e8ee169a3a62016ceb93e1f06c43f297126ab315335a58a006` |
| Operator sweeps 3 XLM to the treasury | `d0e5aaeae6363741c4745aacf7e97107ddedc1ac5e8479ab65953e206506948b` |
| Owner sets a 2 XLM daily refund limit | `d4ed996d8046eade4ededb5b4ca6c7ae369e35384c1c18fde7e6fd58756813a6` |
| Operator refunds 1 XLM for id 1001 | `ac826ad54ff24cbaa26aee49e23719a4a0dbee0ba604f6d46c7f43cf2e3f4d69` |

Testnet resets wipe these; the demo script (planned) will redeploy.

# Muxpay (working title)

Memo-less deposits for Stellar contract accounts. One vault contract per merchant, unlimited
`W...` deposit addresses (muxed contract addresses, CAP-84, Protocol 30), automatic
reconciliation from chain events, and sweeps that can only go to the treasury.

Built for Stellar Hacks: Full Orbit (December 14-29, 2026).

## Who it is for

Exchanges, ramps and merchants that hold customer funds in a contract account. A contract
call cannot carry a memo, so until Protocol 30 they had no way to tell deposits apart
without one contract per customer or a relayer in front. With a `W...` address the id
travels inside the address, so the payer has nothing to forget.

## How it works

1. A merchant deploys a vault with three roles: owner (cold key), operator (hot key) and
   treasury.
2. Each invoice or customer gets a `W...` address: the vault's `C...` address plus a 64-bit
   id. Creating one needs no transaction.
3. The payer sends a normal token `transfer` to the `W...` address. The token contract
   credits the vault and reports the id as `to_muxed_id` in its event.
4. Muxpay reads those events and builds the book: paid, partial, overpaid, pending,
   expired, refunded, plus deposits that match no invoice.
5. The operator can only sweep to the treasury and refund within a daily limit set by the
   owner (zero by default). The owner can withdraw anywhere and rotate the other roles.

## How to run

Requires Python 3.10 or later. No secrets and no Rust toolchain: every account is new and
funded by friendbot, and the contract is prebuilt in `contracts/wasm/`.

```sh
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt   # Windows
.venv/Scripts/python -m muxpay.demo
# macOS / Linux: use .venv/bin/python instead
```

The demo takes about 90 seconds on testnet. It deploys a vault, creates four invoices,
makes five payments (exact, short, over, without id, unknown id), prints the book rebuilt
from chain events, sweeps, refunds, and prints an explorer link for every transaction. It
exits non-zero if any result differs from what this README says.

## Status

| Part | State |
| --- | --- |
| Vault contract (`contracts/vault`) | Done. 14 unit tests. Unaudited, testnet only. |
| Reconciliation library (`muxpay/`) | Done. 37 unit tests. |
| End-to-end demo (`python -m muxpay.demo`) | Done |
| Backend API and event watcher (Django) | Not started |
| Merchant panel and checkout (React) | Not started |

Known limits: the demo keeps invoices in memory; the public RPC keeps about a week of
events, so a real deployment must persist them (planned in the backend); only XLM has been
exercised on testnet, although the code takes any SEP-41 token.

## Vault contract

| Function | Who | What |
| --- | --- | --- |
| `sweep(token, amount)` | operator | Sends funds to the treasury |
| `refund(token, to, amount, ref_id)` | operator | Refunds within the token's daily limit |
| `withdraw(token, to, amount)` | owner | Sends funds anywhere |
| `set_operator`, `set_treasury`, `set_refund_limit` | owner | Configuration |
| `config`, `refund_limit`, `refund_available` | anyone | Read-only |

## Development

```sh
.venv/Scripts/python -m pip install -r requirements-dev.txt
.venv/Scripts/python -m pytest
.venv/Scripts/python -m ruff check .
```

The contract needs Rust (stable) and Stellar CLI 30.0.1 or later.

```sh
cargo test
stellar contract build
```

## Testnet evidence

Wasm hash: `d8d79bd6bd1501f20320f58474261d7ded2758e0e63f2134088f69488486d9c7`

Demo run of December 15, 2026, vault
`CAMXKM5FIYHIVG37AI7DB2VYA4MHGKS6KPKWFZXJQ4CKJE6VQT4O5HN6`:

| Step | Transaction |
| --- | --- |
| 10 XLM to invoice 1001 (exact) | `ffbaa857976819420db0270e079416d2250df717d2a4d88dfd42acd3e8156dd7` |
| 4 XLM to invoice 1002 (short) | `07767d87a5851d0280d5a0d942d1c963d207b91b3c3e0fa91582c68283bdd169` |
| 12 XLM to invoice 1003 (over) | `e9e13e633c796f0cc322c5c1ecf0141043618e6eda895c63eef7ebf961f35c49` |
| 3 XLM to the plain `C...` address | `e46e005d5490f9aab8ae78e9eff20dd44ab85187064add8d09d836695dfffa96` |
| 1 XLM to an id nobody issued | `5773d471cd8dc8903c2572d57b61dac3bff627865eefe290e49f8755a3cc0ae0` |
| Operator sweeps 20 XLM | `709dc4bc51a5fc49dfc150229562e8f96e02217298aa620eaa560a19e6d12c1b` |
| Owner sets a 5 XLM daily refund limit | `c74fd7f3550625f97867f2806ff917bee4a9ec40bac379b21282f95ae0f46b27` |
| Operator refunds 2 XLM on invoice 1003 | `cbe2853406fb433c6e7375d934f63111671e5ed6b4011372d8b6b7fedf079e2f` |

Look them up at `https://stellar.expert/explorer/testnet/tx/<hash>`. A testnet reset wipes
them; run the demo again for fresh ones.

## License

MIT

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
| Reconciliation library (`muxpay/`) | Done. 42 unit tests. |
| End-to-end demo (`python -m muxpay.demo`) | Done |
| Backend API, event watcher and webhooks (`backend/`) | Done. 56 unit tests, exercised on testnet. |
| Merchant panel and checkout (`frontend/`) | Done with a test account, checked in a browser on testnet. Signing with the Varial wallet is implemented but untested. |

Known limits: the backend serves one merchant and one vault; sweeps and refunds are signed
by the merchant's own keys, never by the server; a payment that matches no invoice is listed
but cannot be refunded from the panel yet; if the watcher is off
for longer than the RPC keeps events (about a week), deposits in the gap are missed and it
says so; only XLM has been exercised on testnet, although the code takes any SEP-41 token.

## Backend

A self-hosted server for one merchant. It never holds keys: it creates invoices, reads
the chain and tells you what got paid.

```sh
cp backend/.env.example backend/.env
.venv/Scripts/python backend/manage.py migrate
.venv/Scripts/python backend/manage.py runserver      # terminal 1: API on port 8000
.venv/Scripts/python backend/manage.py watch          # terminal 2: reads the chain
.venv/Scripts/python -m muxpay.api_demo               # terminal 3: end-to-end check
```

`muxpay.api_demo` deploys and registers a vault if the server has none, creates three
invoices through the API, pays them on testnet (exact, short, over, plus one payment with
no id) and waits until the watcher has marked each one.

| Endpoint | Access | What |
| --- | --- | --- |
| `GET /api/vault/` | public | Vault, network and accepted assets |
| `PUT /api/vault/` | API key | Registers the vault (`contract_id`, optional `start_ledger`) |
| `POST /api/invoices/` | API key | Creates an invoice (`amount`, `asset`, `description`, `expires_at`) |
| `GET /api/invoices/`, `GET /api/invoices/<id>/` | API key | Invoices with status, amounts and deposits |
| `GET /api/deposits/unmatched/` | API key | Deposits with no id, an unknown id or the wrong asset |
| `GET /api/pay/<id>/` | public | What a payer needs: address, amount, status |

Send the key in the `X-Api-Key` header. Amounts are decimal strings in asset units.

With `MUXPAY_WEBHOOK_URL` set, every status change is POSTed as `invoice.updated`, signed
in `X-Muxpay-Signature` (`sha256=` plus the HMAC-SHA256 of the body with
`MUXPAY_WEBHOOK_SECRET`). Failed deliveries are retried on the next sync.

## Panel and checkout

A React app for the merchant (the panel) and the payer (the checkout page). It needs
Node 22.12 or later, and the server and watcher from the previous section running.

```sh
cd frontend
npm install
npm run dev        # http://localhost:5173
```

1. Open http://localhost:5173 and enter the API key (`change-me` if you copied
   `.env.example`).
2. Choose "Use a test account". It creates a throwaway testnet account in the browser, so
   no wallet is needed. "Connect Varial" uses the wallet extension instead.
3. Choose "Use a new test treasury", then "Create vault". The panel deploys the contract
   and registers it with the server.
4. The "Getting started" guide shows the next step. Create an invoice and open its payment
   link. "Pay with a test account" pays it; the panel marks it paid a few seconds later.
5. Back in the panel, under "Money in the vault": send the funds to the treasury, set a daily
   refund limit ("Change daily limit"), and refund a payment from the invoice's details. The
   owner can also point the vault at another treasury with "Change".

The interface is in English and Spanish.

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
cd frontend && npm run typecheck && npm test && npm run build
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

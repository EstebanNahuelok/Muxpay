# Muxpay

Every invoice gets its own Stellar deposit address. All the money lands in one vault.

A business that takes crypto usually shares one address with every customer and asks each
payer to type a reference (the memo). When someone forgets it, the money arrives and nobody
knows whose it is. Muxpay gives each invoice a unique `W...` address on a single vault
contract, reads the chain, and marks each invoice paid, short or over by itself.

It uses muxed contract addresses (CAP-84), which arrived with Stellar Protocol 30.

Built for Stellar Hacks: Full Orbit. All of it was written during the submission period,
which opened on December 14, 2026; the first commit is from that day. Testnet only; the contract has
not been audited.

## Who it is for

Exchanges, ramps and merchants that hold customer funds in a contract account. A contract
call cannot carry a memo, so until Protocol 30 they needed one contract per customer or a
relayer in front to tell deposits apart. With a `W...` address the id travels inside the
address, so the payer has nothing to forget.

## Try it online

https://muxpay-taog.onrender.com

Choose "Try the demo" and follow the steps under "The web app" below; no wallet or sign-up is
needed. It runs on Render's free plan, so if it has been idle the first load can take about a
minute. If it is down, run it locally:

## How to run

There are two ways. Both use Stellar testnet with accounts created on the spot and funded by
friendbot, so there are no secrets to set and no wallet to install.

### 1. The demo in a terminal (about 90 seconds)

Needs Python 3.10 or later. Nothing else: the contract is prebuilt in `contracts/wasm/`.

```sh
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt     # Windows
.venv/Scripts/python -m muxpay.demo
```

On macOS or Linux use `.venv/bin/python` instead of `.venv/Scripts/python`.

The demo deploys a vault, creates four invoices, makes five payments (exact, short, over,
without an id, with an id nobody issued), rebuilds the book from chain events, sends funds to
the treasury, refunds, and prints an explorer link for every transaction. It exits non-zero
if any result differs from what this README says.

### 2. The web app (panel and checkout)

Needs the Python setup above plus Node 22.12 or later.

```sh
.venv/Scripts/python run.py
```

Then open http://localhost:5173. `run.py` creates `backend/.env`, prepares a local SQLite
database, installs the web packages on the first run, and starts three processes: the API,
the watcher that reads the chain, and the web app. Ctrl+C stops them.

What to do in the browser:

1. On the landing page choose "Try the demo".
2. Choose "Use a test account". It creates a throwaway testnet account in the browser.
   ("Connect Varial" uses the wallet extension instead; see Status.)
3. Choose "Use a new test treasury", then "Create vault". This deploys the contract and
   takes under a minute.
4. Create an invoice and open its payment link. "Pay with a test account" pays it. Back in
   the panel, the invoice turns to "Paid" a few seconds later without anyone telling Muxpay
   which payment it was.
5. Under "Money in the vault": send the funds to the treasury, set a daily refund limit, and
   refund a payment from the invoice's details. The owner can also change the treasury.

The interface is in English and Spanish.

If you prefer to start the three processes yourself:

```sh
cp backend/.env.example backend/.env
.venv/Scripts/python backend/manage.py migrate
.venv/Scripts/python backend/manage.py runserver      # terminal 1: API on port 8000
.venv/Scripts/python backend/manage.py watch          # terminal 2: reads the chain
cd frontend && npm install && npm run dev             # terminal 3: http://localhost:5173
```

With the first two running, `.venv/Scripts/python -m muxpay.api_demo` checks the server end
to end: it deploys and registers a vault, creates three invoices through the API, pays them
on testnet and waits until the watcher has marked each one.

### Hosting it

`render.yaml` deploys the whole thing to Render's free plan as one Docker web service (web
app, API and watcher) plus a Postgres database: New > Blueprint, pick the repository, Apply.
This is how the instance above runs. On the free plan the service sleeps after 15 idle
minutes and takes about a minute to wake, and the free database expires 30 days after it is
created.

## How it works

1. A merchant deploys a vault with three roles: owner (the key kept safe), operator (the
   everyday key) and treasury (where the money goes).
2. Each invoice gets a `W...` address: the vault's `C...` address plus a 64-bit id. Creating
   one needs no transaction.
3. The payer sends a normal token `transfer` to the `W...` address. The token contract
   credits the vault and reports the id as `to_muxed_id` in its event.
4. Muxpay reads those events and builds the book: paid, partial, overpaid, pending, expired,
   refunded, plus deposits that match no invoice.
5. The operator can only send funds to the treasury and refund within a daily limit set by
   the owner (zero by default). The owner can withdraw anywhere and change the other roles.

```text
Payer's wallet
   |  token transfer to W(vault, invoice id)
Stellar (Protocol 30) emits an event with to_muxed_id
   |
Watcher (backend/manage.py watch) stores the event
   |
API (Django) computes each invoice's status
   |
Panel and checkout (React)        Operator or owner signs in their own wallet
```

## Status

| Part | State |
| --- | --- |
| Vault contract (`contracts/vault`) | Done. 14 unit tests. Unaudited, testnet only. |
| Reconciliation library (`muxpay/`) | Done. 62 unit tests. |
| Terminal demo (`python -m muxpay.demo`) | Done. Last run on testnet: December 28, 2026. |
| API, event watcher and webhooks (`backend/`) | Done. 73 unit tests, exercised on testnet. Webhooks are covered by tests only, not tried against a real receiver. |
| Landing, panel and checkout (`frontend/`) | Done with a test account, checked in a browser on testnet. The invoice list has status filters, search, a date range and paging. 66 unit tests cover amounts, the list filter, routing and the two translations. |
| Signing with the Varial wallet | Tried by hand on the hosted instance on December 28, 2026: connecting, creating a vault, paying an invoice ([transaction](https://stellar.expert/explorer/testnet/tx/09897b25d9f71ea114de12cc5ac4d339f2ef567e26ab72b4337327a42f92604d)) and sending funds to the treasury. Refunding with Varial was not tried. |

Known limits:

- The server never holds keys. Everything that moves money is signed by the merchant.
- Registering a vault returns an access key that opens its book. The panel keeps it in the
  browser; lose it and the book cannot be opened again (the funds are unaffected, since the
  owner's wallet controls them). Whoever registers a vault first gets its key.
- A payment that matches no invoice is listed but cannot be refunded from the panel yet.
- If the watcher is off for longer than the RPC keeps events (about a week), deposits in the
  gap are missed, and it says so.
- Only XLM has been exercised on testnet, although the code takes any SEP-41 token.

## How it is tested

215 automated tests, none of which needs the network:

| Suite | Tests | What it proves |
| --- | --- | --- |
| Contract (`cargo test`) | 14 | Each role can do only what it should. Every test signs as one account, so it shows who was allowed, not just that the call worked. |
| Library (`pytest tests/`) | 62 | Addresses, event parsing and the matching of payments to invoices. |
| Server (`pytest tests/backend/`) | 73 | The API, one vault never seeing another's book, the watcher resuming after failures, webhooks, rate limits. |
| Web app (`npm test`) | 66 | Amount arithmetic without rounding, the invoice filter, routing, and that both languages have the same texts. |

Two scripts check the real thing on testnet and exit non-zero on any mismatch:
`python -m muxpay.demo` (contract and library) and `python -m muxpay.api_demo` (server and
watcher; `--url` points it at any instance, including the hosted one). Both passed on
December 28, 2026, the second one against the hosted instance.

The panel and the checkout were driven by hand in a browser on testnet: creating a vault,
invoicing, paying, sending to the treasury, changing the treasury, setting a refund limit,
refunding within it and being refused above it.

Hostile input the tests cover: any contract can emit an event that looks like a payment to
your vault. A payment in a token the invoice did not ask for is listed apart and never marks
an invoice paid; an event with a malformed payload is set aside instead of stopping the
watcher; and registering vaults is rate limited per client.

## API

One server can hold many vaults. Registering a vault returns the key that opens its book;
send it in the `X-Api-Key` header. Amounts are decimal strings in asset units.

| Endpoint | Access | What |
| --- | --- | --- |
| `GET /api/network/` | public | Network, RPC URL and the assets known by code |
| `POST /api/vaults/` | public | Registers a deployed vault (`contract_id`, optional `start_ledger`); returns `api_key` once |
| `GET /api/vault/` | vault key | The vault and how far its events have been read |
| `POST /api/invoices/` | vault key | Creates an invoice (`amount`, `asset`, `description`, `expires_at`) |
| `GET /api/invoices/`, `GET /api/invoices/<id>/` | vault key | Invoices with status, amounts and deposits |
| `GET /api/deposits/unmatched/` | vault key | Deposits with no id, an unknown id or the wrong asset |
| `GET /api/pay/<vault>/<id>/` | public | What a payer needs: address, amount, status |

With `MUXPAY_WEBHOOK_URL` set, every status change is POSTed as `invoice.updated`, signed in
`X-Muxpay-Signature` (`sha256=` plus the HMAC-SHA256 of the body with
`MUXPAY_WEBHOOK_SECRET`). Failed deliveries are retried on the next sync.

Environment variables (all optional except the first; see `backend/.env.example`):
`DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS`, `MUXPAY_DATABASE`,
`MUXPAY_RPC_URL`, `MUXPAY_WEBHOOK_URL`, `MUXPAY_WEBHOOK_SECRET`.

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
.venv/Scripts/python -m ruff check . && .venv/Scripts/python -m ruff format --check .
cd frontend && npm run typecheck && npm test && npm run build
```

The contract needs Rust (stable) and Stellar CLI 30.0.1 or later.

```sh
cargo test
stellar contract build
```

## Testnet evidence

Wasm hash: `d8d79bd6bd1501f20320f58474261d7ded2758e0e63f2134088f69488486d9c7`

Demo run of December 28, 2026, vault
`CB2IROF6U7LCOZYDJT6QHXDW7VVTJENIJJFD5DYO3PNE77XUSBI7DRKC`:

| Step | Transaction |
| --- | --- |
| 10 XLM to invoice 1001 (exact) | `967f14b6746a7f0d3fa2f8ca4e0a991f0b5253711e4d5a1d8f9c60109d9998eb` |
| 4 XLM to invoice 1002 (short) | `a46e448dc1e2c59204cf41f886e34c2192d2aee44ec5f48eb0185a4f5b75fd67` |
| 12 XLM to invoice 1003 (over) | `591a56300aeb2ea9396b423dcce54d8197c0da453f9ae08a625a5b7a990fc80f` |
| 3 XLM to the plain `C...` address | `1cb1e42ff37ff85ac75d477a9f566043acbeb97b3d54fee844d48917efbc9ec6` |
| 1 XLM to an id nobody issued | `2df8e21414e374e5451113cb158b127836e2b2edfee3814bd918a944d73cc8c9` |
| Operator sends 20 XLM to the treasury | `14be6598b401b5caa0ad0b6f4d04777e6aa65b6af3a7026444114c312022b91c` |
| Owner sets a 5 XLM daily refund limit | `fc1b45fd0b3c1a7e13f74ff0bba42e9edc490b91c2cd5f081b4e399473f8c427` |
| Operator refunds 2 XLM on invoice 1003 | `233f1c6d449417ad8b52b5f4168eb7a684ddfab30d90e19450c40c30e54c49b0` |

Look them up at `https://stellar.expert/explorer/testnet/tx/<hash>`. A testnet reset wipes
them; run the demo again for fresh ones.

## License

MIT. The work is original. It uses these third-party packages under their own licenses:
`stellar-sdk`, `@stellar/stellar-sdk`, `@stellar/varial-sdk`, `soroban-sdk` and `requests`
(Apache-2.0); Django, Django REST framework and `dj-database-url` (BSD-3-Clause); React,
Vite and WhiteNoise (MIT); `qrcode.react` (ISC); `psycopg` (LGPL-3.0, used unmodified as a
library); gunicorn (MIT); and the Unbounded and Atkinson Hyperlegible typefaces (SIL Open
Font License 1.1).

# Agent instructions

Hackathon project for Stellar Hacks: Full Orbit. The deadline was extended from December 29, 2026
to January 1, 2027; the countdown on the DoraHacks page is the official clock.
Judges clone and run the repo, so every claim in the README must be reproducible.

## Layout

- `muxpay/` — Python library: `addresses`, `reconcile` (pure), `events`, `chain` (testnet client), `demo`
- `backend/` — Django REST server: `billing/book.py` (ingest, sync), `views.py`, `webhooks.py`,
  `management/commands/watch.py`. It imports `muxpay`; `manage.py` adds the repo root to `sys.path`
- `tests/` — pytest for the library and the backend (`tests/backend/`); no network access.
  `tests/factories.py` builds RPC events
- `scripts/spike.py` — the day-1 feasibility check
- `contracts/vault/` — Soroban vault contract and its tests
- `contracts/wasm/` — prebuilt wasm, so the demo needs no Rust toolchain; rebuild and copy after contract changes
- `frontend/` — React + Vite + TypeScript: `src/lib/chain.ts` (all chain calls), `signer.ts`
  (Varial wallet or a browser test account), `api.ts`, `i18n.tsx` (English and Spanish),
  `pages/Landing.tsx` (`/`), `pages/Panel.tsx` (`/app`: setup), `pages/Book.tsx` (vault,
  invoices), `pages/Checkout.tsx` (`/pay/<vault>/<id>`). Routing is `parseRoute` in `lib/routes.ts`; the invoice list filter is `lib/invoices.ts`
- `run.py` — starts the API, the watcher and the web app together
- `Dockerfile`, `start.sh`, `render.yaml` — one container for Render: the built web app served
  by Django (WhiteNoise, `server/urls.py` falls back to `index.html`), gunicorn, and the watcher
  in the background. `DATABASE_URL` selects Postgres; without it the server uses SQLite
- `PRODUCT.md` — who the product is for and its constraints; `DESIGN.md` — the visual system.
  Read both before UI work

## Versions

Both testnet and mainnet run Protocol 30.

- Python `stellar-sdk==17.0.1` (17.0.2 was under a week old when pinned; revisit later)
- Django 6.1.4, Django REST framework 3.18.3
- Frontend: React 19.3.1, Vite 8.4.2, TypeScript 6.0.3, `@stellar/stellar-sdk` 17.4.0,
  `@stellar/varial-sdk` 7.0.0 (Varial is the new name of the Freighter wallet)
- Soroban Rust SDK `30.0.0`, Stellar CLI `30.0.1`, Rust stable with target `wasm32v1-none`

## Commands

```sh
.venv/Scripts/python -m pip install -r requirements-dev.txt
.venv/Scripts/python -m pytest
.venv/Scripts/python -m ruff check . && .venv/Scripts/python -m ruff format --check .
.venv/Scripts/python -m muxpay.demo      # end to end on testnet, about 90 seconds
```

Everything for the web app at once: `.venv/Scripts/python run.py`, then http://localhost:5173.

Backend (needs `backend/.env`, copied from `backend/.env.example`):

```sh
.venv/Scripts/python backend/manage.py migrate
.venv/Scripts/python backend/manage.py runserver
.venv/Scripts/python backend/manage.py watch [--once]
.venv/Scripts/python -m muxpay.api_demo   # needs the two above running
.venv/Scripts/python backend/manage.py makemigrations billing   # after model changes
```

Frontend (from `frontend/`; the dev server proxies `/api` to Django on port 8000):

```sh
npm install
npm run dev         # http://localhost:5173
npm run typecheck && npm test && npm run build
```

`muxpay.demo` is the judges' entry point and doubles as the end-to-end test: it exits
non-zero on any mismatch. Run it after changing the contract, `events.py` or `chain.py`.

Contracts (from the repo root, which is the Cargo workspace):

```sh
stellar contract build      # never plain `cargo build --target wasm32v1-none`
cargo test
cargo fmt --all -- --check
cargo clippy --all-targets
stellar contract deploy --wasm target/wasm32v1-none/release/muxpay_vault.wasm --source-account muxpay-dev --network testnet \n  -- --owner <G...> --operator <G...> --treasury <G...>
```

## Local environment (Windows dev machine)

- Rust uses the `x86_64-pc-windows-gnu` host because MSVC Build Tools are not installed.
- In shells opened before the install, add the tools to PATH first:
  `export PATH="$USERPROFILE/.cargo/bin:/c/Program Files (x86)/Stellar CLI:$PATH"`
- Testnet identities (stored by the CLI outside the repo): `muxpay-dev` (owner),
  `muxpay-operator`, `muxpay-treasury`.
- The Cargo workspace lists `contracts/vault` only: `contracts/wasm` holds the prebuilt
  binary and is not a crate.

## Muxed contract addresses (CAP-84)

- Build a `W...` address in Python with
  `StrKey.encode_muxed_contract(StrKey.decode_contract(c) + muxed_id.to_bytes(8, "big"))`.
  `stellar_sdk.strkey.MuxedContract` is in the SDK docs on `main` but not in 17.0.1.
- Only the SAC `transfer` (and `mint`) destination accepts a `W...` address. `balance(W...)`
  fails with `Error(Value, UnexpectedType)`.
- The transfer event has the plain `C...` address in its `to` topic. The id is in the event
  data: `{amount, to_muxed_id}`. A transfer to a plain address has a bare `i128` as data.
- A muxed address cannot be a contract storage key.
- Public RPC keeps about a week of events, so persist them.
- RPC can lag a few seconds behind a confirmed transaction; poll `getEvents` instead of
  reading once (see `load_book` in `muxpay/demo.py`).

## RPC events

- `getEvents` scans about 10,000 ledgers per request and can return an empty page whose
  cursor still advances. Page until the cursor's ledger reaches `latestLedger`
  (`Testnet.event_pages`); never stop at the first empty page.
- Busy ranges fail with `-32001` (processing limit); the same request passes on retry.
- A cursor or start ledger older than the retention window fails with `-32600`.

## Backend conventions

- Amounts and muxed ids use `BigIntegerTextField` (decimal text): u64 and i128 overflow
  SQLite integers. In JSON, amounts are decimal strings and u64 ids are strings.
- Invoice status is computed on read by `muxpay.reconcile`, never stored. Only
  `notified_status` is stored, to send each webhook once.
- The server holds no keys. Anything that moves funds is signed by the merchant's wallet.
- One server holds many vaults. `POST /api/vaults/` registers a deployed vault and returns
  its access key once; only its SHA-256 is stored (`Vault.key_hash`). `HasVaultKey` resolves
  the `X-Api-Key` header to `request.vault`, and every query goes through that vault.
- A refund's `ref_id` names what it pays back. If it names an invoice of the same token it
  counts for that invoice; otherwise `reconcile` spreads it over unmatched deposits of that
  token and id, oldest first. Payments without an id use `NO_ID_REF` (0).
- Invoices are numbered per vault (`Invoice.number`, from `Vault.next_invoice`); the number
  is the muxed id. Never use `Invoice.pk` as the id.
- The watcher reads a vault on every cycle while someone looked at it in the last five
  minutes (`Vault.touch`), and every 30 minutes otherwise.
- Changing a model means regenerating the single migration only while nothing is deployed;
  after a deploy, add migrations.
- `parse_event` trusts nothing about an event's shape: any contract can emit a `transfer`
  to a vault. Malformed events return None; a real deposit with a non-u64 id is kept without
  id. The watcher also catches any error per vault, so one vault cannot stall the rest.
- `POST /api/vaults/` is throttled per client (`billing/throttles.py`, 30 an hour).
- Tests use `server.test_settings` and fake the chain client (`FakeNet`); patch `testnet`
  in the module that calls it (`billing.views`, `billing.management.commands.watch`).

## Frontend conventions

- Every user-facing string goes through `t()` with a key in both dictionaries of
  `src/lib/i18n.tsx`; the `es` dictionary is typed against `en`, so a missing key fails
  the typecheck.
- Amounts are decimal strings from the API and `bigint` stroops on chain; convert only
  with `src/lib/amounts.ts`. Never use `Number` for amounts.
- All transactions go through `Chain.submit` with a `Signer`. Test accounts keep their
  secret in `localStorage` and are for testnet only.
- Buttons for sweep, refund and limit are enabled only when the connected account holds
  the role the contract will ask for.
- Design tokens live at the top of `src/styles.css`. One dark theme ("deep space, violet");
  `index.html` fixes `data-theme="dark"`. The violet-to-magenta gradient only on things you
  can press, sky only for "live" and the current step, coral only for amounts still owed and
  errors. No modals: forms open inline. DESIGN.md records the visual system.
- The panel keeps the vault's access key in `localStorage` (`muxpay.vaultKey`); a 403 from
  `/api/vault/` forgets it.
- Absolutely positioned children (such as `.visually-hidden`) need a positioned ancestor
  inside scroll containers, or they widen the page.
- Verify UI changes in a real browser against testnet: run the server, the watcher and
  `npm run dev`, then drive the flow in README "Panel and checkout".
- The Varial wallet path cannot be exercised headless; say so when reporting.

## Contract tests

- Authorize vault calls with `sign_as(&f, signer, fn_name, args)` instead of
  `mock_all_auths`, so each test proves which role signed.
- Soroban writes `test_snapshots/`; they are gitignored.

## Rules

- No secrets in the repo. Demo scripts fund throwaway accounts with friendbot.
- Testnet only; the contract is unaudited.
- State in the README what is finished and what is mocked.

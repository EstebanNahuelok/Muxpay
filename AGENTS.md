# Agent instructions

Hackathon project for Stellar Hacks: Full Orbit. Deadline: December 29, 2026, 20:00 UTC.
Judges clone and run the repo, so every claim in the README must be reproducible.

## Layout

- `muxpay/` — Python library: `addresses`, `reconcile` (pure), `events`, `chain` (testnet client), `demo`
- `tests/` — pytest for the library; no network access
- `scripts/spike.py` — the day-1 feasibility check
- `contracts/vault/` — Soroban vault contract and its tests
- `contracts/wasm/` — prebuilt wasm, so the demo needs no Rust toolchain; rebuild and copy after contract changes
- `backend/` — Django REST reconciliation service (planned)
- `frontend/` — React merchant panel and checkout (planned)

## Versions

Both testnet and mainnet run Protocol 30.

- Python `stellar-sdk==17.0.1` (17.0.2 was under a week old when pinned; revisit later)
- Soroban Rust SDK `30.0.0`, Stellar CLI `30.0.1`, Rust stable with target `wasm32v1-none`

## Commands

```sh
.venv/Scripts/python -m pip install -r requirements-dev.txt
.venv/Scripts/python -m pytest
.venv/Scripts/python -m ruff check . && .venv/Scripts/python -m ruff format --check .
.venv/Scripts/python -m muxpay.demo      # end to end on testnet, about 90 seconds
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
- Current testnet vault: `CDKOD7DVXJ4FECCFR23FZ3Q4XDMFEFQU3Y5FL4HSYS7P3SZNOI5ABU6Z`.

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

## Contract tests

- Authorize vault calls with `sign_as(&f, signer, fn_name, args)` instead of
  `mock_all_auths`, so each test proves which role signed.
- Soroban writes `test_snapshots/`; they are gitignored.

## Rules

- No secrets in the repo. Demo scripts fund throwaway accounts with friendbot.
- Testnet only; the contract is unaudited.
- State in the README what is finished and what is mocked.

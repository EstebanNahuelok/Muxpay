# Agent instructions

Hackathon project for Stellar Hacks: Full Orbit. Deadline: December 29, 2026, 20:00 UTC.
Judges clone and run the repo, so every claim in the README must be reproducible.

## Layout

- `scripts/` — Python scripts that run against testnet (`spike.py` today, `demo.py` later)
- `contracts/vault/` — Soroban vault contract (planned)
- `backend/` — Django REST reconciliation service (planned)
- `frontend/` — React merchant panel and checkout (planned)

## Versions

Both testnet and mainnet run Protocol 30.

- Python `stellar-sdk==17.0.1` (17.0.2 was under a week old when pinned; revisit later)
- Soroban Rust SDK `30.0.0`, Stellar CLI `30.0.1`, Rust stable with target `wasm32v1-none`

## Commands

```sh
.venv/Scripts/python -m pip install -r requirements.txt
.venv/Scripts/python scripts/spike.py [CONTRACT_ID] [MUXED_ID]
```

Contracts (from the Cargo workspace root, once it exists):

```sh
stellar contract build      # never plain `cargo build --target wasm32v1-none`
cargo test
stellar contract deploy --wasm target/wasm32v1-none/release/<name>.wasm --source-account muxpay-dev --network testnet
```

## Local environment (Windows dev machine)

- Rust uses the `x86_64-pc-windows-gnu` host because MSVC Build Tools are not installed.
- In shells opened before the install, add the tools to PATH first:
  `export PATH="$USERPROFILE/.cargo/bin:/c/Program Files (x86)/Stellar CLI:$PATH"`
- Testnet identity for deploys: `muxpay-dev` (stored by the CLI outside the repo).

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

## Rules

- No secrets in the repo. Demo scripts fund throwaway accounts with friendbot.
- Testnet only; the contract is unaudited.
- State in the README what is finished and what is mocked.

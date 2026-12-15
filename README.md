# Muxpay (working title)

Memo-less deposits for Stellar contract accounts. One vault contract per merchant, unlimited
`W...` deposit addresses (muxed contract addresses, CAP-84, Protocol 30), automatic
reconciliation from SAC transfer events, and sweeps that can only go to the treasury.

Built for Stellar Hacks: Full Orbit (December 14-29, 2026).

## Status

Work in progress. What exists today:

- `scripts/spike.py`: feasibility check. Pays XLM to a `W...` address on testnet and reads
  `to_muxed_id` back from the transfer event.

Not built yet: vault contract, reconciliation backend (Django), merchant panel and checkout
(React), end-to-end demo.

## How to run

Requires Python 3.10 or later. No secrets needed; the script funds a throwaway testnet
account with friendbot.

```sh
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt   # Windows
# .venv/bin/python -m pip install -r requirements.txt     # macOS / Linux
.venv/Scripts/python scripts/spike.py
```

## Testnet evidence

| What | Reference |
| --- | --- |
| Payment to a `W...` address of a deployed contract, muxed id 1001 | tx `ce0d41137ea6d217efdf63e1e87da45edc02074755fc7893fdc16c9b1b9d8d04` |
| Destination contract (toolchain check, hello-world) | `CAWQLIFDRMCN7HHS2ZGX6ZQYKN7YBI3MOB445DDEEWT7KKDQMPC3CXAG` |

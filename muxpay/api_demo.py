"""Demo of the backend against testnet: invoices created through the API get paid on
chain, and the watcher marks them without anyone telling it which payment is which.

Needs the server and the watcher running (see the README):

    python backend/manage.py runserver
    python backend/manage.py watch

Run: python -m muxpay.api_demo [--url http://127.0.0.1:8000] [--key change-me]
"""

import argparse
import os
import sys
import time

import requests
from stellar_sdk import Keypair, scval

from .chain import NATIVE_TOKEN, Testnet, tx_url

XLM = 10_000_000
EXPECTED = {"exact": "paid", "short": "partial", "over": "overpaid"}
PAYMENTS = {"exact": 10 * XLM, "short": 4 * XLM, "over": 12 * XLM}


class Api:
    def __init__(self, url: str, key: str):
        self.url = url.rstrip("/")
        self.headers = {"X-Api-Key": key}

    def call(self, method: str, path: str, body: dict | None = None):
        response = requests.request(method, f"{self.url}{path}", json=body, headers=self.headers, timeout=120)
        if not response.ok:
            raise SystemExit(f"{method} {path} -> {response.status_code}: {response.text}")
        return response.json()


def pay(net: Testnet, payer: Keypair, to: str, amount: int) -> str:
    args = [scval.to_address(payer.public_key), scval.to_address(to), scval.to_int128(amount)]
    return net.invoke(payer, NATIVE_TOKEN, "transfer", args)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--url", default="http://127.0.0.1:8000")
    parser.add_argument("--key", default=os.environ.get("MUXPAY_API_KEY", "change-me"))
    options = parser.parse_args()
    api, net = Api(options.url, options.key), Testnet()

    vault = api.call("GET", "/api/vault/")["contract_id"]
    if vault is None:
        print("== No vault registered: deploying one")
        owner, operator, treasury = (net.funded_account() for _ in range(3))
        vault = net.deploy_vault(owner, operator.public_key, treasury.public_key)
        api.call("PUT", "/api/vault/", {"contract_id": vault})
    print(f"   vault {vault}")

    print("== Invoices created through the API")
    invoices = {
        name: api.call("POST", "/api/invoices/", {"amount": "10", "asset": "XLM", "description": f"demo: {name}"})
        for name in EXPECTED
    }
    for name, invoice in invoices.items():
        print(f"   #{invoice['id']} {name:<6}{invoice['deposit_address']}")

    print("== Payments on chain")
    payer = net.funded_account()
    for name, invoice in invoices.items():
        tx_hash = pay(net, payer, invoice["deposit_address"], PAYMENTS[name])
        print(f"   {PAYMENTS[name] // XLM} XLM to #{invoice['id']}  {tx_url(tx_hash)}")
    print(f"   3 XLM to the plain address  {tx_url(pay(net, payer, vault, 3 * XLM))}")

    print("== Waiting for the watcher")
    statuses, unmatched = {}, []
    for _ in range(45):
        statuses = {name: api.call("GET", f"/api/invoices/{i['id']}/")["status"] for name, i in invoices.items()}
        unmatched = [d for d in api.call("GET", "/api/deposits/unmatched/") if d["sender"] == payer.public_key]
        if statuses == EXPECTED and len(unmatched) == 1:
            break
        time.sleep(2)
    for name, invoice in invoices.items():
        ok = statuses[name] == EXPECTED[name]
        print(f"   [{'ok' if ok else 'FAIL'}] #{invoice['id']} {name}: {statuses[name]}")
    reasons = [d["reason"] for d in unmatched]
    print(f"   [{'ok' if reasons == ['no_id'] else 'FAIL'}] payment without id set aside: {reasons}")

    if statuses != EXPECTED or len(unmatched) != 1:
        print("\nFAILED: is `python backend/manage.py watch` running?")
        return 1
    print("\nOK: the watcher matched every payment to its invoice")
    return 0


if __name__ == "__main__":
    sys.exit(main())

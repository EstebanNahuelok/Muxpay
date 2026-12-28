import time
from datetime import timedelta

import requests
from django.core.management.base import BaseCommand
from django.db.models import Q
from django.utils import timezone
from stellar_sdk.exceptions import SorobanRpcErrorResponse

from billing.book import current_book, sync
from billing.chain import testnet
from billing.models import Vault
from billing.webhooks import notify_changes

RPC_INVALID_REQUEST = -32600
RETENTION_MARGIN = 200
# A vault someone looked at this recently is read on every cycle; the rest, this often.
WATCHED_FOR = timedelta(minutes=5)
IDLE_EVERY = timedelta(minutes=30)


def due_vaults(everything: bool):
    if everything:
        return Vault.objects.all()
    now = timezone.now()
    return Vault.objects.filter(
        Q(synced_at__isnull=True) | Q(seen_at__gt=now - WATCHED_FOR) | Q(synced_at__lt=now - IDLE_EVERY)
    )


class Command(BaseCommand):
    help = "Reads every vault's events from the chain into the database and sends webhooks."

    def add_arguments(self, parser):
        parser.add_argument("--once", action="store_true", help="Sync every vault to the tip once and exit.")
        parser.add_argument("--interval", type=float, default=5, help="Seconds between syncs.")

    def handle(self, *args, once: bool, interval: float, **options):
        net = testnet()
        while True:
            vaults = list(due_vaults(everything=once))
            if once and not vaults:
                self.stdout.write("no vault registered yet")
            for vault in vaults:
                try:
                    self.cycle(net, vault)
                except (requests.RequestException, SorobanRpcErrorResponse) as e:
                    self.stderr.write(f"{vault.contract_id}: sync failed, will retry: {e}")
                except Exception as e:  # noqa: BLE001
                    # Whatever went wrong with this vault must not stop the others being read.
                    self.stderr.write(f"{vault.contract_id}: sync failed, will retry: {type(e).__name__}: {e}")
            if once:
                return
            try:
                time.sleep(interval)
            except KeyboardInterrupt:
                return

    def cycle(self, net, vault: Vault) -> None:
        try:
            added = sync(net, vault)
        except SorobanRpcErrorResponse as e:
            if e.code != RPC_INVALID_REQUEST or not vault.cursor:
                raise
            # The cursor fell out of the RPC's retention window (about a week). Events in
            # between are gone from this RPC; resume from the oldest ledger it still has.
            oldest = net.server.get_health().oldest_ledger + RETENTION_MARGIN
            self.stderr.write(
                f"{vault.contract_id}: cursor too old for this RPC; deposits before ledger {oldest} may be missing"
            )
            vault.cursor, vault.start_ledger = "", oldest
            vault.save(update_fields=["cursor", "start_ledger"])
            added = sync(net, vault)
        sent = notify_changes(current_book(vault), vault)
        if added or sent:
            self.stdout.write(f"{vault.contract_id}: {added} new events, {sent} webhooks sent")

from types import SimpleNamespace

import pytest
from stellar_sdk.exceptions import SorobanRpcErrorResponse

from muxpay import chain
from muxpay.chain import RPC_PROCESSING_LIMIT, cursor_ledger


def cursor_at(ledger: int) -> str:
    return f"{(ledger << 32) | 0xFFFFFFFF:019d}-4294967295"


class FakeServer:
    """Replays scripted getEvents responses and records the requests."""

    def __init__(self, *responses):
        self.responses = list(responses)
        self.requests = []

    def get_events(self, **kwargs):
        self.requests.append(kwargs)
        response = self.responses.pop(0)
        if isinstance(response, Exception):
            raise response
        return response


def page(events, ledger, latest=300):
    return SimpleNamespace(events=events, cursor=cursor_at(ledger), latest_ledger=latest)


def net_with(*responses):
    net = chain.Testnet.__new__(chain.Testnet)
    net.server = FakeServer(*responses)
    return net


def test_cursor_ledger_reads_the_ledger_from_a_real_cursor():
    assert cursor_ledger("0026867996848816127-4294967295") == 6255692
    assert cursor_ledger(cursor_at(123)) == 123


def test_events_keeps_paging_through_empty_pages_until_the_tip():
    net = net_with(page([], 100), page(["a"], 200), page(["b"], 300))
    assert net.events(50, []) == ["a", "b"]
    assert [r.get("start_ledger") for r in net.server.requests] == [50, None, None]
    assert [r.get("cursor") for r in net.server.requests] == [None, cursor_at(100), cursor_at(200)]


def test_event_pages_resumes_from_a_cursor():
    net = net_with(page(["a"], 300))
    assert [p.events for p in net.event_pages([], cursor=cursor_at(250))] == [["a"]]
    assert net.server.requests[0]["cursor"] == cursor_at(250)
    assert "start_ledger" not in net.server.requests[0]


def test_processing_limit_errors_are_retried(monkeypatch):
    monkeypatch.setattr(chain.time, "sleep", lambda seconds: None)
    busy = SorobanRpcErrorResponse(RPC_PROCESSING_LIMIT, "request exceeded processing limit threshold")
    net = net_with(busy, busy, page(["a"], 300))
    assert net.events(50, []) == ["a"]
    assert len(net.server.requests) == 3


def test_other_rpc_errors_are_not_retried(monkeypatch):
    monkeypatch.setattr(chain.time, "sleep", lambda seconds: None)
    net = net_with(SorobanRpcErrorResponse(-32600, "startLedger must be within the ledger range"))
    with pytest.raises(SorobanRpcErrorResponse):
        net.events(50, [])
    assert len(net.server.requests) == 1

#!/usr/bin/env python3
"""
FRCT v1 Pre-Trade Execution Gate starter (Python + Alpaca Paper).

Requires:
    pip install fahali-guard>=1.1.0

Observation and cryptographic pre-trade risk enforcement — not advice.
Fahali never holds broker credentials or custody.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.request

from fahali_guard import FahaliClearanceBlockedError, FahaliGuard, guard_gate_post_order

DEFAULT_GATE_URL = "https://mcp.fahaliai.com/gate/alpaca-paper"


def check_health(gate_url: str) -> dict:
    url = f"{gate_url.rstrip('/')}/health"
    req = urllib.request.Request(url, headers={"Accept": "application/json"}, method="GET")
    with urllib.request.urlopen(req, timeout=10.0) as resp:
        return {"status": resp.status, "url": url, "body": json.loads(resp.read().decode("utf-8"))}


def main() -> int:
    parser = argparse.ArgumentParser(description="Fahali FRCT Alpaca Paper starter")
    parser.add_argument("--check-health", action="store_true", help="Probe hosted Paper Gate /health and exit")
    parser.add_argument("--gate", default=os.environ.get("FAHALI_GATE_URL", DEFAULT_GATE_URL))
    parser.add_argument("--symbol", default="AAPL")
    parser.add_argument("--notional", type=float, default=10.0)
    parser.add_argument("--side", default="buy", choices=["buy", "sell"])
    parser.add_argument("--cancel", action="store_true", help="Immediately cancel accepted Alpaca Paper order")
    args = parser.parse_args()

    if args.check_health:
        print(json.dumps(check_health(args.gate), indent=2))
        return 0

    api_key = os.environ.get("FAHALI_API_KEY", "").strip()
    apca_id = os.environ.get("APCA_API_KEY_ID", "").strip()
    apca_secret = os.environ.get("APCA_API_SECRET_KEY", "").strip()
    if not api_key or not apca_id or not apca_secret:
        print("Set FAHALI_API_KEY, APCA_API_KEY_ID, and APCA_API_SECRET_KEY before submitting.", file=sys.stderr)
        return 1

    guard = FahaliGuard(api_key=api_key)
    try:
        status, body, decision = guard_gate_post_order(
            guard,
            gate_url=args.gate,
            path="/v2/orders",
            order_body={
                "symbol": args.symbol.upper(),
                "notional": str(args.notional),
                "side": args.side,
                "type": "market",
                "time_in_force": "day",
            },
            broker_headers={
                "APCA-API-KEY-ID": apca_id,
                "APCA-API-SECRET-KEY": apca_secret,
            },
            venue="alpaca_paper",
        )
    except FahaliClearanceBlockedError as exc:
        print(
            json.dumps(
                {
                    "blocked": True,
                    "code": exc.code,
                    "verdict": exc.verdict,
                    "checkpoint_id": exc.checkpoint_id,
                    "reasons": exc.reasons,
                },
                indent=2,
            ),
            file=sys.stderr,
        )
        return 2

    cancelled_status = None
    if args.cancel and 200 <= status < 300 and isinstance(body, dict) and body.get("id"):
        cancel_req = urllib.request.Request(
            f"https://paper-api.alpaca.markets/v2/orders/{body['id']}",
            headers={"APCA-API-KEY-ID": apca_id, "APCA-API-SECRET-KEY": apca_secret},
            method="DELETE",
        )
        with urllib.request.urlopen(cancel_req, timeout=10.0) as resp:
            cancelled_status = resp.status

    print(
        json.dumps(
            {
                "status": status,
                "verdict": decision.verdict,
                "jti": decision.jti,
                "approved_notional_usd": decision.approved_notional_usd,
                "order_id": body.get("id") if isinstance(body, dict) else None,
                "cancelled_status": cancelled_status,
            },
            indent=2,
        )
    )
    return 0 if 200 <= status < 300 else 1


if __name__ == "__main__":
    raise SystemExit(main())

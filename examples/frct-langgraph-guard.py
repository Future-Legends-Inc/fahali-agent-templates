"""
Drop-in LangGraph / CrewAI pre-trade FRCT risk clearance node.

Requires:
    pip install fahali-guard>=1.1.0

Observation and cryptographic pre-trade risk enforcement — not advice.
"""

from __future__ import annotations

import os
from typing import Any, Dict

from fahali_guard import FahaliClearanceBlockedError, FahaliGuard


def fahali_pretrade_gate(state: Dict[str, Any]) -> Dict[str, Any]:
    """
    Evaluate an agent's proposed trade against Fahali FRCT v1 before any broker tool runs.

    Expects `state` keys:
      - symbol (str, e.g. "AAPL" or "BTCUSDT")
      - notional_usd (float)
      - side (str, "buy" | "sell")
      - venue (str, default "alpaca_paper")
      - asset_class (str, optional: "equity" | "crypto")
      - max_slippage_bps (int, default 50)
    """
    api_key = os.environ.get("FAHALI_API_KEY", "").strip()
    if not api_key:
        return {
            **state,
            "frct_approved": False,
            "frct_verdict": "FAIL_CLOSED_ERROR",
            "frct_reasons": [{"code": "MISSING_FAHALI_API_KEY", "detail": "FAHALI_API_KEY is unset."}],
        }

    symbol = str(state["symbol"]).strip().upper()
    norm = symbol.replace("-", "").replace("/", "").replace("_", "")
    asset_class = state.get("asset_class") or (
        "crypto" if ("/" in symbol or norm.endswith(("USDT", "USDC", "USD", "PERP"))) else "equity"
    )
    guard = FahaliGuard(api_key=api_key, consume_at_venue_boundary=False)

    try:
        decision = guard.clear_order(
            venue=state.get("venue", "alpaca_paper"),
            asset_class=asset_class,
            symbols=[norm],
            notional_usd=float(state["notional_usd"]),
            side=state.get("side"),
            max_slippage_bps=int(state.get("max_slippage_bps", 50)),
        )
        return {
            **state,
            "frct_approved": decision.allowed,
            "frct_verdict": decision.verdict,
            "frct_jti": decision.jti,
            "frct_jws": decision.jws,
            "frct_approved_notional_usd": decision.approved_notional_usd,
            "frct_execution_style": decision.execution_style,
            "frct_checkpoint_id": None,
            "frct_reasons": decision.reasons,
        }
    except FahaliClearanceBlockedError as exc:
        return {
            **state,
            "frct_approved": False,
            "frct_verdict": exc.verdict,
            "frct_jti": exc.jti,
            "frct_jws": None,
            "frct_approved_notional_usd": 0.0,
            "frct_execution_style": "BLOCKED",
            "frct_checkpoint_id": exc.checkpoint_id,
            "frct_reasons": exc.reasons,
        }

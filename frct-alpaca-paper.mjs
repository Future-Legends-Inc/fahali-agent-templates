#!/usr/bin/env node
/**
 * FRCT v1 Pre-Trade Execution Gate starter (TypeScript/ESM + Alpaca Paper).
 *
 * Uses `@fahali/guard` (`createGateOrderClient`) against Fahali's hosted
 * zero-custody Alpaca Paper Gate (`https://mcp.fahaliai.com/gate/alpaca-paper`).
 *
 * Observation and cryptographic pre-trade risk enforcement — not advice.
 * Fahali never holds broker credentials or custody.
 */
import { pathToFileURL } from "node:url";
import { createGateOrderClient, FahaliClearanceBlockedError } from "@fahali/guard";

export const DEFAULT_GATE_URL = "https://mcp.fahaliai.com/gate/alpaca-paper";

export function parseArgs(argv) {
  const opts = {
    checkHealth: false,
    cancel: false,
    gateUrl: process.env.FAHALI_GATE_URL || DEFAULT_GATE_URL,
    symbol: "AAPL",
    notional: 10,
    side: "buy",
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--check-health") opts.checkHealth = true;
    else if (arg === "--cancel") opts.cancel = true;
    else if (arg === "--gate" && argv[i + 1]) opts.gateUrl = argv[++i];
    else if (arg === "--symbol" && argv[i + 1]) opts.symbol = argv[++i].toUpperCase();
    else if (arg === "--notional" && argv[i + 1]) opts.notional = Number(argv[++i]);
    else if (arg === "--side" && argv[i + 1]) opts.side = argv[++i].toLowerCase();
  }
  return opts;
}

export async function checkGateHealth(gateUrl = DEFAULT_GATE_URL, fetchImpl = fetch) {
  const url = `${gateUrl.replace(/\/$/, "")}/health`;
  const res = await fetchImpl(url, { headers: { Accept: "application/json" } });
  const body = await res.json();
  return { status: res.status, ok: res.ok, url, body };
}

export async function submitGuardedPaperOrder({
  apiKey = process.env.FAHALI_API_KEY,
  apcaKeyId = process.env.APCA_API_KEY_ID,
  apcaSecretKey = process.env.APCA_API_SECRET_KEY,
  gateUrl = DEFAULT_GATE_URL,
  symbol = "AAPL",
  notional = 10,
  side = "buy",
  cancel = false,
  fetchImpl = fetch,
} = {}) {
  if (!apiKey || !apiKey.trim()) {
    throw new Error("FAHALI_API_KEY is required (free key at https://app.fahaliai.com/developer). Failing closed.");
  }
  if (!apcaKeyId || !apcaSecretKey) {
    throw new Error("APCA_API_KEY_ID and APCA_API_SECRET_KEY (Alpaca Paper) are required. Failing closed.");
  }
  if (!Number.isFinite(notional) || notional <= 0) {
    throw new Error(`Invalid notional: ${notional}. Must be a positive number.`);
  }

  const gate = createGateOrderClient({
    apiKey: apiKey.trim(),
    gateUrl,
    venue: "alpaca_paper",
    fetchImpl,
  });

  const result = await gate.postOrder(
    "/v2/orders",
    {
      symbol,
      notional: String(notional),
      side,
      type: "market",
      time_in_force: "day",
    },
    {
      "APCA-API-KEY-ID": apcaKeyId.trim(),
      "APCA-API-SECRET-KEY": apcaSecretKey.trim(),
    },
  );

  let cancelledStatus = null;
  if (cancel && result.ok && result.body?.id) {
    const cancelRes = await fetchImpl(
      `https://paper-api.alpaca.markets/v2/orders/${encodeURIComponent(result.body.id)}`,
      {
        method: "DELETE",
        headers: {
          "APCA-API-KEY-ID": apcaKeyId.trim(),
          "APCA-API-SECRET-KEY": apcaSecretKey.trim(),
        },
      },
    );
    cancelledStatus = cancelRes.status;
  }

  return { ...result, cancelledStatus };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.checkHealth) {
    const health = await checkGateHealth(opts.gateUrl);
    console.log(JSON.stringify(health, null, 2));
    process.exit(health.ok ? 0 : 1);
  }
  try {
    const out = await submitGuardedPaperOrder(opts);
    console.log(
      JSON.stringify(
        {
          status: out.status,
          ok: out.ok,
          verdict: out.clearance?.verdict,
          jti: out.clearance?.jti,
          orderId: out.body?.id ?? null,
          orderStatus: out.body?.status ?? null,
          cancelledStatus: out.cancelledStatus,
        },
        null,
        2,
      ),
    );
    process.exit(out.ok ? 0 : 1);
  } catch (err) {
    if (err instanceof FahaliClearanceBlockedError) {
      console.error(
        JSON.stringify(
          {
            blocked: true,
            code: err.code,
            verdict: err.verdict,
            checkpointId: err.checkpointId ?? null,
            reasons: err.reasons ?? [],
          },
          null,
          2,
        ),
      );
      process.exit(2);
    }
    console.error(err?.message || String(err));
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}

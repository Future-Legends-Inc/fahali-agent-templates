import test from "node:test";
import assert from "node:assert/strict";

import { DEFAULT_GATE_URL, parseArgs, checkGateHealth, submitGuardedPaperOrder } from "../frct-alpaca-paper.mjs";

test("parseArgs parses FRCT Paper flags cleanly", () => {
  const opts = parseArgs(["--symbol", "nvda", "--notional", "25", "--side", "sell", "--cancel"]);
  assert.equal(opts.symbol, "NVDA");
  assert.equal(opts.notional, 25);
  assert.equal(opts.side, "sell");
  assert.equal(opts.cancel, true);
  assert.equal(opts.gateUrl, DEFAULT_GATE_URL);
});

test("checkGateHealth probes /health cleanly with mocked transport", async () => {
  let requestedUrl = null;
  const mockFetch = async (url) => {
    requestedUrl = url;
    return {
      status: 200,
      ok: true,
      async json() {
        return { ok: true, service: "@fahali/gate-proxy", venue: "alpaca_paper" };
      },
    };
  };
  const out = await checkGateHealth("https://mcp.fahaliai.com/gate/alpaca-paper/", mockFetch);
  assert.equal(requestedUrl, "https://mcp.fahaliai.com/gate/alpaca-paper/health");
  assert.equal(out.status, 200);
  assert.equal(out.ok, true);
  assert.equal(out.body.venue, "alpaca_paper");
});

test("submitGuardedPaperOrder fails closed when FAHALI_API_KEY or broker keys are missing", async () => {
  await assert.rejects(
    () => submitGuardedPaperOrder({ apiKey: "", apcaKeyId: "id", apcaSecretKey: "sec" }),
    /FAHALI_API_KEY is required/i,
  );
  await assert.rejects(
    () => submitGuardedPaperOrder({ apiKey: "sk_live_test", apcaKeyId: "", apcaSecretKey: "" }),
    /APCA_API_KEY_ID and APCA_API_SECRET_KEY/i,
  );
});

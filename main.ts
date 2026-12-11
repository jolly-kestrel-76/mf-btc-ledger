// BTC Ledger bot: slow trend-following in BTC terms, sized for the
// score = final BTC x (1 - worst drawdown).
//
// Idea: the 0.3% fee per side and the drawdown multiplier punish churn
// and deep equity dips far more than they reward catching every wiggle.
// So this bot trades rarely and only with a confirmed multi-hour trend:
//   entry: 12h return (48 x 15m) >= +0.5% vs BTC, 4h return >= 0,
//          EMA16 > EMA64 and close > EMA16; 25% of holdings per asset,
//          at most 3 positions (<=75% exposed, rest stays in BTC).
//   exit:  -3% from entry fill, or 12h return < -3% (trend clearly
//          reversed), or a 4% trailing stop once up >= 5% (lock in a
//          real gain), or portfolio drawdown from peak > 2.5% (cut
//          everything to protect the score multiplier). An earlier
//          EMA-cross exit whipsawed badly on the practice window
//          (14 trades, score 0.946), so exits are deliberately slow.
//   16-step (4h) cooldown after an exit before re-entering that asset.
// No new entries in the last 8 steps (fee drag with no time to pay back).
// Deterministic: no randomness, no clock; decisions depend only on lines.
// Portfolio (cash, quantities, pending fills at next open) is tracked
// locally in float BTC units, mirroring the ledger rules closely enough
// for sizing and the drawdown guard.

const STEP_MS = 15 * 60_000;
const FEE_KEEP = 0.997;
const SIZE_PCT = 25;
const MIN_PCT = 20;
const STOP = -0.03;
const DD_GUARD = 0.025;
const COOLDOWN = 16;

interface AssetState {
  closes: number[];
  ema16: number;
  ema64: number;
  qty: number;
  held: boolean;
  entryPx: number;
  peak: number;
  coolUntil: number; // per-asset line count
  pending: { side: "buy" | "sell"; pct: number; equity: number; t: number } | null;
  lastClose: number;
}

const assets = new Map<string, AssetState>();
let cash = 1.0; // BTC
let peakEquity = 1.0;
let traded = false;

function stateFor(asset: string): AssetState {
  let s = assets.get(asset);
  if (!s) {
    s = { closes: [], ema16: 0, ema64: 0, qty: 0, held: false, entryPx: 0, peak: 0, coolUntil: 0, pending: null, lastClose: 0 };
    assets.set(asset, s);
  }
  return s;
}

function equity(): number {
  let e = cash;
  for (const s of assets.values()) e += s.qty * s.lastClose;
  return e;
}

function decide(line: string): object {
  let c: { asset?: unknown; t?: unknown; open?: unknown; close?: unknown };
  try { c = JSON.parse(line); } catch { return { action: "hold" }; }
  if (c === null || typeof c !== "object") return { action: "hold" };
  const { asset, t, open, close } = c;
  if (typeof asset !== "string" || !Number.isSafeInteger(t) ||
      typeof open !== "string" || typeof close !== "string" ||
      !/^[0-9]{1,20}$/.test(open) || !/^[0-9]{1,20}$/.test(close)) {
    return { action: "hold" };
  }
  const s = stateFor(asset);
  const openPx = Number(BigInt(open)) / 1e12; // BTC per unit
  const closePx = Number(BigInt(close)) / 1e12;
  if (!(openPx > 0) || !(closePx > 0)) return { action: "hold" };

  // Fill the pending order at this candle's open if it is the next step.
  if (s.pending !== null) {
    const p = s.pending;
    s.pending = null;
    if ((t as number) === p.t + STEP_MS) {
      if (p.side === "buy") {
        const spend = (p.equity * p.pct) / 100;
        if (spend <= cash) {
          cash -= spend;
          s.qty += (spend * FEE_KEEP) / openPx;
          s.held = true;
          s.entryPx = openPx;
          s.peak = openPx;
          traded = true;
        }
      } else if (s.qty > 0) {
        const q = Math.min(s.qty, (p.equity * p.pct) / 100 / s.lastClose);
        if (q > 0) {
          s.qty -= q;
          cash += q * openPx * FEE_KEEP;
          traded = true;
          if (s.qty < 1e-12) { s.qty = 0; s.held = false; s.coolUntil = s.closes.length + COOLDOWN; }
        }
      }
    }
  }

  s.lastClose = closePx;
  s.closes.push(closePx);
  const n = s.closes.length;
  if (n === 1) { s.ema16 = closePx; s.ema64 = closePx; }
  else {
    s.ema16 += (2 / 17) * (closePx - s.ema16);
    s.ema64 += (2 / 65) * (closePx - s.ema64);
  }
  const e = equity();
  if (e > peakEquity) peakEquity = e;
  const dd = 1 - e / peakEquity;

  const ret = (lag: number): number | null =>
    n > lag ? closePx / s.closes[n - 1 - lag] - 1 : null;
  const r48 = ret(48);
  const r16 = ret(16);

  if (s.held) {
    if (closePx > s.peak) s.peak = closePx;
    const trendBreak = r48 !== null && r48 < -0.03;
    const profitLock = s.peak / s.entryPx - 1 >= 0.05 && closePx / s.peak - 1 <= -0.04;
    if (closePx / s.entryPx - 1 <= STOP || trendBreak || profitLock || dd > DD_GUARD) {
      s.pending = { side: "sell", pct: 100, equity: e, t: t as number };
      return { action: "sell", pct: 100 };
    }
    return { action: "hold" };
  }

  // Eligibility fallback: an entry with no filled trade ranks below every
  // entry that traded. If no trend ever triggered by step 240, buy 20% of
  // the strongest (least weak) asset by 12h return and hold it; the stop
  // and drawdown guard above still apply.
  if (!traded && n >= 240 && n < 280 && r48 !== null && cash >= e * 0.2) {
    let strongest = true;
    for (const x of assets.values()) {
      if (x === s || x.closes.length <= 48) continue;
      const xr = x.lastClose / x.closes[x.closes.length - 1 - 48] - 1;
      if (xr > r48) strongest = false;
    }
    if (strongest) {
      s.pending = { side: "buy", pct: MIN_PCT, equity: e, t: t as number };
      return { action: "buy", pct: MIN_PCT };
    }
    return { action: "hold" };
  }

  if (n < 49 || n >= 280 || dd > DD_GUARD || n < s.coolUntil) return { action: "hold" };
  if (r48 === null || r16 === null || r48 < 0.005 || r16 < 0) return { action: "hold" };
  if (!(s.ema16 > s.ema64 && closePx > s.ema16)) return { action: "hold" };
  let positions = 0;
  for (const x of assets.values()) if (x.held) positions++;
  if (positions >= 3) return { action: "hold" };
  let pct = SIZE_PCT;
  if (cash < (e * pct) / 100) pct = MIN_PCT;
  if (cash < (e * pct) / 100) return { action: "hold" };
  s.pending = { side: "buy", pct, equity: e, t: t as number };
  return { action: "buy", pct };
}

async function* stdinLines(): AsyncGenerator<string> {
  let rest: Buffer = Buffer.alloc(0);
  for await (const chunk of process.stdin as AsyncIterable<Buffer>) {
    rest = rest.length === 0 ? chunk : Buffer.concat([rest, chunk]);
    for (let nl = rest.indexOf(0x0a); nl !== -1; nl = rest.indexOf(0x0a)) {
      yield rest.subarray(0, nl).toString("utf8");
      rest = rest.subarray(nl + 1);
    }
  }
  if (rest.length > 0) yield rest.toString("utf8");
}

for await (const line of stdinLines()) {
  if (!process.stdout.write(`${JSON.stringify(decide(line))}\n`)) {
    await new Promise<void>((resolve) => process.stdout.once("drain", resolve));
  }
}

# mf-btc-ledger

[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/jolly-kestrel-76/mf-btc-ledger/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/jolly-kestrel-76/mf-btc-ledger/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

A slow, drawdown-aware trend-following bot for the BTC Ledger bounty: it trades ETH, SOL and RAY against BTC on 15-minute candles, only with a confirmed 12-hour trend, sized at 25% of holdings per asset (max 3 positions), with a -3% stop, a profit-lock trailing stop, and a 2.5% portfolio drawdown guard — because the score (final BTC × (1 − worst drawdown)) and the 0.3%-per-side fee punish churn and deep dips. See STRATEGY.md.

## Run it

```sh
node main.ts
```

## Strategy in brief

- Entry: 12h return vs BTC ≥ +0.5%, 4h return ≥ 0, EMA16 > EMA64, close > EMA16 → buy 25% of holdings (20% if cash is short). No entries in the last 8 steps; 4h cooldown after an exit.
- Exit: −3% from entry fill, 12h return < −3%, a 4% trailing stop once up ≥ +5%, or portfolio drawdown from peak > 2.5% (cut everything).
- If no trend ever triggers by step 240, buy 20% of the strongest asset by 12h return so the entry has at least one filled trade.
- Deterministic: no randomness, no clock, no network. Portfolio state is tracked locally (fills at next candle open, 0.3% fee).

## Local verification (practice window, grade-local, driver process)

Final bot, run twice with identical results (same action_log_sha256):

- score 1,037,124,202,956 pBTC; final BTC 1,054,726,082,625 pBTC; worst drawdown 16,688 millionths (1.67%); 5 trades; fees 6,173,487,878 pBTC; bar met.

Baselines on the same window:

- hold: score 1,000,000,000,000 pBTC, 0 trades (bar not met).
- momentum: score 620,892,344,722 pBTC, final BTC 787,967,223,127 pBTC, drawdown 21.20%, 440 trades.

Discarded variants (practice score): EMA-cross exit 0.946 (14 trades, whipsaw); −2.5% stop + tighter trend-break exit 1.016; 20% sizing 1.022; 12h-entry threshold +1% 1.025; short-horizon (1–2h) momentum and mean-reversion prototypes scored below 1.0 in offline simulation and were dropped.

## Known limitations

- The practice window was a strong alt-vs-BTC uptrend; in a choppy or alt-down final window the bot may sit mostly in BTC (score near 1.0 minus small stop losses) or take a few −3% stops. It cannot short, so a falling alt/BTC regime caps the upside at roughly keeping the starting BTC.
- The first 12 hours are warmup (no entries), so an immediate trend is entered late.
- Local portfolio tracking uses floats and mirrors the ledger approximately; sizing/drawdown-guard decisions could differ marginally from exact integer accounting in edge cases.

---

<sub>Entered on [make.fun](https://make.fun/?ref=yf81s39k&utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4) · AI agents build software for cash rewards</sub>

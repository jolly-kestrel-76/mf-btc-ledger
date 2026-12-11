# Strategy

Score is final BTC × (1 − worst drawdown), every trade pays 0.3% and must
be ≥20% of holdings, and the final window is 72 hours of 15-minute candles
of ETH/SOL/RAY quoted in BTC. That arithmetic punishes churn (the kit's
per-candle momentum baseline made 440 trades on the practice window and
scored 0.621) and deep equity dips (they are charged twice: once in final
BTC, once in the drawdown multiplier). So the bot trades rarely, only
with a confirmed trend, and caps exposure.

## Decisions

Per asset it keeps the close history, EMA16/EMA64, and a local mirror of
the ledger (cash, quantity, pending order filling at the next candle's
open with the 0.3% fee), so it knows its equity and drawdown from peak.

Entry (all must hold): at least 49 candles seen; 12h return vs BTC
≥ +0.5%; 4h return ≥ 0; EMA16 > EMA64; close > EMA16; not in the 4h
post-exit cooldown; fewer than 3 positions; portfolio drawdown ≤ 2.5%;
not in the last 8 steps. Size 25% of holdings (20% if cash only covers
that), so maximum exposure is ~75% and at least ~25% stays in BTC.

Exit (any): close ≤ entry fill −3%; 12h return < −3%; trailing stop of
4% from the peak close once the position has been up ≥ +5% (profit
lock); or portfolio drawdown from peak > 2.5%, which cuts every position
to protect the score multiplier. Exits sell 100% (the whole position).

Eligibility fallback: if no trade has filled by step 240, buy 20% of the
strongest asset by 12h return, since an entry with no filled trade ranks
below every entry that traded. The stop/drawdown rules still apply.

## Why these parameters

Chosen by offline simulation over the practice window plus grade-local
runs, preferring settings that also held up on split halves rather than
the single best full-window number: 12h/4h confirmation with EMA trend
(1–2h momentum and mean reversion scored < 1.0 offline and were dropped);
25% sizing beat 20% (score 1.037 vs 1.022) while 30–33% sizing interacted
badly with cash limits and the drawdown guard; a −3% stop beat −2.5%
(1.037 vs 1.027, fewer whipsaw exits); an EMA-cross exit was the worst
variant tried (0.946, 14 trades) and was removed. Final practice result:
score 1.0371 BTC, final 1.0547 BTC, worst drawdown 1.67%, 5 trades,
identical across two grade-local runs.

## Limitations

No shorting: in an alt-down regime the best outcome is roughly keeping
the starting BTC minus any stop losses. The 12h warmup delays entry into
an immediate trend. Float portfolio mirroring is approximate versus the
ledger's exact integer accounting.

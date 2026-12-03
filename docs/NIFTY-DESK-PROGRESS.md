# NIFTY 50 desk — progress

Stack stays Palagai (Angular on Vercel) + Palagai-Order-API (Node on droplet `168.144.28.89`). No Python rewrite.

## Phase 1 (this change)

- Primary nav is **Kite Connection**, **Angel One Connection**, **Trading Dashboard** (mockup).
- Dark sidebar + dark/light toggle. Default theme is dark.
- Trading Dashboard layout matches the attached paper/live mockups. KPI, sectors, entry, config, position, 10 exit rows, history. Values are empty until the engine exists — no fake P&L.
- Angel page: two independent profiles (mine / wife). Login + Test Connection. Secrets stay on the droplet file store.
- Existing Crude / Paper / Test desks stay on their routes; they moved under the profile menu.
- Kite Get Token is unchanged in behaviour; title is Kite Connection.

## Not in this change

- NIFTY 10:35 Top-10 direction engine
- VWAP filter behaviour (skip vs wait — **ask before coding**)
- Ten live/paper exit simulations
- Angel market-data WebSocket
- Live Angel orders

## Open trading rules (do not invent)

1. Entry B: if VWAP filter fails at 10:35, skip the day or wait for a later crossover?
2. Exact 5-minute reversal confirmation (close vs previous, consecutive bars).
3. Exact VWAP reversal confirmation.
4. Hybrid exit: trail first vs reversal first.

## Next smallest step

Wire paper virtual fills for one common 10:35 entry into the ten exit rows, after the VWAP skip/wait rule is chosen.

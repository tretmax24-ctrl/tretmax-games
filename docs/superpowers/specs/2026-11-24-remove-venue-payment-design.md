# Remove Pay-at-Venue; Add Demo Mobile Money Deposit Prompt

**Date:** 2026-11-24

## Intent

The user wants paid tournament registration to draw from the player's demo wallet only. The `Register and pay at venue (demo)` path must be removed completely. When the wallet cannot cover the entry fee, the registration panel must prompt the player to deposit the shortfall via **MTN Mobile Money** or **Airtel Money** using the existing simulated deposit flow. No real money moves.

## Chosen behavior

- Paid entry has exactly one settlement path: `Pay entry fee (demo)` debits the demo wallet, then registers.
- `on_spot` settlement is removed from product behavior. Stored historical rows are normalised to `prepaid` so existing browser wallets remain readable, but no code path can create, accept, or render an on-spot row.
- If the wallet balance is below the entry fee, the paid-entry panel shows a prompt naming both MTN Mobile Money and Airtel Money with one demo deposit button per provider. Each button credits exactly the shortfall with `simulateTransaction({ type: 'deposit', ... })` and labels the row with the provider name. The player then selects `Pay entry fee (demo)` to register.
- All deposit buttons and copy are labelled demo and perform no network call, provider SDK call, payout, or real charge. `PAYMENTS_ENABLED` remains hard-coded `false`.

## Non-goals

- No real MTN/Airtel integration, secret, webhook, KYC, payout, refund, money table, migration, or new dependency.
- No client-side role change, repository money method, or auth change.
- No claim that money has actually been deposited with a provider.

## Success criteria

- No `Register and pay at venue (demo)` control or on-spot ledger row is reachable in product code, E2E, or docs.
- A zero/low-balance player sees a deposit prompt with both MTN and Airtel demo buttons; either button credits the exact shortfall and leaves registration pending until the player pays.
- Prepaid registration is unchanged: insufficient balance blocks registration; sufficient balance debits, then registers.
- Full verification gate is green.

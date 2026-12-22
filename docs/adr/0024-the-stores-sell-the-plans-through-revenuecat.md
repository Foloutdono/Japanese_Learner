# 0024 — The stores sell the plans, through RevenueCat

- **Status**: accepted (plan 354). Builds on the credits by plan of plan 342.
- **Date**: 2026-12-22

## Context

Plan 342 gave the app its three plans (Free, Pro, Max) and every figure
they set, in shadow mode, but nothing could sell one: `user_profiles.plan`
was set by hand or by a referral's week of Max. Tsuji ships on the App Store
and on Google Play, each with its own billing API, its own receipts and its
own renewals, refunds, grace periods and family sharing. The owner is alone
and chose RevenueCat (free up to 2,500 $ of monthly tracked revenue, then
1 %) over writing and running the two stores' server-side verification.

## Decision

**The App Store and Google Play sell Pro and Max through RevenueCat's SDK,
and the server reads the plan back from RevenueCat, never from the client.**

- **One identity.** The app configures the SDK with the learner's Supabase
  user id (`src/lib/billing.js`), the id every server row is keyed on, so
  an `app_user_id` is a user id. Nothing else of the learner is given to
  RevenueCat: no name, no e-mail, no attribute.
- **The server asks; it does not reconstruct.** RevenueCat's webhook
  (`POST /api/billing/revenuecat`, checked by the Authorization header set
  in its dashboard) is delivered at least once, out of order and retried.
  Each event is kept as a `store_events` row (keyed on its id, so a retry
  adds nothing), then each learner it names is read back with
  `GET /v1/subscribers/{id}` and the active entitlement written to
  `user_profiles.store_plan` and `store_until` (`core/store_billing.py`).
  The app asks for the same read straight after a purchase or a restore
  (`POST /api/billing/sync`, at most once every five seconds a learner).
- **A plan bought is apart from a plan given.** `plan`/`plan_until` stay
  the hand's and the referral's; `core/credits._plan_of` reads the better
  of the two, so a week of Max over a paid Pro ends on Pro and a purchase
  never overwrites a grant. A bought plan is still read for a day past its
  expiry (`STORE_SLACK`), so a renewal whose webhook is late drops nobody.
- **RevenueCat's entitlements are named `pro` and `max`**, and its current
  offering's packages `pro_yearly`, `pro_monthly`, `max_yearly` and
  `max_monthly`: the code reads those names (`ENTITLEMENTS`, `PACKAGES`).
- **Native only, at first.** The SDK is imported dynamically in the store
  shells alone; the web sells nothing. The stores are then the merchant of
  record and handle VAT. A web sale (Stripe through RevenueCat) is its own
  decision.
- **Off until it is set up.** Without `REVENUECAT_WEBHOOK_AUTH` and
  `REVENUECAT_API_KEY` the webhook answers 503 and a sync changes nothing;
  without a store's public key in `.env.native` the shell sells nothing
  (`canBuy()`); and nothing offers a purchase while `HAS_STORE` is false.

## Consequences

- A purchase is a third party in the learner's data path, named in
  `privacy.html` (the stores keep the payment details; RevenueCat receives
  the account's technical id). It is a payment processor, not a tracker:
  ADR 0012's rule against third-party analytics is untouched, and no
  RevenueCat attribute or event is sent from the app.
- `store_events` is per learner: erased by `DELETE /api/account`, closed to
  the Data API. Deleting an account does not cancel a subscription; the
  stores do, and the deletion page must say so before sales open.
- Setting it up is the owner's, outside the code: the stores' paid-apps
  agreements and products, RevenueCat's project (both apps, the two
  entitlements, the four packages, the webhook and its header), the two
  server variables on Render and the two public keys in `.env.native`.

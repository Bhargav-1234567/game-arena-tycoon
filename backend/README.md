# Gaming Zone Tycoon accounts and purchases

Start from a fresh database and a version 2 device save. Each build mode and profile uses a separate storage key. Normal play checks internet connectivity independently of the account API. No guest registration, gameplay checkpoints or preferences are sent to MongoDB.

## Local development

Use Node 22.17 or newer and the pinned pnpm version. Install dependencies with `corepack pnpm install --frozen-lockfile` in the game root and in backend. Run `npm run dev` from the root. The launcher starts a persistent single-node WiredTiger replica set at `mongodb://127.0.0.1:27127/gzt_accounts_dev?replicaSet=gzt_local`. Its files live in backend/.cache/gzt-accounts-v1. This development instance is loopback only. Stop it with Ctrl+C. The frontend proxies /local-game to a loopback API on port 4000 or a free port. Use `npm run dev:local` for frontend-only work.

Open Store → Currency and approve a simulated pack. This creates a development identity for the local profile. Inspect players, purchased_wallets, paid_grants and financial_ledger. Ordinary play and earned-only purchases create no financial rows. A missing database or failed request never triggers local approval. Reopen Store after interruption to recover the pending action. Earned diamonds are reserved first for mixed purchases of chests, coupons and exchanges. Paid and earned-only Legendary chests use separate guarantee counters. An upgrade can reserve its purchased shortfall as upgrade credit until the local upgrade saves.

Use Settings → Game in development to compare and restore device-only test backups. The Google web profile button requires matching public Google client IDs on both sides. Switching opens the selected profile in separate storage. Configured Android builds use manual Play Games snapshots with explicit conflict choices.

## Environments

| Frontend command | Backend NODE_ENV | Database | Simulations |
| --- | --- | --- | --- |
| npm run dev or npm run build:development | development | gzt_accounts_dev | Local profiles only |
| npm run build:testing | test | gzt_accounts_test | Disabled |
| npm run build | production | gzt_accounts_prod | Disabled |

Use environment-specific Vite files for VITE_GAME_API and VITE_GOOGLE_CLIENT_ID. Supply server configuration through deployment secrets following backend/.env.example. Use separate origins, credentials and database permissions. BILLING_MODE=google is restricted to allowlisted Play testing. Follow the [Android handoff](../docs/ANDROID_HANDOFF.md) for build commands and support configuration. Never ship a development bundle.

## Render and Play notification checks

Render sets RENDER=true automatically. Development keeps Express proxy trust disabled. Hosted builds restrict the direct peer to internal or Cloudflare networks and allow only a Cloudflare address at the next hop. Keep private network access restricted to trusted services. Review the [Cloudflare ranges](https://www.cloudflare.com/ips/) when ingress changes.

1. After deploying the backend, request /health through the public Render URL. Look for `Render proxy path observed` in the instance logs. The entry reports the selected hop count and whether it matches the edge client address. Each combination logs once per process. Investigate zero hops or matchesEdge=false before relying on per-client limits. Never set blanket proxy trust.
2. Configure GOOGLE_PLAY_PACKAGE_NAME, GOOGLE_PUBSUB_AUDIENCE and GOOGLE_PUBSUB_PUSH_SERVICE_ACCOUNT. Use a wrapped, authenticated Pub/Sub push to /api/play/notifications with the configured audience. A POST without a bearer token should return 403. A 404 indicates missing configuration or an older deployment.
3. Send a test notification from Play Console. Expect HTTP 204 and an `rtdn_test` log with the environment only. Keep billing disabled for this check. With billing disabled, actual product or void notifications receive 503 for retry. No checkout credentials are needed for a test notification.

## Tests and backups

Run `npm test` and `npm --prefix backend test`. Backend tests spin up isolated local replicas. The recovery test checks balances, receipts and transactions and exercises rollback on a damaged snapshot.

Run `npm --prefix backend run backup` with server environment variables and FINANCIAL_BACKUP_PATH pointing to a new file on a restricted encrypted volume outside the project. The export includes account identifiers and transaction records, excludes session credentials and is plaintext before storage encryption. Use managed encrypted snapshots and tested restore drills for production. The included export reads the entire journal into memory and is intended for small databases.

## Remaining release work

- **A — Engineering.** Validate native flows on devices and enforce approved refund and reset policies.
- **B — Owner setup.** Configure OAuth clients, signing fingerprints, Play Games Saved Games, merchant profile, SKUs, test accounts, Publisher API access, notifications and isolated hosting. Membership stays disabled until terms are approved.
- **C — Google review.** Complete applicable developer and merchant verification, production access and app review.
- **D — Payment gate.** Verify pending orders, tokens, acknowledgement, refunds, chargebacks, repeat callbacks, interrupted delivery and reinstall recovery on the Play test track. Run a 16 KB device test and financial restore drill before enabling sales. See [payments](../docs/Payment/PRODUCTION.md).

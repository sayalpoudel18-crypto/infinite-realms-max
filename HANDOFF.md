# Infinite Realms Max campaign repair

Repair branch: `repair/v091-reliable-campaigns`. The parent is the recovered production v0.9.1 commit `c4c28d14b1285c159695670d85fe56cf85c876cc` from `recovery/deployed-v091`. Its six original source files were verified against Vercel. The legacy main branch was not used.

## Gameplay and saves

- The intent router handles actions, stats, advice, help, questions, dialogue, clarification and GM direction. Only resolved actions and NPC interactions advance the in-world turn. Questions and unsuccessful interpretations are written to the conversation without changing the clock.
- All six worlds retain their original premises. Their opening investigations have linked evidence and a fixed truth, NPC witnesses and knowledge, a location to follow up at, and a quest reward. Cultivation grants 8 Qi and 1 XP at a cost of 4 energy. A full Qi pool and XP equal to three times the current rank unlock the next stage, up to Foundation Establishment Stage 3.
- Each campaign has a browser-held, randomly generated access key. The server keeps the authoritative snapshot and authenticates it together with the separate AES-256-GCM GM vault. Preserve the vault key and database together when backing up. Keep the browser's campaign key to retain access. There is no cross-device sign-in in this version.
- Every submission carries a unique request ID and expected revision. The server commits the result and retry receipt atomically. A repeated ID retrieves its result without spending an extra turn. Stale tabs get the latest save and can review and resend. Conversation, timeline, and long-term memory retain up to 40 messages, 40 events and 32 resolved outcomes. Retry receipts remain durable, so database sizing must account for them.
- The v0.9.1 save and transcript stay in browser storage. The game offers read-only access and JSON export. Legacy stats and outcomes were unsigned and cannot become server authority, so the new campaign starts at its opening.
- Hosted inference is disabled regardless of AI Gateway credentials. No model is assumed free. Narration comes from the rules and scene data. The server retains recent conversation for future providers. No hosted model calls were made during the repair.

## Reproduce locally

Use Node.js 24. There are no npm dependencies.

```sh
npm run build
npm test
npm start
```

The HTTP adapter listens at `http://127.0.0.1:3000` and stores data in the gitignored `.campaign-data/` directory. Override `PORT` and `IR_DATA_DIR` for an isolated run. The automated HTTP tests launch and restart an isolated adapter and exercise request parsing, dice, concurrent writes, retries, restart, tampering, write failure, and retention limits.

For browser checks, install Python Playwright and its Chromium and WebKit browser dependencies. With the app running, use:

```sh
python -m playwright install chromium webkit
python test/browser.py
BROWSER=webkit python test/browser.py
```

Set `BASE_URL` for another local port or a Vercel Preview URL. Set `CHROMIUM_PATH` if using a system Chromium installation. Tests exercise actual browser input, layout, 44 px buttons, console errors, a lost response after commit, world switching with a request in flight, and conflicting changes in another tab.

To include the Redis-backed atomic write test, start a local Redis instance and run `IR_TEST_REDIS_PORT=6379 npm test`. The test exercises real Lua and hash operations through a local Redis CLI fixture for the REST transport.

Local results: build and startup passed. All seven automated checks passed with Redis enabled. Chromium and WebKit both passed the desktop and emulated iPhone 13 browser checks. A physical iPhone Safari session was not available.

The eight-message cultivation regression ends at **Turn 3**, with **88/100 Qi**, **96/100 Energy** and **1 XP**. Only messages 1, 3, and 7 advance the clock.

## Vercel

Target project: `game1-28c0/infinite-realms-max` (`prj_H1WeVBjLMAoG6ojstWcOHwXIVpbv`). Production alias: https://infinite-realms-max-game1-28c0.vercel.app/.

Preview deployment: https://infinite-realms-chya5i4mn-game1-28c0.vercel.app/ (`dpl_AK41WEbMq9Hcg8ofo8ac77GcyPhR`). Vercel built commit `39fe756c8915a29188cc49e158a8563d675e9ee2` and reported READY. Public requests require Vercel Authentication and returned 401. Authenticated GET requests returned 200 for the home page, both browser modules and health. Health reported v0.9.2, deterministic narration and `storageConfigured: false`. External gameplay acceptance is pending storage setup and tester access.

The Vercel runtime uses a durable Redis REST store; its local ephemeral filesystem cannot safely hold saves. The Preview environment has no storage bindings. Use an [Upstash Redis Free database](https://upstash.com/pricing/redis) with no billing upgrade. Add `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, and a stable random 32-byte hex `IR_VAULT_KEY` as server-side variables for Preview, then redeploy the repair commit so the variables take effect. Use separate backing data and a separate key for Production. The game visibly reports storage errors and preserves pending requests until it can confirm the result.

Test the preview externally, including an actual iPhone Safari session if available. Release production only after Preview acceptance and repeat the tests against the production alias. No production changes have been made.

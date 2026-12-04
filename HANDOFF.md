# HANDOFF — Infinite Realms Max v0.10.0 repair

Branch: `repair/intent-layer-20261201`, based on `recovery/deployed-v091` @ `c4c28d14b1285c159695670d85fe56cf85c876cc` (exact deployed v0.9.1 source).
Original recovery notes: `RECOVERY_HANDOFF.md`. No secrets are in this repo or this file.

## STATUS — read this first
| Item | State |
|---|---|
| Source repaired and committed locally | YES (see commit below) |
| Pushed to GitHub | **NO** — this session had no GitHub write access (account not linked). Needs the owner to push or link GitHub. |
| Vercel PREVIEW deployed / tested externally | **NO** — no Vercel credentials in this session |
| Vercel PRODUCTION promoted | **NO** (correctly gated behind preview acceptance) |
| Live game (`0.9.1-adaptive-fixed`) | **Unchanged** |
| Local automated tests | 34/34 pass |
| Local real-browser QA (Chromium via Playwright) | 41/41 pass |
| Real AI request ever succeeded | **NO** — AI is OFF by default; nothing claims it is connected |

## What was wrong and what changed
Root cause of the confirmed bug: v0.9.1 had no intent layer — any text it did not recognise was treated as an in-world action, advanced the turn, and showed its internal prompt (“Resolve this action concretely…”) as narration.

- `api/lib/intent.js` (new): rule-based classifier → ACTION, STATS, ADVICE, HELP, QUESTION, DIALOGUE, UNCLEAR, META. Normalises curly quotes/dashes/case/whitespace and expands contractions (`I’m`, `Im`, `I'm`, `i m` all match). Handles negation (“don’t cultivate”), hypotheticals/questions (“should I cultivate?”), meta prefixes (“Story direction:”, “(OOC)”), and compound input (first request only; remainder reported as deferred). Not hard-coded to the failing sentence.
- `api/lib/engine.js` (new): deterministic rules engine. Only a *resolved* ACTION/DIALOGUE advances time. Refusals (e.g. cultivate at full Qi, talk to someone absent) change nothing. The engine works on a copy, so a refused action cannot leave partial changes.
- `api/lib/state.js` (new): whitelist rebuild of every incoming save (never spreads client objects), clamps to rule-derived limits, plausibility checks (xp/clues/rank vs turn), campaign-bound (`cid`), legacy v0.9 migration. Optional HMAC signature + AES-256-GCM vault for hidden GM state.
- `api/lib/worlds.js` (new): all six campaigns with a fixed clue graph and fixed mystery truth. Guesses never change the culprit; clues are gated by prerequisites; truth text is unlocked only after the required clues.
- `api/lib/ai.js` (rewritten): optional narration only (see AI section).
- `api/index.js` (rewritten): validation, size limits, `requestId` idempotency, `/api/worlds`, honest `/api/health`.
- `api/lib/core.js`, `api/lib/ui.js` removed (superseded). UI is now separate static files: `public/index.html`, `public/style.css`, `public/app.js` — no inline JS, so no template-literal escaping problem; a strict CSP is set.
- Frontend: free typing always available; suggestion chips (≥44px); sends last ≤10 turns with each request; one request at a time; Retry reuses the same `requestId`; backup save; multi-tab adoption of the newer save; export/import.

## Exact regression (fresh cultivation campaign) — PASSES
| # | Message | Intent | Advances | Turn |
|---|---|---|---|---|
| 1 | Try to find out what your roots are | ACTION | yes | 1 |
| 2 | What do you recommend I should do | ADVICE | no | 1 |
| 3 | Find out what your roots are | ACTION | yes | 2 |
| 4 | Story direction: What do I do next then? | META | no | 2 |
| 5 | I’m confused on what I should be doing | HELP | no | 2 |
| 6 | H | UNCLEAR | no | 2 |
| 7 | Cultivate | ACTION | yes | 3 |
| 8 | Show me my stats | STATS | no | 3 |

Final turn 3. Verified three ways: direct handler test, over real HTTP against the local server, and typed into the real UI in Chromium. Clues c1 → c2 are distinct and connected; Cultivate changed Qi/Energy/XP (e.g. Qi 80→86, Energy 100→96, XP 2→3); the stats message matches the state exactly.

## Commands
```
npm test                                   # node:test, 34 tests (no network, no install needed)
PORT=3111 node scripts/dev.mjs             # local server: static /public + the real api/index.js handler
BASE=http://localhost:3111 SHOTS=/some/dir node scripts/browser-qa.cjs   # real Chromium QA (needs playwright)
```

## Test results, by kind (not conflated)
- **Unit/API tests (`npm test`, 34/34)**: exact regression; intent tables (~90 phrases across 8 intents, curly-quote variants, negation/question/hypothetical never ACTION, compound input, hostile input); dice valid/invalid (16 invalid cases); malformed JSON, oversized, wrong types, prototype-pollution-style ids; idempotent retry; 25 concurrent requests; tampered/forged/legacy saves; signed-save rejection of 8 edit types; cross-campaign save rejection; encrypted vault & key never in responses; fixed mystery + no early leakage + two different phrasing paths reach the same culprit; clue-order enforcement; 400-turn session invariants & bounded state size; cultivation rules; NPC/death/travel consistency; AI guard (mocked gateway).
- **HTTP tests (local, curl)**: `GET /`, `GET /api/health`, malformed JSON → 400, 2 MB body → 413, dice, regression → turn 3.
- **Real-browser QA (local Chromium, 41 checks)**: no console/page errors or failed requests in the clean desktop + iPhone-13 sessions; no horizontal overflow; all buttons/inputs ≥44px; input font ≥16px; input + tools visible without scrolling; no chip clipped; keyboard (Enter) submission; triple-click Send → exactly one request; lost-response retry applies exactly once with the same requestId; second tab adopts newer state; corrupted save recovers; tampered save rejected with a clear message; reload restores save; export contains no hidden-GM plaintext. Screenshots were reviewed by eye and found two layout defects (input pushed off-screen; chip clipping) which were fixed and re-tested.
- **NOT done**: Vercel preview/production tests, any test against the public URL, real iOS Safari (Chromium with an iPhone profile is an emulation, not Safari/WebKit), screen-reader testing, load testing.
- Expected noise: the 3 console/network events in the failure-injection sessions are the deliberately aborted request and tampered-save 409.

## AI integration (free-only) — honest state
- Default: **deterministic built-in narrator**. `/api/health` reports `aiMode:"deterministic"`, `ai.verified:false`. The UI badge reads “Built-in narrator”.
- AI is used only if the operator sets `ENABLE_AI=1`, `AI_GATEWAY_API_KEY` (or OIDC) **and** `FREE_AI_MODELS` (comma-separated model ids; first is used). There are **no built-in model names and no automatic fallbacks**. 402/403 disables AI for an hour; 429 for a minute; any failure falls back to the deterministic text.
- `ai.verified` becomes true only after a real request succeeds in that server instance. The only test of the AI path used a **mocked** fetch. **No real gateway request has been made.**
- The AI receives an already-resolved outcome and may only re-word it (≤1 call/turn; informational turns and clue discoveries never call it). Mechanical stat lines are appended by the engine. Output containing not-yet-unlocked secrets is rejected.
- Free-tier facts, from Vercel's official AI Gateway pricing page (last updated 2026-09-08): free tier covers only a subset of models (the dashboard lists “Free Tier models”), is rate-limited per model (429), buying credits moves the team to the paid tier, auto-reload is off by default. The page gives no dollar amount for the free credit, so none is claimed here. **The code cannot verify billing state**: the operator must pick models from the Free Tier list, never buy credits, and leave auto-reload off. Use Vercel budgets as a backstop.

## Security model and limits
- Without `STATE_SECRET`, saves are *validated and plausibility-checked*, not signed: a player can still edit within what the rules could have produced (e.g. a bit of extra XP/clues up to the per-turn caps). Health reports `stateIntegrity:"validated-only"`. Set `STATE_SECRET` to enable HMAC signing (any edit → 409).
- Hidden GM state (`alert`) is AES-256-GCM encrypted in `state.vault` when `GM_VAULT_KEY` (or `STATE_SECRET`) is set; otherwise it is re-derived from clues (`gmVault:"derived"`). Keys are server env only; never in responses (tested).
- The server is stateless. It prevents double-apply of a *replayed requestId against the state it produced*, and the client serialises requests. It cannot detect two different devices acting from the same old save (a signed save is simply replayed from that point). Real cross-device consistency would need a database (not added: free-only).
- Intent classification is rule-based English. Unusual paraphrases can land in UNCLEAR (which asks, and costs no turn). AI-assisted classification was deliberately not added.

## Unresolved / next steps
1. Push branch `repair/intent-layer-20261201` (link GitHub access or push locally).
2. Set `STATE_SECRET` and `GM_VAULT_KEY` in Vercel (Preview + Production). Without them the game works but is “validated-only”.
3. `vercel deploy` (PREVIEW). Run `BASE=<preview-url> node scripts/browser-qa.cjs` and the HTTP checks. If Vercel Deployment Protection is on, use a bypass token. Note the Vercel function layout (`api/index.js` + rewrites, `public/` static) was not exercised on Vercel itself — only locally via `scripts/dev.mjs`.
4. Only after preview passes: promote to production and repeat against the public URL.
5. Optional: choose a free-tier model, set the three AI env vars, make one real request, confirm `/api/health` shows `ai.verified:true`.
6. Content depth: only the cultivation campaign has NPC dialogue branches and a timed world event chain; the other five have a 4-clue chain, 2 NPCs and one event each.
7. Run real-device iPhone Safari testing.

## Preview deployment (added 2026-12-03)
- Vercel project `prj_H1WeVBjLMAoG6ojstWcOHwXIVpbv` (team `game1-28c0`, Hobby). Production NOT touched.
- Preview deployment `dpl_Hfsz6WTedgRh3Q51CRGb8aqxif5m`, state READY, target preview,
  URL `infinite-realms-a4ragntxl-game1-28c0.vercel.app` (protected by Vercel Authentication).
- Created by direct file upload (the project is not linked to GitHub; Vercel's GitHub fetch returned rate_limited).
  Source = commit 962b4ee (the 13 runtime files). All 13 stored SHA1s were compared with the local files and match exactly.
  Earlier incomplete preview deployments from this attempt (dpl_3wRup…, dpl_FiviT…, dpl_EGL6Q…, dpl_GADW8…, dpl_GpQd7…) are partial and should be ignored.
- Verified over HTTP on the preview (GET only, via the Vercel connector): `/api/health` 200 (version 0.10.0-intent-layer,
  ai deterministic/unverified, stateIntegrity validated-only, gmVault derived, worlds 6), `/api/worlds` 200 (6 worlds, no secrets), `/` 200.
- NOT verified on the preview: POST routes (the 8-message regression, tampering, dice), real-browser desktop/mobile QA, iPhone Safari.
  Preview protection blocks the test tools. Local results (34/34 API tests, 41/41 Chromium checks) apply to byte-identical code but are not Vercel-runtime results.
- Note: Vercel injects its feedback script on previews; the CSP (`script-src 'self'`) will block it and may log one console CSP error on previews only.
- Production promotion: NOT done (acceptance incomplete).

## Questner-style update (2026-12-03)
- Added: endings (2 per campaign, star rating, late ending in the cultivation world), custom adventures (Fantasy/Sci-Fi/Mystery/Horror, deterministic, free, no AI), game browser (search, genre filters, Continue), collapsible "More" tools, ending screen with Play again.
- Bugs found by playing: finale text was classified UNCLEAR before matching; "Run a … analysis" was read as travel; "Burn the journal…" was read as a clue question. All fixed with tests.
- Verified locally: `npm test` 61/61, Chromium QA 52/52 (desktop + iPhone 13 emulation). NOT verified: real iPhone Safari, the Vercel Preview (SSO blocks tools), real AI.
- Other tools (e.g. ChatGPT) editing in parallel: other branches on the remote (deploy-*, main) were not touched. Work through branches and merge by PR to avoid conflicts.

### Round 2 (2026-12-03): Questner-style home + 6 new genres
- Home now mirrors Questner's structure (top bar with New Game / Your Games, Search + Genre + Sort, Your Games, Trending, Popular, Custom Adventure form). Layout/structure only; no text or art copied.
- New genre templates, taking trope categories seen on mangak.io's home page (romance, isekai/reincarnation, progression/hunter, slice of life, historical, supernatural/monsters): Romance, Isekai, Action, Slice of Life, Historical, Supernatural. 14 ready-made "Popular" adventures use them. All content is all-ages (the 18+ material on that site was not used).
- Tests: 73/73 unit, 52/52 Chromium (desktop + iPhone 13 emulation). Not verified: real iPhone Safari; Vercel Preview (SSO).

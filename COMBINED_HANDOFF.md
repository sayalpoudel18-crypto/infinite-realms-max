# Infinite Realms Max v0.9.6: combined dialogue preview

Baseline: v0.9.5 at c05fb8d (existing Redis saves, deterministic game state and the Lin/prism/chamber path).
Claude reference: repair/intent-layer-20261201 (962b4ee; handoff d47d7fb), plus the newer game discovery, templates, and endings work in c714f51.
The engines diverged at v0.9.1. Their cultivation routes have different culprits, NPC names, locations and state contracts. This is a selective port, not a merge of competing state engines. It does not introduce a save migration or switch to Claude's optional gateway.

**Combined changes**
- Add Claude's archive keeper and warning idea as an optional route in the existing story. Wen Ruo remembers the warning and appears in the ending if warned. Ren remains the culprit in this continuity.
- Port one-action-at-a-time handling and read-only evidence and nearby NPC reports.
- Give all six opening contacts distinct entrances and speech; Lin now remembers personal disclosures and responds to player consent. Casual chat no longer hands over the evidence for the player.
- Keep Enter-to-send, existing local/Redis persistence, bounded transcripts and request idempotency from v0.9.5.
- Port the 14 curated presets, 10 total genres, customizable setup, search, and two possible finales per template. Newly created worlds use the existing authoritative save service, not Claude’s older browser-authoritative save format.
- No paid model calls or changes to production settings.

**How to verify**
- `npm run build && npm test`
- `npm start`, then `python test/browser.py` with Playwright Chromium and WebKit installed.
- Try the Hollow Star opening: investigate your roots, ask Lin about the prism, tell him you're scared, say yes, go to the archive and talk to Wen Ruo. Later, after finding the signed order, warning Wen is optional; show Lin the order to close out the chapter.
- No live Claude session was inspected. If Claude has a newer branch, compare its commits against this branch and coordinate changes before editing the same files.

## Claude polish pass (branch claude/combined-polish-20261204, on top of fcba242)
Scope: engine behaviour only. The save system, Redis/SQLite store, request ids and UI are untouched.
- Custom adventures now answer "look around", greetings ("hello"), "what is my goal?" and free-form actions without spending a turn (previously all returned the same "doesn't follow a lead" line).
- Hollow Star: after the chapter is complete the first suggestion no longer loops on "Ask Examiner Lin about the evidence"; it offers Cultivate / stats / Rest.
- Verified by autoplay over HTTP: all 14 presets reach an ending in 7-8 suggestion taps. `npm test` 15 pass, 1 skipped (the skip pre-dates this pass).
- Gaps vs Claude's own branch, not ported: the five other built-in worlds (Tower, Neon City, Villainess, Apocalypse, Starship) are generic one-clue stubs here, while repair/intent-layer has full locations, NPCs, clue chains and endings for them. Porting needs adapting those worlds to this engine's state format; not done.
- Not verified: real iPhone Safari; browser tests (Playwright) not run in this sandbox pass.

## v0.9.7: five expanded worlds
Based on the merged Claude polish commit `9eb7d8a`. The Tower, Neon City, Villainess, Afterfall, and Starship campaigns use Claude's authored maps, named NPCs, four ordered clues each, changing world events, and two endings each. The finale requires evidence and the right place. Hollow Star and the adventure library keep their current engines and stories.

The new story model is selected only on creation and stored inside the existing authenticated record. Existing campaigns keep their old continuity. When a player opens an older save, the “Play expanded story separately” button uses a distinct save ID and does not erase the original. Different preview hostnames still have separate browser storage. The engine is deterministic and does not call paid AI.

## v0.9.9: Questner-inspired reading and discovery
The original Infinite Realms interface now uses a dark reading layout, gold accents, original illustrated covers, search, genre and sort, per-device saved games, bookmarks and pins, and a collapsible mobile Game Menu. The menu includes character, objective, discovered clues, private local notes, text size/font options, and recent story export. The renderer and save protocol are unchanged. No Questner assets, account, ratings, API, or paid narration were copied or connected.

## v0.9.10: natural follow-ups and separate playthroughs
The reported iPhone transcript is now an automated regression. The narrator normalizes common spirit-root typos, uses the active scene to answer short follow-ups, describes what the player knows before revealing hidden lore, and can clarify the same clue in different words. Clarification does not spend time. Lin waits for explicit consent before the prism test.

Restart commands are non-destructive. They offer a button to create a separate save only after the player clicks. The Fire/Sunheart route has its own opening, clues, and starting Qi. Existing playthroughs remain under Your games on the same hostname. No paid narration or changes to production.

## v0.9.11: chapter two and guest play
The finished Hollow Star and Sunheart chapters now lead to **The Bell Beneath the Rain**. Follow Wen's letter to the archive and the bell tower, build a case, and pick between public disclosure, a private inquiry and a bargain. Choices change trust and faction standing. Dialogue can remember a promise to Mei, and informational requests do not decide for the player. Both endings and previous saves live in the same authoritative campaign record; no model API or paid fallback is used.

The Game Menu now shows discovered clues across both chapters and a recent story timeline. Use **Share this adventure** on a built-in or public preset to open that world with independent guest progress. Shared links contain no save key. Run `test/guest.py` in both browser engines for the anonymous user journey.

Guest players can tap a short suggestion to act immediately or type in their own words. Reading settings can switch suggestions back to draft-only for players who prefer to edit before sending. Short chapter phrases such as “read the letter” work without a formal command.

## v0.9.12: portable encrypted save access
Game Menu → Back up this save downloads a passphrase-encrypted file that can reopen the same server campaign in another browser or compatible preview. Restore save on the home screen checks that the record is present without creating an empty replacement, and adds a separate local entry without overwriting any saved game. The passphrase and file decryption stay on the device; the save key is never put in a link. This file is a key to an existing server save, not an offline copy of the full story and not a backup of private device notes. Keep both the file and passphrase private. Older previews without the export button cannot create this file.

## v0.9.13: Cultivation profile, character memory, and actual reset
- Choose a mystery root, the high-grade Fire path, or the normal-grade Fire and Water route. Elements, grade, power, realm, and abilities come from game state. Root questions, including common typos, don't spend turns. The original mystery remains unidentified until the examination is complete.
- The cultivation panel shows the next breakthrough and its Qi/XP requirements. Six original techniques spend or restore real resources, award training XP, or provide a shield. Locked/unaffordable techniques don't spend a turn. Influences: the arduous advancement in *Martial Peak*, past knowledge versus starting talent in *Tales of Demons and Gods*, visible growth in *Solo Leveling*, and technique prerequisites in *A Regressor's Tale of Cultivation*. No plot, assets, abilities, or dialogue were copied.
- Characters remember explicit names, goals, promises, or concerns told to them. Their notes are separate per character and do not depend on the bounded chat transcript. The narrator is free and rule-based, not a generative model API.
- Game Menu → Delete this playthrough requires typing DELETE and checks the current revision. The save and retry receipts are removed, and an empty tombstone prevents a stale tab or backup from resurrecting it. Starting again uses a fresh key.

Cultivation research for this release: [A Regressor’s Tale of Cultivation ch. 36](https://asurascans.com/novels/a-regressors-tale-of-cultivation/chapter/36) and [ch. 39](https://asurascans.com/novels/a-regressors-tale-of-cultivation-7de80a82/chapter/39) show tradeoffs between multiple affinities and matching methods. [A Record of a Mortal’s Journey to Immortality ch. 127](https://www.wuxiaworld.com/novel/rmji/rmji-chapter-127) shows an advancement ladder distinct from aptitude. [Murim Login ch. 34](https://asurascans.com/novels/murim-login-ce13e3a9/chapter/34) separates technique mastery from reputation and realm rank. Infinite Realms uses original rules: single, mixed, and mutated roots; 4 realms × 3 stages; three story-earned realm trials; and technique mastery with lower resource costs. No canon system was copied wholesale.

Deployment: moved story and storage modules outside `api/`. The free Vercel deployment exposes only `api/index.js` as a function, rather than counting every helper as a function.

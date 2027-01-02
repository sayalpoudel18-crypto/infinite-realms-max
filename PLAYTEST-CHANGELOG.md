## 0.9.173 — Tower intake follow-up

- After a failed cull rescue, ask the lobby intake staff to check the two recruits. One separate 3-energy check can confirm their arrival, or leave their safety unconfirmed. The original attempt remains recorded.
- A confirmed check earns 1 XP and up to 1 Kade trust. Neither result reveals his sister or chooses an ending. Recap and ending preserve the result.

## 0.9.172 — Farm apple seed for spring

- After finding the warmth, reserve the actual carried apple seed with Nuri as an alternative spring preparation. It costs 2 energy, removes the seed from inventory, and earns 1 XP.
- The seed is stored, not planted; it cannot replace the shared warmth. Both endings remember the handoff, and the seed cannot be collected again after reserving it.

## 0.9.171 — Recall the Festival apology

- Ask whether you apologized or whether Theo forgave you. The answer distinguishes the actual conversation from unrecorded forgiveness, before and after the ending. No turn is spent.

## 0.9.170 — Festival apology

- Explicitly apologize to Theo in the Courtyard once. It costs one turn, no energy, and can earn one trust without admitting authorship of the letters. Questions and remote requests do not act.
- The apology survives reload, appears in the recap and either ending, and cannot be repeated for more trust.

## 0.9.169 — Neon case memo questions

- Ask what is on your Pocket Recorder, whether the case memo is current, or what earned findings are missing. Answers distinguish the saved snapshot from newer discoveries without recording or spending a turn.
- Added HTTP and browser regressions for stale and updated memos on both endings. Private notes are not shared with Pike.

## 0.9.162 — Horror exit and safety questions

- Custom Horror answers ordinary questions about the locked entrance, companion, evidence and carried gear.
- An optional physical exit check costs 2 energy and one turn; it fails without opening the door and is remembered through the ending. No duplicate charge or automatic solution.
- Added browser, HTTP and old-save tests. See FIRST-PLAYER-REVIEW-HORROR-EXIT-20261230.md.

## 0.9.161 — Custom Mystery case details and receipt note

- Natural case, victim, evidence, equipment, camera, companion and witness questions now reflect actual findings. No invented murder, phone or signature.
- One optional handwritten receipt detail note costs 1 energy and one turn, creates an actual item, records the exact original clue, and never substitutes for the purchase file or automatically discloses evidence. Both original witness arrangements and endings remain available.
- Added focused HTTP, 52 movement-turn memory, browser and older-save regressions. See FIRST-PLAYER-REVIEW-MYSTERY-RECEIPT-20261230.md.

## 0.9.160 — Preserve over-limit story drafts

- Actual mobile text insertion in both browsers previously silently lost the last 258 characters of a 2,758-character draft. Now the full draft remains visible and saved in the tab, with a live count and explicit 2,500-character send limit.
- Enter and Send cannot submit overlong content; quick actions and explicit retry of an earlier request preserve the overlong next draft. Exact-boundary requests still work. Server error gives the clear limit without changing saved state.
- Added actual browser, API boundary, retry and older-save regression. See FIRST-PLAYER-REVIEW-COMPOSER-LENGTH-20261230.md.

## 0.9.159 — Supernatural village warning and summoner questions

- Natural spirit, summoner, power, sensing, protection and ward queries follow earned facts rather than recycling the menu.
- Optional factual village warning after inspecting the shrine costs 1 energy and one turn, and is remembered at either ending. No unsupported safety guarantee, new clue, binding, or duplicate payment. Ward/talisman maps to the original spare charm choice.
- Added focused tests, both original preparations and endings, 52-turn memory, browser and older-save migration. See FIRST-PLAYER-REVIEW-SUPERNATURAL-WARNING-20261230.md.

## 0.9.158 — Custom Slice of Life market work

- Natural work, income, housing, food, clock and personal goal queries no longer recycle the opening/menu.
- One optional market commission: steady packing costs 3 energy and earns 3 in-game gold; rush delivery costs 4 energy and has a real 60% starting chance for 7 gold, no wage on failure. Both preserve evidence and stock; wages can fund the existing tasting round.
- Added exact boundary, 52-turn, save, browser and both original ending regressions. See FIRST-PLAYER-REVIEW-CUSTOM-MARKET-WORK-20261230.md.

## 0.9.157 — Orion ship systems and natural questions

- Fresh guest ignored seven natural equipment, life support, tablet, communication, repair and supply questions. Grounded exact answers and optional initial/post-pull bridge diagnostics now work.
- Each report records a local reading for 1 energy and one turn, with no invented oxygen number or automatic course selection. Reports persist, appear in recaps and remain available after either ending.
- Added targeted HTTP and browser regressions including typos, 52 moves, preserved clues and repeat guards. See FIRST-PLAYER-REVIEW-ORION-SYSTEMS-20261230.md.

## 0.9.156 — Tower cull rescue
- The carried Interface Wristband provides real status and optional two-energy calibration before the cull. Help Kade guide two recruits after the cull starts: a real single dice check, 5 energy, success grants XP and trust; failure costs HP and does not invent deaths. Calibration adds 15 percentage points. Saved results survive recap and both existing endings, without revealing the attempt log or locating Kade’s sister.

## 0.9.155 — Reliable first load
- Shows a loading message before the game code arrives, and keeps header controls disabled until their handlers are ready. A delayed or failed game module gives honest guidance and a reload button without clearing existing saves, drafts or guest links. Works on conventional and browser-only builds.

## 0.9.154 — Focused library navigation
- Searching or opening Your Games now closes creator, root picker and backup forms without discarding the creator draft. Each tool opens alone; the browse footer no longer opens the creator unexpectedly. Compact phone layout keeps cards and search controls closer to the first screen, without shrinking 44px controls.

## 0.9.153 — Neon Detective Pocket Recorder
- Record actual earned observations as a private case memo on the carried Pocket Recorder. One turn per recording session, one real inventory entry; update only after new evidence. Playback and recap preserve the exact recorded words. No copied video, fabricated fingerprints, new evidence or automatic disclosure. Existing camera-signature/badge decisions and both endings still work.

## 0.9.152 — Villainess contract copies
- Copy the carried engagement contract at the study after seal examination: 2 in-game gold, one turn, exact known seal/ink marks only. Keep it private or deliberately deposit under seal at the open court for a receipt. No new clue, name disclosure, signature or verdict. Both routes and Odile choice remain; copy state visible in court journal/recap and ending. Basic engagement/title questions answer honestly.

## 0.9.151 — Afterfall ration choices
- Eat one actual Ration Pack at the shelter to recover up to 35 energy and prepare once for gate retrieval. The 15-point dice bonus is consumed on success or failure. No hunger countdown, invented HP treatment, clue, or automatic choice. Food used personally cannot also be shared. Honest safety replies use known evidence. Saved meal and retrieval records survive reload and both endings.

## 0.9.150 — Earned Fantasy Lantern Spark
- Custom Fantasy magic questions now explain an optional supervised lamp exercise. Actual bounded dice practice costs 3 energy, can fail, unlocks Lantern Spark and a real glass lantern on success. Casting costs 2 energy and lights the carried item; neither action gives unauthorised clues or determines the ending. Saved skill, attempts and light appear in recap and ending, distinct from the witness decision.

## 0.9.149 — Custom creator keepsakes
- Optional actual starting keepsake and creator-written inscription/contents. Inspect or open it once to record the details in milestones; questions and repeated inspections do not advance. No fabricated evidence or powers. Older opening objects receive a truthful contextual response instead of a stock menu. Optional blank fields preserve existing game IDs; shared setup and encrypted backups preserve actual item data.

## 0.9.148 — Honest library and recently opened games
- All adventures returns to the complete library, not the six featured cards. Built-in presets are no longer mislabeled as Custom (including older separate saves). Your Games defaults to confirmed recent openings on this device, pinned games first; old unrecorded games remain visible. No global play counts or fictional activity.

## 0.9.147 — Farm and Fox seed and real-world rule failure
- Natural questions explain Nuri, frost and finite warmth; the actual opening gift is now inventory. Deliberate fallen pear warming fails with 2 energy cost, persists in recap, and allows rest. Both original fair and seed endings preserved.

## 0.9.146 — Festival Rival real rehearsal and dialogue
- Add an optional bounded rehearsal with actual hidden dice success/miss, energy cost, earned XP and trust, and retry guidance. Explain the letter, Theo’s feelings, the prize and voluntary final choices as evidence is earned. Saved rehearsal survives reload and appears in recap and ending.

## 0.9.145 — Spire rescue preparation and conversation
- Explain roster clearance, Rex’s motive, first bell and rescue outcomes. Buy one optional spare sling for 3 gold and 2 energy, gaining actual gear and 1 trust when below cap; both endings remember it without fabricating a rescue.

## 0.9.144 — Creator starting resource rules
- Standard, Scarce supplies and Well supplied set real initial stats and gold; scarce HP and energy limits persist through rest. Default preserves older world IDs, non-default choices have distinct saves, and shares/backups keep the rule.

## 0.9.143 — Aldmere dialogue and gate consequences
- Explain why Ren was summoned, Quill’s motives, the keys, guild obligation and the two incompatible gate choices as evidence is earned. Keep the earlier ending’s actual recorded outcome. Ordinary questions never spend a turn or choose for the player.

## 0.9.142 — Creator opening scene
- Optional creator-written opening, durable recap and read-only recall. Distinct opening scenes produce distinct worlds; blank fields retain existing identities. Share links and encrypted backups preserve the scene. The authored genre chapter and rules remain intact.

## 0.9.141 — Rosethorn natural questions
- Clarify accusation, signature, danger, escape and both rescue choices as evidence is earned; Pera explains her motive and remembers the immediate follow-up after reload. Questions do not consume time or choose an ending.

# Infinite Realms Max playtest v0.9.140

- **Long-story recap:** actual saved evidence and choices now survive the rolling transcript in "Recap story", with distinct reached cultivation chapters, recorded outcomes and current objective.
- Game menu > Story timeline shows saved milestones separately from recent movements. Old evidence is not rewritten; hidden clues and future chapters are not revealed.
- Real 54-resolved-turn regression, all 25 fresh recap paths and actual Hollow Star Chapter II/III path. See FIRST-PLAYER-REVIEW-RECAP-20261229.md.

No new database, account, paid AI or production change.

# Infinite Realms Max playtest v0.9.139

- **Blackwood Manor:** natural questions about the locked door, voice, Wynn's fear and the danger; distinct immediate follow-up, original reason for entry, evidence-aware escape explanation.
- Optional deliberate whistle response costs one turn and 2 energy once, remembered in the journal. Both escape paths preserve their different journal custody and outcomes; prior saves and endings are unchanged.
- A 53-resolved-turn test proves the new echo and remembered character name outlast the recent transcript. See FIRST-PLAYER-REVIEW-BLACKWOOD-20261229.md.

No account, database, paid service or production change.

# Infinite Realms Max playtest v0.9.138

- **Rank Zero Hunter:** original clearance-tag opening, Dex's personal motive, direct answers about rank, power, proof, test and council. New clue removes stock goal repetition.
- Public roster invitation and overnight ledger correction are explicitly distinct; new ending titles match the actual saved clearance. Questions never choose a route. Previous saves and ending titles remain intact.
- See FIRST-PLAYER-REVIEW-IRON-GATE-20261229.md and repeatable guest regressions.

No account, database, paid service or production change.

# Infinite Realms Max playtest v0.9.137

- **Creator sharing:** opt-in guest link contains only canonical creator setup; recipient previews details and expressly starts a separate run, never the original save.
- Links also work when opening one in a browser already on the game. Invalid/oversized links are rejected, and creator drafts, notes, campaign keys and progress are kept separate.
- Full existing adventure engine, all original stories and legacy title identities retained. No community publication or global play-count claims.

No account, database, paid AI or production change.

# Infinite Realms Max playtest v0.9.136

- **Neon Harbor:** missing-person questions, Sam's motive and immediate follow-up, original receipt evidence, witness trust, actual inaccessible pier, and deliberate rescue tradeoffs.
- The last clue now explains both choices, and new endings are titled One on the Launch and Seven at Sunrise. Old records retain their original titles and clue text; no automatically chosen ending.
- FIRST-PLAYER-REVIEW-HARBOR-20261229.md records the real guest experience, including the initial test race and the corrected turn-based browser assertions.

No account, database, paid service or production change.

# Infinite Realms Max playtest v0.9.135

- **The Silent Station:** public opening facts, passenger uncertainty, Kai's reason for staying, immediate pronoun follow-up after reload, evidence interpretations and trust/rescue options answer ordinary questions without taking the player's turn or revealing undiscovered facts.
- Both rescue endings reflect actual passenger safety, privacy, and Hale's position. Older evidence is left intact. See FIRST-PLAYER-REVIEW-AURORA-20261229.md.

No new account, database, paid service or production change.

# Infinite Realms Max playtest v0.9.134

- **Creator:** optional distinct adventure title, with legacy blank-title IDs and story seeds unchanged; named versions can coexist and the same details still offer the duplicate-run choice.
- **Saved games:** concise custom adventure card introductions, full personal aim retained in the story; title survives drafts, transfers and full browser-only backup restoration.
- See FIRST-PLAYER-REVIEW-CREATOR-20261229.md for tested guest flow and remaining limitations.

No new account, database or paid API. Separate browser-only preview candidate; production and older cloud saves unchanged.

# Infinite Realms Max playtest v0.9.125

- **All-world playtest:** Twenty public worlds and five additional roots were played as isolated guests. Both endings of every preset and every non-cultivation main world were sampled; all roots reached Chapter II. See WORLD-PLAYTEST-20261229.md.
- **Natural companion guidance:** “Ask [companion] what I should do next”, “where we should go next”, “how we should proceed” now answer with the actual current lead; questions about feelings use the original scene dialogue instead of generic rejection. Short clarification after status/reload follows the actual recent lead, not an older topic.
- **Iron Gate:** The companion Dex and the separately named witness Rookie Dex can be addressed independently, retaining their established names, separate memory and recorded evidence.

No public preview or production deployment; no paid services or new database/login.

# Infinite Realms Max playtest v0.9.124

Local release candidate; not deployed.

- **Original artwork:** Distinct painterly illustrations for all twenty built-in stories and five root variants, eight named character portraits, labeled world banners, fixed cover proportions, lazy loading and a vector fallback. New original review-safe card descriptions. Art provenance in ART-SOURCES.md.
- **Afterfall risk:** A one-time gate-side ration retrieval uses server-side d20 odds adjusted for fatigue/injury. It costs 5 energy; success earns a ration and XP, failure can cost up to 8 HP. The gate remains sealed and no clue or ending is chosen. Exact result survives reload and appears in the journal.
- **Long-session regression:** Fifty actual travel turns and reload retain four independent character facts, invalid messages do not mutate progress, attempted story-rule overrides do not grant stats, separate guest keys cannot access the original save. A bounded 16-duplicate and 16-concurrent-command test proves exact-once turn/energy effects on local SQLite.

No paid service, account setup or database provision. Public playtest and production unchanged pending verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.123

Local release candidate; not deployed.

- **Light mode:** Switch the original dark theme to a warm parchment palette from the library or the game menu. The choice is stored on this device; it works during a pending reply, without touching the save or clearing drafts. If storage refuses the preference, keep the theme and retry saving.
- **Input tolerance:** Common root spelling variants, natural question-word typos, Unicode whitespace and punctuation work without spending turns. Extra spaces between “and then” are recognized outside quotes; remembered words and subsequent commands stay separate.
- **Jae:** Lantern lesson follow-ups use the actual recent dialogue instead of stealing roster, personal-memory or training questions. Pending examinations and trust caps are respected.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.122

Local release candidate; not deployed.

- **Lantern Lane:** Count exactly forty portions, choose and revise a serving plan before the festival, and record the actual sold, tasted and gifted bowls. Shared-stall earnings are split at two in-game gold per paid bowl; contest tastings award reputation rather than cash. Giving the lantern lighter a bowl can earn Haru’s trust. Old completed festivals are not backfilled.
- **Story search:** A delayed reply no longer replaces the active search input or changes its selected text. New matches update in place; unchanged results and result counts are not repainted.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.121

Local release candidate; not deployed.

- **Chapter VI: The Measured Spring:** Measure a leaking spring using your confirmed elemental affinities (12 Qi, 3 energy) or a manual measurement (5 energy, no Qi). A recorded choice allocates the last vessel to households or supervised training, with distinct faction effects. Neither repairs the leak or raises the realm.
- **Personal conversation:** Short follow-ups about a remembered name, goal or concern survive status checks and reload without interrupting a pending examination choice.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.120

Local release candidate; not deployed. Includes v0.9.119 and the changes below.

- **Farm and Fox:** After discovering where the warmth went, return to the Farm Orchard for one optional spring preparation. Wrap a pear cutting (4 in-game gold, 3 energy, 1 XP) or prepare a shared nursery bed (5 energy, 2 XP). Neither creates warmth, saves seed, promises a successful graft or decides the ending. Nuri remembers what you prepared, and both endings reflect it.
- **Choice safety:** A failed browser preference write cannot switch draft-only actions back to instant actions during a reply. The visible action-mode cue shows what a tap will do. Retry saving your settings without changing the selected mode.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.119

Local release candidate; not deployed. Includes v0.9.118 and the changes below.

- **Technique conversations:** A question about a locked, unavailable or resource-blocked technique, or a named recommendation, stays in context after a few read-only status checks and reload. Explicitly unrelated dialogue or travel clears that topic. Questions spend no turn, Qi or energy.
- **Technique mastery plan:** Open Realm and techniques and select Mastery plan for an unlocked technique. See exact costs to the next mastery milestone and full mastery, the effect of mastery discounts, and how many consecutive uses are currently possible. No automatic practice, recovery, shield consumption or time spent.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.118

Local release candidate; not deployed. Includes v0.9.117 and the changes below.

- **Shop tasting:** After finding the disputed stock, buy small separate samples in the Shop Kitchen and choose a budget tasting dish (3 in-game gold, 2 energy, 1 XP) or signature dish rehearsal (6 gold, 4 energy, 2 XP). One round. Both change the festival scene without consuming the marked stock or choosing an ending. Costs are shown before the tap.
- **Sci-Fi witness:** After finding the sealed case, visit the witness in Engineering Bay. Ask them to speak voluntarily or agree to keep their name and statement out of the presentation. The original named statement remains on record either way; no automatic public testimony, cover-up, or extra clue. Both evidence preparations and both endings remain available.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.117

Local release candidate; not deployed. Includes v0.9.116 and the changes below.

- **Extra cultivation practice:** After redeeming a Chapter V pass, coach the apprentice in ordinary footwork (4 energy, 2 XP, +1 Outer Disciples standing) or refine your own footwork (3 energy, 1 XP, one nonstacking sparring focus). One optional round, no Qi, rank, realm or technique mastery change.
- **Reading settings:** Extra-large story text and more space between letters, words and lines. These settings affect the transcript, not the action buttons, and remain in effect during replies even if browser storage refuses a preference write.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.116

Local release candidate; not deployed. Includes v0.9.115 and the changes below.

- **Hunter evidence:** After finding the original test, prepare a public score copy or seal a private copy in the Vault. A separate turn adds the copy to inventory, not a clue or rank. The chosen custody changes either ending; the journal distinguishes preparation from actual display.
- **Guardian case:** Free questions distinguish calming a frightened guardian from catching, owning or forcing a contract on it. The journal records the chosen resolution, including whether the culprit merely fled or was barred pending a hearing. A binding command does not silently select the voluntary calm ending. Older completed saves retain their original outcome.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.115

Local release candidate; not deployed. Includes v0.9.114 and the changes below.

- **Isekai gate record:** Ask about the summoning, the missing heroes, or a return home. The evidence and selected ending determine what is known. Restored strength is not proof of a safe return, and breaking the seal does not open a portal.
- **Hunter case record:** Ask whether the duel actually took place, whether the council removed the key, or whether you qualify for or have climbed the tower. Restoring clearance does not automatically clear a floor or prove a combat victory. The journal and follow-up replies preserve the chosen outcome.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.114

Local release candidate; not deployed. Includes v0.9.113 and the changes below.

- **Romance case record:** Ask whether the festival date happened, whether the letters were read publicly, or whether the sender apologised. The game distinguishes agreement from the actual meeting, friendship from an ongoing romance, and a promised apology from a recorded apology. The journal and download show only established facts, including older saved endings.
- **Custom adventure setup:** Keep an unfinished setup across navigation, or deliberately discard it with a separate confirmation. Discarding cannot erase an existing game or let an outdated request open a different adventure.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.113

Local release candidate; not deployed. Includes v0.9.112 and the changes below.

- **Trial choice protection:** When the Prism or Chamber Trial is ready and its choice is waiting, optional training cannot spend your reserved energy, Qi or focus. Choose a route or postpone the trial without spending time. Return and reopen that choice when ready. Older saves with depleted resources show recovery and postponement directly in suggested actions, then can continue their saved trial.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.112

Local release candidate; not deployed. Includes v0.9.111 and the changes below.

- **Blackwood evidence:** Discovering the physical bargain journal places one copy in your inventory. Burning it removes the book but preserves your clue log. Keeping it leaves the book intact. Ask what happened to it, or review Wynn’s safety plan after the ending.
- **Custom Horror evidence:** The physical book and the optional ritual warning copy are separate items. Questions and pronoun follow-ups report their actual fate, even after reload or the ending. The journal export distinguishes them. Old saves derive the book from earned evidence and their actual ending; no new clue or preparation is granted.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.111

Local release candidate; not deployed. Includes v0.9.110 and the changes below.

- **Villainess case record:** Ask whether Odile testified or whether the hearing began. Consent is not public testimony, and a summons is not a verdict. The narrator, pronoun follow-ups, and journal reflect the actual public ruling or private settlement, including whether Odile stayed anonymous. Questions spend no turn and never trigger an ending.

- **Save-link recovery:** Transfer instructions explain how to reopen an existing game after clearing browser data or leaving private browsing, and that private notes are not included. A new regression checks restoration after losing the browser link and verifies that only the original online game is restored.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.110

Local release candidate; not deployed. Includes v0.9.109 and the changes below.

- **Qi Recovery Pill:** After folio seven, buy one at the Testing Plaza booth for 16 in-game gold. Consume one for up to 20 Qi, no energy cost. Buying and using each spend one turn; the pill never awards XP, changes a root or advances a realm. It cannot be consumed at full Qi, zero HP or while a trial choice is pending. Compare with free cultivation and Still Breath; the menu and Qi guidance report actual stock, cost and current eligibility.
- **Custom and preset story timing:** All 24 mystery templates have milestone-based progress, not an eight-turn deadline. Ask how much time remains, check story time and clue count, or rest without missing a fictional deadline. The story menu states the actual turn count and completed status, with genuine timed authored scenes (such as the Tower cull) unchanged.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.109

Local release candidate; not deployed. Includes v0.9.108 and the changes below.

- **Practice passes:** Redeem an earned Chapter V pass exactly once at the Testing Plaza. Solo costs 6 energy for 3 XP and one nonstacking sparring focus; paired costs 3 energy for 2 XP and up to one Jae trust. A stamped pass remains as a receipt; review the actual lesson and its cost in the journal after reloading.
- **Orion personal dialogue:** Eun answers whether she has written, recorded or sent her private message, including "Did she send it?" after a reload. She does not pretend to have made a different kind of message or give access to its private contents. These are questions, not choices, and spend no resources or time.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.108

Local release candidate; not deployed. Includes v0.9.107 and the changes below.

- **Chapter V: The Unwritten Name.** Continue Hollow Star after the training-hall decision. A young apprentice is left off the outdoor practice slate. Read qualification rules and the register, then demonstrate controlled Qi (10 Qi, 4 energy, 2 XP) or basic footwork (3 energy, 1 XP). Choose a full solo practice pass or share the allotted slot under Jae’s supervision. Both issue a distinct inventory pass and award 3 XP, with different faction standing. No realm advances or stones are spent; the damaged hall remains closed. Review the qualification record, including earlier decisions, after reload.
- **Neon City:** Share the earned badge log with Pike, or keep it private, as a separate optional decision. Pike remembers what was disclosed and each finale reflects the briefing without changing the original camera report.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.107

Local release candidate; not deployed. Includes v0.9.106 and the changes below.

- **Safe training plans:** Compare ordinary cultivation with a lower-energy route using Cultivate, Still Breath and footwork. The plan uses your actual Qi, XP, root rates and mastery, and includes the next trial's separate cost and story requirements. No turns are spent and nothing is queued. Open the Realm and techniques menu or ask how to train efficiently.
- **Library refresh:** If a different tab clears the site's local storage, stale cached cards disappear from the shelf. Returning from a suspended tab refreshes the library too. Active drafts remain recoverable, and clearing the browser does not delete server playthroughs; an existing encrypted transfer reopens the same save.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.106

Local release candidate; not deployed. Includes v0.9.105 and the changes below.

- **Afterfall survivor evidence:** Ask Rook or Tomas about the recording, salt ring, vent grates or radio log. Their answers reflect the clues already found, and short follow-ups retain the right speaker after reload and status checks. The most recent earned evidence appears as an optional question in the action list. Neither dialogue nor a question selects an ending or discovers evidence.
- **Save transfer:** If the browser cannot create or activate the download, the current passphrase stays in the form for retry. The successful request tells the player to check Files or Downloads rather than claiming a file was saved. The transfer still opens exactly the same playthrough.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.105

Local release candidate; not deployed. Includes v0.9.104 and the changes below.

- **Tower search dialogue:** Ask Kade about sightings, safety or a specific floor. His replies use only information he knows. Follow up after a status check or reload. Warden Iri explains the intake register, public notice and private-note boundaries; she does not claim a sighting or read anyone's private notes. A recent speaker switch cannot make a vague log disclosure reveal it to the wrong person.
- **Tower search review:** The menu includes read-only search review and an optional question for Iri. The review includes only clues you have earned and the recorded search choice and ending. The private-search door ending no longer leaves Kade's original number in public. Existing completed transcripts remain intact.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.104

Local release candidate; not deployed. Includes v0.9.103 and the changes below.

- **Chapter IV remembers the previous case:** Public hearing, private inquiry and gate bargain each change the opening, old lead revisit and both allocation endings. The earlier public or sealed record remains intact. Ask Lin, Wen, Jae or Sui for clarification, including short follow-ups after a report or status check. Review the final report to read the actual consequences after reload.
- **Root-specific array tests:** The six confirmed roots produce distinct recorded observations when you deliberately spend 12 Qi and 5 energy on the controlled test. A free marked report records visible damage only; the measured report gives the repair team a flow baseline. Lin and Sui explain the difference, and both endings record the next required check. Neither method completes repairs or awards technique mastery. Earlier saved reports remain unchanged.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.103

Local release candidate; not deployed. Includes v0.9.102 and the changes below.

- **Root comparisons:** Ask about the actual known roots, grades, healing, shielding, XP, focus and ordinary cultivation speed. Comparing no longer triggers an examination or spends a turn. Unknown roots are not invented, and the mystery path stays hidden until confirmed. Lin and Wen answer only at their established locations.
- **Chapter IV: The Hall of Borrowed Light:** Continue Hollow Star after the Chapter III gate-record decision. Investigate a broken training hall and missing maintenance allocation, then choose a paid controlled Qi test or a free visual report. The actual report enters the journal and inventory. Decide whether to allocate three spirit stones to supervised courtyard training or reserve them for repairs; both keep the damaged hall closed, with different faction standings and outcomes. The previous public/sealed record remains intact and changes the opening and ending. Reload keeps all choices, evidence, and costs; the decision can be reviewed but not repeated.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.102

Local release candidate; not deployed. Includes v0.9.101 and the changes below.

- **Court story:** Natural short follow-ups and pronoun-based topic switches work with Odile and Voss. Explicit new topics take priority over older dialogue; missing or mismatched speakers are clarified. Questions about the actual most recently found clue explain the evidence, not a stale conversation. Odile discusses the signature ink based on what you have discovered. Existing witness choices and both endings remain intact.
- **Draft protection:** If browser tab storage rejects a message draft or retry record, the composer explains what could not be kept. Retry saving text locally without sending another story action, or download the full current draft and any message awaiting confirmation. Successful recovery clears the warning. An already committed action is never repeated when checking the original receipt.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.101

Local release candidate; not deployed. Includes v0.9.100 and the changes below.

- **Signal Beyond Orion:** Eun can prepare her own voice note home or write a private letter after checking the navigation chart. Both are optional, take one actual story turn, and add recorded trust. Her choice changes either ending, remains separate from the evidence archive and warning, and does not claim that a message has been sent. Asking about it after reload respects her privacy.
- **How to play:** Ask “What can I type?” or “How do I play?” for current-scene examples, an actual available suggestion and reachable destination, and an example conversation with a present, unambiguous character. The Game menu includes a guide whose example buttons fill the composer only; existing drafts stay safe, regardless of the tap-choice setting. Finished games offer review examples rather than new actions. Character memory guidance uses the present character rather than Lin in every world.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.100

Local release candidate; not deployed. Includes v0.9.99 and the changes below.

- **Silver Chime path:** Metal, Normal Grade. Silver Thread, True Tone Lattice, Mirror Meridian and Silver Concord earn XP and prepare one sparring focus at their respective realm stages. Original resonance scenes connect the pillar and prism to folio seven, Jae’s lesson, second signal, bell hinge and seal tracing. All three trials, separate guest playthroughs, resets and encrypted linked transfers are supported. Metal training focus never stacks and does not change story decisions or trials.
- **Focus guidance:** Ask whether your sparring focus is prepared, where it came from, how many rolls remain, or which technique is best for focus. The menu shows the actual recorded source, or unknown for an older save. A focus drill preserves the original source if one is already ready. Guidance compares real unlocked, usable techniques and the two-energy measured-steps alternative, without spending a turn or inventing a technique.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.99

Local release candidate; not deployed. Includes v0.9.98 and the changes below.

- **Training shields:** The Realm and techniques menu and natural shield questions show whether one missed hit is protected and the recorded source. Older saves with an active shield but no source stay active without inventing a technique. Shield drills never stack; Earth now has additional parity coverage.
- **Measured steps:** You can spend two energy and one turn to prepare a single sparring focus. Ordinary sparring rises from 45% to 60% success, and Qi-guided sparring from 65% to 80%. The actual d20 threshold changes, not the roll. Focus is consumed on either hit or miss, stays separate from the one-miss shield, does not advance your realm or affect trials, and survives reload. Asking, planning, repeating or blocked actions do not spend resources.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.98

Local release candidate; not deployed. Includes v0.9.97 and the changes below.

- **Path of the Deepstone:** Choose a separate Earth spirit root, Normal Grade. Earth Qi steadies pressure and provides defensive training. Stonepress Form earns 1 XP and raises a non-stacking shield; Faultline Lattice, Mountain Frame and Deepstone Bastion unlock at the earned higher realms. The pillar, prism, folio, Lin's answers, Jae's lessons, signal clues and Chapter II/III affinity leads have original Earth-specific scenes. All three trials and existing endings remain playable; an unsupported mixed root is not silently selected.
- **Root selection and saves:** Known paths share a registry for the picker, root grade, initial resources, growth, separate-run launch, safe guest links and encrypted save transfers. Existing root IDs and server keys are unchanged. New Earth playthroughs and separate resets do not overwrite the original four paths, and the mystery root remains concealed until its examination.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.97

Local release candidate; not deployed. Includes v0.9.96 and the changes below.

- **Relationships:** Game menu shows recorded trust scores and faction standing. Ask how much a named character trusts you or your standing with a faction. Scores reflect actual choices and signed values; hidden, absent or ambiguous characters do not acquire invented scores. These are game records, not promises of loyalty. Reviewing them does not spend time.
- **People here:** The Locations panel and natural questions show named contacts in the current scene, including companions who travel with you and Chapter III's selected route contact. No future cast or hidden locations are revealed. Visiting Wen early now allows an introduction and remembered name without spoiling the examination clues. Completed games label their last scene instead of offering more actions.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.96

Local release candidate; not deployed. Includes v0.9.95 and the changes below.

- **Spelling hints:** A mistyped visible action or reachable destination can now suggest the exact command. One missing, extra, substituted or swapped letter in one word is enough for a clear match. Nothing is executed until the player sends the correct action or taps it. Ambiguous, conditional and blocked commands are not guessed.
- **Cultivation advice:** Ask which technique is best for XP, Qi recovery, HP recovery or defense. Advice compares actual unlocked skills, current mastery discounts, capped recovery and readiness. A general strongest-technique question explains the different roles rather than inventing a combat damage ranking. Trial requirements, low energy, full reserves, existing shields and the highest playable realm are respected. No action or resource cost for asking.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.95

Local release candidate; not deployed. Includes v0.9.94 and the changes below.

- **Latest clue:** Ask what you just found, review the latest clue, or recall a specific numbered record. The reminder displays the actual saved evidence. All fourteen preset adventures retain that selected record for follow-up questions after reload, even when the older wording differs. A list of clues does not select one for you. No time or resources spent.
- **The Hundredth Floor:** After Iri recognizes the marks, Kade can post a missing-person notice or keep a private search note about his sister. Either choice spends one real countdown turn. Kade keeps control of what he shares; your attempt log remains separate. Both routes change the ending and appear in the story journal, without claiming a sighting that has not been confirmed.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.94

Local release candidate; not deployed. Includes v0.9.93 and the changes below.

- **Jae's schoolbooks:** After the prologue, help Jae file a claim for his unpaid watch fee or find used primers for his sister. Each choice is optional, spends one turn, and is saved in the journal. Jae remembers your help in Chapter II; neither choice promises money you do not have or changes the murder evidence.
- **Clue conversations:** All fourteen preset adventures now have four distinct explanations for their actual earned clues. Short follow-up questions refer to the evidence you just found rather than stale conversation topics or future clues. Reviewing older saves preserves their original recorded wording and witness motives.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.93

Local release candidate; not deployed. Includes v0.9.92 and the changes below.

- **Sect supplies:** Willow Balm gives the starting story gold a real optional use. After reading folio seven, buy one dose at the Testing Plaza for 12 in-game gold and use it to regain up to 24 HP. Buying and using each spend one story turn; free resting remains an alternative. The menu displays the actual balance, inventory, recovery amount and blockers. Full-health use, questions, deferred plans and duplicate requests never waste supplies or charge twice. No real money.
- **Story time:** Hollow Star distinguishes the remembered third-bell death from the actual saved timeline. The original threat, warning or roster choice, and saved outcome are explained without inventing a day countdown. Elapsed turns appear in the Story & objective panel. Questions and requests to wait for the third bell never automatically train, rest or trigger an event. The Tower's real countdown is unchanged.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.92

Local release candidate; not deployed. Includes v0.9.91 and the changes below.

- **Companion dialogue:** Ordinary replies use the name you actually shared with that companion instead of reverting to the starting hero name. Personal-goal advice acknowledges the aim they remember and gives the real chapter lead, without promising that completing the case will fulfill the wider aim. Forgetting restores the default name and clears that listener's fact; other speakers' private memories stay separate.
- **Character sheet:** Direct questions about gold, reputation, Qi, HP, energy and XP report the actual saved resource, including real maximum values. The complete stats and Character panel now agree on gold and level, and hunter rank remains distinct from XP. A question never spends a turn, trains, or buys anything.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.91

Local release candidate; not deployed. Includes v0.9.90 and the changes below.

- **Adventure recovery:** Rest works outside cultivation worlds, restoring up to 24 energy and 8 HP per deliberate turn when needed. Full-health, full-energy rest and questions cost no turn; completed stories remain closed. No automatic recovery or extra Qi.
- **Personal conversations:** A companion who has just learned your goal, name, promise or concern answers short follow-ups about that fact, not an unrelated earlier story scene. The correct topic persists after reload, changes when you return to story advice, and uses only the present speaker's current memory. Forgotten facts are not repeated, and remembering a personal aim does not complete the chapter.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.90

Local release candidate; not deployed. Includes v0.9.89 and the changes below.

- **Neon City:** Short questions explain the latest earned camera, duct, elevator, or recorder clue rather than an unrelated older conversation. Pike can discuss the duct. Report privacy, character memory, and both endings stay separate from read-only questions.
- **Draft protection:** Leading newlines and trailing spaces survive reload. If another device deletes a playthrough, local unsent and uncertain words are kept in Recovered text, never replayed in a new run. A deliberate deletion on this device still clears its own draft. If recovery storage is blocked, original records remain available.
- **Regression coverage:** The root-draft test now verifies the actual same-device stale-link guard and recovery of old words, in addition to fresh, remote-deleted, and older-save cases.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.89

Local release candidate; not deployed. Includes v0.9.88 and the changes below.

- **Afterfall:** Questions about earned clues and survivor advice follow the real speaker or evidence rather than a stale topic. Rations, hand signals and roll-call choices remain deliberate and remembered; both endings retain their consequences.
- **Interrupted game opening:** New games display Check opening until confirmed. Reload checks the same key, including custom and root adventures, without restarting a missing save. Other tabs update as the opening is confirmed.
- **The Hundredth Floor:** Merely mentioning your log, giving Kade something else, or weighing secrecy does not disclose the log. Choose a precise standalone action to share the recorded attempts or keep them private.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.88

Local release candidate; not deployed. Includes v0.9.87 and the changes below.

- **Chapter III dialogue:** Short questions follow the actual speaker and record, not unrelated prologue information. Reloads, named clarification, ambiguous references, and earlier personal memories are handled without spending resources.
- **Find in recent story:** Search discovered clues and the last 40 saved messages from the Game menu, locally and without touching private notes or the current draft. Results update when a reply arrives.
- **Signal Beyond Orion:** Questions like “What does that mean?” explain the actual clue or conversation, not a stale topic. Explicit follow-ups and older saves preserve the right context and keep both ending choices separate.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.87

Local release candidate; not deployed. Includes v0.9.86 and the changes below.

- **Hollow Star prologue:** Reading carried evidence no longer discovers the chamber clue. The actual signed order is necessary for an intentional report to Lin, and unrelated statements cannot finish the chapter. Jae and Wen receive only deliberate witness and warning actions.
- **Chapter II:** Old records, unrelated deals, and planned commands no longer choose a hearing outcome. Review individual earned clues without spending time; Lin, Wen and Sui explain the real options and prerequisites. Physical investigations and requests to Mei are separate from advice.
- **Chapter III:** Only the current route's actual lead can collect its gate record; checking an unrelated seal or asking Mei for a shopping list earns nothing. Each route offers advice and unique details in both endings, while preserving the player's earlier testimony, cultivation choices, and Qi-traced seal.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.86

Local release candidate; not deployed. Includes v0.9.85 and the changes below.

- **Inventory:** The new panel and journal export list actual carried items. Natural item and quantity questions are read-only, distinguish missing and ambiguous items, and work across all 33 world variants.
- **Afterfall rations:** Give a real ration pack to Tomas or Rook for the patients or the next watch. Each survivor remembers one gift and uses it in either ending. Sharing costs a turn and a pack; no resources or evidence appear from nowhere.
- **Orion tablet:** Checking your tablet no longer accidentally discovers the beacon log. Review only recorded findings, or explicitly save a complete offline archive. The archive persists across reload, changes neither evidence nor the course, and is acknowledged in both endings alongside Eun's briefing choice.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.85

Local release candidate; not deployed. Includes v0.9.84 and the changes below.

- **Final scene locations:** All ten generated genres save the location where the chosen ending occurs. The map, previous stop, timeline and exported journal agree; old completed stories remain intact. Court hearings and festivals use mapped locations.
- **Shop stock:** A hidden batch is not automatically recovered. Recover the marked stock or leave it in neutral custody, with an actual inventory record and a clear return to the kitchen in either ending. A shared stall trades some festival income for partnership; a contest preserves your independent shop.
- **Court witness:** Household silk does not identify its wearer. The witness can consent to speak at a hearing or give a sealed account for a private audience; neither is proof of theft. Questions, location checks, journal and ending consequences respect that choice.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.84

Local release candidate; not deployed. Includes v0.9.83 and the changes below.

- **Isekai guild contact:** The clerk and companion give different advice, remember separate facts, and respond to follow-up questions. Membership requires a deliberate choice; remote conversation gives the actual location.
- **Hunter clearance and training:** Generated Action stories report real registered and verified ranks from earned evidence. Optional control and endurance drills cost 3 energy and gain 1 XP each, once; they do not inflate rank or discover clues. Character, journal and both endings reflect the earned practice.
- **Guardian choices:** Generated Supernatural stories account for the usable shrine charm and the guardian's freedom to retreat. Prepare a spare charm or mark a quiet refuge after hearing the witness. Both are optional, leave evidence intact and affect the ending. A prepared charm is recorded and used once. The final saved location matches the narrated scene.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.83

Local release candidate; not deployed. Includes v0.9.82 and the changes below.

- **Restore the right run:** Transfers match the current saved key rather than an old cached card; a changed link cannot redirect a transfer or start a replacement story.
- **Recover earlier text:** Older drafts, rejected messages, pending receipts and unsaved notes stay separate from the replacement story. Read, download, or explicitly discard them without replaying anything. Storage refusal leaves a visible recovery copy and warning.
- **Private note ownership:** Saved notes belong to the actual playthrough rather than its reusable card. Legacy notes migrate with their existing key; orphaned notes are recovered rather than shown in a new story. If recovery storage refuses the copy, the original remains protected against overwrite.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.82

Local release candidate; not deployed. Includes v0.9.81 and the changes below.

- **Recorded clues:** All expanded, preset and generated adventures now support numbered and named clue review. Only earned records are returned. Reviewing never advances the story; shared terms ask for a number; old revised records keep their original wording. Journal and export include titles.
- **Custom Isekai guild:** Choose membership or independence at the Guild Hall after reading the quest board. A reversible badge and guild standing record the choice without inventing power or rank. Your companion remembers why you chose it, and both endings respect the affiliation.
- **Clear sparring odds:** Ordinary sparring uses a 45% d20 success chance for 2 XP, 4 energy and no Qi. Qi-guided sparring remains 65% for 3 XP. Both report current risk, shield availability, prerequisites and actual capped HP loss. “Spar normally” and “Spar without Qi” work; questions and conditional plans do not spend a turn.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.81

Local release candidate; not deployed. Includes v0.9.80 and the changes below.

- **Reliable custom finales:** Only a deliberate ending action with the actual recipient or target concludes a story. Ask the companion about the real alternatives in all ten generated genres, then choose for yourself.
- **Phone menu:** The Close button remains within reach even after scrolling through long cultivation, journal or notes panels. Keyboard focus stays clear of the header without losing your draft or reading position.
- **Cultivation evidence:** Pillar and prism tests require the Testing Plaza; folio seven requires the archive, and the seal requires its chamber. Reviewing an earned clue quotes that particular record without spending a turn or awarding evidence again. Conditional, premature and ambiguous investigations do not advance the story.

Public playtest and production are unchanged. Preview release is gated on GitHub approval and verification of the existing no-charge storage plan.

# Infinite Realms Max playtest v0.9.80

Local release candidate; not deployed. Includes v0.9.79 and the changes below.

- **Locations menu:** View your current and previous stops for free, tap real travel commands, and see why routes are blocked. Unselected chapter branches remain hidden; completed non-cultivation adventures are review-only.
- **Custom Romance:** Your companion has their own voice. Agree to stay friends or try one festival date, change your mind before the ending, and see the consequences of private versus public revelations. No relationship is invented in older saves.
- **Qi-guided sparring:** After your root is confirmed and Qi Condensation opens, you can invest 8 Qi and 4 energy at the Testing Plaza for a 65% chance of 3 XP. A miss costs up to 6 HP unless your existing Water shield catches it. Costs, eligibility and outcomes are explicit, and ordinary sparring remains unchanged.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.79

Local release candidate; not deployed. Includes v0.9.78 and the changes below.

- **Safe composer retry:** Pressing Enter in a new draft cannot retry a different pending message. An explicit Retry send confirms the earlier receipt; the new draft remains in the field until you send it.
- **Recovery at zero HP:** Active cultivation, drills, trials and Qi-assisted evidence require positive HP. The menu and advice show the recovery requirement; Rest and affordable self-healing or non-training Qi recovery remain available without advancing a stage.
- **Chapter travel:** Chapter II and III now answer map and previous-stop questions, maintain an actual previous location, and allow deliberate backtracking. Earlier familiar locations remain accessible, while the South Gate requires its record and unrelated branch locations stay unavailable. Older saves use recorded travel history rather than guessing.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.78

Local release candidate; not deployed. Includes v0.9.77 and the changes below.

- **Chapter III affinity:** Use an actually unlocked root technique to trace the second seal instead of examining it by hand. The elemental scene, mastery-adjusted costs and record survive either ending, without duplicate evidence or training rewards.
- **Chapter III conversations:** Lin and Wen give truthful cultivation guidance at the Seal Room and Lantern Steps, and character directions agree with the saved conversation and location. Drills and trials still have their normal location requirements.
- **Generated Horror:** The witness explains the caretaker’s bargain in their own words, not an unrelated player aim. After finding the journal, optionally copy the ritual warning or agree on a retreat signal. Both preparations cost a turn, have different ending consequences, and stay in the story journal. Neither promises safety or resolves a separate personal aim.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.77

Local release candidate; not deployed. Includes v0.9.76 and the changes below.

- **Practical root advice:** Natural questions about what a root can do now return the measured elements and grade, actual unlocked techniques, current mastery costs and blockers, the next unlock and appropriate training guidance. The unknown root is not revealed early; trial and cap guidance is honest.
- **Generated Mystery:** Once the witness has given their account, choose an optional escort to the staffed Records Office or an agreed check-in while they stay at the bar. Location, dialogue, memory, journal and both endings reflect the choice. Asking about the clue again changes the conversation topic rather than repeating the safety discussion.
- **Suggested actions:** A visible action count and scroll cue help players find choices on a small screen. The list keeps its scroll position through a busy reply, retry or unchanged options and starts at the top only when choices change.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.76

Local release candidate; not deployed. Includes v0.9.75 and the changes below.

- **Save safety:** Sending or retrying a message checks that your device still points to the same playthrough, including after a delayed response. If the link changes, copy your pending text before opening the current card; it will not be replayed against a replacement. Temporary blocked storage reads preserve the original receipt for a safe retry.
- **Generated Sci-Fi:** After finding the sealed case, verify the log timeline with your companion or brief a neutral crew observer. Either optional choice takes one turn, creates a journal and inventory record, and has a different consequence in both endings.
- **Safe deletion:** A stale confirmation cannot erase an earlier run after the device link changes. A conflict refresh must also match the link; blocked storage requires a fresh confirmation. If deletion was already accepted before the link changed, the replacement save and notes stay intact. Copy unsent text and the old private note from the recovery screen.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.75

Local release candidate; not deployed. Includes v0.9.74 and the changes below.

- **Spirit-root identity:** Ask about your actual root, grade, affinity, rarity or changing roots. Answers distinguish confirmed discoveries from unmeasured potential and do not inadvertently begin the prism examination.
- **Technique conversations:** Follow a named technique question with “How much Qi does it cost?”, “Why can’t I use it?” or “How do I master it?” Answers use your current saved costs, mastery and eligibility. A comparison asks which technique you mean instead of guessing.
- **Witness interviews:** Once the current lead is ready, ask the witness what they know or what they saw. A short question after greeting that witness uses the saved speaker, including after reload. Early, unrelated or remote conversations do not reveal the evidence; repeat questions recall the original clue without another reward.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.74

Local release candidate; not deployed. Includes v0.9.73 and the changes below.

- **Custom character goals:** The actual chapter objective and the player's optional personal aim are distinct. The narrator, story menu and journal report earned clues and ending, without claiming that a separate role-playing aspiration was automatically fulfilled.
- **Generated Fantasy:** After hearing the witness's account, choose a signed statement or an anonymous statement. The choice adds an inventory item, takes one turn, and changes the ending without replacing evidence or forcing a finale.
- **Save safety:** A cached browser tab rechecks the current device key before reopening and before accepting a delayed campaign response. A changed or missing link cannot silently reopen a stale campaign or replay its pending message. Copy old unsent text before reopening the current card from Worlds.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.73

Local release candidate; not deployed. Includes v0.9.72 and the changes below.

- **Technique feedback:** Ask why a technique did not count. The narrator reports the actual current blocker or readiness without inventing a past attempt. The technique panel and rejected action agree; successful use reports saved mastery, and XP still contributes to Power at the realm cap. Recovery guidance remains useful at the cap.
- **Custom and preset adventures:** Find characters by name or role, or use a pronoun after a clear conversation. Directions are free; explicit travel to a person takes the usual turn, and ambiguous names or compound travel do not move you.
- **Personal story memory:** Shared aliases no longer silently select a character. Speak to a companion by role or a distinct full name; recall and removal stay separate after reload. If an older custom adventure has two identical names, personal facts with that shared key are preserved but not guessed.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.72

Local release candidate; not deployed. Includes v0.9.71 and the changes below.

- **Spirit Core:** Four advanced affinity techniques unlock at Stage 1 of Spirit Core and can still be practiced at the level cap. Fire builds XP, mixed Fire/Water raises a shield, Wood heals injuries, and Void replenishes Qi while earning XP. Mastery costs stay accurate.
- **The Summoner’s Village:** Mark the safe road or prepare the winch with Mei before deciding what to do with the bell. The plan changes the ending without erasing the original dilemma.
- **Older preset playthroughs:** Review the updated scene to see revised wording for your already-earned clues, without overwriting the original journal, memories, decisions or stats. Finished stories are not rewritten.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.71

Local release candidate; not deployed. Includes v0.9.70 and the changes below.

- **Rank Zero Hunter:** Your public rank and verified strength are separate. Asking about the rank, or discussing it with Dex, gives a clue-aware answer. The original record verifies Rank 3, but the public record changes only when the council corrects it; the duel earns a roster invitation while the board remains unchanged. The character panel and story export agree with the earned rank. A witnessed retest gives reputation, while private practice gives extra XP; both have distinct ending consequences.
- **Private notes:** Concurrent tabs compare the last saved note before writing. Keep an unsaved edit on reload, compare with the latest, then explicitly save or discard. An old draft cannot overwrite a replacement campaign.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.70

Local release candidate; not deployed. Includes v0.9.69 and the changes below.

- **Advanced cultivation:** At Foundation Establishment, Fire learns Sunforge Array; Fire and Water learns Twin Current Mantle; Wood learns Emerald Canopy; and Void learns Quiet Singularity. All four grant 4 XP through distinct practice, with actual Qi, energy, shield or healing effects and mastery discounts. Mixed roots can use Fire techniques as well as their combined techniques.
- **Custom and preset stories:** Rivals now have distinct goals and follow-up dialogue that does not reveal hidden evidence or choose an ending. Ordinary conversations remain separate from deliberate final choices.
- **Guest access:** If the first open never reaches the server, an explicit Finish starting this game option can recover the same newly created identity. Confirmed and transferred saves remain resume-only, even in stale tabs.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.69

Local release candidate; not deployed. Includes v0.9.68 and the changes below.

- **Conversations:** Short follow-up questions inherit the active speaker and topic. Companion and witness explanations use the clues you actually earned, including after reload.
- **Custom adventures:** Recreating an identical setup now asks whether to continue the old adventure or start a distinct playthrough. Simultaneous creators do not silently share progress; private notes stay with their original run.
- **Cultivation:** Ask how strong you are or what your power rating means. The reply agrees with the saved character panel, identifies your root if confirmed, explains the earned XP and level score, and shows the next advancement without spending a turn.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.68

Local release candidate; not deployed. Includes v0.9.67 and the changes below.

- **Blackwood Manor:** Choose to count the cellar steps with Wynn or let Wynn lead with the lantern. The chosen plan changes the dialogue, journal and ending. Horror finales now require actual ending commands rather than unrelated mentions of the journal or cellar.
- **Cultivation:** See all four realms, twelve stages and three trials in the game menu. Ask about meridians or the next major realm without spending a turn. XP guidance correctly reports Jade Lattice and Star Compression as 3 XP.
- **Draft mode:** Training, technique and side-story buttons now fill the composer rather than immediately spending resources when "Fill the message for me" is selected. Existing drafts stay intact.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.67

Local release candidate; not deployed. Includes v0.9.66 and the changes below.

- **Maple Academy:** Choose whether to keep time for Mina or give her a quiet minute. Her dialogue, journal and ending reflect your choice.
- **Hollow Star:** Earn Jae’s Lantern Lesson through practice. Teach steady breathing or demonstrate your root for a distinct, one-time reward.
- **Mobile game menu:** Preserve the visible panel and keyboard focus when a delayed story reply arrives. Destructive confirmations and backup passphrases are never restored after a refresh.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.66

Local release candidate; not deployed. Includes v0.9.65 and the changes below.

- **Cultivation:** Wood learns Jade Lattice at Qi Condensation (3 XP and up to 4 HP). Confirmed Void learns Star Compression (3 XP). Both have real Qi and energy costs, Plaza-only training and mastery discounts.
- **Save transfers:** Editing a passphrase, closing the transfer panel or leaving a story cancels outdated encryption. An earlier response cannot erase new input or trigger the wrong download.
- **Orion:** HORIZON explains the beacon and the likely sender only once the required evidence is found. Eun distinguishes questions about the warning from a deliberate briefing, which still changes either ending.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.65

Local release candidate; not deployed. Includes v0.9.64 and the changes below.

- **Afterfall:** Ask Rook or Tomas about the group’s chosen signal. They remember the choice and give their own reasons on follow-up. Practice waits for a standalone instruction.
- **Neon City:** Talk to Quill about her alibi, badge and recorder. Her answers follow your discovered clues without prematurely revealing proof or closing the case. Signing the first report requires a deliberate choice.
- **The Villainess:** Compare Odile’s testimony options without choosing on her behalf. Voss answers questions about ink, the courier and land deeds as you discover them, and remembers the subject across reloads. Both public and private resolutions remain yours to choose.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.64

Local release candidate; not deployed. Includes v0.9.63 and the changes below.

- **The Second Signal:** Review a discovered signal plate or schedule without granting another clue. Learn how to pursue a lead before taking its action; characters answer only when present.
- **Cultivation:** Ask how much energy a stage or cultivation drill costs. The answer includes your root’s actual cost, remaining XP and any blocked footwork or trial requirement.
- **The Hundredth Floor:** Share only the clues you mean to share. Kade remembers the tally marks even if you keep the attempt log private, and his search for his sister has a different payoff in either ending.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.63

Local release candidate; not deployed. Includes v0.9.62 and the changes below.

- **Bookmarks:** Keep a starred spirit-root or expanded adventure in the library after deleting its playthrough. Your games still lists only existing saves. Starting again creates a separate fresh campaign.
- **Hollow Star chapters:** Asking what would happen explains your choices. Chapter II endings, Chapter III entry and clue actions wait for a deliberate standalone instruction. All six chapter ending combinations are covered.
- **Connection recovery:** A tapped choice rejected because another tab advanced the story remains recoverable without replacing typed text. During an outage the player can copy the message awaiting confirmation, and retries do not commit the same turn twice.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.62

Local release candidate; not deployed. Includes v0.9.61 and the changes below.

- **Custom mysteries:** Ask what the truth is without triggering a choice. Once all required evidence is earned, the narrator recaps the saved explanation. All 20 custom ending routes have mobile regression coverage.
- **Cultivation:** Ask Lin about a technique in ordinary words without casting it. Healing and Qi recovery report the actual amount restored. All six techniques have cost and mastery regression coverage.
- **Witness conversations:** All ten custom genres now give the witness a distinct reason for keeping quiet. Ask why or ask them to repeat what they saw after finding their clue. The conversation does not award extra XP, advance time, or overwrite older evidence.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.61

Local release candidate; not deployed. Includes v0.9.60 and the changes below.

- **Deliberate endings:** The narrator waits when an ending choice is bundled with another command. All 28 public preset endings and 10 expanded-world endings have mobile browser regression coverage.
- **Cultivation trials:** Make each breakthrough decision by itself, rather than accidentally completing one in a compound sentence. All 16 root and Prism/Chamber trial combinations reach Spirit Core, Stage 3.
- **Phone reading:** On very narrow screens the message controls use two columns, leaving room for waiting and retry labels with wider custom text spacing. Separate root drafts and existing notes keep their own identities.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.60

Local release candidate; not deployed. Includes v0.9.59 and the changes below.

- **Signal Beyond Orion:** Ask about the outcomes before deciding. Only deliberate ending commands commit a route; unrelated beacon mentions and compound plans do not.
- **Spirit roots:** Compare starter affinities, cultivation rates, and techniques without revealing the hidden root. Start and Continue labels update when you play or delete the same save in another tab.
- **The Second Signal:** Ask what a choice would do, or choose to wait. Jae explains the tradeoff without spending a turn or silently queuing the choice. All 32 root, clue-order and ending combinations have regression coverage.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.59

Staged candidate; not deployed. Includes v0.9.58 and the changes below.

- **Archive conversations:** Ask where Wen is and get directions. A question about your spirit root no longer interrupts the person you were talking to.
- **The Second Signal:** After the Prism Trial, ask Jae about an optional courier mystery. Check the signal plate or ask Wen for the old schedule. Decide whether to warn the couriers or trace the source. Jae remembers your choice.
- **Story journal:** Started side stories now keep their discovered clues and outcomes in the journal and text download. Undiscovered clues and private notes stay out of the export.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.58

Staged candidate; not deployed. Includes v0.9.57 and the changes below.

- **Hollow Star:** Practice footwork at the Testing Plaza for 1 XP and 2 energy, without spending Qi or risking HP. The drill stops when you have enough XP for the next stage.
- **The Hundredth Floor:** Ask what the two final choices mean without triggering an ending. Opening a different door or discussing a future plan no longer commits the run.
- **Guest sharing:** Expanded adventures have their own guest links. A delayed copy prompt no longer switches focus or reports the link of another adventure.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.57

Staged candidate; not deployed. Includes v0.9.56 and the changes below.

- **Climb the Spire:** Help Rex find his missing brother. Take the first rescue rope or make the council face the full roster. Existing saves and ending commands still work.
- **Character memory:** Tell a character or the narrator to forget one thing you shared. Other memories and the story transcript stay intact.
- **Your games:** Built-in saves now appear or disappear in other library tabs without a reload. Search filters and active story drafts stay in place.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.56

Staged candidate; not deployed. Includes v0.9.55 and the changes below.

- **Rosethorn:** Elara wakes to a sentence bearing her own signature. Find out how it was forged, then clear your name publicly or protect the families named on the seal. Older clues and ending commands still work.
- **Qi recovery:** Ask how much Qi you’re missing or what resets when you advance. The answer uses your actual energy costs and only shows unlocked recovery techniques.
- **Save transfers:** Changing your selection while a transfer is being checked no longer opens the previous save.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.55

Staged candidate; not deployed. Includes v0.9.54 and the changes below.

- **Rest:** Asking to sleep overnight or rest for five minutes no longer spends a turn. The game tells you how rest works and waits for a plain “Rest.”
- **Character memory:** Ask someone what you promised or what you were worried about. They answer that question without listing unrelated facts or borrowing another character’s memory.
- **Reading settings:** An incoming story reply no longer interrupts a reading setting you’re adjusting.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.54

Staged candidate; not deployed. Includes v0.9.53 and the changes below.

- **Emberfall:** Follow the missing heat to Mira’s wheel. Move the patients and stop it now, or broker a public pact to reverse it slowly.
- **Cultivation XP:** Ask how much XP you need and which training earns it. Checking does not spend a turn or reveal locked techniques.
- **Custom adventures:** Closing the creator or reloading keeps your draft in the same tab. An older creation response won’t replace edits you made while waiting.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.53

Staged candidate; not deployed. Includes v0.9.52 and the changes below.

- **Unsent messages:** If a save won’t load, you can still copy your draft. A message the server may already have received is shown separately. Retry loading won’t create a new game.
- **The Hundredth Floor:** Ask Iri directly to learn about the tally marks. Mentioning her to Kade won’t unlock her clue, and “Ask her about the marks” works after reloading.
- **Cultivation techniques:** Unclear targets and requests to avoid a technique’s cost no longer spend Qi or take a turn. Normal training and the Chapter II investigation shortcuts still work.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.52

Staged candidate; not deployed. Includes v0.9.51 and the changes below.

- **The Summoner’s Village:** Trace the missing flood bell with Mei. Ring it to hold the guardian to one more winter, or free the guardian and get the village to the winch.
- **Typed searches:** Looking in your bag near a clue won’t uncover it. A plan to investigate after resting doesn’t spend a turn.
- **Reading and keyboard play:** Reading settings stay legible on narrow screens, and story choices show a visible outline when you reach them by keyboard.

Public playtest and production are unchanged. Preview release is gated on no-charge hosting and storage.

# Infinite Realms Max playtest v0.9.51

Staged candidate; not deployed. Includes v0.9.50 and the changes below.

- **Intrigue at the Heian Court:** Clear Akio’s name and recover the flood supplies. Use open court to help people sooner, or file a sealed petition to protect Haku’s name.
- **Trial questions:** Lin can explain what’s missing before the Prism or Chamber Trial without starting it or spending energy.
- **Witness follow-ups:** Ask what someone saw or why they kept quiet. Witnesses remember what they told you, even after reload.
- **Your games:** Custom cards, bookmarks and pins update across tabs on the same device without interrupting a story you’re playing.

Preview release is gated on the no-charge hosting and storage checks below. No production alias changes.

# Infinite Realms Max playtest v0.9.50

Staged candidate; not deployed. Includes v0.9.49 and the changes below.

- **The Silent Station:** Follow Kai’s sister’s knock through the missing eleven minutes. Choose a private rescue or call an outside crew and put the report on record.
- **Rest goals:** “Rest until my energy is full” now estimates how much rest you need. Only an explicit one-turn rest spends time.
- **Continue:** An unavailable save never becomes a new playthrough. Retry the original or deliberately start a separate one.
- **Adventure library:** A slow loading reply no longer pulls you out of an active story or ignores your newer choice.

Preview release is gated on the no-charge hosting and storage checks below. No production alias changes.

# Infinite Realms Max playtest v0.9.49

Staged candidate; not deployed. Includes v0.9.48 and the changes below.

- **The Hero Who Doubts:** Quill lends you a key that belonged to a missing hero. Use your one crossing home or break the seal to free the heroes who came before you.
- **The Festival Rival:** Theo wants to know who rewrote the festival entries. Compete for the rehearsal hall or ask for a fair redraw and give up the prize.
- **Witness conversations:** Asking someone about another character won’t unlock that other character’s clue. Ask the witness directly, or follow up after speaking to them.
- **Missing saves:** If a save is unavailable, you can copy your unsent text and retry loading. The game won’t start over or automatically send the action again.

Preview release is gated on the no-charge hosting and storage checks below. No production alias changes.

# Infinite Realms Max playtest v0.9.48

Staged candidate; not deployed. Includes v0.9.47 and the changes below.

- **Farm and Fox:** Follow Nuri’s trail through the frost, then choose between the fair’s harvest and the seed three farms need for spring.
- **Technique readiness:** The menu explains when a technique needs more Qi, more energy, or a different location.
- **Return trips:** Say “head back to the farm” or ask “where did I come from?” Hollow Star’s opening also understands “the archive” and can return to a recorded stop.
- **Private notes:** Typing in an old tab won’t replace a newer playthrough’s note. Download the old text if you want to keep it.
- **Character memory:** Someone else’s quoted name will not replace yours. Characters still remember a clearly stated goal, including “never hurt Jae.”

Preview release is gated on the no-charge hosting and storage checks below. No production alias changes.

# Infinite Realms Max playtest v0.9.47

Staged candidate; not deployed. Includes v0.9.46 and the changes below.

- **Neon Harbor:** Follow Toma’s trail with Sam. Bring your brother home tonight, or share the proof so all seven families can find their people.
- **Quoted dialogue:** Lin keeps your whole statement inside single quotes, even with “and then” in the middle. Send the next action separately.
- **Cultivation:** Get the energy cost for one drill or for an entire stage, including any required trial.
- **Save safety:** Restarting in an old tab can’t unlink a newer save or remove its notes.

Preview release is gated on the no-charge hosting and storage checks below. No production alias changes.

# Infinite Realms Max playtest v0.9.46

Staged candidate; not deployed. Includes v0.9.45 and the changes below.

- **The Hundredth Floor:** Check the first cull countdown in the story menu or ask how long you have. Checking never spends a turn.
- **Guest saves:** Reload keeps the same run. If storage is missing, the game warns you rather than quietly starting another campaign.
- **Recovery:** Ask how many rests you need. “Catch my breath” takes one rest; “Rest until fully recovered” tells you the cost without queuing anything.

Preview release is gated on the no-charge hosting and storage checks below. No production alias changes.

# Infinite Realms Max playtest v0.9.45

Staged candidate; not deployed. Includes v0.9.44 and the changes below.

- **Lantern Lane:** Haru has a reason to save the stall. Follow the missing stock and choose between sharing the festival takings or entering the contest on your own.
- **Cultivation trials:** A named trial can’t start a different one. Ask about the Silent Bell Trial for its cost and what you still need, without spending a turn.
- **Private notes on phones:** A story reply no longer interrupts your edit or moves the cursor.

Preview release is gated on the no-charge hosting and storage checks below. No production alias changes.

# Infinite Realms Max playtest v0.9.44

Staged candidate; not deployed. Includes v0.9.43 and the changes below.

- **Travel on your terms:** “Go to the archive after I rest” does not move you or spend a turn. Give the move on its own when you are ready. The same applies to returning to your previous stop.
- **Keep secrets with the right character:** Mentioning the narrator while telling Lin a goal no longer puts it in the narrator’s notes. “Ask Lin what my goal is” recalls only what Lin heard, without spending a turn.

Preview release is gated on the no-charge hosting and storage checks below. No production alias changes.

# Infinite Realms Max playtest v0.9.43

Staged candidate; not deployed. Includes v0.9.42 and the changes below.

- **Rank Zero Hunter:** Asking for an explanation never starts a duel. Take the proof to the council or travel to the Training Floor and challenge Drake in public. Dex can explain what your rank means. Preset and custom stories display room names.
- **Reopen your story after a refresh:** Adventures opened from the shelf resume the same save and any unsent text, without putting the save key in the URL. A missing key never starts a replacement.
- **See technique mastery progress:** The game menu and typed questions show how many successful uses remain and how much the next mastery level will actually save.

Preview release is gated on the no-charge hosting and storage checks below. No production alias changes.

# Infinite Realms Max playtest v0.9.42

Staged candidate; not deployed. Includes v0.9.41 and the changes below.

- **The House Below:** Wynn recognizes a whistle from the past. Ask about it without spending a turn. Keeping the journal as proof and burning it to break the bargain now leave different consequences.
- **Hollow Star:** After you warn Wen about the signed order, the action list points you back to Lin instead of sending you to warn Wen again.
- **Private notes:** Download the text you see, even when the browser can't save it. The regular story journal still excludes your private notes.

Preview release is gated on the no-charge hosting and storage checks below. No production alias changes.

# Infinite Realms Max playtest v0.9.41

Staged candidate; not deployed. Includes v0.9.40 and the changes below.

- **Spar with the training effigy:** Ask how it works without spending a turn, then choose to spar at the Testing Plaza.
- **Unravel the missing duet at Maple Academy:** Mina offers different advice as you uncover the letters. A private apology and a public correction carry different costs.
- **Find your place when moving between screens:** Focus follows the story heading or the selected adventure card, without interrupting reading when a reply arrives.
- **Guest regression coverage:** All 14 presets now have both endings checked with isolated saves and tests that distinguish questions and plans from actions.

Preview release is gated on the no-charge hosting and storage checks below. No production alias changes.

# Infinite Realms Max playtest v0.9.40

Staged candidate; not deployed. Includes v0.9.39 and the changes below.

- **Plan your next realm:** Ask how many turns or how much energy you need. The answer counts every remaining stage and the trial, not just the next stage.
- **Talk through Orion's options:** Eun remembers whether you were weighing a course change or discussing the warning. She explains both routes without choosing one for you.
- **Cancel a save transfer:** Cancel while the file is opening to stay on the adventure shelf. A late response won't open the story or add a card.

Preview release is gated on the no-charge hosting and storage checks below. No production alias changes.

# Infinite Realms Max playtest v0.9.39

Staged candidate; not deployed. Includes v0.9.38 and the changes below.

- **Custom companions follow the conversation:** “Tess, what should we do next?” gives a useful answer. Short follow-ups stay with Tess after reload and don’t spend a turn.
- **Keep both message drafts:** If another tab advances the scene while you send, the rejected message stays recoverable even after reload, without replacing the text you’re writing now.
- **Choose when to trust Kade:** Planning to show the Tower log later no longer shows it immediately. The log stays private until you actually share it.

Preview release is gated on the no-charge hosting and storage checks below. No production alias changes.

# Infinite Realms Max playtest v0.9.38

Staged candidate; not deployed. Includes all earlier changes and supersedes v0.9.37 for the next preview.

- **Chapter III waits for your choice:** “Seal the shared record after I rest” and mixed or compound choices no longer pick an ending. Choose to post or seal the record with a separate action at the South Gate.
- **Find your way in Hollow Star:** Ask for the map or directions. You can see the chamber on the map only after you discover it. Asking never moves you or costs a turn.
- **Pick up your conversation:** Odile remembers whether you were discussing the seal or her testimony, including after a reload.
- **Retry your saved-games shelf:** A library outage no longer makes a saved story look deleted. Retry keeps your search and resumes the same save.

Preview release is gated on the no-charge hosting and storage checks below. No production alias changes.

# Infinite Realms Max playtest v0.9.37

Staged candidate; not deployed. Includes all earlier changes and supersedes v0.9.36 for the next preview.

- **Know what you can do:** Ask whether you can break through or compare two techniques. Answers use your current requirements, root, and mastery. Questions don’t start trials, cast techniques, or spend turns.
- **Talk through decisions:** Mei answers direct questions without acting on future plans. Pike explains the camera report before you sign. Afterfall’s survivors explain whether they’d stay or leave, and where the decision happens.
- **Recover a guest link:** If the adventure library doesn’t load, retry the story from its link without starting another save.
- **Keep your place:** Changing story font or text size on a phone keeps the passage you were reading.

Preview release is gated on the no-charge hosting and storage checks below. No production alias changes.

# Infinite Realms Max playtest v0.9.36

Staged candidate; not deployed. Includes all earlier changes and supersedes v0.9.35 for the next preview.

- **Endings are deliberate:** Asking about an ending, adding a question mark to its action, or saying you'll do it later no longer picks it in the shared adventure engine.
- **Replay without losing the original:** Finished adventures can be replayed as separate runs. A second tab doesn't hide a replay created in the first, and deleting one run keeps the other.
- **Pick up where you left off:** “Catch me up” gives your current location, latest clue and next lead. “What did I just find?” shows only the last clue. Neither advances the story or reveals undiscovered clues.
- **Hollow Star and Orion:** Rest questions use your current HP and energy to preview recovery without spending a turn. HORIZON remembers whether you were talking about the voiceprint or timestamp after a reload.

Preview release is gated on the no-charge hosting and storage checks below. No production alias changes.

# Infinite Realms Max playtest v0.9.35

Staged candidate; not deployed. Includes all earlier listed changes.

- **Cultivation:** Ask how much training remains or what a specific technique does. The answer reflects your current Qi, energy, affinity, realm, and mastery. Asking never casts a technique or advances time.
- **Afterfall and the Tower:** Compare the shelter's signals and recall the one you practiced. Tell Kade about the tally marks without giving him your private attempt log.
- **Exploration:** Ask where you were or say “Go back” to revisit your previous stop. A question never moves you.
- **Custom stories and guest saves:** Refreshing a custom story returns to the same scene and draft. Creating a new adventure doesn't hide older campaigns. If browser storage fails, the game explains how to retry without starting a replacement.

# Infinite Realms Max playtest v0.9.34

Staged candidate; not deployed. Includes the full v0.9.32 and v0.9.33 bundles below.

- **Hollow Star:** Walking up to ask a follow-up keeps the right person in the conversation, even after reload. Lin remembers your Chamber Trial approach in the later inquiry. Rain Court waits for an actual decision before ending Chapter II.
- **The Tower:** You can change your mind and show Kade the attempt log before the cull. After he sees it, putting it away won't undo what he knows.
- **Custom and preset adventures:** Investigating the wrong object won't award evidence, future plans don't spend turns, and delivering evidence to your companion won't pick a finale.
- **Phone and saves:** The game menu keeps keyboard focus inside and returns focus on close. Local notes preserve their formatting. If the browser can't save a note, the text stays available in that tab with a warning. Explicitly starting over after deletion doesn't bring back old notes.

## Preview release checklist

1. Verify that both preview hosting and the specific save database are on no-charge plans. Don't start or change a plan.
2. Verify the immutable preview in a fresh guest session. Confirm the version and storage health, complete a typed story path, and check composer draft recovery.
3. On the stable playtest alias, start a synthetic save on the currently served build, then verify that the same save reloads after moving the playtest alias. Record its previous deployment first so a failed check can be rolled back. Leave production aliases untouched.

## Infinite Realms Max playtest v0.9.33

Prepared for local QA; not a public release. This build includes the v0.9.32 draft-recovery, quoted-dialogue, and conditional-training fixes.

- **Hollow Star:** Jae remembers how you helped him. Root questions explain elemental techniques and how grade differs from realm. Trials honor the trial you named. Ordinary cultivation stops at Spirit Core, Stage 3; techniques and story choices remain available.
- **Other worlds:** Afterfall, The Villainess, and Neon City distinguish discussing an ending from choosing one. Eun can remember a briefing in Signal Beyond Orion. Custom companions travel with you and help you follow the current lead.
- **Reading and discovery:** Asking for the map, directions, or your surroundings doesn't use a turn. Search recognizes secondary genres, and filters remain when you return from a story. The transcript keeps your reading position where possible.
- **Drafts and saves:** Suggested choices don't overwrite typed messages in review-before-send mode. Linked saves reload without creating a replacement; a stale delete requires another confirmation after showing the current scene.

## Run locally

Use Node.js 24. Run `npm run build` and `npm test`. Start a local server with `npm start` and test guest play at `http://localhost:3000`. The local server uses SQLite and the free deterministic narrator. Remote storage and physical iPhone behavior need their own verification before a public release.

## v0.9.126 — 2026-12-29
- First-time Hollow Star players see **Inspect the prism** after the pillar, not another identical **Investigate my spirit roots** button. All six root paths progress into the archive; older typed wording remains compatible, repeated explicit inspection is a review rather than a new clue.

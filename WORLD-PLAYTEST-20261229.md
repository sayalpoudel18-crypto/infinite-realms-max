# Third-party world playtest — v0.9.124 baseline / v0.9.125 repair

Rating is the experience of a sampled first-time guest, not a comprehensive quality rating or a human focus group. 1 = unplayable, 2 = serious barriers, 3 = playable but constrained, 4 = engaging with substantial further depth needed, 5 = exhaustive and polished (not awarded).

## All 25 entry paths, independent local campaigns

Baseline: 28 fresh preset runs, both endings of all fourteen presets, 493 submitted commands. Another independent run played ten main-world endings plus the original Hollow Star and five alternate cultivation roots through Chapter II: 16 fresh campaigns, 352 commands. Total: 44 fresh campaigns, 845 commands. No paid services, public traffic stress, or physical iPhone test. The 28 preset routes were replayed after the repair: another 493 commands, both endings persisted. This is repeated bounded exploration, not all possible paths.

| Adventure | Player rating | What worked / what would improve it |
| --- | ---: | --- |
| Path of the Hollow Star | 4/5 | Root discovery, earned Qi and sparring loss, personal memory and Chapter II choices work. More meaningful failure in later chapters. |
| The Hundredth Floor | 3/5 | The Last Rewind and Door Marked Zero; compelling ticking clock. Needs real hazardous ascent decisions instead of static combat resources. |
| Neon City Detective | 3/5 | Case Closed and By the Book; camera evidence and timestamp logic are coherent. Need more plausible investigative alternatives and risk. |
| The Villainess Refuses the Ending | 3/5 | The House Stands and A Quiet Bargain; court evidence and choices work. Add consequential social conflicts and faction stakes. |
| Afterfall | 4/5 | The Shelter Holds and Out Before Dawn; actual ration salvage success and failure observed, failure left HP92. Add other distinct survival risks. |
| Signal Beyond Orion | 3/5 | A New Heading and Silenced Beacon; both distinct conclusions. Need meaningful ship resource/repair failures. |
| Letters at Maple Academy | 3/5 | Heart to Heart / Confession Night; private versus public resolution, a duet partner's reaction. More relationship activity before the finale. |
| The Festival Rival | 3/5 | Eight Counts Together / A Floor for Everyone; partner's autonomy versus fair entry. More rehearsal and contest skill mechanics. |
| Reborn as the Villainess | 3/5 | A Name Cleared in Public / Nobody Owes the Gate; expose names or preserve the witnesses' privacy. More character development and court tradeoffs. |
| The Hero Who Doubts | 3/5 | One Key Home / Nobody Left in the Gate; selfish homecoming versus freeing others. Need longer progression and relationships. |
| Climb the Spire | 3/5 | On the First Rope / Both Names on the Board; climb today versus help the crews. Need actual ascent hazards. |
| Rank Zero Hunter | 3/5 | Rank Restored / By the Book; public versus verified rank distinct. The ambiguous Dex alias was a real issue, now fixed. More consequential practice/duel rolls. |
| The Noodle Shop on Lantern Lane | 4/5 | A Fair Trade / Festival Champion; forty bowls, selling or free portions, actual gold and reputation. More recipes and day-to-day business choices. |
| Farm and Fox | 4/5 | The Last Basket / Enough to Plant; today’s crop versus next season’s seed. More farm management and resource uncertainty. |
| Intrigue at the Heian Court | 3/5 | The Open Record / The Sealed Petition; public witness exposure versus delayed private petition. Need deeper court conversations and influence. |
| The Summoner’s Village | 3/5 | One More Winter / The First Watch; bound guardian versus community effort. More nonbinding alternatives and supernatural consequences. |
| Poison in Emberfall | 3/5 | The Forge Hall / The Counter-Key; stop extraction tonight versus ration heat and pursue hearing. Need meaningful resource and timing decisions. |
| The Silent Station | 3/5 | Names Kept Safe / On the Record; privacy versus inquiry. Add engineering and emergency risk. |
| The Neon Harbor Case | 3/5 | Case Closed / Front Page; rescue one brother tonight versus all seven tomorrow. More investigation approaches and time stakes. |
| The House Below | 3/5 | The Bargain Broken / What the Dark Wanted; destroy proof to seal or keep proof and risk lingering danger. More frightening environmental hazards, not arbitrary deaths. |
| Sunheart (Fire) | 4/5 | High Grade reading, actual sparring costs, Chapter II Witness Under Seal. Further chapters not exhausted. |
| Twin Current (Fire/Water) | 4/5 | Both elements, Normal Grade, distinct opening and South Gate Opens. Further chapters not exhausted. |
| Jade Seed (Wood) | 4/5 | Wood reading and healing, A Bell for Everyone. Further chapters not exhausted. |
| Deepstone (Earth) | 4/5 | Earth reading and shielding, Witness Under Seal. Further chapters not exhausted. |
| Silver Chime (Metal) | 4/5 | Metal reading and precision, South Gate Opens. Further chapters not exhausted. |

## Common weakness reproduced and repaired

In the original preset audit, “Ask [companion] what I should do next” often returned an idle line rather than advice, and “I offer my companion a reassuring smile and ask how they are feeling” returned the same generic refusal across all fourteen presets. Rank Zero Hunter's two different characters named Dex and Rookie Dex also used a colliding short alias. The .125 repair handles indirect next-step phrasing, where-to-go and how-to-proceed questions, uses earned scene dialogue for personal check-ins, validates recent lead context across status/reload, and reserves Rookie Dex's full/role aliases for that character. Tests cover all fourteen presets, all ten generated genres, and the distinct two-person memory case. Questions don't spend turns or uncover evidence. The rest of the free-form simulation is still limited.

## Testing method and design research

The repeatable local-only scripts/playtest-presets.mjs uses two explicit ending routes per world, free-text companion queries, a separate personal memory, negative/typo probes, “please” phrasing, question-form finale, and exact save/reload. It refuses non-loopback URLs. The mobile browser matrix samples one actual UI route per preset and alternates ending IDs.

Design references (free public sources, no copied story text): [ChoiceScript automated testing](https://www.choiceofgames.com/make-your-own-games/testing-choicescript-games-automatically/) describes exploring choice/condition branches and recording replayable random traces. [GDC talk listing: All Choice No Consequence](https://www.youtube.com/watch?v=TEa9aSDHawA) describes a session on meaningful branching without unnecessary complexity (listing consulted; full video not watched). Apply by rotating least-tested routes, recording explicit actions/revisions for reproduction, conserving world state, and expanding consequences before more cosmetic forks.

Next priority: the lower-scoring Tower/Neon/Villainess/Orion worlds need real optional risks and player-owned choices, followed by fuller stage memory. No claims about every possible input or route. No hosted storage tests or deployment.

Post-repair phone-profile verification: fourteen fresh anonymous iPhone WebKit preset playthroughs completed, alternating ending A/B and phone widths (320px and 390px). Every one answered indirect companion advice, carried the current lead through reload, answered a feeling check-in, accepted actual tapped clue progression, refused question-form finale, chose the explicit ending, preserved the exact state on reload, cleared the composer and had no measured horizontal overflow or page errors.

Two genuine older v0.9.124 playthroughs (Maple and Iron Gate) migrated into v0.9.125 on the same local save storage/key in iPhone-profile WebKit. A remembered companion goal, clue, stats and quest records survived unchanged. The repaired indirect question and its clarification after reload correctly pointed at the current lead without a turn.

Full current automated suite: 255 passed, one optional Redis REST test skipped, zero failures. Build and all three new targeted rules/memory tests passed. No new paid services.

## 07:00 UTC follow-up — Signal Beyond Orion (v0.9.130)
- Fresh anonymous Chromium player on v0.9.129: “Ask the navigator what happened” and “Why?” provided distinct lines, but “What should we do?” returned a generic location/menu. “Ask Eun what we should do next” repeated the zero-error line. In the lab, HORIZON repeated the timestamp instead of advising a voiceprint. First-player experience: 3/5.
- Repair: Eun, HORIZON and the narrator give guidance specific to earned findings and current location. Advice after the four findings describes both final choices and their trade-offs, not an automatic decision. Short why follow-ups explain the actual proposed investigation; address/pronoun mismatches clarify rather than speaking for a remote NPC.
- Regression: both endings, all four investigation stages, actual saved reload, all advice state unchanged, early spoiler checks and speaker mismatch. Browser route checks typed guidance, composer clearing and reload through the beacon ending. Revised experience 4/5 for this short guided path; longer improvisation still constrained by the authored engine, not a live LLM. No physical iPhone test.

## 08:00 UTC follow-up — Neon City Detective (v0.9.131)
Fresh anonymous Chromium player on v0.9.130 asked “What happened here?”, “Who died?”, “What is the victim’s name?”, and “How did they die?” The first answered that no evidence had been collected; the others returned a menu. The opening itself establishes a dead tenant and a suspicious camera label, so it was confusing not to answer even these facts. First-player rating 3/5.
The original incident report now identifies Ivo Senn; read-only basic case questions distinguish recorded public facts, unconfirmed medical cause and motive, progressively earned evidence, and the separate knowledge held by Pike or Quill. The investigator is not told the culprit before the actual proof; private report decisions remain private. No clues, turns, actions or choices are awarded for asking. Both endings and old-save reload are tested. Revised first-player rating 4/5 for this basic mystery orientation; a medical investigation and deeper suspect motives remain future work.

## 09:00 UTC follow-up — The Summoner’s Village (v0.9.132)
Fresh anonymous Chromium play: “What happened here?” said no evidence, “Who is the guardian?”, “What is a summoner?”, “How do I use my powers?”, and “Can I save the village without binding the guardian?” returned a generic action menu. The opening already gave meaningful facts. Review: 3/5.
The preset now has its own read-only story questions independent of the generic supernatural creator. Kuro’s role, Mei’s testimony, the identity of the guardian, and the potential nonbinding alternative become clearer with actual recorded evidence. Only the final inscription reveals the trade-off between the lower road flooding and another winter of tethering. The existing preparations and both endings retain their actual consequences; no automatic action or invented spell unlock. Older original-template records are quoted rather than silently replaced, with a route to the revised scene. Review: 4/5 for this guided conflict; a deeper summoning system is still missing. Heian Court also returned generic answers to basic questions and is a next priority.

## 10:00 UTC follow-up — Intrigue at the Heian Court (v0.9.133)
Fresh anonymous Chromium player on v0.9.132: “What happened here?” said no evidence despite the opening notice, “Why am I here?”, “Who is in danger?”, “Who can I trust?”, “Can I save the witness without exposing them?”, and “Can I clear my name?” returned a generic menu. Sen's accusation question returned the same idle remark. Review: 3/5.
Read-only court questions now explain the public accusation, Sen's personal stakes, evidence-based trust, the actual witness's concern, and the two choices only after reading the register. Haku can answer only where present and only about their own established testimony. Both endings truthfully distinguish prompt flood relief and public disclosure from private testimony and next-day relief; no guarantee of Haku's later safety. Legacy records remain literal, with revised wording separately available. Review: 4/5 for the short guided conflict; a more extensive court diplomacy simulation remains future work.

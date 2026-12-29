# First-player review — 0.9.126

Direct player feedback (Dec. 28, 10:26 p.m. ET): the first two cultivation suggestions displayed exactly the same action, “Investigate my spirit roots,” even though their story outcomes were different. As a new player I would believe I had to repeat myself to get the game unstuck. This was a real onboarding flaw, not a repeat submission; the saved state had advanced to turn 2.

**Fix:** keep the first investigation, then explicitly suggest “Inspect the prism,” then “Go to Sect Archive,” then “Read folio seven.” Older free-typed wording still works, but inspecting the exact same object again only reviews its existing evidence. The preview banner is compact during a story so the reader sees more of the narration and composer.

**Regression:** all six cultivation root paths tested by opening, inspecting, reloading, selecting the distinct next action and continuing to the archive. Full first-suggestion walk across every entry path: 227 actual local story submits, 19 preset/main non-cultivation endings, 6 cultivation paths continued into Chapter II (14 turns each). No consecutive duplicate non-training suggestions, identical non-training narration, non-progressing first-suggestion loops, rejected suggested actions or missing suggested actions observed in this bounded walk. That is not proof that every typed or alternate action works.

Reproduce: run disposable local server, then BASE_URL=http://127.0.0.1:3161 node scripts/playtest-first-actions.mjs. Use this obvious-player-flow test before deeper stress testing.

**Player rating:** the first two cultivation choices improved from confusing (2/5 clarity) to clear (4/5 clarity). The authored game is still much more limited than a free-form LLM Game Master. More varied dialogue, longer story arcs and natural non-menu actions are next priorities. No physical iPhone test.

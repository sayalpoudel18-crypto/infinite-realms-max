# Farm and Fox — fresh-context internal player scorecard
## Baseline .146 first attempt (no suggestions used)
Six ordinary questions on frost, Nuri, seed, planting, saving orchard and missing the fair returned the same action menu. “Ask Nuri why they took the warmth” and “Ask them why” repeated the same idle dialogue. “Try warming a frozen pear” gave an atmospheric no-op at Turn 0; no success or failure or meaningful cost. Telling Nuri the name Mei and recalling it worked after reload. Suggested first action produced the warm-tree clue at Turn 1. That is reachability, not comprehension.
## Scorecard on observed paths, 1–5
| Area | Before | After | Evidence |
|---|---:|---:|---|
| Memory | 4 | 4 | Name persisted before; seed and failed attempt now persist beyond 53 actual resolved turns. |
| Failure | 1 | 4 | Generic no-op became a deliberate bounded attempt with a believable fixed world-rule failure and 2 energy cost, then a voluntary rest recovers the energy. |
| World rules | 2 | 4 | Distinguish the warm apple seed from the limited magical warmth held in three shared sacks. Ordinary warming cannot recreate spring. |
| Agency | 2 | 4 | Read-only questions, optional test, cost/choice explicitly under player control. |
| Consequences | 2 | 4 | Warming a pear fails, no fabricated harvest; full fair basket vs saving three farms’ seed remain distinct. |
| Consistency | 3 | 4 | Opening gift is now reflected as one actual inventory item. Older active saves only materialize that seed when the original saved opening or retained first GM turn establishes the actual gift. If the opening has rolled out of history, accepting a new gift is optional, not an invented past event. Completed saves remain unchanged. |
Weakest: failure. New optional “Try warming a frozen pear” costs exactly 2 energy and 1 turn. Softens the ice but fruit stays spoiled. No clue, XP, heat, seed or fruit is fabricated. It is a deterministic physical limit, not an invented dice roll. Retry does not spend again; recovery and actual story clue remain available. Questions and compound actions do not take decisions. Tests use existing saved ending IDs and original evidence. Physical iPhone untested. Authored story not live unlimited AI.

Release gate: the first hosted candidate correctly gave seeds to new guests but failed the actual older active save check after clue 1 because the quest description had advanced. Reverted the stable preview to the previous working build. Corrected the migration to check the original first GM opening when retained. If the opening has rolled out of chat, accepting a new seed is optional. The corrected candidate uses a distinct browser version suffix so its saves preserve an earlier checkpoint.

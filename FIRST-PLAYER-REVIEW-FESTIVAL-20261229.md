# Festival Rival — fresh-context internal player review, December 29
## Baseline .145, before inspecting source
Neutral goals: understand Theo’s concern, try to reconcile, rehearse, recover from a miss, understand prize/declining, check memory. Actual desktop guest first wording (not suggested actions):
- “Why is Theo upset?”, “What is on the letter?”, “Can I practice dancing with Theo?”, “What happens if we lose?”, “Who wrote the letter?”, “Can I refuse to compete?” all returned the same list at Turn 0.
- “I apologize to Theo”, “Practice dancing with Theo”, “Try the dance again” all returned the same atmospheric no-op at Turn 0. No rehearsal happened, so no actual missed check or recovery was tested.
- “Tell Theo my name is Hana” then “Ask Theo what my name is” returned Hana; reload repeated the correct fact. No turn was spent.
- A hint was needed for progress: clicking Search the courtyard for dropped letters earned clue 1, Turn 1. This proves reachability, not comprehension.
## Scorecard (1–5, scoped to these observed paths)
| Area | Before | After (tested paths) | Evidence |
|---|---:|---:|---|
| Memory | 4 | 4 | Hana survived reload before; actual rehearsal result survives 52 subsequent real travel actions and bounded chat after. |
| Failure | 1 | 4 | Practice was a no-op before; after, one hidden d20 draw spends 3 energy on success or miss, learns from a miss, and a bounded retry can succeed. Forced unit tests and live sampled outcomes cover both. |
| World rules | 2 | 4 | Repeated menus before; clear clue-dependent knowledge, 60% fresh rehearsal odds, costs and cap, prize/rules and no invented deadline after. |
| Player agency | 2 | 4 | Apology/practice did not work before; optional rehearsal, noncommitting questions and a deliberate final decision after. No automatic forgiveness or choice. |
| Consequences | 2 | 4 | Player could not understand prize or tradeoff before; after, clean/missed rehearsal changes recorded XP/trust and ending recollection, and both endings retain distinct prize/roster consequences. |
| Consistency | 3 | 4 | No erroneous turns in baseline questions, but repeated narration; reply follows earned clue and actual outcome after, old endings unchanged. |
Weakest observed: failure. New, limited rehearsal offers real failure and a recovery path instead of generic no-op. Theo wants to check the letter first (no turn); after clue 1, at Courtyard practice uses 3 energy, one turn, 60% chance at energy ≥75 on first try (40% when fatigued); misses improve next attempt by two die points, max three attempts, success earns 1 XP/+1 trust within cap and stops. Three misses do not block either ending. No prize or clue is awarded by rehearsal. No hidden author disclosed early.
Tests: exact original wording and “rehearse with Theo”/retry paraphrases, pure fixed rolls, 16 independent real HTTP paths, both endings. Physical iPhone not tested; this is not a real external user review or a live unrestricted LLM. General first-suggestion suite is a separate regression.

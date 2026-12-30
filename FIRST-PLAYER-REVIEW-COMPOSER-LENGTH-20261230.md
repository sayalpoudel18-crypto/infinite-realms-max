# First-player review: long messages silently cut off, .159 → .160
Fresh mobile guest on Fire Root at Turn 0. Ordinary Enter, action-box clearing and simulated IME Enter behaved properly. I used actual browser keyboard text insertion to enter a 2,758-character draft ending “DO NOT CHOOSE THE ENDING.” Both Chromium and iPhone-profile WebKit silently truncated it to exactly 2,500 characters, cutting away the final 258 characters including the ending condition. Send remained enabled, no limit appeared, and reloading retained just the truncated text. This was an obvious player-facing bug, especially when entering detailed story actions.

| Scoped interface criterion | Before | After |
|---|---:|---:|
| Input integrity | 1/5 | 5/5 |
| Feedback | 1/5 | 4/5 |
| Player agency | 2/5 | 5/5 |
| Save continuity | 2/5 | 4/5 |
| Accessibility | 2/5 | 4/5 |

The fix preserves the complete draft in the field and existing per-tab save storage, displays the actual trimmed message length, blocks overlength submission before receipt/turn creation, and offers ordinary editing. A count over 2,500 marks the field invalid and gives a readable status. The server also rejects >2,500 with an explicit message and no state/revision change. At exactly 2,500 the full text can send. Pending retries are a separate decision, so they remain available even if the next draft is too long. Quick stats, theme changes, reload, composition/clear and existing story progression are preserved. Browser storage quota failure already has a warning/download path. This change does not reconstruct text truncated by older versions, raise the server limit, change narrative mechanics, or prove physical iPhone operation.

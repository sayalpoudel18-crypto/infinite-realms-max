# First-player library review, Dec 30 2026
Baseline: v0.9.147-local.3, actual fresh mobile-profile Chromium guest, before code inspection.
- Open Farm and Fox, then Maple Academy, then Festival Rival. Your Games showed Maple, Festival, Farm (registry order, not last opened); no helpful recent sort. Rating 2/5 for discovery.
- All adventures from Your Games initially displayed only six featured stories, hiding the other fourteen with no explanation. Rating 2/5 for navigation.
- The three authored preset cards were labeled Custom; selecting Custom included all three though I created none. Rating 1/5 for genre/filter accuracy.
- Existing saves did remain independently resumable. Preserve this and pinned/bookmarked behavior.
Fix: record successful confirmed openings on this device only, after checking active game/key; preserve pins and unknown older saves. Return All adventures to full library. Distinguish built-in presets from user-created custom worlds based on source ID, including separate runs. No global counts, login, storage service or AI provider added. No narrative state or rules changed. Test actual UI navigation, fresh save/resume, two tabs, custom creation, pinning and filter behavior; report separately from story rubric.

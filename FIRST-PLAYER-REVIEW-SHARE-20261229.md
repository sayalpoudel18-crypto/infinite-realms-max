# First-player review: custom guest sharing

Baseline v0.9.136: created The Glass Garden, a Fantasy adventure in Vael, as Ren with Iris. The title and opening worked, but the game menu had no Share this adventure section (0 matches in the actual browser UI). A friend could not open this custom setup without manually recreating it. Sharing experience: 2/5.

Change v0.9.137: opt-in setup-only link in Game menu > Share this adventure. A recipient reviews the six creator fields and explicitly starts a new run. The original hero's progress, private notes, unsent message, save keys and memories are excluded. The link fragment is not sent as part of an HTTP request. Recipients must understand that anyone with the link can read the setup. No account, database, public directory or paid service.

Desktop Chromium and iPhone-profile WebKit: created, advanced and shared a title; recipient created a new independent story on turn zero, advanced and reloaded; reopening the same link created a second independent run while leaving their unfinished draft intact. Invalid key-bearing link rejected. Browser-only flow had zero API network requests. Rating: 4/5 for direct sharing. No global publishing, counts or live AI; physical iPhone not tested.

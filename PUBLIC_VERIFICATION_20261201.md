# Public verification — December 1, 2026

Production alias: https://infinite-realms-max-game1-28c0.vercel.app/
Deployment inspected: dpl_CZajaAwUVPAjaGrMGCyS5oVg14nw; project prj_H1WeVBjLMAoG6ojstWcOHwXIVpbv, team Game.

The public root and health endpoint returned 200 without manually supplied credentials. Health reports 0.9.1-adaptive-fixed, intent-router+adaptive-fallback. Cloud Chrome loaded six world cards and the cultivation game. Rendered inline JavaScript downloaded from the public root passed node --check.

Exact browser regression, starting at turn 0:
1. Try to find out what your roots are: first pillar clue, turn 1.
2. What do you recommend I should do: recommendations, remains turn 1.
3. Find out what your roots are: independent spirit-jade clue, turn 2.
4. Story direction: What do I do next then?: recommendations, remains turn 2.
5. I’m confused on what I should be doing: FAIL. Generic action instruction leaked as narration; incorrectly advanced to turn 3. Curly apostrophe input reproduced verbatim.
6. H: clarification, remains turn 3.
7. Cultivate: turn 4, Qi 80 -> 92, XP 0 -> 1, energy 100 -> 96.
8. Show me my stats: correct displayed values, remains turn 4.

Browser error sample contained extension-origin metadata errors; no app-origin error was observed in that sample. This is not exhaustive network verification. No mobile viewport acceptance completed. No preview deployed and no production promoted in this continuation.

Source recovery: GitHub repair branch remains older than deployed v0.9.1. Vercel source has api/index.js, api/lib/core.js, api/lib/ai.js, api/lib/ui.js, package.json, vercel.json. Connector truncates the four JS source responses, so complete deployed source has NOT been recovered. Do not replace deployed code with the older branch. UI source begins with String.raw. Complete rendered HTML is obtainable publicly.

Workspace restart lost the later uncommitted v0.10 repairs described in chat. Their earlier local pass reports must not be presented as current source validation. Vercel dashboard browser sign-in was paused after the user declined the password prompt. Do not retry authentication without user request.

Next: recover complete v0.9.1 source, fix intent normalization/unknown-action handling and state security, then perform the full local -> preview -> public desktop/mobile -> production acceptance sequence. Free-only constraint remains in force.

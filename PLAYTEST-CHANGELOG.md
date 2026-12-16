# Infinite Realms Max playtest v0.9.33

Prepared for local QA; not a public release. This build includes the v0.9.32 draft-recovery, quoted-dialogue, and conditional-training fixes.

- **Hollow Star:** Jae remembers how you helped him. Root questions explain elemental techniques and how grade differs from realm. Trials honor the trial you named. Ordinary cultivation stops at Spirit Core, Stage 3; techniques and story choices remain available.
- **Other worlds:** Afterfall, The Villainess, and Neon City distinguish discussing an ending from choosing one. Eun can remember a briefing in Signal Beyond Orion. Custom companions travel with you and help you follow the current lead.
- **Reading and discovery:** Asking for the map, directions, or your surroundings doesn't use a turn. Search recognizes secondary genres, and filters remain when you return from a story. The transcript keeps your reading position where possible.
- **Drafts and saves:** Suggested choices don't overwrite typed messages in review-before-send mode. Linked saves reload without creating a replacement; a stale delete requires another confirmation after showing the current scene.

## Run locally

Use Node.js 24. Run `npm run build` and `npm test`. Start a local server with `npm start` and test guest play at `http://localhost:3000`. The local server uses SQLite and the free deterministic narrator. Remote storage and physical iPhone behavior need their own verification before a public release.

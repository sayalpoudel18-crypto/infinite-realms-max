# Browser-only playtest

This separate opt-in static build is generated from the full v0.9.125 gameplay and artwork, not a reduced demo. The existing cloud-backed app and its saves are unchanged.

Build: `node scripts/browser-preview.mjs /tmp/irm-browser-preview`. Serve the generated `public` directory on HTTPS (or localhost for tests). No server endpoints, inference calls, cloud database, or API credentials are included in the generated deployment. CSP explicitly blocks network API connections. All game state stays on the same origin in this browser. The browser preview requires Web Locks for safe revision-checked local saves; a modern Safari/Chrome supports it. Browser storage is not encrypted at rest and can be cleared by the user/OS. Online transfer and restore controls are hidden in this build; earlier cloud saves cannot be imported here, and no older deployment is altered. The original cloud-backed build remains responsible for encrypted transfer files and server-held hidden state.

Verified in desktop and 320px iPhone-profile Chromium and WebKit: 25 game entries open and resume, 20 distinct cover assets decode, light/dark changes, actual typo and send clearing, local reload, duplicate and simultaneous request conflict handling, zero network API requests. This is browser emulation, not a physical iPhone test.

The browser-preview source is kept separate from the main game release branch; it supplies an alternative play link while the existing Upstash plan remains unverified. Never add a paid fallback or promote it to the cloud-backed production site.

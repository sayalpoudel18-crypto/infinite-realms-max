# Exact deployed v0.9.1 source recovery
Recovered December 2, 2026 UTC from production deployment dpl_CZajaAwUVPAjaGrMGCyS5oVg14nw, project infinite-realms-max, team Game (game1-28c0).

All six source files match the SHA-1 file identifiers returned by Vercel exactly, including the final newline. The UI module was reconstructed from the complete served HTML and verified against the deployed source hash. No gameplay repairs are included. Production was not modified.

Rendered browser inline JavaScript passes a real JavaScript parser. This is source recovery, not full acceptance verification.

Read PUBLIC_VERIFICATION_20261201.md on repair/launch-and-acceptance-20260912 for the public regression baseline. The curly-apostrophe confusion message incorrectly advances time. Questions also fall through to act() and increment turns. Source trusts client state, lacks a real encrypted GM vault, and has generic investigation/dialogue fallbacks. Frontend global campaign identity can change while requests are pending. Save failures are silently swallowed.

This source has AI Gateway model names configured but no free-only spending guard. Do not run it with AI credentials until free-only controls are implemented. Run local baseline tests with VERCEL_OIDC_TOKEN and AI_GATEWAY_API_KEY unset. Do not assume configured models exist or are free.

Next: create a repair branch from this recovered baseline, add a local HTTP adapter/test harness, fix intent/state/UI handling, and run the user's exact regression and acceptance requirements. Preview first; no production release until external desktop/mobile checks pass. Do not overwrite with the legacy main-branch launcher/server code.

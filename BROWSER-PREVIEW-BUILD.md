# Browser-only preview build
Install the pinned development dependency with `npm ci`, then run
`node scripts/browser-preview.mjs /tmp/irm-preview`. The browser game is bundled
into one release-scoped ES module using esbuild. No runtime service is added.
Set `IR_PREVIOUS_PREVIEW` to the previous generated preview directory when
building a release, so existing tabs retain their versioned modules.

To exercise interrupted startup and same-origin save migration locally, set
`OLD_PREVIEW_ROOT` and `NEW_PREVIEW_ROOT` to the two generated public
directories and run `python3 test/browser-bundle-preview.py` with Playwright
WebKit installed. This test does not contact the hosted game.

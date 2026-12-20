# No-charge hosted playtest experiment

This is a local runtime experiment, not a release. It does not create a Worker or database, configure a domain, move either Vercel alias, contact the existing Redis database, or read production credentials. The current server and Vercel build do not import it.

## Preferred route and alternatives

- Keep the existing public preview and its saves if the owner can verify both the Vercel team and its attached Redis plan are free with no usage charges for the deployment. A status showing that storage is connected does not establish its price.
- A separate Cloudflare Workers Free plus D1 Free preview could keep the real game engine and durable saves without depending on the existing Redis billing. D1 rejects requests beyond its free daily limits rather than billing overages on Workers Free. Workers also has its own request and CPU limits. The [D1 pricing guide](https://developers.cloudflare.com/d1/platform/pricing/) and [Workers pricing guide](https://developers.cloudflare.com/workers/platform/pricing/) govern those limits. Do not enable a paid plan, request a paid domain, or deploy into an account until its plan and ownership are confirmed.
- [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) can publish static files from this public repository. It cannot run the existing story and save API. Shipping the engine to the browser would expose hidden plot outcomes to clients and replace shared saves with on-device storage. That is a different product, not an equivalent drop-in preview.

- ChatGPT Sites can provision D1 and run Worker modules, but [OpenAI documents included hosting only through January 31, 2027](https://help.openai.com/en/articles/20001339-creating-and-using-chatgpt-sites). Later pricing and account options are not verified, so this is not a confirmed no-charge fallback for an ongoing public preview.

This branch rebases the experiment on playtest v0.9.50. The local check asserts that reading a missing save creates nothing, both Aurora endings persist, and the existing transactional retry and delete behavior still works.

## Local check

Use Node 24. Install the test runtime into a temporary folder, not the game repository. These commands do not log in or deploy:

```sh
tmp=$(mktemp -d)
npm install --prefix "$tmp" --cache "$tmp/npm-cache" --ignore-scripts --no-audit --no-fund miniflare@4.20260730.0
IR_MINIFLARE_MODULE=$(node -p "require.resolve('miniflare',{paths:['$tmp']})") \
  node experiments/free-worker/check.mjs
```

The runtime uses synthetic keys and a local D1 database. It exercises the existing API handler and its save format, with unchanged keys, encoding, and stored record format. The existing cipher receives explicit UTF-8 bytes for Worker and Node interoperability. The [D1 batch API](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch) provides transactional writes for the save and retry receipt. Verify both records in the local runtime as part of retry testing.

## Still required before any public release

Verify account pricing, resource permissions, Worker CPU and D1 usage, static asset binding, quota/error UX, HTTPS Safari, plus end-to-end guest isolation and save retries. Keep the Vercel preview available. The existing transfer files **do not migrate progress to an empty D1 database**; they refer to an existing server save. Treat a separate preview as new runs only unless a user-authorized, tested migration is later built.

import handler from '../api/index.js';

export async function call(route, body, { method = 'POST', raw = false, headers = {} } = {}) {
  const req = { method, query: { route }, headers, body: raw ? body : body };
  let status = 200, out, hdr = {};
  const res = {
    setHeader: (k, v) => { hdr[k] = v; },
    status(c) { status = c; return this; },
    json(o) { out = o; return this; },
  };
  await handler(req, res);
  return { status, body: out, headers: hdr };
}

export async function play(world, messages, state = null) {
  const outs = [];
  for (const m of messages) {
    const r = await call('story', { campaign: { id: world }, message: m, state });
    if (r.status !== 200) throw new Error(`HTTP ${r.status} ${JSON.stringify(r.body)}`);
    state = r.body.state; outs.push(r.body);
  }
  return { outs, state };
}

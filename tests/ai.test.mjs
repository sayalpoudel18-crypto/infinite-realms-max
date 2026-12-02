import test from 'node:test';
import assert from 'node:assert/strict';
import { call } from './helpers.mjs';

const base = { campaign: { id: 'h' }, message: 'Cultivate' };
const env = (o) => { for (const [k, v] of Object.entries(o)) v === undefined ? delete process.env[k] : (process.env[k] = v); };
const realFetch = globalThis.fetch;

test('AI is off and honest by default; never calls the network', async () => {
  let called = 0; globalThis.fetch = async () => { called++; throw new Error('no'); };
  try {
    env({ ENABLE_AI: undefined, FREE_AI_MODELS: undefined, AI_GATEWAY_API_KEY: undefined });
    const r = await call('story', base); assert.equal(r.status, 200); assert.equal(r.body.meta.ai, 'deterministic'); assert.equal(called, 0);
    env({ ENABLE_AI: '1', FREE_AI_MODELS: undefined, AI_GATEWAY_API_KEY: 'k' });
    await call('story', base); assert.equal(called, 0, 'no model list => no call (no built-in/paid defaults)');
    env({ ENABLE_AI: '1', FREE_AI_MODELS: 'x/free-model', AI_GATEWAY_API_KEY: undefined, VERCEL_OIDC_TOKEN: undefined });
    await call('story', base); assert.equal(called, 0, 'no credentials => no call');
  } finally { globalThis.fetch = realFetch; env({ ENABLE_AI: undefined, FREE_AI_MODELS: undefined, AI_GATEWAY_API_KEY: undefined }); }
});

test('configured != verified: health only claims verified after a real success; one call per turn; only first listed model', async () => {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ model: 'x/free-model', choices: [{ message: { content: 'You settle onto the cold stone and let your breathing slow while the plaza lanterns gutter around you.' } }] }), { status: 200 });
  };
  try {
    env({ ENABLE_AI: '1', FREE_AI_MODELS: 'x/free-model,y/other', AI_GATEWAY_API_KEY: 'k' });
    const h0 = await call('health', undefined, { method: 'GET' });
    assert.equal(h0.body.aiMode, 'configured'); assert.equal(h0.body.ai.verified, false);
    const r = await call('story', base);
    assert.equal(calls.length, 1); assert.equal(calls[0].body.model, 'x/free-model');
    assert.match(r.body.meta.ai, /^gateway:/);
    assert.match(r.body.narration, /cold stone/);
    assert.match(r.body.narration, /Energy \d+ → \d+/, 'mechanical line comes from the engine, not the AI');
    const prevEnergy = 100; assert.ok(r.body.state.stats.energy <= prevEnergy);
    const h1 = await call('health', undefined, { method: 'GET' }); assert.equal(h1.body.ai.verified, true);
    // informational turns never call the AI
    await call('story', { ...base, message: 'help' }); assert.equal(calls.length, 1);
    // key never echoed
    assert.ok(!JSON.stringify([r.body, h1.body]).includes('"k"'));
  } finally { globalThis.fetch = realFetch; env({ ENABLE_AI: undefined, FREE_AI_MODELS: undefined, AI_GATEWAY_API_KEY: undefined }); }
});

test('AI failure, leaks and 402 fall back deterministically and stop retrying', async () => {
  let n = 0, mode = 'leak';
  globalThis.fetch = async () => {
    n++;
    if (mode === 'leak') return new Response(JSON.stringify({ choices: [{ message: { content: 'You rest, and somehow you know Deputy Elder Han Zhuo is siphoning the star-shard under the plaza.' } }] }), { status: 200 });
    if (mode === 'pay') return new Response('{}', { status: 402 });
    throw new Error('network down');
  };
  try {
    env({ ENABLE_AI: '1', FREE_AI_MODELS: 'x/free-model', AI_GATEWAY_API_KEY: 'k' });
    const a = await call('story', base); assert.equal(a.status, 200); assert.equal(a.body.meta.ai, 'deterministic'); assert.ok(!/Han Zhuo/.test(a.body.narration));
    mode = 'pay'; const b = await call('story', base); assert.equal(b.body.meta.ai, 'deterministic');
    const before = n; mode = 'net'; const c = await call('story', base);
    assert.equal(n, before, 'after 402 the AI is disabled and no further requests are made'); assert.equal(c.status, 200);
    const h = await call('health', undefined, { method: 'GET' }); assert.equal(h.body.ai.verified, false);
  } finally { globalThis.fetch = realFetch; env({ ENABLE_AI: undefined, FREE_AI_MODELS: undefined, AI_GATEWAY_API_KEY: undefined }); }
});

import crypto from 'node:crypto';
import { ApiError, isObj, txt } from './lib/util.js';
import { WORLDS, getWorld, publicWorld } from './lib/worlds.js';
import { newState, loadState, exportState, integrityMode, vaultMode } from './lib/state.js';
import { handle as run, suggest, endingInfo } from './lib/engine.js';
import { buildCustomWorld, CUSTOM_GENRES } from './lib/custom.js';
import { aiStatus, narrate } from './lib/ai.js';

export const VERSION = '0.10.0-intent-layer';
const MAX_BODY = 150000;
const MAX_MESSAGE = 2500;

const json = (res, status, body) => res.status(status).json(body);

function parseBody(req) {
  let b = req.body;
  if (Buffer.isBuffer(b)) b = b.toString('utf8');
  if (typeof b === 'string') {
    try { b = JSON.parse(b); } catch { throw new ApiError(400, 'invalid_json', 'Request body is not valid JSON.'); }
  }
  if (!isObj(b)) throw new ApiError(400, 'invalid_body', 'Request body must be a JSON object.');
  return b;
}

function guardPost(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    throw new ApiError(405, 'method_not_allowed', 'Method not allowed');
  }
  const cl = Number(req.headers?.['content-length'] || 0);
  if (cl > MAX_BODY + 50000) throw new ApiError(413, 'too_large', 'Request too large');
}

function cleanRecent(v) {
  if (!Array.isArray(v)) return [];
  return v.slice(-12).filter(isObj).map(t => ({ who: t.who === 'gm' ? 'gm' : 'player', text: txt(t.text, 550) }));
}

async function story(req, res) {
  guardPost(req, res);
  const b = parseBody(req);
  if (JSON.stringify(b).length > MAX_BODY) throw new ApiError(413, 'too_large', 'Request too large');

  const camp = isObj(b.campaign) ? b.campaign : {};
  const world = camp.id === 'custom' ? buildCustomWorld(camp.custom) : getWorld(camp.id);
  if (!world) throw new ApiError(400, 'unknown_campaign', 'Unknown campaign.');
  if (typeof b.message !== 'string') throw new ApiError(400, 'invalid_message', 'Message must be a string.');
  if (b.message.length > MAX_MESSAGE) throw new ApiError(413, 'message_too_long', `Message is longer than ${MAX_MESSAGE} characters.`);
  const message = b.message.trim();
  if (!message) throw new ApiError(400, 'empty_message', 'Tell me what you want to do or ask.');
  let requestId = '';
  if (b.requestId !== undefined) {
    if (typeof b.requestId !== 'string' || !/^[A-Za-z0-9_-]{8,64}$/.test(b.requestId)) throw new ApiError(400, 'invalid_request_id', 'requestId must be 8-64 URL-safe characters.');
    requestId = b.requestId;
  }

  const { state, gm } = b.state == null ? { state: newState(world), gm: { alert: 0 } } : loadState(b.state, world);
  const options = s => suggest(world, s);
  const respond = (r, extra = {}) => {
    const s = r.state;
    const opts = options(s);
    return json(res, 200, {
      narration: r.narration,
      state: exportState(s, r.gm),
      director: { intent: r.intent.type, tension: s.story.tension, recommendedNext: opts[0].message, options: opts.map(o => o.message), optionsDetail: opts },
      audit: { score: 100, issues: [] },
      check: r.check,
      meta: { intent: { type: r.intent.type, topic: r.intent.topic || null }, advanced: r.advanced, turn: s.turn, ended: !!s.ending, ending: endingInfo(world, s.ending), campaign: { id: world.id, title: world.title, icon: world.icon }, ...extra },
    });
  };

  // Idempotent replay: the same requestId against the state it produced never re-applies the action.
  if (requestId && state.last && state.last.id === requestId) {
    return respond({ intent: { type: 'REPLAY' }, advanced: false, narration: state.last.narration, state, gm }, { duplicate: true, ai: 'none' });
  }

  const r = run(world, state, gm, message, { requestId });
  let ai = 'deterministic';
  if (r.advanced && !r.sceneIsClue) {
    const a = await narrate(world, r.state, r.scene, cleanRecent(b.recentTurns), message);
    if (a) { r.narration = r.assemble(a.text); r.state.last.narration = txt(r.narration, 1200); ai = `gateway:${a.model}`; }
  }
  return respond(r, { ai });
}

function roll(req, res) {
  guardPost(req, res);
  const b = parseBody(req);
  if (typeof b.expression !== 'string' || b.expression.length > 20) throw new ApiError(400, 'invalid_dice', 'Use dice like 1d20 or 2d6+3.');
  const m = b.expression.toLowerCase().replace(/\s+/g, '').match(/^(\d{1,2})d(\d{1,4})([+-]\d{1,5})?$/);
  if (!m) throw new ApiError(400, 'invalid_dice', 'Use dice like 1d20 or 2d6+3.');
  const n = +m[1], d = +m[2], mod = +(m[3] || 0);
  if (n < 1 || n > 20 || d < 2 || d > 1000 || Math.abs(mod) > 1000) throw new ApiError(400, 'dice_out_of_range', 'Dice out of range.');
  const rolls = Array.from({ length: n }, () => crypto.randomInt(1, d + 1));
  return json(res, 200, {
    expression: `${n}d${d}${mod ? (mod > 0 ? '+' : '') + mod : ''}`,
    rolls, modifier: mod, total: rolls.reduce((x, y) => x + y, 0) + mod,
  });
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const route = String(req.query?.route || '');
    if (route === 'health') {
      const ai = aiStatus();
      return json(res, 200, {
        ok: true, version: VERSION,
        intent: 'rule-based',
        ai, aiMode: ai.mode,
        stateIntegrity: integrityMode(), gmVault: vaultMode(),
        worlds: Object.keys(WORLDS).length,
      });
    }
    if (route === 'worlds') {
      if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); throw new ApiError(405, 'method_not_allowed', 'Method not allowed'); }
      return json(res, 200, { worlds: Object.values(WORLDS).map(publicWorld), customGenres: CUSTOM_GENRES });
    }
    if (route === 'story') return await story(req, res);
    if (route === 'roll') return roll(req, res);
    throw new ApiError(404, 'not_found', 'Not found');
  } catch (e) {
    if (e instanceof ApiError) return json(res, e.status, { error: e.message, code: e.code, ...e.extra });
    console.error('internal error', e && e.stack ? e.stack : e);
    return json(res, 500, { error: 'Internal error', code: 'internal' });
  }
}

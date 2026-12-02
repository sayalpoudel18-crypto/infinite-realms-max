import { txt } from './util.js';

/**
 * Optional narration layer. FREE-ONLY GUARD:
 *  - Disabled unless ENABLE_AI=1 AND the operator lists models in FREE_AI_MODELS AND a gateway
 *    credential exists. There are no built-in model names and no automatic fallbacks.
 *  - The operator is responsible for choosing models from the provider's free tier and for NOT
 *    buying credits / enabling auto top-up (the code cannot verify billing state).
 *  - At most ONE request per turn, to the FIRST listed model. Output is only re-worded scene text.
 *  - 402/403 disables AI for an hour, 429 for a minute, any other failure falls back silently.
 *  - AI never produces state changes; its text is rejected if it leaks hidden secrets.
 */

let offUntil = 0;
const last = { ok: null, at: 0, error: null };

function config() {
  const token = process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN || '';
  const models = String(process.env.FREE_AI_MODELS || '').split(',').map(s => s.trim()).filter(m => /^[a-z0-9._\/:-]{3,80}$/i.test(m)).slice(0, 3);
  return { enabled: process.env.ENABLE_AI === '1' && !!token && models.length > 0, token, models };
}

export function aiStatus() {
  const c = config();
  return {
    mode: c.enabled ? 'configured' : 'deterministic',
    enabled: c.enabled,
    verified: last.ok === true,           // true only after a real request has succeeded in this instance
    lastSuccessAt: last.ok ? last.at : null,
    lastError: last.ok === false ? last.error : null,
    model: c.enabled ? c.models[0] : null,
  };
}

export function leaks(world, state, text) {
  const t = String(text).toLowerCase();
  return (world.secrets || []).some(sec => t.includes(sec.term) && !state.clues.includes(sec.after));
}

export async function narrate(world, state, scene, recentTurns, message) {
  const c = config();
  if (!c.enabled || Date.now() < offUntil) return null;
  const recent = (recentTurns || []).slice(-8).map(t => `${t.who === 'gm' ? 'GM' : 'PLAYER'}: ${txt(t.text, 300)}`).join('\n');
  const sys = 'You are the narrator for a text RPG. Rewrite the RESOLVED OUTCOME as 2-4 vivid sentences in second person. ' +
    'Do not add facts, clues, names, items, numbers, or consequences that are not in the outcome. Do not reveal secrets. ' +
    'Do not describe the player’s thoughts or decisions. Output only the narration.';
  const usr = `LOCATION: ${state.location}\nRECENT:\n${recent}\nPLAYER SAID: ${txt(message, 300)}\nRESOLVED OUTCOME:\n${txt(scene, 1500)}`;
  try {
    const r = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${c.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model: c.models[0], messages: [{ role: 'system', content: sys }, { role: 'user', content: usr }], stream: false, temperature: 0.7, max_tokens: 300 }),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) {
      if (r.status === 402 || r.status === 403) offUntil = Date.now() + 3600e3;
      else if (r.status === 429) offUntil = Date.now() + 60e3;
      last.ok = false; last.error = `HTTP ${r.status}`;
      return null;
    }
    const j = await r.json();
    const text = txt(j?.choices?.[0]?.message?.content, 1500).trim();
    if (text.length < 40 || leaks(world, state, text)) { last.ok = false; last.error = 'rejected output'; return null; }
    last.ok = true; last.at = Date.now(); last.error = null;
    return { text, model: j.model || c.models[0] };
  } catch (e) {
    last.ok = false; last.error = String(e?.name || 'error');
    return null;
  }
}

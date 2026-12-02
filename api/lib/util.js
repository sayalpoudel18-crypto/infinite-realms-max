import crypto from 'node:crypto';

export const clamp = (n, a, b) => {
  n = Number(n);
  if (!Number.isFinite(n)) n = a;
  return Math.max(a, Math.min(b, Math.trunc(n)));
};
export const txt = (s, n = 500) =>
  String(s ?? '').replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, ' ').slice(0, n);
export const hash = (s, m = 1e6) =>
  crypto.createHash('sha256').update(String(s)).digest().readUInt32BE(0) % m;
export const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
export const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/** Canonical JSON with sorted keys, used for HMAC signing. */
export function stable(v) {
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  if (isObj(v)) {
    return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
  }
  const j = JSON.stringify(v);
  return j === undefined ? 'null' : j;
}

export class ApiError extends Error {
  constructor(status, code, message, extra) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra || {};
  }
}

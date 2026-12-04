/** Unicode-safe normalisation for player input (curly quotes, dashes, case, whitespace). */
export function norm(raw) {
  return String(raw ?? '')
    .normalize('NFKC')
    .replace(/[‘’‚‛′´`]/g, "'")
    .replace(/[“”„‟″]/g, '"')
    .replace(/[‐-―−]/g, '-')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const CONTRACTIONS = [
  [/\bi'?m\b/g, 'i am'], [/\bi'll\b/g, 'i will'], [/\bi've\b|\bive\b/g, 'i have'],
  [/\bi'd\b/g, 'i would'], [/\bdon'?t\b/g, 'do not'], [/\bdoesn'?t\b/g, 'does not'],
  [/\bdidn'?t\b/g, 'did not'], [/\bcan'?t\b/g, 'can not'], [/\bcannot\b/g, 'can not'],
  [/\bwon'?t\b/g, 'will not'], [/\bwouldn'?t\b/g, 'would not'], [/\bshouldn'?t\b/g, 'should not'],
  [/\bisn'?t\b/g, 'is not'], [/\baren'?t\b/g, 'are not'], [/\bwhat'?s\b/g, 'what is'],
  [/\bthat'?s\b/g, 'that is'], [/\bwhere'?s\b/g, 'where is'], [/\bwho'?s\b/g, 'who is'],
  [/\bhow'?s\b/g, 'how is'], [/\blet'?s\b/g, 'let us'], [/\bgonna\b/g, 'going to'],
  [/\bwanna\b/g, 'want to'], [/\bgotta\b/g, 'have to'], [/\bidk\b/g, 'i do not know'],
  [/\bu\b/g, 'you'], [/\bur\b/g, 'your'], [/\bgimme\b/g, 'give me'],
];

/** norm() plus contraction expansion, so "I’m"/"Im"/"I'm" and "don’t"/"dont" all match one pattern. */
export function clean(raw) {
  let t = norm(raw);
  for (const [re, s] of CONTRACTIONS) t = t.replace(re, s);
  return t;
}

/** Fully de-punctuated lowercase form used by the classifier (keeps double quotes for speech detection). */
export function plain(raw) {
  return clean(raw)
    .replace(/'s\b/g, '')
    .replace(/[^a-z0-9" ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

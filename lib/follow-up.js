// Only short, unaddressed clarifications can inherit the previous speaker.
// An actual name, different topic, or compound instruction must not match.
const words=text=>text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function shortFollowup(text){
  const query=words(text).replace(/^ask (?:him |her |them )?/,'');
  if (/^(?:why|why is that|why did you say that)$/.test(query)) return 'reason';
  if (/^(?:what (?:does|did) (?:that|it) mean|what (?:that|it) means|what (?:do|did) you mean(?: by that)?|(?:can|could) you explain (?:that|it)|explain that|what do you mean by it)$/.test(query))return 'clarify';
  return null;
}

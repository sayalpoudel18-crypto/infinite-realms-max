// A deliberately narrow spelling hint, never a fuzzy action resolver.
// Match only one mistyped word in a currently visible command. The player
// must send that exact command (or tap an existing choice) to act.
const normalize=value=>value.normalize('NFKC').toLowerCase()
  .replace(/[‘’]/g,"'").replace(/[.! ]+$/,'').replace(/\s+/g,' ').trim();
const wordForm=/^[\p{L}\p{N}]+(?:['-][\p{L}\p{N}]+)*$/u;
const guarded=/\b(?:not|never|don't|dont|without|unless|if|maybe|after|before|once|when|until|later|tomorrow|instead|or)\b/;
function oneEdit(input,target){
  if(!wordForm.test(input)||!wordForm.test(target)||Math.min(input.length,target.length)<3||
    Math.max(input.length,target.length)<4||Math.abs(input.length-target.length)>1)return false;
  if(input.length===target.length){
    const diff=[];
    for(let i=0;i<input.length;i++)if(input[i]!==target[i])diff.push(i);
    return diff.length===1&&input.length>=5||diff.length===2&&diff[1]===diff[0]+1&&
      input[diff[0]]===target[diff[1]]&&input[diff[1]]===target[diff[0]];
  }
  const [short,long]=input.length<target.length?[input,target]:[target,input];
  let i=0;while(i<short.length&&short[i]===long[i])i++;
  return short.slice(i)===long.slice(i+1);
}
function close(input,target){
  const a=input.split(' '),b=target.split(' ');
  if(a.length!==b.length)return false;
  const different=a.flatMap((word,i)=>word===b[i]?[]:[i]);
  return different.length===1&&oneEdit(a[different[0]],b[different[0]]);
}
export function commandHint(intent,commands){
  if(!['unclear','action','dialogue'].includes(intent.type)||intent.deferred||intent.incompleteQuote||intent.plan)return;
  const raw=intent.raw??intent.text;
  if(typeof raw!=='string'||raw.length>120||/[?;"“”]/.test(raw))return;
  const input=normalize(intent.text);
  if(!input||guarded.test(input)||input.split(' ').some(word=>!wordForm.test(word)))return;
  const candidates=new Map();
  for(const command of commands.slice(0,64)){
    if(typeof command!=='string'||command.length>120)continue;
    const target=normalize(command);
    if(!candidates.has(target))candidates.set(target,command);
  }
  // Exact valid options always outrank any similar option.
  if(candidates.has(input))return;
  const matches=[...candidates].filter(([target])=>close(input,target));
  if(matches.length!==1)return;
  return {narration:'Did you mean “'+matches[0][1]+'”? Send that command when you’re ready. No action taken.',resolved:false};
}
export const availableTravel=map=>map.destinations.filter(d=>!d.blockedBy).map(d=>d.command);

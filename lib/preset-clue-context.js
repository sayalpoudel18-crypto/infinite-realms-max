// Read-only explanations for evidence earned in the fourteen original presets.
// Never reinterpret an older saved record as revised evidence.
import {shortFollowup} from './follow-up.js';
const isPreset=w=>w.custom&&/^p(?:[1-9]|1[0-4])$/.test(w.id);
const meaning={
 p1:[
  'The flower connects the envelope to the music room. It does not identify the writer. Compare the actual handwriting.',
  'The writing matches, but the scratched-out signature leaves the author unconfirmed. A witness can tell you who used the music room.',
  'Noor names Cassian as the writer. That is a witness account; the unsent letters can corroborate it.',
  'The unsent drafts tie Cassian to the letters. You can ask for an apology privately or correct the rumors publicly without repeating private details.'
 ],
 p2:[
  'More than one pair received a letter, and both envelopes point to the Music Room. It could be a deliberate attempt to upset the dancers.',
  'The handwriting links the letters to the altered entry slips. The changes came after the partners signed. Ask the person on duty.',
  'Noor identifies Reika as the person who changed the entries and explains the motive. The original slips will show whose choices were changed.',
  'You and Theo chose each other freely, but your favorable slot came from an unfair program. Keep it and compete tonight, or request a redraw and lose tonight’s judged prize.'
 ],
 p3:[
  'The circle copies signatures without consent and keeps people inside. The serial number gives you a way to trace the actual order.',
  'The serial stamps link earlier summons to the copied signatures. The wrong handwriting raises doubts about whether Pera’s sister agreed.',
  'The unsigned orders prove the summons came before agreement. The names could expose the earlier captives’ families if published.',
  'The names on the stone bind the captives to the gate. Reading them beside the original orders can clear your sentence publicly; cutting them releases the captives privately but destroys that evidence.'
 ],
 p4:[
  'The runes are a restraint as well as a summons. Quill’s key carries the same mark, suggesting a connection worth tracing.',
  'The missing witness line makes the homecoming notices unreliable. Pera’s ink mark is an actual lead, not proof of where the heroes went.',
  'Pera identifies Daar as the signer of the summons and false notices. The key reacting to the records gives you a lead to the Sealed Gate.',
  'The gate offers one trip home by using the captive heroes’ power. Break the seal and they go free here, but the road home closes for everyone.'
 ],
 p5:[
  'The ranking system removed your shared-lift points, not your actual ability. Testing together can show whether the new score is fair.',
  'You and Rex meet the rescue standard as a pair. Ash’s chalk mark is independent of the altered board.',
  'Ash identifies who controls the ranking key and points to the original machine strips. Find them before making an accusation.',
  'The original strips prove four crews qualified together. A rematch gets your pair up at the first bell; filing all the results helps all four crews but delays your ascent.'
 ],
 p6:[
  'The public rank was edited. That is not the same as your real strength, which still needs to be tested.',
  'Your strikes exceed the listed rank. That proves ability in this test, not who changed the records.',
  'Dex identifies the holder of the ranking key. The key links Drake to the board, but you need the original result to prove the edit.',
  'The original results prove Drake lowered your rank. You can demonstrate your ability publicly or have the council correct the record.'
 ],
 p7:[
  'Only your broth ingredients vanished. Someone knew the recipe, but the shelf alone cannot identify them. Check the market orders.',
  'Someone paid extra to clear out the same ingredients and arranged another cart for your stock. The receipt is a lead to the buyer, not the recovered food.',
  'Oma names Kessel as the buyer. That establishes the order, but you still need to find your missing sacks.',
  'You recovered enough ingredients for one full pot, not two. Sharing the festival stall means keeping tonight’s promise and splitting the earnings; the contest protects your own shop but risks leaving someone unfed.'
 ],
 p8:[
  'The warmth is concentrated at one tree, not gone everywhere. The wool and delivery tag point to a specific shipment; check Piku’s receipt.',
  'Odette paid for a rushed shipment of insulated seed sacks. The receipt does not say where they went. Ask the courier.',
  'The sacks are beneath your barn and contain seed belonging to three farms. This is bigger than just your own orchard. Inspect what is keeping them warm.',
  'Nuri moved the available warmth to protect next season’s seed. Return it to the orchard for tonight’s fair, or keep the seed warm for the valley’s future.'
 ],
 p9:[
  'The wet seal impression contradicts the official notice that the seal never left the archive. Follow the prints before naming a culprit.',
  'The sleeve and inked cuff connect a person to the route toward the archive. Haku can identify the wearer; the cloth alone cannot.',
  'Haku identifies Raiden and witnessed him carrying the register. Their offer of a sealed statement matters because they do not want to be exposed in open court.',
  'The original entry clears your name and identifies where the sacks went. Open court brings help today but exposes Haku; a sealed petition protects the name while delaying action until tomorrow.'
 ],
 p10:[
  'The cut charm was part of a tether attached to a missing bell. The closed gate below is a real problem, but you do not yet know who took the bell.',
  'Two separate tracks lead away from the gate: webbed prints and a stamped boot heel. They show different visitors, not a single monster trail.',
  'Nuri saw Hollis remove the bell and block the gate. The guardian was trying to open it from the river side. Check the market for the actual bell and bill.',
  'The bill establishes Hollis’s sale and the inscription explains the price of using the bell. Ring it for immediate help but bind the guardian for another winter, or break it and evacuate to the winch while the lower road floods.'
 ],
 p11:[
  'The same crest links the numbered hearth credits to the glasshouse even though it does not accept those coins. The charter may explain the connection.',
  'The charter describes a wheel that moves warmth between numbered places. The missing pages concern debt collection; find the surviving record before accusing someone.',
  'Pell’s page records Voss changing the payment to warmth and sending it to the wards. The transfer sheet can identify which houses are losing heat.',
  'Stopping the wheel immediately cuts off the drain and the wards’ heat. Reversing it protects the wards but needs the patron’s counter-key and a public agreement.'
 ],
 p12:[
  'The command log has an eleven-minute gap, and the last shuttle is marked empty. The independent power meter can confirm what the log omits.',
  'Power went to a shuttle at the Airlock Gallery during the blackout. Pryce signed the shift reading and may know what was happening.',
  'Pryce saw Hale at the last airlock and heard a knock. This is evidence that the shuttle might not have been empty; inspect the sealed report.',
  'The report and Mara’s response establish that people are trapped aboard. The station tug can rescue them privately, or an independent rescue can take over if you release their names.'
 ],
 p13:[
  'The receipt links Toma’s disappearance to an old pier. “Not a passenger” suggests he was there in another role, not that he chose to vanish. Trace who bought the fare.',
  'The duplicate confirms the trip while hiding the buyer. The courier may have seen who used the pier; the locked drawer is still just a lead.',
  'Fitch heard Toma alive and names Ashcroft as the person who told him to keep quiet. Find the order to establish where Toma was sent and why.',
  'The signed order and repair report establish that Toma and six other workers were sent to the pier after refusing an unsafe ferry. Extract Toma tonight privately, or publish the proof and bring all seven families to the morning launch.'
 ],
 p14:[
  'The scratches are on your side of the door. Something wanted to leave the house, not enter it. The cellar may explain what was trapped.',
  'The warm chains show the cell was used recently. Someone has been tending what was kept here; ask the person who saw the visits.',
  'Pip identifies Father Aldous as the person feeding the entity. That is a witness account, not yet an explanation of the bargain.',
  'The journal records the bargain and the ritual to end it. Destroying it can seal the cellar, while keeping it preserves proof but requires confronting Aldous with the record.'
 ]
};
export function presetRecordTag(world,state,index){
  if(isPreset(world)&&Number.isInteger(index)&&index>=0&&index<state.clues.length)
    return {story:'preset-clue',world:world.id,index,location:state.location};
}
export function presetClueTag(world,state,clue){
  if(state.clues.at(-1)===clue.text)return presetRecordTag(world,state,state.clues.length-1);
}
function recentRecord(world,state,turns){
  const gm=turns.at(-1);
  if(gm?.who!=='gm'||typeof gm.text!=='string')return;
  const tag=gm.dialogueContext;
  if(tag?.story==='preset-clue'&&tag.world===world.id&&tag.location===state.location&&
    Number.isInteger(tag.index)&&tag.index>=0&&tag.index<state.clues.length)return tag.index;
  if(/^\*\*(?:Evidence you have found|Updated scene|Story so far)/.test(gm.text))return;
  // Old explicit latest-clue readbacks used a single newline and no footer.
  // Only the exact saved latest record and its old readback title qualify.
  const latest=state.clues.at(-1);
  const definition=Object.values(world.clues).find(c=>c.text===latest);
  if(latest&&gm.text==='**'+(definition?.title??'Latest clue')+'**\n'+latest)return state.clues.length-1;
  // Recover after older builds without tags. Match an actual saved record
  // under an authored GM heading, not any phrase a player mentioned.
  const matches=[];
  for(let i=0;i<state.clues.length;i++){
    const body=state.clues[i];
    if(typeof body!=='string'||!body)continue;
    const marker='**\n\n'+body+'\n\n';
    const position=gm.text.indexOf(marker);
    if(position>=0&&/(?:^|\n\n)\*\*[^\n*]+$/.test(gm.text.slice(0,position)))matches.push(i);
  }
  if(matches.length===1)return matches[0];
}
export function resolvePresetClueContext(world,state,intent,turns=[]){
  if(!isPreset(world)||state.ending||intent.incompleteQuote||intent.plan)return;
  const text=intent.text;
  // Speaking to a named person or explicitly asking him/her should still use
  // that character's own dialogue, not an omniscient narrator.
  if(!shortFollowup(text)||/^ask (?:him|her|them)\b/.test(text))return;
  const index=recentRecord(world,state,turns);
  if(index===undefined)return;
  const body=state.clues[index],clue=Object.values(world.clues)[index];
  const actual=clue?.text===body;
  const explanation=actual?meaning[world.id]?.[index]:null;
  const title=actual?clue.title:'Original record';
  const witness=actual&&Object.values(world.npcs).flatMap(n=>n.topics??[]).find(t=>t.gives===clue.id);
  const witnessLine=witness&&shortFollowup(text)==='reason'&&witness.why?'\n\n'+witness.why:'';
  const reply=explanation?(witness?body+'\n\n'+explanation+witnessLine:explanation):'This is the original record from your saved story:\n\n'+body+'\n\nThe current wording may differ. Say “Review updated scene” to see the revised context without replacing your evidence.';
  const result='**Clue '+(index+1)+' — '+title+'**\n\n'+reply+'\n\nNo new evidence or time spent.';
  return {narration:result,resolved:false,dialogueContext:{story:'preset-clue',world:world.id,index,location:state.location}};
}

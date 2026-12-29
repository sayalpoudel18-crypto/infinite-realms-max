// An identity answer reports the player character, not the real-world user,
// an NPC's private memory, or hidden plot facts. It never changes the save.
const request=/^(?:(?:narrator|gm|game master)[,: ]+)?(?:who am i(?: playing(?: as)?)?|who(?: is|'s) my character|what(?: is| are|'s) my (?:role|character|character's role)|what (?:character|role) (?:am i playing|do i play)|what kind of character am i)[.!? ]*$/;
const mainRoles={
  h:'You began as an Outer Sect disciple of the Azure Sect, seven years into your own past. You remember a disaster that has not happened yet.',
  t:'You are a Tower recruit facing the ten-floor challenge. Your wristband shows Attempt 100/100; the reason is part of the mystery you are investigating.',
  n:'You are the detective investigating a locked-room death in Neon Ward. Your job is to establish what happened from evidence, not guess who is guilty.',
  v:'You are a young member of a noble house, returned a year before the trial that ruined your family. You remember the danger of the engagement contract and want to protect your house.',
  a:'You are a survivor trying to keep the people in the evacuation shelter alive. You can investigate the danger outside and decide how to keep everyone safe.',
  s:'You are aboard the survey ship Horizon, investigating a distress call that sounds like your own voice. You decide how to respond to its warning signs.',
};
const presetRoles={
  p1:'the newest student at Maple Academy, helping Mina understand the anonymous letters',
  p2:'a festival dancer rehearsing with Theo, trying to protect your friendship as well as win',
  p3:'the accused villain of Rosethorn, facing a decree at the summoning gate',
  p4:'a stranger summoned to Aldmere from home, carrying your own front-door key',
  p5:'a climber at the Spire Guild, trying to earn a place on the ascent alongside Rex',
  p6:'an awakened hunter at Iron Gate City, trying to prove your actual rank',
  p7:'the owner of a noodle shop on Lantern Lane, preparing forty bowls for the festival',
  p8:'the keeper of an orchard at Willow Creek Farm, trying to save the crop before the fair',
  p9:'a courtier accused of missing supplies at the Heian Court',
  p10:'a summoner called to Hollow Pine Village to investigate the river creature',
  p11:'an investigator in Emberfall, trying to understand why houses are losing their warmth',
  p12:'a crew member aboard Station Aurora, looking into the blackout with Kai',
  p13:'a person trying to find your missing brother Toma at Neon Harbor',
  p14:'a visitor trapped inside Blackwood Manor with Wynn',
};
const customRoles={
  Fantasy:'a traveler investigating a local mystery', 'Sci-Fi':'a crew member investigating unusual events',
  Mystery:'an investigator following a case',Horror:'a visitor trying to survive and understand the danger',
  Romance:'a newcomer caught in a mystery of anonymous letters',Isekai:'a summoned hero investigating your new world',
  Action:'an awakened hunter whose rank is in question','Slice of Life':'a small-shop owner',
  Historical:'a minor courtier accused of theft',Supernatural:'a wandering summoner',
};
export function resolvePlayerIdentity(world,state,intent){
  if(!request.test(intent.text))return;
  if(intent.deferred||intent.plan||intent.incompleteQuote)return {narration:'Ask about your character on its own. No action taken.',resolved:false};
  let line;
  if(world.custom){
    const role=presetRoles[world.id]??customRoles[world.genre]??'the main character';
    // The original selected character stays distinct from a nickname supplied in dialogue.
    line='You are '+world.playerName+', '+role+(world.id.startsWith('c-')?' in '+world.title:'')+'.';
    if(world.personalGoal)line+=' Your chosen personal aim: '+world.personalGoal+'. That aim is separate from the local chapter.';
  }else{
    line=mainRoles[world.id];
    if(!line)return;
    if(world.id==='h'&&state.progression?.realm)line+=' Your current cultivation realm is '+state.progression.realm+'.';
  }
  const name=state.characterMemory?.facts?.['actor:Narrator']?.name;
  if(name)line+=' You asked the narrator to call you '+name+'.';
  else if(!world.custom)line+=' You can choose what the narrator calls you: “Narrator, remember my name is Arin.”';
  if(state.ending)line+=' This playthrough has ended: '+state.ending.title+'.';
  return {narration:line+' No time spent.',resolved:false};
}

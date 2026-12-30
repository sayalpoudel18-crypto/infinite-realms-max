import {syncOrchardSeed} from '../lib/orchard-story.js';
import {storyMilestones,recapNarration} from '../lib/story-recap.js';
import {resolvePlayerIdentity} from '../lib/player-identity.js';
import {guardianCaseRecord} from '../lib/guardian-plan.js';
import {isekaiGateRecord} from '../lib/isekai-guild.js';
import {romanceCaseRecord} from '../lib/romance-relationship.js';
import {bargainJournalRecord,syncBargainJournal} from '../lib/bargain-journal.js';
import {courtCaseStatus} from '../lib/villainess-opening.js';
import {customTiming} from '../lib/custom-timing.js';
import {playerGuide,resolvePlayerGuide} from '../lib/player-guide.js';
import {resolveJaeBooks,jaeBooksPanel} from '../lib/jae-books.js';
import {hollowTiming} from '../lib/hollow-timing.js';
import {resolveSectSupplies,sectSuppliesPanel} from '../lib/sect-supplies.js';
import {resolvePeopleHere,peopleHere} from '../lib/people-here.js';
import {resolveRelationshipQuery,relationshipPanel} from '../lib/relationship-query.js';
import {resolveResourceQuery} from '../lib/stat-query.js';
import {resolveInventory} from '../lib/inventory-query.js';
import {generatedActionRank,actionCaseRecord} from '../lib/action-training.js';
import {ironGateRank} from '../lib/iron-gate-retest.js';
import {resolveLanternLesson,lanternLessonPanel} from '../lib/lantern-lesson.js';
import {createHash, randomInt} from 'node:crypto';
import {newCampaign, resolve, suggestions, coreMap} from '../lib/core.js';
import {interpret} from '../lib/intent.js';
import {vault, redisStore} from '../lib/store.js';
import {narrationMode} from '../lib/ai.js';
import {worlds,rootVariantById} from '../public/worlds.js';
import {byPreset, CUSTOM_GENRES, buildCustomWorld, publicAdventure, revisedPresetScene, customGoalProgress} from '../lib/custom.js';
import {startAdventure, adventureOptions, resolveAdventure, adventureMap, recordedClues} from '../lib/adventure.js';
import {authored} from '../lib/authored.js';
import {towerSearchPanel} from '../lib/tower-search.js';
import {towerCountdown} from '../lib/tower-opening.js';
import {rootProfile} from '../lib/spirit-roots.js';
import {rememberOrRecall} from '../lib/character-memory.js';
import {cultivationProfile,resolveCultivation,rootComparisonAdvice} from '../lib/cultivation.js';
import {resolveRootLead} from '../lib/chapter-two.js';
import {HTML} from '../lib/ui.js';
import {resolveSecondSignal,secondSignalPanel} from '../lib/second-signal.js';

const maxBody = 16_384;
const json = (res, status, payload) => res.status(status).json(payload);
const digest = text => createHash('sha256').update(text).digest('hex');
const validKey = key => typeof key === 'string' && /^[a-f0-9]{64}$/.test(key);
const validRequest = key => typeof key === 'string' && /^[a-f0-9]{32}$/.test(key);

async function readBody(req) {
  const fail = (status, message) => Object.assign(Error(message), {status});
  if (Number(req.headers?.['content-length']) > maxBody) throw fail(413, 'Request too large');
  let body;
  try { body = req.body; } catch (error) {
    if (error.statusCode === 413) throw fail(413, 'Request too large');
    if (error.statusCode === 400 || error instanceof SyntaxError) throw fail(400, 'Invalid JSON');
    throw error;
  }
  if (body === undefined) {
    let length = 0;
    const chunks = [];
    for await (const chunk of req) {
      length += chunk.length;
      if (length > maxBody) throw fail(413, 'Request too large');
      chunks.push(chunk);
    }
    body = Buffer.concat(chunks);
  }
  if (typeof body === 'string' || Buffer.isBuffer(body)) {
    if (Buffer.byteLength(body) > maxBody) throw fail(413, 'Request too large');
    try { body = JSON.parse(body); } catch { throw fail(400, 'Invalid JSON'); }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw fail(400, 'Expected a JSON object');
  if (Buffer.byteLength(JSON.stringify(body)) > maxBody) throw fail(413, 'Request too large');
  return body;
}

function view(world, session) {
  const {state, revision, turns} = session;
  const story = state.storyModel === 'authored-v1' ? authored[world.id] : world;
  syncBargainJournal(story,state);
  syncOrchardSeed(story,state,turns);
  const bargainRecord=bargainJournalRecord(story,state);
  const options = story.custom || story.authored ? adventureOptions(story, state) : suggestions(story, state);
  const label = story.locations?.[state.location]?.name ?? state.location;
  const navigation=story.custom || story.authored ? adventureMap(story,state) : coreMap(story,state);
  const root=rootProfile(story,state);
  const hunterRank=ironGateRank(story,state) || generatedActionRank(story,state);
  const countdown=towerCountdown(story,state);
  const courtStatus=courtCaseStatus(story,state);
  const romanceRecord=romanceCaseRecord(story,state);
  const gateRecord=isekaiGateRecord(story,state);
  const hunterCase=actionCaseRecord(story,state);
  const guardianCase=guardianCaseRecord(story,state);
  const towerSearch=towerSearchPanel(story,state);
  const storyTiming=hollowTiming(story,state)||customTiming(story,state);
  const sideQuest=secondSignalPanel(story,state);
  const lanternLesson=lanternLessonPanel(story,state);
  const jaeBooks=jaeBooksPanel(story,state);
  const supplies=sectSuppliesPanel(story,state);
  const revisedScene=revisedPresetScene(story,state);
  const goalProgress=customGoalProgress(story,state);
  const evidenceRecords=story.custom||story.authored ? recordedClues(story,state).map(({number,title})=>({number,title})) : null;
  return {state: {...state, location: label, ...(hunterRank ? {hunterRank} : {}), ...(root ? {spiritRoot:root,cultivation:cultivationProfile(story,state)} : {})}, revision, turns, director: {options, navigation, storyMilestones:storyMilestones(story,state), playerGuide:playerGuide(story,state,{options,navigation}), relationships:relationshipPanel(story,state), peopleHere:peopleHere(story,state), recommendedNext: options[0], ...(evidenceRecords ? {evidenceRecords} : {}), ...(revisedScene ? {storyUpdate:revisedScene.message} : {}), ...(goalProgress ? {goalProgress} : {}), ...(sideQuest ? {sideQuest} : {}), ...(lanternLesson ? {lanternLesson} : {}), ...(jaeBooks ? {jaeBooks} : {}), ...(supplies ? {supplies} : {}), ...(countdown ? {countdown} : {}), ...(courtStatus ? {courtStatus} : {}), ...(romanceRecord ? {romanceRecord} : {}), ...(gateRecord ? {gateRecord} : {}), ...(hunterCase ? {hunterCase} : {}), ...(guardianCase ? {guardianCase} : {}), ...(bargainRecord ? (story.id==='p14'?{blackwoodRecord:bargainRecord}:{horrorRecord:bargainRecord}) : {}), ...(towerSearch ? {towerSearch} : {}), ...(storyTiming ? {storyTiming} : {})}};

}

async function campaign(res, body, store, encryption) {
  if (typeof body.world !== 'string') return json(res,400,{error:'Invalid campaign request'});
  let world;
  if (typeof body.world === 'string' && /^c-[a-f0-9]{32}$/.test(body.world) && body.custom) {
    const generated = buildCustomWorld(body.custom);
    if (generated.id === body.world) world = generated;
  } else if (rootVariantById(body.world)) {
    const path=rootVariantById(body.world);
    world={...worlds.find(w=>w.id==='h'),variant:path.variant,title:path.title,premise:path.storyPremise};
  } else {
    const publicId = typeof body.world === 'string' && /^[tnvas]-full$/.test(body.world) ? body.world[0] : body.world;
    world = worlds.find(w => w.id === publicId) ?? (Object.hasOwn(byPreset, body.world) ? byPreset[body.world] : undefined);
  }
  const {key} = body;
  if (!world || !validKey(key) || !['open', 'story','delete'].includes(body.operation)) {
    return json(res, 400, {error: 'Invalid campaign request'});
  }
  const fullCopy = body.world === world.id + '-full' || Boolean(rootVariantById(body.world));
  const id = digest((fullCopy ? body.world : world.id) + ':' + key);
  const opening = body.operation === 'open';
  const {message, revision, requestId} = body;
  if (body.operation === 'delete') {
    if (body.confirmation !== 'DELETE' || !Number.isSafeInteger(revision) || revision < 0) {
      return json(res,400,{error:'Type DELETE and confirm this playthrough first.'});
    }
    const erased = await store.erase(id,revision);
    if (erased === 1) return json(res,200,{deleted:true});
    if (erased === -1) return json(res,404,{error:'This campaign was not found.'});
    return json(res,409,{error:'This campaign changed in another tab. Reload it before deciding to delete.'});
  }
  const deletedCampaign = () => json(res,410,{error:'This playthrough was deleted. Start a fresh playthrough to continue.',deleted:true});
  if (!opening && typeof message === 'string' && message.length > 2500) {
    return json(res, 400, {error: 'Message exceeds 2,500 characters. Shorten it and send again.'});
  }
  if (!opening && (!validRequest(requestId) || !Number.isSafeInteger(revision) || revision < 0 ||
      typeof message !== 'string' || !message.trim())) {
    return json(res, 400, {error: 'Invalid story request'});
  }
  const loaded = await store.read(id, opening ? 'create' : requestId);
  if (loaded.deleted) return deletedCampaign();
  let session;
  if (loaded.record) {
    session = encryption.open(id, loaded.record);
  } else if (opening && body.resumeOnly !== true) {
    const authoredWorld = authored[world.id];
    session = {...(authoredWorld ? startAdventure(authoredWorld) : world.custom ? startAdventure(world) : newCampaign(world)), revision: 0};
    if (!await store.commit(id, -1, 'create', encryption.seal(id, session), '{}')) {
      const winner = await store.read(id);
      if (winner.deleted) return deletedCampaign();
      if (!winner.record) throw Error('Campaign creation failed');
      session = encryption.open(id, winner.record);
    }
  } else {
    return json(res, 404, {error: body.resumeOnly === true ? 'The saved campaign was not found in this preview’s storage. Keep your backup and try the original project link.' : 'Campaign missing. Return to Worlds and reopen it.', missingCampaign:true});
  }
  if (opening) return json(res, 200, view(world, session));

  const fingerprint = digest(message);
  const duplicate = (current, serialized) => {
    const receipt = JSON.parse(serialized);
    if (receipt.fingerprint !== fingerprint) return json(res, 409, {error: 'Request ID already used for a different message'});
    const {fingerprint: omitted, ...result} = receipt;
    return json(res, 200, {...view(world, current), ...result, duplicate: true});
  };
  if (loaded.receipt) return duplicate(session, loaded.receipt);
  const conflict = current => json(res, 409, {
    error: 'Campaign changed in another tab. Review the latest scene before sending again.',
    ...view(world, current),
  });
  if (revision !== session.revision) return conflict(session);

  const intent = interpret(message);
  const story = session.state.storyModel === 'authored-v1' ? authored[world.id] : world;
  syncBargainJournal(story,session.state);
  syncOrchardSeed(story,session.state,session.turns);
  const recap = /^(?:recap(?: (?:(?:the|my|our) )?(?:story|adventure))?|summari[sz]e (?:(?:my|the|our) )?(?:story|adventure)|what (?:has happened|happened) so far)[.!? ]*$/.test(intent.text);
  const memoryReply = intent.incompleteQuote
    ? {narration: 'That quote looks unfinished. Close it or remove the quote mark, then send it again. No action taken.', resolved: false}
    : intent.plan
      ? {narration: intent.plan === 'rest-first'
        ? 'No action taken. Send “Rest” to rest first, then send your next action separately.'
        : 'No action taken. Nothing is queued. Send the action on its own when you’re ready.', resolved: false}
      : recap ? null : resolvePlayerIdentity(story,session.state,intent) || resolvePlayerGuide(story,session.state,intent) || rememberOrRecall(story, session.state, intent,session.turns);
  const result = memoryReply || (recap ? null : (resolvePeopleHere(story,session.state,intent) || resolveRelationshipQuery(story,session.state,intent) || resolveResourceQuery(story,session.state,intent) || resolveSectSupplies(story,session.state,intent) || resolveSecondSignal(story,session.state,intent) || resolveJaeBooks(story,session.state,intent,session.turns) || resolveLanternLesson(story,session.state,intent,session.turns) || rootComparisonAdvice(story,session.state,intent) || resolveRootLead(story,session.state,intent) || resolveCultivation(story,session.state,intent,session.turns) || (!story.custom&&!story.authored?resolveInventory(session.state,intent):null))) || (recap ? {narration: recapNarration(story,session.state,(story.custom||story.authored?adventureOptions(story,session.state):suggestions(story,session.state))[0]),
    resolved: false} : story.custom || story.authored
    ? intent.type === 'restart'
      ? {narration: 'You can start separately without erasing this story. Use **Start a separate run** below.', resolved: false, launch: 'restart'}
      : resolveAdventure(story, session, intent)
    : resolve(story, session, intent));
  if (intent.deferred && !intent.plan && !intent.incompleteQuote) result.narration += '\n\nI handled the first part. Send the next action separately.';
  const {state} = session;
  if (result.resolved) {
    for (const narration of result.trainingTurns ?? [result.narration]) {
      state.turn++;
      state.timeline = [...state.timeline, {turn: state.turn, action: result.trainingTurns ? 'train' : intent.action || intent.type, location: state.location}].slice(-40);
      state.memory = [...state.memory, {turn: state.turn, text: narration.slice(0, 400)}].slice(-32);
    }
  }
  syncBargainJournal(story,state);
  syncOrchardSeed(story,state,session.turns);
  session.revision++;
  session.turns = [...session.turns, {who: 'player', text: message}, {who: 'gm', text: result.narration, ...(result.dialogueContext ? {dialogueContext: result.dialogueContext} : {})}].slice(-40);
  const response = {narration: result.narration, check: result.check, launch: result.launch, meta: {intent: {type: intent.type}, ai: narrationMode}, resolved: result.resolved};
  if (await store.commit(id, revision, requestId, encryption.seal(id, session), JSON.stringify({fingerprint, ...response}))) {
    return json(res, 200, {...view(world, session), ...response});
  }
  const winner = await store.read(id, requestId);
  if (winner.deleted) return deletedCampaign();
  const current = encryption.open(id, winner.record);
  return winner.receipt ? duplicate(current, winner.receipt) : conflict(current);
}

function roll(res, body) {
  const expression = typeof body.expression === 'string' && body.expression.length <= 60 ? body.expression : '';
  const match = expression.toLowerCase().replace(/\s+/g, '').match(/^(\d{1,2})d(\d{1,4})([+-]\d{1,5})?$/);
  if (!match) return json(res, 400, {error: 'Use dice like 1d20 or 2d6+3.'});
  const count = Number(match[1]), sides = Number(match[2]), modifier = Number(match[3] || 0);
  if (count < 1 || count > 20 || sides < 2 || sides > 1000) return json(res, 400, {error: 'Dice out of range.'});
  const rolls = Array.from({length: count}, () => randomInt(1, sides + 1));
  return json(res, 200, {expression: `${count}d${sides}${modifier ? (modifier > 0 ? '+' : '') + modifier : ''}`,
    rolls, modifier, total: rolls.reduce((a, b) => a + b, modifier)});
}

export function createHandler({store, key} = {}) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const route = req.query?.route || 'home';
    const redisUrl = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
    const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
    const vaultKey = key ?? process.env.IR_VAULT_KEY ?? process.env.IR_GM_KEY;
    if (route === 'home' || route === 'health') {
      if (req.method !== 'GET') return json(res, 405, {error: 'Method not allowed'});
      if (route === 'health') return json(res, 200, {ok: true, version: '0.9.161', ai: narrationMode,
        storageConfigured: Boolean(store || (redisUrl?.startsWith('https://') && redisToken && validKey(vaultKey?.toLowerCase())))});
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'");
      return res.status(200).send(HTML);
    }
    if (route === 'adventures' && req.method === 'GET') {
      return json(res, 200, {genres: CUSTOM_GENRES, worlds: Object.values(byPreset).map(publicAdventure)});
    }
    if (!['story', 'campaign', 'roll', 'adventures'].includes(route)) return json(res, 404, {error: 'Unknown route'});
    if (req.method !== 'POST' && !(route === 'campaign' && req.method === 'DELETE')) return json(res, 405, {error: 'Method not allowed'});
    try {
      const body = await readBody(req);
      if (route === 'roll') return roll(res, body);
      if (route === 'adventures') return json(res, 200, publicAdventure(buildCustomWorld(body)));
      if ('state' in body || 'campaign' in body || 'recentTurns' in body) return json(res, 400, {error: 'Campaign state is managed by the server'});
      return await campaign(res, {...body, operation: req.method === 'DELETE' ? 'delete' : route === 'story' ? 'story' : 'open'},
        store ?? redisStore(redisUrl, redisToken),
        vault(vaultKey));
    } catch (error) {
      if (error.status) return json(res, error.status, {error: error.message});
      return json(res, 503, {error: 'Campaign storage is unavailable or the save could not be read. Your request can be retried.'});
    }
  };
}

export default createHandler();

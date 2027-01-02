import {cp, mkdir, readFile, writeFile, readdir, rm} from 'node:fs/promises';
import {resolve,basename} from 'node:path';
import {HTML} from '../lib/ui.js';
const sourceVersion=JSON.parse(await readFile('package.json','utf8')).version;
const releaseVersion=sourceVersion+'-local.1';
const out=resolve(process.argv[2]||'/tmp/irm-browser-preview');
if(!out.startsWith('/tmp/irm-'))throw Error('Use a dedicated /tmp/irm- output directory');
await mkdir(out,{recursive:true});
const root=resolve(out,'public');
await mkdir(root,{recursive:true});
await cp('public',root,{recursive:true});
const engine=resolve(root,'engine');
await mkdir(resolve(engine,'api'),{recursive:true});
await mkdir(resolve(engine,'lib'),{recursive:true});
await mkdir(resolve(engine,'public'),{recursive:true});
await cp('public/worlds.js',resolve(engine,'public/worlds.js'));
await cp('public/inventory.js',resolve(engine,'public/inventory.js'));
await cp('public/custom-setup.js',resolve(engine,'public/custom-setup.js'));
for(const n of await readdir('lib')){
  if(!n.endsWith('.js')||n==='store.js')continue;
  let text=await readFile('lib/'+n,'utf8');
  text=text.replaceAll("'node:crypto'","'./browser-crypto.js'");
  await writeFile(resolve(engine,'lib',n),text);
}
await cp('preview/browser-crypto.js',resolve(engine,'lib/browser-crypto.js'));
await cp('preview/browser-store.js',resolve(engine,'lib/store.js'));
await writeFile(resolve(engine,'lib/build-info.js'),'export const releaseVersion='+JSON.stringify(releaseVersion)+';');
let api=await readFile('api/index.js','utf8');
api=api.replaceAll("'node:crypto'","'../lib/browser-crypto.js'");
api="const process={env:{}}; const Buffer={isBuffer:()=>false,byteLength:value=>new TextEncoder().encode(value).length};\n"+api;
await writeFile(resolve(engine,'api/index.js'),api);
await cp('preview/local-api.js',resolve(root,'local-api.js'));
await cp('preview/local-backup.js',resolve(root,'save-transfer.js'));
let game=await readFile('public/game.js','utf8');
const a=game.indexOf('async function api(path, body, method = body ? \'POST\' : \'GET\')'),b=game.indexOf('\nconst newFilters',a);
if(a<0||b<0)throw Error('API transport changed');
game="import {localApi as api} from './local-api.js';\nimport {installLocalSnapshot,discardLocalImport} from './engine/lib/store.js';\n"+game.slice(0,a)+game.slice(b);
game=game.replace('Permanently delete this playthrough and its in-game memories on every device. Any transfer files and linked cards for it will stop working. Separate playthroughs stay.', 'Permanently delete this local playthrough and its in-game memories from this browser only. Other games stay.');
game=game.replace('● Ready','● Local play ready');
// Only the preview's restore flow changes: a full save is opened as a fresh copy.
const start=game.indexOf('async function restoreCampaign(payload, stillOpening)'),end=game.indexOf('async function launchSeparately',start);
if(start<0||end<0)throw Error('Restore handler changed');
game=game.slice(0,start)+`async function restoreCampaign(payload, stillOpening) {
  if (payload.world.startsWith('p')) await loadCatalog();
  if (!stillOpening()) return;
  let w=allWorlds().find(x=>x.id===payload.world);
  if(payload.world.startsWith('c-')){
    const {status,result}=await api('/api/adventures',payload.custom);
    if(!stillOpening())return;
    if(status!==200||result.id!==payload.world)throw Error('Custom adventure details do not match this backup.');
    w={...result,custom:payload.custom};
  }
  if(!w)throw Error('That world is unavailable in this preview.');
  const restoredId=await withRunCards(async latest=>{
    if(!stillOpening())return;
    if(latest.length>=32)throw Error('This browser already has 32 separate runs. Nothing was overwritten.');
    const id='run-'+hex(16);
    const copy={...w,id,serverId:payload.world,linkedSave:false,title:w.title+' (restored copy)'};
    const installed=await installLocalSnapshot(payload.world,payload.key,payload.snapshot,stillOpening);
    if(!installed)return;
    if(!stillOpening()){await discardLocalImport(payload.world,payload.key);return;}
    try{localStorage.setItem(keyName(id),payload.key);writeRunCards([copy,...latest]);return id;}
    catch{try{localStorage.removeItem(keyName(id));}catch{};await discardLocalImport(payload.world,payload.key);throw Error('Could not store this restored copy. Existing saves were not changed.');}
  });
  if(!restoredId||!stillOpening())return;
  restoreOpen=false;
  await play(restoredId,true,false,payload.key);
}
`+game.slice(end);
game=game.replace('Open transferred save','Restore local backup').replace('Open an existing playthrough','Restore a separate copy')
.replace('Use your encrypted file and passphrase to reopen the same online playthrough, even if this browser lost its save link. This does not make a separate copy. Private notes are not in the transfer file.','Use a browser-only encrypted full-save file. It restores a new independent playthrough; your other saves will not be overwritten. Private notes are not included. Cloud transfer files cannot be restored here.')
.replace('Transfer this save','Back up this local save')
.replace('Use this file to reopen the same online playthrough on another device or after losing this browser’s save link. It is not a separate copy. Clearing browser data or leaving private browsing can remove your local links and notes. Save the file and passphrase somewhere safe; private notes are not included.','Keep an encrypted full snapshot of your current story, stats, inventory and memories. Restore it as a separate copy on this or another browser-preview device. A previous-release checkpoint is retained after the first change made by an upgraded preview, when available. Private notes are not included.')
.replace('Download encrypted transfer file</button>','Download encrypted backup</button><button type="submit" class="btn" name="backupKind" value="previous">Download previous-version checkpoint</button>')
.replace('const check=backupAttempt={key:game.key,passphrase:backupForm.elements.passphrase.value};','const check=backupAttempt={key:game.key,passphrase:backupForm.elements.passphrase.value,previous:event.submitter?.value==="previous"};')
.replace('key:check.key,custom:w.custom},check.passphrase','key:check.key,custom:w.custom,previous:check.previous},check.passphrase')
.replace('Other games stay.','Other games stay. Downloaded backup copies remain usable.');

await writeFile(resolve(root,'game.js'),game);
const css=await readFile(resolve(root,'realm.css'),'utf8');
await writeFile(resolve(root,'realm.css'),css+'\n.preview-banner{font:14px/1.45 system-ui,sans-serif;max-width:100%;padding:10px 16px;background:#302c1e;color:#f7e8ba;text-align:center;border-bottom:1px solid #69562f}.preview-short,.preview-mobile{display:none}body:has(.game) .preview-banner{font-size:12px;padding:5px 8px}body:has(.game) .preview-long{display:none}body:has(.game) .preview-short{display:inline}@media(max-width:620px){body:not(:has(.game)) .preview-banner{font-size:12px;padding:6px 8px}body:not(:has(.game)) .preview-long{display:none}body:not(:has(.game)) .preview-mobile{display:block}}@media(max-width:850px){body:has(.game) .story{height:calc(100dvh - 126px - env(safe-area-inset-bottom));}}');
const banner='<aside class="preview-banner" role="note"><strong>Browser-only playtest · v'+releaseVersion+'</strong> <span class="preview-long">· Progress stays on this browser. Keep encrypted backup files to recover a separate copy. Online saves remain separate.</span><span class="preview-mobile">Saves stay here · Export backups · Cloud saves separate</span><span class="preview-short">· Local saves · Backups in game menu</span></aside>';
// Keep each release's entire module graph under an immutable path. A browser
// switching aliases may retain an older startup.js or one of its imports.
// Keep the legacy root modules for already-open older documents.
const modulePath='/releases/'+releaseVersion;
const moduleRoot=resolve(root,'.'+modulePath);
await mkdir(moduleRoot,{recursive:true});
for(const name of await readdir(root)) {
  if(name.endsWith('.js') || name==='engine')
    await cp(resolve(root,name),resolve(moduleRoot,name),{recursive:true});
}
// A single release-scoped game module avoids a long chain of Safari module
// requests on slow connections. Keep the original graph for older open tabs.
const {build}=await import('esbuild');
const bundled=await build({
  entryPoints:[resolve(moduleRoot,'game.js')],
  bundle:true,format:'esm',platform:'browser',target:['safari16.4'],
  write:false,metafile:true,legalComments:'inline',
});
if(bundled.outputFiles.length!==1 || Object.values(bundled.metafile.outputs).some(o=>o.imports.length))
  throw Error('Preview game bundle must be self-contained');
await writeFile(resolve(moduleRoot,'game.js'),bundled.outputFiles[0].contents);
// Optionally retain the preceding release's immutable modules for tabs
// that were opened while the alias was switching. Never overwrite this release.
if(process.env.IR_PREVIOUS_PREVIEW) {
  const previous=resolve(process.env.IR_PREVIOUS_PREVIEW,'public/releases');
  for(const name of await readdir(previous)) {
    if(name===releaseVersion)continue;
    await cp(resolve(previous,name),resolve(root,'releases',name),{recursive:true});
  }
}
const page=HTML.replace('</header>','</header>'+banner)
  .replace('src="/startup.js"','src="'+modulePath+'/startup.js"');
await writeFile(resolve(root,'index.html'),page);
await writeFile(resolve(out,'package.json'),JSON.stringify({name:'infinite-realms-browser-preview',version:sourceVersion,private:true,type:'module'}));
await writeFile(resolve(out,'vercel.json'),JSON.stringify({outputDirectory:'public',framework:null,headers:[{source:'/(.*)',headers:[{key:'Content-Security-Policy',value:"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; frame-ancestors 'none'; base-uri 'none'"},{key:'X-Content-Type-Options',value:'nosniff'},{key:'X-Robots-Tag',value:'noindex, nofollow'}]}]}));
console.log(out);

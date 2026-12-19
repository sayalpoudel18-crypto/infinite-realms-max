import {createHandler} from '../../api/index.js';
import {d1Store} from './store.mjs';

const routes=new Map([['/','home'],['/api/health','health'],['/api/adventures','adventures'],
  ['/api/campaign','campaign'],['/api/story','story'],['/api/roll','roll']]);
const staticFiles=new Set(['/game.js','/worlds.js','/realm.css','/save-transfer.js']);

export default {
  async fetch(request,env) {
    const path=new URL(request.url).pathname;
    if (staticFiles.has(path) && env.ASSETS && ['GET','HEAD'].includes(request.method))
      return env.ASSETS.fetch(request);
    const route=routes.get(path) ?? 'missing';
    if (!env.CAMPAIGNS || !/^[a-f0-9]{64}$/i.test(env.IR_VAULT_KEY ?? '')) {
      return Response.json({error:'Playtest storage is not configured.'},{status:503,
        headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
    }
    const req={
      method:request.method,headers:Object.fromEntries(request.headers),query:{route},
      async *[Symbol.asyncIterator]() { if (request.body) yield* request.body; },
    };
    const headers=new Headers();
    let status=200, payload;
    const res={
      setHeader(name,value) { headers.set(name,value); },
      status(code) { status=code; return this; },
      json(data) { headers.set('content-type','application/json; charset=utf-8'); payload=JSON.stringify(data); },
      send(text) { payload=text; },
    };
    await createHandler({store:d1Store(env.CAMPAIGNS),key:env.IR_VAULT_KEY})(req,res);
    return new Response(payload,{status,headers});
  },
};

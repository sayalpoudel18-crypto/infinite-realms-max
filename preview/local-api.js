import {createHandler} from './engine/api/index.js';
import {browserStore} from './engine/lib/store.js';
const handler=createHandler({store:browserStore,key:'0'.repeat(64)});
const routes={'/api/health':'health','/api/adventures':'adventures','/api/campaign':'campaign','/api/story':'story','/api/roll':'roll'};
export async function localApi(path,body,method=body?'POST':'GET'){
  if(!Object.hasOwn(routes,path))return {status:404,result:{error:'Unknown route'}};
  const run=async()=>{
    let status=500,result={error:'No game response'};
    const res={setHeader(){},status(code){status=code;return this;},json(data){result=data;}};
    await handler({query:{route:routes[path]},method,body,headers:{}},res);
    return {status,result};
  };
  // All transactions are serialized per origin, preventing two tabs from
  // committing the same old revision. Fail closed if browser locks unavailable.
  if(path==='/api/health'||path==='/api/adventures'||path==='/api/roll')return run();
  if(!navigator.locks)return {status:503,result:{error:'This browser lacks safe multi-tab save support. Use a current Safari or Chrome.'}};
  return navigator.locks.request('irm-browser-engine-v1',run);
}

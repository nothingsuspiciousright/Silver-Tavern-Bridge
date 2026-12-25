import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {inspectProfile,selectedCategories,categories} from './profile.js';
import {parseInvitation,uploadProfile} from './transport.js';
export const info={id:'silver-tavern-bridge',name:'Silver Tavern Bridge',description:'Authenticated local QR migration of selected SillyTavern profile data'};
const jobs=new Map(),TTL=30*60*1000;let cleanupTimer;
function current(req){const root=req.user?.directories?.root,handle=req.user?.profile?.handle;if(typeof root!=='string'||!root||typeof handle!=='string'||!handle)throw Error('Authenticated SillyTavern profile required');return {root,id:handle+'\0'+root}}
const publicJob=j=>j?{state:j.state,progress:j.progress,error:j.error,result:j.result}:{state:'idle'};
const active=j=>j&&['preparing','sending','validating','cancelling'].includes(j.state);
const safeMessage=e=>/^(?:Choose|Duplicate name|File exceeds|Source|Selected|Invalid TV1|Invitation|No selected|JSON settings|Preset nesting|Transfer failed|Transfer cancelled|Authenticated)/.test(e?.message??'')?e.message:'Operation failed; original data is unchanged';
function sameOrigin(req){if(req.get('x-silver-tavern-bridge')!=='1'||!req.is('application/json'))return false;try{const u=new URL(req.get('origin')??'');return ['http:','https:'].includes(u.protocol)&&u.host===req.get('host')}catch{return false}}
function json(res,value,status=200){res.set('Cache-Control','no-store');return res.status(status).json(value)}
function guard(req,res){if(!sameOrigin(req)||req.body?.consent!==true){json(res,{error:'Same-origin request and explicit consent required'},403);return false}return true}
const files={'/':'ui.html','/ui.js':'ui.js','/ui.css':'ui.css'};
const qrDecoder=createRequire(import.meta.url).resolve('jsqr');
export async function init(router){
 // The native SillyTavern plugin loader mounts this router after authentication,
 // and its own CSRF middleware runs before these endpoints.
 for(const [route,file] of Object.entries(files))router.get(route,(req,res)=>{try{current(req);res.set({'Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; base-uri 'none'; frame-ancestors 'self'; form-action 'none'"});res.sendFile(fileURLToPath(new URL('../client/'+file,import.meta.url)))}catch{json(res,{error:'Authenticated profile required'},403)}});
 router.get('/qr-decoder.js',(req,res)=>{try{current(req);res.set('Cache-Control','no-store');res.sendFile(qrDecoder)}catch{json(res,{error:'Authenticated profile required'},403)}});
 router.get('/categories',(req,res)=>{try{current(req);json(res,{categories})}catch{json(res,{error:'Authenticated profile required'},403)}});
 router.get('/status',(req,res)=>{try{json(res,publicJob(jobs.get(current(req).id)))}catch{json(res,{error:'Authenticated profile required'},403)}});
 router.post('/preview',async(req,res)=>{if(!guard(req,res))return;try{const {root}=current(req),plan=await inspectProfile(root,req.body.categories);json(res,plan.preview)}catch(e){json(res,{error:safeMessage(e)},400)}});
 router.post('/start',async(req,res)=>{if(!guard(req,res))return;let j,id;
  try{const user=current(req);id=user.id;if(active(jobs.get(id)))return json(res,{error:'Transfer already running'},409);if([...jobs.values()].filter(active).length>=4)return json(res,{error:'Transfer capacity is full'},409);
   const selected=selectedCategories(req.body.categories),code=req.body.code,p=parseInvitation(code);if(req.body.destination!==p.ip+':'+p.port||typeof req.body.fingerprint!=='string'||!/^[a-f0-9]{64}$/.test(req.body.fingerprint))return json(res,{error:'Confirm destination and preview first'},400);
   j={state:'preparing',controller:new AbortController(),updated:Date.now()};jobs.set(id,j);const plan=await inspectProfile(user.root,selected,{signal:j.controller.signal});if(plan.preview.fingerprint!==req.body.fingerprint||!plan.entries.length)throw Error('Selected source files changed or no selected files; preview again');
   j.controller.signal.throwIfAborted();j.state='sending';j.task=uploadProfile(plan,code,{signal:j.controller.signal,progress:v=>{if(j.state!=='cancelling')j.state=v.phase;j.progress=v;j.updated=Date.now()}}).then(result=>{j.result=result;j.state='complete'},e=>{j.error=safeMessage(e);j.state=j.controller.signal.aborted?'cancelled':'failed'}).finally(()=>{j.updated=Date.now()});json(res,publicJob(j));
  }catch(e){if(j){j.state=j.controller.signal.aborted?'cancelled':'failed';j.error=safeMessage(e);j.updated=Date.now()}json(res,{error:safeMessage(e)},400)}});
 router.post('/cancel',(req,res)=>{if(!guard(req,res))return;try{const j=jobs.get(current(req).id);if(active(j)){j.state='cancelling';j.controller.abort()}json(res,publicJob(j))}catch{json(res,{error:'Authenticated profile required'},403)}});
 cleanupTimer=setInterval(()=>{const now=Date.now();for(const [id,j] of jobs)if(!active(j)&&now-j.updated>TTL)jobs.delete(id)},60000);cleanupTimer.unref();
}
export async function exit(){clearInterval(cleanupTimer);for(const j of jobs.values())if(active(j))j.controller.abort();await Promise.allSettled([...jobs.values()].map(j=>j.task));jobs.clear()}

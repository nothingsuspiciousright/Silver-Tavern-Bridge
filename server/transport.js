import {createCipheriv,createHmac,hkdfSync,randomBytes} from 'node:crypto';
import {request} from 'node:http';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import archiver from 'archiver';
import {inspectProfile,readEntry,LIMIT} from './profile.js';
const MAGIC=Buffer.from('TAVERN01'),MAX_WIRE=LIMIT+64*1024**2;
function privateIP(ip){if(typeof ip!=='string'||ip==='169.254.169.254'||ip==='100.100.100.200'||! /^(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){3}$/.test(ip))return false;const n=ip.split('.').map(Number);return n.every(v=>v<=255)&&(n[0]===10||n[0]===192&&n[1]===168||n[0]===172&&n[1]>=16&&n[1]<=31||n[0]===169&&n[1]===254||n[0]===100&&n[1]>=64&&n[1]<=127)}
const validToken=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{43}$/.test(s)&&Buffer.from(s,'base64url').length===32&&Buffer.from(s,'base64url').toString('base64url')===s;
export function parseInvitation(code,{allowLoopback=false}={}){if(typeof code!=='string'||code.length>2048||!/^TV1\.[A-Za-z0-9_-]+$/.test(code.trim()))throw Error('Invalid TV1 invitation');let p;try{p=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.from(code.trim().slice(4),'base64url')))}catch{throw Error('Invalid TV1 invitation')}if(!p||Object.keys(p).sort().join(',')!=='ip,key,port,ticket'||!privateIP(p.ip)&&!(allowLoopback&&p.ip==='127.0.0.1')||!Number.isInteger(p.port)||p.port<1024||p.port>65535||!validToken(p.key)||!validToken(p.ticket))throw Error('Invitation must target a private IPv4 address and valid port');return p}
const derive=(p,scope)=>Buffer.from(hkdfSync('sha256',Buffer.from(p.key,'base64url'),Buffer.from(p.ticket,'base64url'),Buffer.from('TAVERN01 '+scope),32));
function proof(p){return createHmac('sha256',derive(p,'authentication')).update('TAVERN01:'+p.ticket).digest('base64url')}
export async function uploadProfile(plan,invitation,{signal,progress=()=>{},allowLoopback=false}={}){
 const p=parseInvitation(invitation,{allowLoopback});if(!plan.entries.length)throw Error('No selected files');signal?.throwIfAborted();const controller=new AbortController(),abort=()=>controller.abort();signal?.addEventListener('abort',abort,{once:true});const timer=setTimeout(abort,60*60*1000);timer.unref();const s=controller.signal;
 const archive=archiver('zip',{zlib:{level:3},forceZip64:true});let wireBytes=0,files=0,sourceBytes=0,finalized;
 archive.on('warning',e=>archive.destroy(e));archive.on('error',()=>{});archive.on('entry',()=>{files++;progress({phase:'sending',files,total:plan.entries.length,sourceBytes,wireBytes})});
 const streams=[];const stop=()=>archive.destroy(new Error('Transfer cancelled'));s.addEventListener('abort',stop,{once:true});
 for(const e of plan.entries){const src=Readable.from((async function*(){for await(const chunk of readEntry(plan,e,s)){sourceBytes+=chunk.length;yield chunk}})(),{objectMode:false});src.on('error',err=>archive.destroy(err));streams.push(src);archive.append(src,{name:e.name,date:new Date(0),mode:0o600})}
 finalized=archive.finalize();finalized.catch(()=>{});
 const prefix=Buffer.concat([MAGIC,randomBytes(12)]),cipher=createCipheriv('aes-256-gcm',derive(p,'encryption'),prefix.subarray(8));cipher.setAAD(prefix);
 async function* wire(){yield prefix;for await(const chunk of archive){s.throwIfAborted();const out=cipher.update(chunk);wireBytes+=out.length;if(wireBytes>MAX_WIRE-prefix.length-16)throw Error('Encrypted archive exceeds transfer limit');yield out}await finalized;s.throwIfAborted();const fresh=await inspectProfile(plan.root,plan.selected,{signal:s});if(fresh.preview.fingerprint!==plan.preview.fingerprint)throw Error('Selected source files changed during transfer; create a new invitation');yield cipher.final();yield cipher.getAuthTag();progress({phase:'validating',files,total:plan.entries.length,sourceBytes,wireBytes})}
 const req=request({host:p.ip,port:p.port,path:'/tavern-transfer',method:'POST',agent:false,signal:s,headers:{'Content-Type':'application/octet-stream','X-Tavern-Ticket':p.ticket,'X-Tavern-Proof':proof(p)}});
 const reply=new Promise((resolve,reject)=>{req.once('error',reject);req.once('response',async res=>{try{let n=0,parts=[];for await(const b of res){n+=b.length;if(n>8192)throw Error('Invalid receiver response');parts.push(b)}let result;try{result=JSON.parse(Buffer.concat(parts).toString('utf8'))}catch{throw Error('Invalid receiver response')}if(res.statusCode!==200||result.ok!==true)throw Error('Receiver refused or could not verify the archive');resolve({ok:true,files,total:plan.entries.length,sourceBytes,wireBytes})}catch(e){reject(e)}})});reply.catch(()=>{});
 try{await Promise.all([pipeline(Readable.from(wire(),{objectMode:false}),req,{signal:s}),reply]);return await reply}
 catch(e){if(s.aborted)throw Error('Transfer cancelled or timed out');if(/Source|source|limit/.test(e.message))throw e;throw Error('Transfer failed: verify the invitation, receiver, local network and available space')}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);s.removeEventListener('abort',stop);req.destroy();archive.destroy();for(const src of streams)src.destroy();p.key='';p.ticket=''}
}

import mermaidSource from '../../vendor/runtime/mermaid-12.2.0.iife.txt';
import { createIn } from '../domFactory';
export const MERMAID_INPUT_LIMIT=20000;
declare const EmmMermaid:{default:{initialize(options:unknown):void;render(id:string,code:string):Promise<{svg:string}>}};
interface Result {svg:string;nw:number;nh:number}
interface Job {id:number;code:string;resolve(value:Result):void;reject(error:Error):void;timer?:number}
let frame:HTMLIFrameElement|null=null,port:MessagePort|null=null,ready:Promise<void>|null=null,rejectReady:((e:Error)=>void)|null=null,off:(()=>void)|null=null,active:Job|null=null,serial=0;const queue:Job[]=[];
export function mermaidSandboxStatus():{active:boolean;queued:number;connected:boolean}{return{active:!!active,queued:queue.length,connected:!!frame?.isConnected};}
export function disposeMermaidSandbox():void {
 const error=new Error('Diagram renderer was closed');rejectReady?.(error);rejectReady=null;off?.();off=null;port?.close();port=null;frame?.remove();frame=null;ready=null;
 if(active){window.clearTimeout(active.timer);active.reject(error);active=null;}for(const job of queue.splice(0))job.reject(error);
}
function pump():void {if(active||!port||!queue.length)return;const job=active=queue.shift()!;job.timer=window.setTimeout(()=>disposeMermaidSandbox(),10000);try{port.postMessage({id:job.id,code:job.code});}catch{disposeMermaidSandbox();}}
// No closure dependencies. The child creates the channel: the parent never
// sends document code to a WindowProxy that can be rebound by navigation.
function isolatedGuard(token:string):void {const scope=window as unknown as {require?:unknown;process?:{versions?:{node?:unknown}}};let parentReadable=false;try{void parent.document;parentReadable=true;}catch{ /* cross-origin parent means isolation is working */ }if(parentReadable||typeof scope.require==='function'||scope.process?.versions?.node){parent.postMessage({token,type:'isolation-error'},'*');throw Error('Preview isolation unavailable');}}
function isolatedBootstrap(token:string):void {
 const mm=EmmMermaid.default;mm.initialize({startOnLoad:false,securityLevel:'strict',theme:'default',htmlLabels:false,flowchart:{htmlLabels:false},maxTextSize:20000,maxEdges:500,suppressErrorRendering:true,secure:['securityLevel','startOnLoad','maxTextSize','maxEdges','htmlLabels','flowchart','secure'],fontFamily:'system-ui, sans-serif'});
 const channel=new MessageChannel();channel.port1.onmessage=async event=>{const p=event.data as {id?:unknown;code?:unknown}|null|undefined;const jobId=p?.id;if(typeof jobId!=='number'||!Number.isInteger(jobId)||typeof p?.code!=='string'||p.code.length>20000)return;const id='emm-sandbox-'+jobId;try{const result=await mm.render(id,p.code);if(typeof result.svg!=='string'||result.svg.length>3000000)throw Error('Diagram too large');const tag=result.svg.match(/<svg\b[^>]*>/i)?.[0]??'',vb=tag.match(/viewBox=["']([^"']+)["']/i)?.[1]?.split(/[\s,]+/).map(Number);if(!vb||vb.length!==4||!Number.isFinite(vb[2])||!Number.isFinite(vb[3])||vb[2]<=0||vb[3]<=0)throw Error('Invalid dimensions');channel.port1.postMessage({id:jobId,svg:result.svg,nw:vb[2],nh:vb[3]});}catch{channel.port1.postMessage({id:jobId,error:true});}finally{document.getElementById(id)?.remove();document.getElementById('d'+id)?.remove();}};
 addEventListener('pagehide',()=>{try{channel.port1.postMessage({type:'leaving'});}catch{ /* the channel may already be closed while leaving */ }channel.port1.close();},{once:true});
 channel.port1.start();parent.postMessage({token,type:'ready'},'*',[channel.port2]);
}
function init():Promise<void>{
 if(ready)return ready;const doc=document,win=doc.defaultView??window,token=Array.from(win.crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16)).join(''),f=createIn(doc,'iframe');frame=f;
 f.dataset.emmCodeSandbox='';f.setAttribute('sandbox','allow-scripts');f.setAttribute('referrerpolicy','no-referrer');f.setAttribute('aria-hidden','true');f.tabIndex=-1;f.classList.add('emm-measure-frame');
 ready=new Promise<void>((resolve,reject)=>{rejectReady=reject;const timer=win.setTimeout(disposeMermaidSandbox,10000);let loads=0;
  const loaded=()=>{if(++loads>1)disposeMermaidSandbox();};
  const message=(event:MessageEvent)=>{const data=event.data as {token?:unknown;type?:unknown}|null|undefined;if(event.source!==f.contentWindow||data?.token!==token)return;if(data?.type==='isolation-error'){disposeMermaidSandbox();return;}if(data?.type!=='ready'||!event.ports[0]||port)return;port=event.ports[0];port.onmessage=reply=>{const r=reply.data as {type?:unknown;id?:unknown;svg?:unknown;nw?:unknown;nh?:unknown}|null|undefined;if(r?.type==='leaving'){disposeMermaidSandbox();return;}const job=active;if(!job||r?.id!==job.id)return;active=null;win.clearTimeout(job.timer);if(typeof r.svg!=='string'||r.svg.length>3000000||typeof r.nw!=='number'||!Number.isFinite(r.nw)||typeof r.nh!=='number'||!Number.isFinite(r.nh)||r.nw<=0||r.nh<=0||r.nw>100000||r.nh>100000)job.reject(Error('Diagram rendering failed'));else job.resolve({svg:r.svg,nw:Math.ceil(r.nw),nh:Math.ceil(r.nh)});pump();};port.onmessageerror=()=>disposeMermaidSandbox();port.start();win.clearTimeout(timer);rejectReady=null;resolve();};
  win.addEventListener('message',message);f.addEventListener('load',loaded);off=()=>{win.clearTimeout(timer);win.removeEventListener('message',message);f.removeEventListener('load',loaded);};
 });
 const result=ready;
 const csp="default-src 'none'; script-src 'nonce-"+token+"'; style-src 'unsafe-inline'; img-src data:; font-src 'none'; connect-src 'none'; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'",script='('+isolatedGuard.toString()+')('+JSON.stringify(token)+');\n'+mermaidSource+'\n;('+isolatedBootstrap.toString()+')('+JSON.stringify(token)+');';
 try{f.srcdoc='<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="'+csp+'"></head><body><script nonce="'+token+'">'+script.replace(/<\/script/gi,'<\\/script')+'</script></body></html>';doc.body.appendChild(f);}catch{disposeMermaidSandbox();}
 return result;
}
export async function renderMermaidIsolated(code:string):Promise<Result>{
 if(!code.trim()||code.length>MERMAID_INPUT_LIMIT)throw Error('Diagram preview exceeds input limit');await init();if(!port||!frame?.isConnected)throw Error('Diagram renderer unavailable');if(queue.length>=128)throw Error('Diagram queue is full');
 return new Promise((resolve,reject)=>{queue.push({id:++serial,code,resolve,reject});pump();});
}

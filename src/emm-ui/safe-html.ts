import {htmlSourceForPreview} from './html-source';
import { createIn } from '../domFactory';
let hostSanitize:((html:string)=>DocumentFragment)|undefined;
export function configureHtmlSanitizer(fn:(html:string)=>DocumentFragment):void {hostSanitize=fn;}
export const HTML_PREVIEW_CSP="default-src 'none'; script-src 'none'; connect-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src 'none'; media-src 'none'; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'";
const CONTENT_CSS='table{border-collapse:collapse}td,th{padding:3px 6px;border:1px solid #ccd1d8}img{max-width:100%;max-height:640px}';
const BASE_STYLE='margin:0;padding:8px;display:inline-block;width:max-content;max-width:600px;box-sizing:border-box;font:14px/1.5 system-ui;color:#1f2937;background:#fff;overflow-wrap:anywhere';
const measurements=new Map<HTMLIFrameElement,()=>void>();
export function disposeHtmlMeasurements():void {for(const cancel of Array.from(measurements.values()))cancel();}
export function pendingHtmlMeasurements():number {return measurements.size;}
export function sanitizedHtml(raw:string,doc:Document=window.document):string {
 // Only the pure parser's allowlisted output reaches Obsidian's DOM sanitizer.
 const clean=htmlSourceForPreview(raw);if(!hostSanitize)throw Error('HTML sanitizer unavailable');
 const rasters:string[]=[];const withoutSources=clean.replace(/<img\b[^>]*>/g,tag=>tag.replace(/ src="([^"]*)"/,(_all,src:string)=>{const id=rasters.push(src)-1;return ' data-emm-raster="'+id+'"';}));
 const fragment=hostSanitize(withoutSources);if(fragment.nodeType!==11)throw Error('Invalid sanitizer output');
 const box=createIn(doc,'div');box.appendChild(doc.importNode(fragment,true));
 // Restore validated data URIs only in the serialized string, never as a host img.src.
 return box.innerHTML.replace(/ data-emm-raster="(\d+)"/g,(_all,id:string)=>rasters[Number(id)]?' src="'+rasters[Number(id)]+'"':'');
}
function documentFromClean(clean:string,csp=HTML_PREVIEW_CSP,script?:string,nonce?:string):string {
 const tail=script?'<script nonce="'+nonce+'">'+script.replace(/<\/script/gi,'<\\/script')+'</script>':'';
 return '<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><style>html,body{margin:0;padding:0;background:#fff;overflow:hidden}#__emm{'+BASE_STYLE+'}'+CONTENT_CSS+'</style></head><body><div id="__emm">'+clean+'</div>'+tail+'</body></html>';
}
export function safeHtmlDocument(raw:string,doc:Document=window.document):string{return documentFromClean(sanitizedHtml(raw,doc));}
// This function has no closure dependencies: its compiled body runs only in
// the opaque measurement document, never in the host window.
function measureBootstrap(channel:string):void {
 const scope=window as unknown as {require?:unknown;process?:{versions?:{node?:unknown}}};let parentReadable=false;try{void parent.document;parentReadable=true;}catch{ /* cross-origin parent means isolation is working */ }const nodeGlobals=typeof scope.require==='function'||!!scope.process?.versions?.node;
 const run=async()=>{await Promise.all(Array.from(document.images).map(img=>img.complete?Promise.resolve():new Promise<void>(resolve=>{const timer=window.setTimeout(done,500);function done(){window.clearTimeout(timer);img.removeEventListener('load',done);img.removeEventListener('error',done);resolve();}img.addEventListener('load',done,{once:true});img.addEventListener('error',done,{once:true});})));
  await new Promise<void>(resolve=>{const next=()=>window.setTimeout(resolve,0);if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',next,{once:true});else next();});
  const box=document.getElementById('__emm')!;let r=box.getBoundingClientRect(),layoutWaits=0;while((r.width<=0||r.height<=0)&&layoutWaits<20){await new Promise<void>(resolve=>window.setTimeout(resolve,50));layoutWaits++;r=box.getBoundingClientRect();}parent.postMessage({channel,nodeGlobals,parentReadable,layoutWaits,iw:innerWidth,ih:innerHeight,ready:document.readyState,hidden:document.hidden,boxDisplay:getComputedStyle(box).display,bodyDisplay:getComputedStyle(document.body).display,rootDisplay:getComputedStyle(document.documentElement).display,boxConnected:box.isConnected,boxOffsetWidth:box.offsetWidth,boxPadding:getComputedStyle(box).padding,docUrl:document.URL,rootWidth:document.documentElement.getBoundingClientRect().width,nw:Math.max(0,Math.min(600,Math.ceil(r.width))),nh:Math.max(0,Math.min(100000,Math.ceil(Math.max(r.height,box.scrollHeight))))},'*');};void run();
}
export async function measureSafeHtml(raw:string,doc:Document=window.document):Promise<{nw:number;nh:number;html:string}>{
 const clean=sanitizedHtml(raw,doc),html=documentFromClean(clean),win=doc.defaultView??window,channel=Array.from(win.crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16)).join('');
 const frame=createIn(doc,'iframe');frame.dataset.emmHtmlMeasure='';frame.setAttribute('sandbox','allow-scripts');frame.setAttribute('referrerpolicy','no-referrer');frame.setAttribute('aria-hidden','true');frame.tabIndex=-1;frame.classList.add('emm-measure-frame');
 return new Promise((resolve,reject)=>{
  let finished=false;const cleanup=()=>{win.clearTimeout(timer);win.removeEventListener('message',message);win.removeEventListener('unload',cancel);frame.remove();measurements.delete(frame);};
  const cancel=()=>{if(finished)return;finished=true;cleanup();reject(Error('HTML measurement cancelled'));};
  const message=(event:MessageEvent)=>{const data=event.data as {channel?:unknown;nodeGlobals?:unknown;parentReadable?:unknown;nw?:unknown;nh?:unknown}|null|undefined;if(event.source!==frame.contentWindow||data?.channel!==channel)return;if(data.nodeGlobals!==false||data.parentReadable!==false||typeof data.nw!=='number'||!Number.isFinite(data.nw)||typeof data.nh!=='number'||!Number.isFinite(data.nh)||data.nw<=0||data.nh<=0||data.nw>600||data.nh>100000){cancel();return;}if(finished)return;finished=true;cleanup();resolve({nw:data.nw,nh:data.nh,html});};
  const timer=win.setTimeout(cancel,3000);measurements.set(frame,cancel);win.addEventListener('message',message);win.addEventListener('unload',cancel,{once:true});
  const policy=HTML_PREVIEW_CSP.replace("script-src 'none'","script-src 'nonce-"+channel+"'"),script='('+measureBootstrap.toString()+')('+JSON.stringify(channel)+');';
  try{frame.srcdoc=documentFromClean(clean,policy,script,channel);doc.body.appendChild(frame);frame.getBoundingClientRect();}catch{cancel();}
 });
}

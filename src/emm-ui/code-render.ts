import {renderMermaidIsolated,disposeMermaidSandbox} from './mermaid-sandbox';
import {safeHtmlDocument,measureSafeHtml,disposeHtmlMeasurements} from './safe-html';
export type RenderLang='mermaid'|'html';
export interface CodeRender {kind:RenderLang;nw:number;nh:number;w:number;h:number;src?:string;html?:string}
const cache=new Map<string,CodeRender|{error:string}>(),pending=new Map<string,Promise<void>>(),listeners=new Set<()=>void>();let epoch=0,generation=0,timer:number|null=null;
const LIMIT=128,MAX_BYTES=16*1024*1024;let cacheBytes=0;
export function renderLangOf(lang?:string|null):RenderLang|null {const l=String(lang??'').trim().toLowerCase();return l==='mermaid'||l==='mmd'?'mermaid':l==='html'||l==='htm'?'html':null;}
// Exact strings prevent one document's diagram from colliding with another.
export function codeRenderKey(kind:RenderLang,code:string):string{return kind+'\0'+code;}
export function codeRenderEpoch():number{return epoch;}
function visibilityChanged():void {if(document.hidden){generation++;disposeHtmlMeasurements();disposeMermaidSandbox();pending.clear();}else bump();}
export function subscribeCodeRender(fn:()=>void):()=>void{if(!listeners.size)document.addEventListener('visibilitychange',visibilityChanged);listeners.add(fn);return()=>{listeners.delete(fn);if(!listeners.size)document.removeEventListener('visibilitychange',visibilityChanged);};}
function bump(){if(timer!==null)return;timer=window.setTimeout(()=>{timer=null;epoch++;for(const fn of listeners)fn();},30);}
function fit(nw:number,nh:number){const ratio=Math.min(1,560/Math.max(1,nw),640/Math.max(1,nh));return{w:Math.max(1,Math.round(nw*ratio)),h:Math.max(1,Math.round(nh*ratio))};}
export function codeRenderOf(lang:string|undefined,code:string):CodeRender|null {
 const kind=renderLangOf(lang);if(!kind||!code.trim())return null;const hit=cache.get(codeRenderKey(kind,code));if(hit)return'error'in hit?null:hit;
 if(typeof document!=='undefined'&&cache.size+pending.size<LIMIT)void ensureCodeRender(kind,code,false);return null;
}
export function codeRenderError(lang:string|undefined,code:string):string|null {const kind=renderLangOf(lang);if(!kind)return null;const hit=cache.get(codeRenderKey(kind,code));return hit&&'error'in hit?hit.error:!hit&&cache.size+pending.size>=LIMIT?'미리보기 캐시 한도에 도달했습니다. 코드 원문은 유지됩니다.':null;}
export function ensureCodeRender(kind:RenderLang,code:string,retry=true):Promise<void>{
 if(typeof document==='undefined'||document.hidden)return Promise.resolve();const key=codeRenderKey(kind,code),hit=cache.get(key);if(retry&&hit&&'error'in hit)cache.delete(key);const old=pending.get(key);if(old)return old;if(cache.has(key)||cache.size+pending.size>=LIMIT||typeof document==='undefined')return Promise.resolve();
 const gen=generation;
 const job=(async()=>{try{
  let result:CodeRender;
  if(kind==='mermaid'){const rendered=await renderMermaidIsolated(code),bytes=new TextEncoder().encode(rendered.svg);let binary='';for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));result={kind,nw:rendered.nw,nh:rendered.nh,...fit(rendered.nw,rendered.nh),src:'data:image/svg+xml;base64,'+btoa(binary)};}
  else{const size=await measureSafeHtml(code);result={kind,...size,...fit(size.nw,size.nh)};}
  if(gen===generation){const bytes=2*(key.length+(result.src?.length??0)+(result.html?.length??0));if(cacheBytes+bytes>MAX_BYTES)cache.set(key,{error:'미리보기 메모리 한도에 도달했습니다. 다시 계산하면 현재 코드를 우선 표시합니다.'});else{cacheBytes+=bytes;cache.set(key,result);}}
 }catch{if(gen===generation&&!document.hidden)cache.set(key,{error:'미리보기를 만들지 못했습니다. 문법·크기 제한을 확인하세요. 코드 원문은 유지됩니다.'});}
 finally{if(gen===generation){pending.delete(key);bump();}}})();pending.set(key,job);return job;
}
export const htmlBlockDoc=safeHtmlDocument;
export function disposeCodeRenders():void {generation++;disposeHtmlMeasurements();if(timer!==null)window.clearTimeout(timer);timer=null;disposeMermaidSandbox();cache.clear();cacheBytes=0;pending.clear();listeners.clear();document.removeEventListener('visibilitychange',visibilityChanged);}

export function resetCodeRenderCache():void {generation++;disposeHtmlMeasurements();disposeMermaidSandbox();cache.clear();cacheBytes=0;pending.clear();bump();}

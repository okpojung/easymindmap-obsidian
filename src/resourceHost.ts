import type {App,TFile} from 'obsidian';
import type {ResourceHost,ResourceIOContext} from './resourceConnection';
import type {ResourceDownload} from './resourceDownload';
import type {ResourceRow} from './emm-ui/resource-panel-types';
import {isVaultResourcePath,RESOURCE_LIMITS,type ResourceAttachment} from './nodeResourcePlans';
import {askResourceMdName} from './resourceHostDialogs';
import { createIn } from './domFactory';

export const RESOURCE_HOST_LIMITS=Object.freeze({files:8,perFile:16*1024*1024,total:32*1024*1024});
const noDownload='이 호스트에는 저장 위치와 완료를 확인할 수 있는 다운로드 API가 없습니다.';
const stale='문서·선택·편집 권한이 바뀌어 작업을 중단했습니다.';
class Refusal extends Error {}
function requireValue(ok:unknown,reason:string):asserts ok {if(!ok)throw new Refusal(reason);}
function current(ctx:ResourceIOContext){requireValue(ctx.isCurrent(),stale);}
function message(e:unknown){return e instanceof Refusal?e.message:'호스트 작업을 완료하지 못했습니다. 권한과 파일 위치를 확인하세요.';}
const folded=(s:string)=>s.normalize('NFC').toLowerCase();
const leafName=(s:string)=>s.slice(s.lastIndexOf('/')+1);
const folder=(s:string)=>s.slice(0,s.lastIndexOf('/')+1);
const ext=(s:string)=>/\.([a-z0-9]+)$/i.exec(leafName(s))?.[1].toLowerCase()??'';
const image=new Set(['png','jpg','jpeg','gif','webp','avif','bmp']),audio=new Set(['mp3','wav','ogg','m4a','flac']),video=new Set(['mp4','webm','mov','mkv']);
function fileKind(path:string):ResourceAttachment['kind'] {const e=ext(path);return e==='md'||e==='markdown'?'md':image.has(e)?'image':audio.has(e)?'audio':video.has(e)?'video':'file';}
const copyOnly=new Set(['txt','csv','tsv','docx','xlsx','pptx','odt','ods','odp','zip']);
function viewType(path:string){const k=fileKind(path);return k==='md'?'markdown':k!=='file'?k:ext(path)==='pdf'?'pdf':null;}
function safePath(path:string,configDir:string){
 if(!isVaultResourcePath(path)||path.split('/').some(s=>s.startsWith('.')||new TextEncoder().encode(s).length>255)||/[\u0080-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/u.test(path))return false;
 const p=folded(path),c=folded(configDir).replace(/\/+$/,'');return !!c&&p!==c&&!p.startsWith(c+'/');
}
export function isDownloadableResourcePath(p:string,configDir:string):boolean{return safePath(p,configDir)&&!!(viewType(p)||copyOnly.has(ext(p)));}
function safeUrl(text:string):URL {
// eslint-disable-next-line no-control-regex -- rejects control and bidi-override characters in link URLs
 requireValue(typeof text==='string'&&text.length<=RESOURCE_LIMITS.url&&!/[\s\\\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(text)&&!/%(?:0[0-9a-f]|1[0-9a-f]|7f)/i.test(text),'안전한 링크 형식이 아닙니다.');
 if(/^mailto:/i.test(text))requireValue(/^mailto:[A-Z0-9._+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)+$/i.test(text),'메일 링크는 헤더 없는 단일 주소만 지원합니다.');
 else requireValue(/^https?:\/\/[^/?#@]+(?:[/?#]|$)/i.test(text),'HTTP(S) 또는 단일 mailto 링크만 열 수 있습니다.');
 let url:URL;try{url=new URL(text);}catch{throw new Refusal('올바르지 않은 링크입니다.');}
 requireValue(!url.username&&!url.password,'자격 정보가 포함된 링크는 지원하지 않습니다.');return url;
}
/** Use an affirmative dispatcher if the embedding host has one. The default sends a
 * validated link to the document's normal link handler; it cannot verify remote loading. */
export interface ResourceHostOptions {beforeOpen?(doc:Document):void; download?:ResourceDownload; openExternal?(url:string,doc:Document):Promise<boolean>|boolean }
type PreflightContext=ResourceIOContext&{canCommitReferences?(items:readonly ResourceAttachment[]):boolean};
export function createResourceHost(app:Pick<App,'vault'|'fileManager'|'workspace'>,notice:(text:string)=>void,opts:ResourceHostOptions={}):ResourceHost {
 const {vault,fileManager,workspace}=app;
 const validPath=(p:string)=>safePath(p,vault.configDir);
 const validateSource=(ctx:ResourceIOContext)=>{current(ctx);requireValue(validPath(ctx.documentKey)&&fileKind(ctx.documentKey)==='md'&&vault.getFileByPath(ctx.documentKey)?.path===ctx.documentKey,'원본 보관함 Markdown 파일을 확인할 수 없습니다.');};
 function uuid(ctx:ResourceIOContext){const id=ctx.ownerDocument.defaultView?.crypto?.randomUUID?.();requireValue(id,'안전한 파일 참조 ID를 만들 수 없습니다.');return id;}
 function vacant(ctx:ResourceIOContext,p:string){current(ctx);requireValue(validPath(p)&&folded(p)!==folded(ctx.documentKey),'허용되지 않는 보관함 경로입니다.');requireValue(!vault.getAbstractFileByPath(p),'동일한 경로가 이미 있습니다. 덮어쓰지 않았습니다.');}
 function preflight(ctx:PreflightContext,items:ResourceAttachment[]){current(ctx);requireValue(new Set(items.map(v=>v.id)).size===items.length&&new Set(items.map(v=>folded(v.path))).size===items.length,'같은 참조 ID 또는 대상 경로가 중복됩니다.');requireValue(new TextEncoder().encode(JSON.stringify({tags:[],links:[],localAttachments:items})).length<=RESOURCE_LIMITS.bytes&&(!ctx.canCommitReferences||ctx.canCommitReferences(items)),'노드 참조 개수·크기·중복 또는 원문 검증 조건을 만족하지 않습니다.');}
 function receipt(file:TFile,expected:ResourceAttachment){requireValue(file.path===expected.path&&file.name===leafName(file.path)&&validPath(file.path)&&file.stat.size===expected.size&&fileKind(file.path)===expected.kind&&vault.getFileByPath(file.path)===file,'생성된 파일의 경로나 크기가 요청과 달라 참조하지 않았습니다.');return {id:expected.id,path:file.path,name:file.name,size:file.stat.size,kind:fileKind(file.path)};}
 function failed(e:unknown,created:TFile[]){notice([message(e),...(created.length?['참조 저장이 확인되지 않았습니다. 삭제하지 않은 파일 위치:',...created.map(f=>f.path)]:[])].join('\n'));return false;}
 async function writeFiles(ctx:ResourceIOContext,tab:'attach'|'md',files:readonly File[]){
  const created:TFile[]=[];
  try{validateSource(ctx);requireValue(files.length>0&&files.length<=RESOURCE_HOST_LIMITS.files,'한 번에 1~8개 파일만 추가할 수 있습니다.');const inputs=Array.from(files),names=new Set<string>();let total=0;
   for(const f of inputs){const FileCtor=ctx.ownerDocument.defaultView?.File;requireValue(FileCtor&&f instanceof FileCtor,'파일 선택 또는 드롭으로 받은 File만 지원합니다.');requireValue(!f.name.includes('/')&&validPath(f.name)&&!names.has(folded(f.name)),'허용되지 않거나 중복된 파일 이름입니다.');names.add(folded(f.name));requireValue((fileKind(f.name)==='md')===(tab==='md')&&(viewType(f.name)||copyOnly.has(ext(f.name))),'이 탭에서 지원하지 않는 파일 확장자입니다.');requireValue(Number.isSafeInteger(f.size)&&f.size>=0&&f.size<=RESOURCE_HOST_LIMITS.perFile&&(total+=f.size)<=RESOURCE_HOST_LIMITS.total,'파일당 16 MiB, 한 번에 총 32 MiB까지만 복사합니다.');}
   const planned:ResourceAttachment[]=[],buffers:ArrayBuffer[]=[];
   for(const f of inputs){current(ctx);const p=await fileManager.getAvailablePathForAttachment(f.name,ctx.documentKey);vacant(ctx,p);requireValue(ext(p)===ext(f.name),'호스트가 다른 종류의 대상 경로를 반환했습니다.');planned.push({id:uuid(ctx),path:p,name:leafName(p),kind:fileKind(p),size:f.size});}
   preflight(ctx,planned);
   for(const f of inputs){current(ctx);const b=await f.arrayBuffer();current(ctx);requireValue(b.byteLength===f.size,'선택한 파일의 실제 크기가 바뀌었습니다.');buffers.push(b);}
   for(let i=0;i<inputs.length;i++){const p=planned[i];current(ctx);ctx.progress(p.name,0,p.size);vacant(ctx,p.path);const file=await vault.createBinary(p.path,buffers[i]);created.push(file);current(ctx);receipt(file,p);ctx.progress(file.name,file.stat.size,file.stat.size);}
   current(ctx);const actual=created.map((f,i)=>receipt(f,planned[i]));current(ctx);requireValue(await ctx.commitReferences(actual),'파일을 복사했지만 원본 노트에 참조를 저장하지 못했습니다.');return true;
  }catch(e){return failed(e,created);}
 }
 async function show(ctx:ResourceIOContext,file:TFile){current(ctx);const p=file.path,type=viewType(p);requireValue(validPath(p)&&type&&vault.getFileByPath(p)===file,'보관함 내 허용된 문서·미디어만 열 수 있습니다.');opts.beforeOpen?.(ctx.ownerDocument);current(ctx);const leaf=workspace.getLeaf('tab');current(ctx);await leaf.setViewState({type,state:type==='markdown'?{file:p,mode:'source',source:true}:{file:p},active:true});const state=leaf.getViewState();requireValue(state.type===type&&state.state?.file===p,'요청한 보기를 확인하지 못했습니다.');}
 async function newMd(ctx:ResourceIOContext){const created:TFile[]=[];let saved=false;
  try{validateSource(ctx);const name=await askResourceMdName(ctx);if(name===null)return false;validateSource(ctx);requireValue(!name.includes('/')&&validPath(name),'파일 이름에 경로·제어 문자·숨김 이름을 사용할 수 없습니다.');const base=name.replace(/\.md$/i,''),dir=folder(ctx.documentKey);let p=dir+base+'.md';requireValue(validPath(p),'지원하지 않는 Markdown 파일 이름입니다.');
   // Choose a free name before writing. Never retry a raced or failed create().
   for(let n=1;vault.getAbstractFileByPath(p);n++){current(ctx);requireValue(n<=100,'동명 Markdown 파일이 너무 많습니다.');p=dir+base+' '+n+'.md';}
   const expected:ResourceAttachment={id:uuid(ctx),path:p,name:leafName(p),kind:'md',size:0};vacant(ctx,p);preflight(ctx,[expected]);vacant(ctx,p);
   const f=await vault.create(p,'');created.push(f);current(ctx);const actual=receipt(f,expected);current(ctx);requireValue(await ctx.commitReferences([actual]),'Markdown 파일을 만들었지만 참조를 저장하지 못했습니다.');saved=true;await show(ctx,f);return true;
  }catch(e){if(saved){notice('Markdown 파일과 참조는 저장했습니다. 문서 열기만 완료하지 못했습니다: '+created[0].path);return true;}return failed(e,created);}
 }
 async function open(ctx:ResourceIOContext,row:ResourceRow){try{validateSource(ctx);requireValue(row.nodeId===ctx.nodeId,'선택한 행이 바뀌었습니다.');if(row.kind==='link'){const url=safeUrl(row.url).href;current(ctx);if(opts.openExternal){requireValue(await opts.openExternal(url,ctx.ownerDocument),'외부 링크 열기가 거절되었습니다.');}else{const doc=ctx.ownerDocument,a=createIn(doc,'a');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.hidden=true;current(ctx);doc.body.append(a);try{current(ctx);a.click();}finally{a.remove();}}return true;}
   requireValue(row.path&&validPath(row.path),'허용되지 않는 보관함 참조입니다.');const p=row.source==='markdown'?folder(ctx.documentKey)+row.path:row.path;requireValue(validPath(p)&&viewType(p),'이 파일 형식 또는 경로는 열 수 없습니다.');current(ctx);const file=vault.getFileByPath(p);requireValue(file&&file.path===p,'보관함에서 정확한 파일을 찾지 못했습니다.');await show(ctx,file);return true;
  }catch(e){return failed(e,[]);}}
 return {capabilities:{download:opts.download?true:noDownload},files:writeFiles,newMd,open,async download(ctx,row){
   if(!opts.download){notice(noDownload);return false;}
   try{validateSource(ctx);requireValue(row.nodeId===ctx.nodeId&&row.path&&validPath(row.path),'다운로드할 파일 행 또는 경로를 확인할 수 없습니다.');const p=row.source==='markdown'?folder(ctx.documentKey)+row.path:row.path;
    requireValue(isDownloadableResourcePath(p,vault.configDir),'이 경로 또는 파일 형식은 다운로드할 수 없습니다.');current(ctx);const f=vault.getFileByPath(p);requireValue(f&&f.path===p,'보관함에서 정확한 파일을 찾지 못했습니다.');return await opts.download(ctx,vault,f,notice);
   }catch(e){return failed(e,[]);}},
  copy: async (ctx,row)=>{try{current(ctx);requireValue(row.nodeId===ctx.nodeId,'선택한 행이 바뀌었습니다.');safeUrl(row.url);const clip=ctx.ownerDocument.defaultView?.navigator.clipboard;requireValue(typeof clip?.writeText==='function','이 창에서 클립보드 복사를 지원하지 않습니다.');current(ctx);await clip.writeText(row.url);return true;}catch(e){return failed(e,[]);}},
  paste: async (ctx,r)=>{try{validateSource(ctx);requireValue(r.ownerDocument===ctx.ownerDocument&&r.nodeId===ctx.nodeId,'요청한 창 또는 노드가 바뀌었습니다.');const win=ctx.ownerDocument.defaultView,clip=win?.navigator.clipboard;
    if(r.kind==='link'){requireValue(typeof clip?.readText==='function','이 창에서 클립보드 텍스트 읽기를 지원하지 않습니다.');current(ctx);const s=await clip.readText();current(ctx);const u=safeUrl(s);requireValue(u.protocol!=='mailto:','저장용 URL 입력은 HTTP(S)만 지원합니다.');r.stageUrl(s);return true;}
    requireValue(typeof clip?.read==='function'&&!!win?.File,'이 창에서 클립보드 이미지 읽기를 지원하지 않습니다.');current(ctx);const items=await clip.read();current(ctx);requireValue(items.length>0&&items.length<=RESOURCE_HOST_LIMITS.files,'붙여넣을 이미지 개수를 확인하세요.');const files:File[]=[];let bytes=0;
    for(const item of items){current(ctx);const t=['image/png','image/jpeg','image/webp'].find(v=>item.types.includes(v));requireValue(t,'PNG, JPEG, WebP 클립보드 이미지만 지원합니다.');const b=await item.getType(t);current(ctx);requireValue(b.type===t&&b.size<=RESOURCE_HOST_LIMITS.perFile&&(bytes+=b.size)<=RESOURCE_HOST_LIMITS.total,'클립보드 이미지 형식 또는 크기 제한을 확인하세요.');files.push(new win.File([b],`clipboard-${uuid(ctx)}.${t.split('/')[1]}`,{type:t}));}return await writeFiles(ctx,'attach',files);
   }catch(e){return failed(e,[]);}}};
}

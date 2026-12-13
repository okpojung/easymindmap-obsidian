// No ambient Electron/Node/filesystem, vault, clipboard or UI access. Memory fakes only.
import {createDesktopResourceDownload,type ResourceDownloadNative} from '../src/resourceDownload';
import {createResourceHost} from '../src/resourceHost';
import type {ResourceIOContext} from '../src/resourceConnection';
import type {ResourceFileRow} from '../src/emm-ui/resource-panel-types';
let n=0;function check(v:unknown,name:string){if(!v)throw Error(name);n++;}
const sourcePath='notes/sample.pdf',destination='C:\\Downloads\\out.pdf';
function fixture(){
 const bytes=Uint8Array.of(0,255,16,128,0),file={path:sourcePath,name:'sample.pdf',stat:{size:bytes.length,mtime:100,ctime:90}},owner={path:'notes/map.md'};
 const calls:string[]=[],notices:string[]=[],stored=new Map<string,Uint8Array>();
 const s={live:true,active:true,choice:destination,cancel:false,fail:'',after:'',short:false,actualSize:5,nonfile:false,readBytes:bytes,hook:(_s:string)=>{},verified:true};
 const at=(name:string)=>{calls.push(name);s.hook(name);if(s.after===name)s.live=false;if(s.fail===name)throw Error(name);};
 const win:any={navigator:{userActivation:{get isActive(){return s.active;}}}},doc={defaultView:win} as Document;
 const vault:any={configDir:'Config',getFileByPath:(p:string)=>p===file.path&&s.verified?file:p===owner.path?owner:null,readBinary:async(f:unknown)=>{if(f!==file)throw Error('not actual TFile');at('read');return s.readBytes.buffer;}};
 const ctx={documentKey:owner.path,nodeId:'node',ownerDocument:doc,isCurrent:()=>s.live} as ResourceIOContext;
 const native:ResourceDownloadNative={platform:'win32',choose:async(name)=>{if(name!==file.name)throw Error('untrusted default name');at('dialog');return {canceled:s.cancel,filePath:s.choice};},open:async(p,flags,mode)=>{if(flags!=='wx'||mode!==0o600)throw Error('unsafe open');at('open');if(stored.has(p))throw Object.assign(Error('exists'),{code:'EEXIST'});stored.set(p,new Uint8Array());return {write:async(b,o,l,pos)=>{at('write');if(o!==0||pos!==0||l!==b.byteLength)throw Error('invalid range');const v=b.slice(0,s.short?1:l);stored.set(p,v);return {bytesWritten:v.length};},sync:async()=>{at('sync');},stat:async()=>{at('stat');return {size:s.actualSize,isFile:()=>!s.nonfile};},close:async()=>{at('close');}};}};
 const download=createDesktopResourceDownload(doc,native)!;const app:any={vault,workspace:{getLeaf(){throw Error('must not open');}},fileManager:{}};
 const h=createResourceHost(app,t=>notices.push(t),{download});const row:ResourceFileRow={id:'x',index:0,nodeId:'node',nodeText:'x',kind:'attach',source:'markdown',name:'untrusted.exe',path:'sample.pdf'};
 return {doc,win,s,vault,app,file,ctx,stored,calls,notices,native,h,row,run:()=>h.download!(ctx,row),direct:()=>download(ctx,vault,file as any,t=>notices.push(t))};
}
async function main(){
 {const v=fixture();check(v.h.capabilities?.download===true&&await v.run(),'host enabled by optional detected adapter');check(v.calls.join()==='dialog,read,open,write,sync,stat,close','complete ordered effects');check(v.stored.get(destination)?.join()==='0,255,16,128,0'&&!v.notices.length,'byte-exact copy');}
 {const v=fixture();v.s.cancel=true;check(!await v.run()&&v.calls.join()==='dialog'&&!v.stored.size&&!v.notices.length,'cancel writes and reads nothing');}
 {const v=fixture();v.s.active=false;check(!await v.run()&&!v.calls.length,'no user gesture refused');}
 {const v=fixture();v.ctx.ownerDocument={} as Document;check(!await v.direct()&&!v.calls.length,'different owner window refused');}
 {const v=fixture();v.file.stat.size=16*1024*1024+1;check(!await v.run()&&!v.calls.length,'oversize before picker');}
 {const v=fixture();v.s.verified=false;check(!await v.direct()&&!v.calls.length,'unverified TFile rejected by adapter');}
 {const v=fixture();v.s.readBytes=new Uint8Array(8);check(!await v.run()&&v.calls.join()==='dialog,read','actual read size checked');}
 for(const p of ['other.exe','../x.pdf','C:\\D\\..\\x.pdf','C:\\D\\x.cmd','C:\\D\\out.pdf:stream.pdf','\\\\server\\share\\a.pdf','C:\\D\\nul.pdf']){const v=fixture();v.s.choice=p;check(!await v.run()&&v.calls.join()==='dialog','invalid destination: '+p);}
 for(const p of ['Control/../x.pdf','.obsidian/a.pdf','Config/x.pdf','x.exe','payload.svg','file:///any']){const v=fixture();(v.row as any).source='local';(v.row as any).path=p;v.file.path=p;v.file.name=p.split('/').pop()!;check(!await v.run()&&!v.calls.length,'bad vault source '+p);}
 for(const p of ['C:\\vault\\notes\\sample.pdf','C:\\vault\\notes\\map.md']){const v=fixture();if(p.endsWith('.md')){v.file.path='notes/other.md';v.file.name='other.md';(v.row as any).path='other.md';}v.s.choice=p;v.stored.set(p,Uint8Array.of(9));check(!await v.run()&&v.stored.get(p)?.join()==='9'&&v.calls.join()==='dialog,read,open'&&v.notices[0].includes('덮어쓰지'),'existing source/owner not overwritten: '+p);}
 for(const stage of ['dialog','read','open','write','sync','stat','close']){const v=fixture();v.s.after=stage;check(!await v.run(),'stale after '+stage);const created=v.calls.includes('open');check(created?(v.stored.has(destination)&&v.calls.filter(x=>x==='close').length===1&&v.notices[0].includes(destination)):(!v.stored.size&&!v.calls.includes('open')),'stale cleanup '+stage);}
 for(const stage of ['dialog','read','open','write','sync','stat','close']){const v=fixture();v.s.fail=stage;check(!await v.run(),'failure '+stage);check(v.stored.size===0?!v.notices[0].includes('삭제하지 않은'):(v.notices[0].includes(destination)&&v.calls.filter(x=>x==='close').length===1),'honest failure and no retry: '+stage);}
 for(const mode of ['short','mismatch','nonfile']){const v=fixture();v.s.short=mode==='short';v.s.nonfile=mode==='nonfile';if(mode==='mismatch')v.s.actualSize=100;check(!await v.run()&&v.stored.has(destination)&&v.calls.filter(c=>c==='write').length===1&&v.notices[0].includes(destination),mode+' is not success');}
 {const v=fixture();v.s.hook=k=>{if(k==='read')v.file.stat.mtime++;};check(!await v.run()&&!v.stored.size,'source changed during read');}
 {const v=fixture();v.file.stat.size=v.s.actualSize=0;v.s.readBytes=new Uint8Array();check(await v.run()&&!v.calls.includes('write')&&v.stored.get(destination)?.length===0,'zero-byte file synced, statted and closed');}
 {const v=fixture();let loads=0;v.win.require=()=>{loads++;throw Error();};check(!createDesktopResourceDownload(v.doc)&&loads===0,'no mobile native module loads');v.win.process={platform:'win32',versions:{electron:'fake'}};check(!createDesktopResourceDownload(v.doc)&&loads===1,'missing native API refused');}
 {const v=fixture(),mods:string[]=[];v.win.process={platform:'win32',versions:{electron:'fake'}};const parent={};v.win.require=(s:string)=>{mods.push(s);return s==='@electron/remote'?{getCurrentWindow:()=>parent,dialog:{showSaveDialog:async(w:unknown,o:{defaultPath:string})=>{if(w!==parent||o.defaultPath!=='sample.pdf')throw Error('owner');return {canceled:true};}}}:{open(){throw Error('never');}};};const d=createDesktopResourceDownload(v.doc);check(!!d&&!await d(v.ctx,v.vault,v.file as any,()=>{})&&mods.join()==='@electron/remote,node:fs/promises'&&!v.calls.length,'synthetic desktop runtime detection and owned native picker');}
 {const v=fixture();let release!:()=>void;const g=new Promise<void>(r=>release=r),open=v.native.open;v.native.open=async(...a)=>{const h=await open(...a),close=h.close;h.close=async()=>{await close();await g;};return h;};let done=false;const job=v.run().then(x=>(done=true,x));for(let i=0;i<40&&!v.calls.includes('close');i++)await Promise.resolve();check(v.calls.includes('close')&&!done,'pending close not counted as success');release();check(await job,'confirmed close completes result');}
 console.log(`resourceDownloadV03: ${n} passed`);
}void main().catch(e=>{console.error(e);throw e;});

import {MapController} from '../src/controller';
import {MapRenderer} from '../src/render';
import {applyChanges,type Change} from '../src/model';
import {projectResources,resourceProps,type ResourceBridge,type ResourceHost} from '../src/resourceConnection';
import {THEMES} from '../vendor/emm-ui/components/design-tokens/theme';
import type {ResourceKind,ResourceRow} from '../src/emm-ui/resource-panel-types';
let count=0;function check(ok:unknown,label:string){if(!ok)throw Error(label);count++;}
async function run(){
 (globalThis as any).window=globalThis;
 let key='one/shared.md',disk='# Root\n\n## [A](https://raw.test)\n\n🔗 [standalone](https://row.test)\n\n📎 [guide](raw.pdf)\n\n## B\n',writes=0,serial=0,gate:Promise<void>|undefined,live=true;
 const c:any=Object.create(MapController.prototype),host:ResourceHost={},doc={activeElement:null,defaultView:{crypto:{randomUUID:()=>`id-${++serial}`}}} as unknown as Document;
 Object.assign(c,{model:null,layout:'radial-bidirectional',destroyed:false,busy:false,hist:[],redoStack:[],renderer:{element:{ownerDocument:doc},focus(){},reveal(){},render(){}},host:{lang:'ko',title:()=>'shared',documentKey:()=>key,resources:host,notice(){},write:async(old:string,next:string,changes:Change[])=>{writes++;const k=key;await gate;if(k!==key||old!==disk)return 'conflict';check(applyChanges(old,changes)===next,'exact CAS changes');disk=next;return 'ok';}}});
 c.setText(disk);c.select(1,false);const b:ResourceBridge=c.resourceBridge();
 function props(k:ResourceKind='link'){return resourceProps(projectResources(c.model),c.selectedIdx,k,THEMES.light,doc,b,()=>live,i=>{c.select(i,false);return true;},()=>true,[],()=>{});}
 const row=(k:ResourceKind,source:string,index=0)=>{const p=props(k);return [p,p.rows.find(r=>r.kind===k&&r.source===source&&r.index===index)!] as const;};
 const init=props();check(init.rows.length===3&&init.rows.some(r=>r.kind==='attach'&&r.source==='markdown'),'raw rows');check(init.capabilities.files===false&&init.capabilities.open===false,'unwired I/O off');
 const [rp,raw]=row('link','markdown');check(raw.kind==='link'&&raw.capabilities?.edit===true,'raw edit flag');if(raw.kind!=='link')throw Error();
 check(!await rp.onEdit!({kind:'link',row:raw,draft:{url:'https://x.test',label:'other'}}),'raw label denied');
 check(await rp.onEdit!({kind:'link',row:raw,draft:{url:'https://x.test',label:'A'}})&&disk.includes('[A](https://x.test)'),'raw source CAS');
 check(!await rp.onDelete!(raw,'reference-only'),'old callback refused');const [sp,standalone]=row('link','markdown',1);check(typeof standalone.capabilities?.delete==='string'&&!await sp.onDelete!(standalone,'reference-only'),'standalone refused');
 const [up,toUnlink]=row('link','markdown');check(await up.onDelete!(toUnlink,'reference-only')&&disk.includes('## A\n'),'raw unlink preserves title');
 let release!:()=>void;gate=new Promise(r=>release=r);const p=props(),wait=p.onAdd!(p.selectedId!,{url:'https://local.test'});check(writes===3&&!disk.includes('https://local.test'),'wait for CAS');release();check(await wait,'confirmed add');gate=undefined;
 const next=props();check(await next.onAdd!(next.selectedId!,{url:'https://second.test'}),'second link'); const [mv,item]=row('link','local',1);check(await mv.onMove!(item,-1)&&((row('link','local')[1] as typeof raw).url==='https://second.test'),'link order');
 const [lp,l]=row('link','local');if(l.kind!=='link')throw Error();check(await lp.onEdit!({kind:'link',row:l,draft:{url:'https://changed.test'}}),'local edit');const [dp,d]=row('link','local');check(await dp.onDelete!(d,'reference-only'),'local delete');
 const a=props('attach');check(!await a.onReference!(a.selectedId!,'../escape')&&await a.onReference!(a.selectedId!,'docs/report.pdf'),'reference add without I/O');
 let f=props('attach');check(await f.onReference!(f.selectedId!,'docs/other.pdf'),'second ref');let [fp,fr]=row('attach','local',1);check(await fp.onMove!(fr,-1),'ref order');[fp,fr]=row('attach','local');if(fr.kind==='link')throw Error();check(await fp.onEdit!({kind:'reference-name',row:fr,name:'renamed',path:'docs/replacement.pdf'})&&disk.includes('docs/replacement.pdf'),'reference name/path only');[fp,fr]=row('attach','local');check(await fp.onDelete!(fr,'reference-only')&&disk.includes('raw.pdf'),'reference-only delete');
 host.files=async()=>true;f=props('attach');check(!await f.onFiles!(f.selectedId!,'attach',[]),'host true without CAS rejected');host.files=async ctx=>{check(ctx.isCurrent()&&ctx.documentKey===key,'host context');return ctx.commitReferences([{id:'m1',name:'1',kind:'file',path:'batch/one.txt'},{id:'m2',name:'2',kind:'file',path:'batch/two.txt'}]);};
 const items=[{id:'m1',name:'1',kind:'file' as const,path:'batch/one.txt'},{id:'m2',name:'2',kind:'file' as const,path:'batch/two.txt'}];
 host.files=async ctx=>{
   const pre=ctx.canCommitReferences!,baseline=writes;
   check(pre(items)&&pre(items)&&writes===baseline,'repeat preflight without reserving or issuing CAS');
   check(!pre([...items,items[0]])&&!pre([{...items[0],path:'docs/report.pdf'}])&&!pre([{...items[0],path:'../unsafe'}])&&!pre([{...items[0],path:'wrong.md',kind:'md'}]),'invalid duplicate/path/kind metadata before copy');
   check(!pre(Array.from({length:64},(_,j)=>({...items[0],id:'many'+j,path:'many/'+j})))&&pre(Array.from({length:63},(_,j)=>({...items[0],id:'many'+j,path:'many/'+j}))),'64-count bound includes existing reference');
   check(!pre(Array.from({length:55},(_,j)=>({...items[0],id:'large'+j,path:('한'.repeat(220)+'/')+j}))),'serialized UTF-8 metadata bound');
   c.busy=true;check(!pre(items),'busy preflight');c.busy=false;c.selectedIdx=2;check(!pre(items),'wrong selection preflight');c.selectedIdx=1;c.model.editable=false;check(!pre(items),'readonly preflight');c.model.editable=true;
   key='not-loaded/shared.md';check(!pre(items),'loading/physical key mismatch');key='one/shared.md';
   check(pre(items)&&writes===baseline,'failed preflights do not consume commit');
   const ok=await ctx.commitReferences(items);check(!pre(items),'no second preflight after CAS');return ok;
 };
 const before=writes;check(await f.onFiles!(f.selectedId!,'attach',[])&&writes===before+1&&disk.includes('batch/two.txt'),'atomic host batch requires one CAS');
 host.newMd=async ctx=>{if(!await ctx.commitReferences([{id:'md',name:'메모.md',path:'notes/메모.md',kind:'md'}]))return false;await Promise.resolve();check(ctx.isCurrent(),'own committed receipt is current for post-CAS open');return true;};const mp=props('md');check(await mp.onNewMd!(mp.selectedId!)&&row('md','local',3)[1]?.kind==='md','host MD reference');
 const conflict=props();disk+='external';check(!await conflict.onAdd!(conflict.selectedId!,{url:'https://conflict.test'})&&!disk.includes('conflict.test'),'CAS conflict');disk=c.model.text;
 const late=props();key='two/shared.md';check(!await late.onAdd!(late.selectedId!,{url:'https://late.test'}),'key changed before reload');c.setText(disk);c.select(1,false);check(!await late.onAdd!(late.selectedId!,{url:'https://late.test'}),'same bytes different path');
 c.model.editable=false;const ro=props();check(!await ro.onAdd!(ro.selectedId!,{url:'https://ro.test'}),'readonly refused');host.open=host.copy=host.download=async ctx=>ctx.isCurrent();const reader=props();const readFile=reader.rows.find(r=>r.kind==='attach')!,readLink=reader.rows.find(r=>r.kind==='link')!;if(readFile.kind==='link'||readLink.kind!=='link')throw Error();check(await reader.onOpen!(readFile)&&await reader.onDownload!(readFile)&&await reader.onCopy!(readLink,doc),'readonly allows explicit read-side host capabilities');c.model.editable=true;
 host.newMd=async ctx=>{if(!await ctx.commitReferences([{id:'later',path:'notes/later.md',name:'later.md',kind:'md'}]))return false;c.setText(disk+='\nexternal\n');check(!ctx.isCurrent(),'new external revision invalidates own commit receipt');return true;};const lateMd=props('md');check(!await lateMd.onNewMd!(lateMd.selectedId!),'stale post-create open is not successful');
 const cancelled=props();live=false;check(!await cancelled.onAdd!(cancelled.selectedId!,{url:'https://closed.test'}),'closed session refused');live=true;
 const renderer:any=Object.create(MapRenderer.prototype);let centered=0,painted=0;const m=c.model;Object.assign(renderer,{input:{model:m,selected:1},panelKey:'link',resourcePanel:{},resourceSession:1,resourceProgress:[],isDark:()=>false,root:{ownerDocument:doc},ev:{resources:b,searchSelect:(i:number)=>{renderer.input.selected=i;},select:()=>painted++},laid:new Map([[1,{x:10,y:20}]]),scale:1.5,svgEl:{getBoundingClientRect:()=>({width:100,height:100})},apply(){centered++;}});
 const nav=renderer.resourceData(m,'link');const n=nav.rows.find((r:ResourceRow)=>r.nodeText==='A');check(await nav.onSelect(n.nodeId)&&await nav.onCenter(n.nodeId)&&painted===0&&centered===1&&renderer.tx===35&&renderer.ty===20,'navigation bypasses both brushes and preserves zoom');
 const at=props('attach');host.files=async ctx=>{check(ctx.canCommitReferences!(items.map(x=>({...x,path:'fresh/'+x.path,id:'fresh'+x.id}))),'preflight valid initially');c.setText(disk+='\nlatest\n');check(!ctx.canCommitReferences!(items)&&!await ctx.commitReferences(items),'model changes between preflight and copy/commit');return false;};const noWrite=writes;check(!await at.onFiles!(at.selectedId!,'attach',[])&&writes===noWrite,'stale preflight never authorizes write');
 console.log(`resourceConnectionV03: ${count} PASS`);
}
void run();

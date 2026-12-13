import type {Model} from './model';
import type {PlanResult} from './edits';
import {planNodeResource,readNodeResources,type ResourceAttachment} from './nodeResourcePlans';
import {planRawLink,rawLinkPermissions} from './rawLinkPlans';
import type {ResourceCapabilities,ResourceEdit,ResourceFileRow,ResourceKind,ResourceLinkDraft,ResourceLinkRow,ResourcePanelProps,ResourcePaste,ResourceRow,ResourceUpload} from './emm-ui/resource-panel-types';

export type ResourceIO = 'files'|'newMd'|'paste'|'copy'|'open'|'download';
/** Host checks isCurrent immediately before every external effect, including after awaits.
 * Files/MD/image paste must await commitReferences exactly once; true without a CAS is refused.
 * An MD host creates a new document, commits its reference and then opens it; never overwrite or delete files. */
export interface ResourceIOContext {
 documentKey:string; ownerPath:string; nodeId:string; nodeText:string; ownerDocument:Document;
 isCurrent():boolean;
 /** Pure, repeatable preflight before copying/creating files. Not a reservation; the CAS revalidates. */
 canCommitReferences?(items:readonly ResourceAttachment[]):boolean;
 commitReferences(items:readonly ResourceAttachment[]):Promise<boolean>;
 progress(name:string,loaded:number,total?:number):void;
}
export interface ResourceHost {
 capabilities?:Partial<Record<ResourceIO,boolean|string>>;
 files?(ctx:ResourceIOContext,kind:'attach'|'md',files:readonly File[]):Promise<boolean>;
 newMd?(ctx:ResourceIOContext):Promise<boolean>;
 paste?(ctx:ResourceIOContext,request:ResourcePaste):Promise<boolean>;
 copy?(ctx:ResourceIOContext,row:ResourceLinkRow):Promise<boolean>;
 open?(ctx:ResourceIOContext,row:ResourceRow):Promise<boolean>;
 download?(ctx:ResourceIOContext,row:ResourceFileRow):Promise<boolean>;
}
export type ResourceIntent = {kind:'add';draft:ResourceLinkDraft}|{kind:'reference';path:string;tab:'attach'|'md'}|{kind:'edit';edit:ResourceEdit}|{kind:'delete';row:ResourceRow}|{kind:'move';row:ResourceRow;direction:-1|1}|{kind:'batch';items:readonly ResourceAttachment[]};
const md=(name:string)=>/\.(md|markdown)$/i.test(name);
const nodeKey=(m:Model,i:number)=>JSON.stringify([i,m.flat[i].path]);
const bad='메타데이터 또는 노드 경로를 확인할 수 없습니다.';
export function projectResources(source:Model) {
 const rows:ResourceRow[]=[], byId=new Map<string,number>(), invalid=new Set<number>();
 for(const f of source.flat){const nodeId=nodeKey(source,f.idx),nodeText=f.node.text.split('\n')[0];byId.set(nodeId,f.idx);
  const v=readNodeResources(source,f.idx),base={nodeId,nodeText};if(!v.ok)invalid.add(f.idx);
  const perms=v.ok&&v.markdownLinks.length?rawLinkPermissions(source,f.idx):[];
  v.markdownLinks.forEach((l,index)=>{const no=v.ok?'원문 링크의 범위·순서를 입증할 수 없습니다.':bad;
   rows.push({...base,...l,id:`raw:${index}`,kind:'link',source:'markdown',index,capabilities:{edit:perms[index]?.edit??no,delete:perms[index]?.delete??no,move:'원문 링크 순서는 노트에서 변경하세요.'}});});
  v.ok&&v.localLinks.forEach((l,index)=>rows.push({...base,...l,kind:'link',source:'local',index,moveUp:index>0,moveDown:index+1<v.localLinks.length}));
  const rawFile='원문 첨부 참조는 원본 노트에서 변경하세요.';
  (f.node.attachments??[]).forEach((a,index)=>rows.push({...base,kind:md(a.name)?'md':'attach',source:'markdown',id:`raw:${index}`,index,name:a.name,path:a.url,size:a.size,media:a.kind==='file'?undefined:a.kind,capabilities:{edit:rawFile,delete:rawFile,move:rawFile}}));
  if(v.ok){const category=(a:ResourceAttachment)=>a.kind==='md'||md(a.path)?'md':'attach';
   v.localAttachments.forEach((a,index)=>{const k=category(a),same=v.localAttachments.map(category);rows.push({...base,kind:k,source:'local',id:a.id,index,name:a.name,path:a.path,size:a.size,media:a.kind==='image'||a.kind==='audio'||a.kind==='video'?a.kind:undefined,moveUp:same.slice(0,index).includes(k),moveDown:same.slice(index+1).includes(k)});});}
 }
 return {source,rows,byId,invalid};
}
export type ResourceSnapshot=ReturnType<typeof projectResources>;
export function connectedResourcePlan(s:ResourceSnapshot,i:number,a:ResourceIntent,id:()=>string):PlanResult {
 const m=s.source,f=m.flat[i];if(!f||s.invalid.has(i))return {refuse:'verify'};
 const plan=(act:Parameters<typeof planNodeResource>[2])=>planNodeResource(m,i,act);
 if(a.kind==='add')return plan({kind:'link-add',link:{...a.draft,id:id()}});
 if(a.kind==='batch')return plan({kind:'attachment-add-many',attachments:a.items});
 if(a.kind==='reference'){if(md(a.path)!==(a.tab==='md'))return {refuse:'kind'};return plan({kind:'attachment-add',attachment:{id:id(),name:a.path.split('/').pop()??'',path:a.path,kind:md(a.path)?'md':'file'}});}
 const r=a.kind==='edit'?a.edit.row:a.row;
 if(!s.rows.includes(r)||s.byId.get(r.nodeId)!==i)return {refuse:'verify'};
 if(r.source==='markdown'){
  if(r.kind!=='link'||!r.label||a.kind==='move')return {refuse:'kind'};
  const target={path:f.path,index:r.index,url:r.url,label:r.label};
  if(a.kind==='delete')return planRawLink(m,i,target,{kind:'unlink'});
  return a.edit.kind==='link'&&a.edit.draft.label===r.label?planRawLink(m,i,target,{kind:'replace-url',url:a.edit.draft.url}):{refuse:'kind'};
 }
 if(a.kind==='move'){
  if(a.direction!==1&&a.direction!==-1)return {refuse:'kind'};
  const peers=s.rows.filter(x=>x.nodeId===r.nodeId&&x.source==='local'&&x.kind===r.kind),to=peers[peers.indexOf(r)+a.direction]?.index;
  return to===undefined?{refuse:'kind'}:plan({kind:r.kind==='link'?'link-move':'attachment-move',id:r.id,index:r.index,to});
 }
 if(a.kind==='delete')return r.kind==='link'?plan({kind:'link-delete',source:'local',index:r.index}):plan({kind:'attachment-delete',id:r.id,index:r.index});
 if(r.kind==='link'&&a.edit.kind==='link')return plan({kind:'link-edit',source:'local',index:r.index,link:{id:r.id,...a.edit.draft}});
 const v=readNodeResources(m,i);if(r.kind==='link'||a.edit.kind!=='reference-name'||!v.ok)return {refuse:'kind'};
 const old=v.localAttachments[r.index],path=a.edit.path??old.path;
 if(path!==old.path&&md(path)!==(r.kind==='md'))return {refuse:'kind'};
 return plan({kind:'attachment-edit',index:r.index,attachment:{...old,path,name:a.edit.name}});
}
export interface ResourceBridge {
 active(m:Model):boolean;
 capabilities():ResourceCapabilities;
 write(s:ResourceSnapshot,i:number,a:ResourceIntent):Promise<boolean>;
 io(s:ResourceSnapshot,i:number,kind:ResourceKind,doc:Document,request:ResourceIORequest,live:()=>boolean,progress:(v:ResourceUpload|null)=>void):Promise<boolean>;
}
export type ResourceIORequest={op:'files';files:readonly File[]}|{op:'paste';request:ResourcePaste}|{op:'newMd'}|{op:'copy';row:ResourceLinkRow}|{op:'open';row:ResourceRow}|{op:'download';row:ResourceFileRow};
export function resourceProps(s:ResourceSnapshot,i:number|null,kind:ResourceKind,t:ResourcePanelProps['t'],doc:Document,bridge:ResourceBridge|undefined,session:()=>boolean,select:(i:number)=>boolean,center:(i:number)=>boolean,progress:readonly ResourceUpload[],report:(v:ResourceUpload|null)=>void):ResourcePanelProps {
 const selectedId=i===null?null:nodeKey(s.source,i), current=()=>session()&&!!bridge?.active(s.source), editable=i!==null&&!s.invalid.has(i), caps=bridge?.capabilities()??{};
 const write=(nodeId:string,act:ResourceIntent)=>i!==null&&nodeId===selectedId&&current()?bridge!.write(s,i,act):Promise.resolve(false);
 const io=(id:string,req:ResourceIORequest)=>{const index=s.byId.get(id);return current()&&index!==undefined?bridge!.io(s,index,kind,doc,req,session,report):Promise.resolve(false);};
 const allowed=editable?true:bad;
 return {t,kind,rows:s.rows,snapshot:s,selectedId,selectedText:i===null?'':s.source.flat[i].node.text.split('\n')[0],readOnly:!s.source.editable||!bridge?.active(s.source),progress,
 capabilities:{...caps,files:editable?caps.files:bad,newMd:editable?caps.newMd:bad,paste:editable?caps.paste:bad,add:allowed,reference:allowed,edit:allowed,delete:allowed,move:allowed,select:true,center:true},
 onAdd:(id,draft)=>write(id,{kind:'add',draft}),onReference:(id,path)=>kind==='link'?Promise.resolve(false):write(id,{kind:'reference',path,tab:kind}),onEdit:edit=>write(edit.row.nodeId,{kind:'edit',edit}),onDelete:(row,mode)=>mode==='reference-only'?write(row.nodeId,{kind:'delete',row}):Promise.resolve(false),onMove:(row,direction)=>write(row.nodeId,{kind:'move',row,direction}),
 onSelect:async id=>current()&&s.byId.has(id)&&select(s.byId.get(id)!),onCenter:async id=>current()&&s.byId.has(id)&&center(s.byId.get(id)!),onFiles:(id,_,files)=>io(id,{op:'files',files}),onNewMd:id=>io(id,{op:'newMd'}),onPaste:request=>io(request.nodeId,{op:'paste',request}),onCopy:row=>io(row.nodeId,{op:'copy',row}),onOpen:row=>io(row.nodeId,{op:'open',row}),onDownload:row=>io(row.nodeId,{op:'download',row})};
}

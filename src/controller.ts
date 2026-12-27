// controller.ts — 맵 화면의 손짓을 '계획 → 확인 → 쓰기'로 잇는다. 'obsidian' 을 import 하지 않는다.
//
// 쓰기는 Host 가 한다 (Obsidian: 열린 편집기에 Editor.transaction, 없으면 Vault.process.
// 시험 하네스: textarea). 어느 쪽이든 '기대한 원문과 지금 원문이 같을 때만' 쓴다.

import type { LayoutType } from '@emm/model';
import { buildModel, noteSource, signature, type Change, type Model } from './model';
import {
  planAddSibling, planAttachStyle, planDelete, planDropStyle, planFollowRenames,
  planMove, planRename, planReorder, planStyle, restyleChange, verifyPlan, type Plan, type PlanResult,
} from './edits';
import { MapRenderer } from './render';
import { DefaultNodeNames } from './defaultNodeNames';
import {SessionHistory} from './sessionHistory';
import {nodeAtSourceLine,sourcePosition} from './sourceSelection';
import {planPromoteToCenter,planMergeCentersInto} from './centerPlans';
import {planDeleteSelection} from './selectionPlans';
import {preservesOpaqueConnectors} from './opaqueConnectors';
import type {HistoryPanelProps,HistoryRowRequest} from './emm-ui/history-panel-types';
import type { OriginalTemplate } from './emm-ui/types';
import {planNodeResource} from './nodeResourcePlans';
import {planNodeNote,verifyNodeNotePlan,type NodeNotePlan} from './nodeNotePlans';
import type {PanelTagAction,NodeNoteAction} from './emm-ui/note-tag-types';
import { connectedVariablePlan } from './variableConnection';
import { planOriginalOutline } from './originalCreation';
import { planAppendNodeBody,planReplaceNodeBody } from './nodeBodyPlans';
import { S, type Lang, type StrKey } from './strings';
import { planAddSiblingBefore, planAddParent, planAddCenter, planAddOutline } from './extendedEdits';
import { readPreferences, planPreferences, PREFERENCE_LAYOUTS, type MapPreferences } from './preferences';
import { builtinTemplates, templateSnapshot, type MapTemplate } from './templates';
import { hasNodeStyle } from './emmBlock';
import { planOriginalStyle, planOriginalAlign, planOriginalLayout, planOriginalTemplate, planOriginalAddChild } from './originalPlans';
import { nodeStyleToCoreStyle, type CoreStyleV03 } from './styleContract';
import type { OriginalPanelCallbacks } from './emm-ui';

import {connectedResourcePlan,type ResourceBridge,type ResourceHost,type ResourceIO,type ResourceIOContext} from './resourceConnection';
export interface Host {
  resources?:ResourceHost;
  lang: Lang;
  title(): string;
  /** Actual file path, not a basename; required for note/tag writes. */
  documentKey?():string;
  /** expected 가 지금 원문과 같을 때만 changes 를 적용한다 */
  write(expected: string, next: string, changes: Change[]): Promise<'ok' | 'conflict'>;
  /** 편집기의 되돌리기를 쓸 수 있으면 true (맵 편집도 편집기 기록에 들어 있다) */
  undo?(): boolean | Promise<boolean>;
  redo?(): boolean | Promise<boolean>;
  /** 이 파일의 글 편집기 되돌리기를 지금 사용할 수 있는지 (함수 존재 여부와 다르다) */
  hasEditorHistory?(): boolean;
  jump(line: number): void;
  /** Reveal the paired Markdown source without activating/focusing its pane. */
  followSource?(expected:string,position:{line:number;ch:number}):void;
  renderMarkdown(el: HTMLElement, md: string): void;
  notice(msg: string): void;
  layoutChanged?(l: LayoutType): void;
  icon?: (el: HTMLElement, name: string) => void;
  save?(): Promise<void>;
  view?(mode: 'map' | 'split' | 'outline'): void;
  templates?(): MapTemplate[];
  storeTemplate?(template: MapTemplate): Promise<void>;
  removeTemplate?(id: string): Promise<void>;
}

const FOLLOW_DELAY_MS = 1500;
const HISTORY_MAX = 50;
interface DocumentBoundary {key:string|undefined;epoch:number|undefined}
interface PendingWrite {file:DocumentBoundary; source:Model; next:string; echo?:Model; invalid:boolean}
/** -1 means ambiguous; never rebind to the first equal title during reparse. */
function pathOwners(m:Model){const owners=new Map<string,number>();for(const f of m.flat)owners.set(f.path,owners.has(f.path)?-1:f.idx);return owners;}

export class MapController {
  model: Model | null = null;
  renderer: MapRenderer;
  layout: LayoutType;
  private defaultNames?: DefaultNodeNames;
  private selectedPath: string | null = null;
  private selectedIdx: number | null = null;
  private selectionModel:Model|null=null;
  private group?:{source:Model;indices:number[];primary:number};
  private hist: { before: string; after: string }[] = [];
  private redoStack: { before: string; after: string }[] = [];
  private followBase: Model | null = null;
  private followTimer = 0;
  private busy = false;
  private historyMode: 'editor' | 'local' | null = null;
  private originalQueue: Array<(m:Model)=>PlanResult> = [];
  private originalRunning = false;
  private destroyed = false;
  private loadedDocument:string|undefined;
  private observedHistory?:SessionHistory;
  private resourceDocumentEpoch=0;
  private pendingWrite?:PendingWrite;
  private fileBoundary():DocumentBoundary {return {key:this.loadedDocument,epoch:this.resourceDocumentEpoch};}
  private sameFile(f:DocumentBoundary):boolean {
    return !this.destroyed && f.epoch===this.resourceDocumentEpoch && f.key===this.loadedDocument &&
      (!this.host.documentKey || (!!f.key && this.host.documentKey()===f.key));
  }
  private writeCurrent(w:PendingWrite):boolean {
    return !w.invalid && this.sameFile(w.file) && (this.model===w.source || (!!w.echo && this.model===w.echo));
  }
  private styleBrush: {style:CoreStyleV03;align?:'left'|'center'|'right'} | null = null;

  constructor(container: HTMLElement, private host: Host, layout: LayoutType = 'radial-bidirectional') {
    this.layout = layout;
    this.renderer = new MapRenderer(container, {
      lang: host.lang,
      icon: host.icon,
      templates: () => [...builtinTemplates(host.lang), ...(host.templates?.() ?? [])],
      originalCallbacks: this.originalCallbacks(),
      events: {
        documentKey:()=>this.loadedDocument,
        isCurrentModel:m=>this.model===m&&!this.destroyed&&this.sameFile(this.fileBoundary()),
        select: (i) => this.select(i),
        searchSelect: (i) => this.select(i, false),
        selectMany:(source,indices,primary)=>this.selectMany(source,indices,primary),
        removeMany:(source,indices)=>{void this.removeMany(source,indices);},
        resources:this.resourceBridge(),
        history:m=>this.historyContext(m),
        historyVersion:()=>this.sameFile(this.fileBoundary())?this.observedHistory?.versionNumber??null:null,
        writeTag:(m,i,a)=>this.commitNoteTag(m,i,a),
        writeNote:(m,i,a)=>this.commitNoteTag(m,i,a),

        clearStyleBrush:()=>{this.styleBrush=null;},
        writeVariables: (snapshot,next) => this.commitVariableDialog(snapshot,next),
        rename: (i, t) => {void this.runNamedPlan(this.model && planRename(this.model, i, t), [{text:t}]);},
        addChild: (i,side) => {void this.addDefault((m,name)=>planOriginalAddChild(m,i,name,side));},
        addSibling: (i) => {void this.addDefault((m,name)=>planAddSibling(m,i,name));},
        remove: (i) => {void this.removeOne(i);},
        move: (i, t) => {void this.runPlan(this.model && planMove(this.model, i, t));},
        reorder: (i, d) => {void this.runPlan(this.model && planReorder(this.model, i, d));},
        toggleCollapse: (i) => {
          const m = this.model;
          if (m) void this.runPlan(planStyle(m, i, { collapsed: !m.styles.get(m.flat[i].path)?.collapsed }));
        },
        color: (i, c) => {void this.runPlan(this.model && planStyle(this.model, i, c ? { color: c } : null));},
        attachOrphan: (i, k) => {void this.runPlan(this.model && planAttachStyle(this.model, i, k));},
        dropOrphan: (k) => {void this.runPlan(this.model && planDropStyle(this.model, k));},
        showNote: (i) => this.showNote(i),
        jump: (i) => { if(!this.sameFile(this.fileBoundary()))return;const f = this.model?.flat[i]; if (f && f.line >= 0) host.jump(f.line); },
        undo: () => void this.undo(),
        redo: () => void this.redo(),
        layout: (l) => void this.changePreferences({ layout: l }),
        preferences: (p) => void this.changePreferences(p), nodeLayout: (l) => void this.changeNodeLayout(l),
        addBefore: (i) => {void this.addDefault((m,name)=>planAddSiblingBefore(m,i,name));},
        addParent: (i) => {void this.addDefault((m,name)=>planAddParent(m,i,name));},
        addCenter: (title) => {void this.runNamedPlan(this.model && planAddCenter(this.model, title), [{text:title}]);},
        promoteCenter: i => {void this.runPlan(this.model && planPromoteToCenter(this.model,i));},
        mergeCenters: i => {void this.runPlan(this.model && planMergeCentersInto(this.model,i));},
        addOutline: (i, items) => {void this.runNamedPlan(this.model && planAddOutline(this.model, i, items), items);},
        originalOutline: async(i,items,calendar,expected)=>{const ok=await this.commitDialog(expected,m=>planOriginalOutline(m,i,items,calendar));if(ok)this.defaultNames?.observeItems(items);return ok;},
        appendBody: (i,body,expected)=>this.commitDialog(expected,m=>planAppendNodeBody(m,i,body)),
        replaceBody:(i,text,expected)=>this.commitDialog(expected,m=>planReplaceNodeBody(m,i,text)),
        foldScope: (v) => void this.foldScope(v), template: (id) => void this.applyTemplate(id),
        saveTemplate: (name) => void this.saveTemplate(name), deleteTemplate: (id) => void this.deleteTemplate(id),
        copyStyle: () => this.copyStyle(),
        save: () => void this.save(), view: (mode) => host.view?.(mode),
      },
    });
  }

  private async runNamedPlan(p:PlanResult|null, items: Parameters<DefaultNodeNames['observeItems']>[0]):Promise<void> {
    await this.runPlan(p,{confirmed:()=>this.defaultNames?.observeItems(items)});
  }
  private async addDefault(make:(m:Model,name:string)=>PlanResult):Promise<void> {
    const m=this.model;if(!m?.editable||this.busy||!this.sameFile(this.fileBoundary()))return;
    const names=this.defaultNames??=new DefaultNodeNames();
    const name=names.peek(S(this.host.lang,'newItem'));
    await this.runNamedPlan(make(m,name),[{text:name}]);
  }

  destroy(): void {
    this.observedHistory?.clear();
    this.destroyed=true;this.originalQueue=[];this.pendingPreferences=null;this.styleBrush=null;
    window.clearTimeout(this.followTimer);
    this.renderer.destroy();
  }

  /** Read-side context captures both the file and this particular model. Opening,
   * previewing and refreshing only consult memory, never Host.write or setText. */
  private historyContext(source:Model|null):Omit<HistoryPanelProps,'t'>|null {
    const history=this.observedHistory, capture=history?.capture();
    if(!history||!capture||this.destroyed||this.loadedDocument!==capture.documentKey||this.host.documentKey?.()!==capture.documentKey||source!==this.model)return null;
    const current=(req:{documentKey:string;revision:string|number},write:boolean)=>!this.destroyed && this.model===source &&
      req.documentKey===capture.documentKey && req.revision===capture.revision && this.loadedDocument===req.documentKey &&
      this.host.documentKey?.()===req.documentKey && history.isCurrent(req) && (!write || !!source?.editable);
    return {...capture,rows:history.rows(capture),loading:false,readOnly:!source?.editable,isCurrent:current,
      onPreview:async req=>req.isCurrent()&&current(req,false)?history.preview(req,req.rowId):false,
      onRefresh:async req=>{if(!req.isCurrent()||!current(req,false))return false;this.render();return current(req,false);},
      onRestore:async req=>!!source&&current(req,true)&&this.restoreHistory(source,req)};
  }

  /** Whole-document replacement intentionally does not use verifyPlan: restoring
   * a historical source may add/remove nodes, notes and metadata. Authorization
   * is an observed row of this file plus an explicit confirm and exact source CAS. */
  private async restoreHistory(source:Model,req:HistoryRowRequest):Promise<boolean> {
    const history=this.observedHistory,key=req.documentKey,epoch=this.resourceDocumentEpoch;
    const sameFile=()=>!this.destroyed&&!!key&&this.loadedDocument===key&&this.host.documentKey?.()===key&&this.resourceDocumentEpoch===epoch;
    const before=()=>sameFile()&&this.model===source&&source.editable&&!!history?.isCurrent(req)&&req.isCurrent();
    if(!history||this.busy||!before())return false;
    const result=history.restoreIntent(req,req.rowId,source.text,!source.editable);if(!result.ok)return false;
    const intent=result.intent, target=buildModel(intent.next,this.host.title());
    if(!target?.editable||target.text!==intent.next||source.text!==intent.expected||!before())return false;
    const mode=this.syncHistoryMode();
    this.busy=true;
    try {
      const ok=await this.host.write(intent.expected,intent.next,[diffChange(intent.expected,intent.next)]);
      if(ok!=='ok'||!sameFile())return false;
      // The editor may have already echoed this write. Never install its result
      // over a different update, even an ABA revision or a same-basename note.
      if(this.model===source){
        if(!source.editable||!history.isCurrent(req)||source.text!==intent.expected)return false;
        this.setText(intent.next,true);
      }
      const applied=this.model;
      if(!sameFile()||!applied?.editable||applied.text!==target.text||!history.recordRestored(intent,{documentKey:key,text:applied.text},Date.now()))return false;
      if(mode==='local'&&this.syncHistoryMode()==='local'){
        this.hist.push({before:intent.expected,after:intent.next});if(this.hist.length>HISTORY_MAX)this.hist.shift();this.redoStack=[];
      }
      // A pending legacy path-follow plan predates this explicit whole-file undo.
      if(this.followBase){window.clearTimeout(this.followTimer);this.followBase=null;}
      return true;
    }catch{return false;}finally{this.busy=false;}
  }

  private async commitDialog(expected:string,make:(m:Model)=>PlanResult):Promise<boolean> {
    const m=this.model;if(this.destroyed||this.busy||!m||m.text!==expected)return false;
    let confirmed=false;await this.runPlan(make(m),{confirmed:()=>{confirmed=true;}});return confirmed;
  }

  private async commitVariableDialog(snapshot:Parameters<typeof connectedVariablePlan>[1],next:Parameters<typeof connectedVariablePlan>[2]):Promise<boolean> {
    const key=this.host.documentKey?.(),m=this.model;
    if(!key||key!==this.loadedDocument||!m||m!==snapshot.source||!m.editable||this.destroyed||this.busy)return false;
    let ok=false;await this.runPlan(connectedVariablePlan(m,snapshot,next),{documentKey:key,confirmed:()=>{ok=true;}});return ok;
  }
  private async commitNoteTag(source:Model,i:number,action:PanelTagAction|NodeNoteAction):Promise<boolean> {
    const key=this.host.documentKey?.();
    if(!key||key!==this.loadedDocument||source!==this.model||!source.editable||this.destroyed||this.busy)return false;
    const tag=action.kind.startsWith('tag-');
    const p=tag?planNodeResource(source,i,action as PanelTagAction):planNodeNote(source,i,action as NodeNoteAction);
    if('refuse' in p)return false;
    let ok=false; await this.runPlan(p,{notePlan:tag?undefined:p as NodeNotePlan,documentKey:key,confirmed:()=>{ok=true;}});return ok;
  }

  private resourceBridge():ResourceBridge {
    const active=(m:Model)=>!this.destroyed && this.model===m && !!this.loadedDocument && this.host.documentKey?.()===this.loadedDocument;
    const capabilities=()=>{const h=this.host.resources;return Object.fromEntries((['files','paste','newMd','open','copy','download'] as ResourceIO[]).map(k=>[k,typeof h?.[k]==='function'?(h.capabilities?.[k]??true):false]));};
    const write=async(s:Parameters<ResourceBridge['write']>[0],i:number,a:Parameters<ResourceBridge['write']>[2],accept?:(receipt:Model)=>void)=>{
      if(!active(s.source)||!s.source.editable||this.selectedIdx!==i||this.busy)return false;
      const p=connectedResourcePlan(s,i,a,()=>this.renderer.element.ownerDocument.defaultView?.crypto.randomUUID()??'');
      if('refuse' in p)return false;let ok=false;
      await this.runPlan(p,{documentKey:this.loadedDocument,resourceSource:s.source,confirmed:()=>{const receipt=this.model;if(receipt&&this.host.documentKey?.()===this.loadedDocument){ok=true;accept?.(receipt);}}});return ok;
    };
    return {active,capabilities,write,io:async(s,i,kind,doc,r,live,report)=>{
      const h=this.host.resources,key=this.loadedDocument,attach=r.op==='files'||r.op==='newMd'||(r.op==='paste'&&kind==='attach'),writes=attach||r.op==='paste';
      let model=s.source,ended=false,committed=false,attempted=false;
      const current=()=>!ended&&live()&&active(model)&&this.loadedDocument===key&&(!writes||(model.editable&&this.selectedIdx===i))&&capabilities()[r.op]===true;
      if(!h||!key||!current()||!s.source.flat[i]||('row' in r&&(!s.rows.includes(r.row)||s.byId.get(r.row.nodeId)!==i)))return false;
      const node=s.source.flat[i],nodeId=JSON.stringify([i,node.path]);
      const eligible=(items:Parameters<NonNullable<ResourceIOContext['commitReferences']>>[0])=>attach&&!attempted&&!this.busy&&model===s.source&&current()&&Array.isArray(items)&&items.length>0&&items.every(a=>a && (a.kind==='md'||/\.(md|markdown)$/i.test(a.path))===(kind==='md'));
      const canCommitReferences:NonNullable<ResourceIOContext['canCommitReferences']>=items=>{
        if(!eligible(items))return false;
        // The batch planner validates its bounded metadata edit with verifyPlan before returning.
        return !('refuse' in connectedResourcePlan(s,i,{kind:'batch',items},()=>''));
      };
      const ctx:ResourceIOContext={canCommitReferences,documentKey:key,ownerDocument:doc,ownerPath:node.path,nodeId,nodeText:node.node.text,isCurrent:current,
        progress:(name,loaded,total)=>{if(current() && attach && kind!=='link' && Number.isFinite(loaded)&&loaded>=0 && (total===undefined||Number.isFinite(total)&&total>=loaded))report({kind,nodeId,name,loaded,total});},
        commitReferences:async items=>{if(!eligible(items))return false;
          attempted=true;committed=await write(s,i,{kind:'batch',items},receipt=>{model=receipt;});return committed&&current();}};
      try {let ok:boolean|undefined;
        switch(r.op){case 'files':if(kind==='link')return false;ok=await h.files?.(ctx,kind,r.files);break;case 'newMd':if(kind!=='md')return false;ok=await h.newMd?.(ctx);break;case 'paste':if(r.request.kind!==kind||r.request.nodeId!==nodeId||r.request.ownerDocument!==doc)return false;ok=await h.paste?.(ctx,r.request);break;case 'open':ok=await h.open?.(ctx,r.row);break;case 'copy':ok=await h.copy?.(ctx,r.row);break;case 'download':ok=await h.download?.(ctx,r.row);break;}
        return ok===true&&current()&&(!attach||committed);
      }finally{ended=true;if(live())report(null);}
    }};
  }

  private originalCallbacks(): OriginalPanelCallbacks {
    const settings=(transform:(current:MapPreferences['settings'])=>MapPreferences['settings'])=>this.queueOriginal(m=>planPreferences(m,{layout:this.layout,settings:transform(readPreferences(m).settings)}));
    return {
// eslint-disable-next-line no-control-regex -- aborts icon writes that contain control characters
      setNodeIcon:(id,icon)=>this.queueOriginalIds([id],(m,live)=>icon!==undefined&&(typeof icon!=='string'||!icon||icon.length>64||/[\x00-\x1f\x7f]/.test(icon))?{refuse:'kind'}:planStyle(m,m.byId.get(live[0])!,{icon})),
      setNodeIconSide:(id,iconSide)=>this.queueOriginalIds([id],(m,live)=>iconSide==='left'||iconSide==='right'?planStyle(m,m.byId.get(live[0])!,{iconSide}):{refuse:'kind'}),
      updateNodesStyle:(ids,patch)=>this.queueOriginalIds(ids,(m,live)=>planOriginalStyle(m,live,patch)),
      updateNodesTextAlign:(ids,align)=>this.queueOriginalIds(ids,(m,live)=>planOriginalAlign(m,live,align)),
      updateNodesLayoutType:(ids,layout,includeChildren)=>this.queueOriginalIds(ids,(m,live)=>planOriginalLayout(m,live,layout,includeChildren,this.layout)),
      // Obsidian supports automatic layouts only; retain legacy metadata without editing it.
      setCanvasMode:()=>{},
      setSpacing:patch=>void this.changePreferences(patch),
      setNoteFont:patch=>settings(s=>({...s,noteFont:{...s.noteFont,...patch}})),
      updateLevelFont:(level,patch)=>settings(s=>{const a=Array.from({length:5},(_,i)=>({...s.levelFonts?.[i]}));if(level>=0&&level<5)a[level]={...a[level],...patch};return {...s,levelFonts:a};}),
      resetLevelFonts:()=>settings(s=>({...s,levelFonts:[{},{},{},{},{}]})),
      setLevelLayout:(level,layout)=>settings(s=>{const a=Array.from({length:5},(_,i)=>s.levelLayouts?.[i]??null);if(level>=0&&level<5)a[level]=layout;return {...s,levelLayouts:a};}),
      setLevelShape:(level,shape)=>settings(s=>{const a=Array.from({length:5},(_,i)=>s.levelShapes?.[i]??null);if(level>=0&&level<5)a[level]=shape;return {...s,levelShapes:a};}),
      registerTemplate:name=>void this.saveTemplate(name),
      applyTemplate:template=>this.queueOriginal(m=>planOriginalTemplate(m,template)),
      removeTemplate:id=>void this.deleteTemplate(id),
    };
  }
  private queueOriginalIds(ids:string[],make:(m:Model,ids:string[])=>PlanResult): void {
    const source=this.model;if(!source||!ids.length)return;
    const owners=ids.map(id=>id==='root'?source.flat.find(f=>f.parent<0):source.flat[source.byId.get(id)??-1]);
    // All style records are path-keyed. A shared path cannot own a private style.
    const initial=pathOwners(source);if(owners.some(f=>!f||initial.get(f.path)!==f.idx))return;
    this.queueOriginal(m=>{const paths=m===source?initial:pathOwners(m);const live=owners.map(f=>m.flat[paths.get(f!.path)??-1]?.node.id);return live.some(id=>!id)?{refuse:'verify'}:make(m,live);});
  }
  private queueOriginal(make:(m:Model)=>PlanResult): void {
    const file=this.fileBoundary();if(!this.sameFile(file))return;this.originalQueue.push(m=>this.sameFile(file)?make(m):{refuse:'nochange'});if(this.originalRunning)return;this.originalRunning=true;
    void (async()=>{try{while(!this.destroyed&&this.originalQueue.length){
      let tries=0;while(this.busy&&tries++<200)await new Promise<void>(r=>window.setTimeout(r,10));
      if(this.destroyed||!this.originalQueue.length)break;
      if(this.busy){this.originalQueue=[];this.host.notice('저장 중입니다. 잠시 후 다시 조절하세요.');break;}
      const next=this.originalQueue.shift()!;if(this.model)await this.runPlan(next(this.model));
    }}catch{if(!this.destroyed)this.host.notice('편집 내용을 적용하지 못했습니다. 원문을 확인하세요.');}finally{this.originalRunning=false;}})();
  }
  private copyStyle(): void {
    const m=this.model,i=this.selectedIdx;if(!m||i===null||!m.editable)return;
    if(this.styleBrush){this.styleBrush=null;this.host.notice('스타일 복사를 취소했습니다.');return;}
    const core=nodeStyleToCoreStyle(m.styles.get(m.flat[i].path)??{});
    const keys=['shapeType','fillColor','borderColor','borderStyle','textColor','fontSize','fontFamily','padding','fontWeight','fontStyle','strike','underline','highlight'] as const;
    this.styleBrush={style:Object.fromEntries(keys.map(k=>[k,core.style[k]])),align:core.textAlign};
    this.host.notice('스타일을 적용할 노드를 선택하세요. 스타일 복사를 다시 누르면 취소합니다.');
  }
  setLayout(l: LayoutType): void {
    this.layout = l;
    this.render();
  }

  /** 편집창 열기/닫기로 기록 경로가 바뀌면 이전 경로의 기록을 재사용하지 않는다. */
  private syncHistoryMode(): 'editor' | 'local' {
    const mode = (this.host.hasEditorHistory?.() ?? !!this.host.undo) ? 'editor' : 'local';
    if (this.historyMode !== null && this.historyMode !== mode) {
      this.hist = [];
      this.redoStack = [];
    }
    this.historyMode = mode;
    return mode;
  }

  /** 글이 바뀌었다 (편집기 타이핑 · 파일 변경 · 우리가 쓴 것) */
  setText(text: string, own = false): void {
    if(this.destroyed)return;
    this.syncHistoryMode();
    const key=this.host.documentKey?.();
    const documentChanged=key!==this.loadedDocument;
    if(documentChanged){this.defaultNames=new DefaultNodeNames();}
    if(key!==this.loadedDocument){this.observedHistory?.clear();this.resourceDocumentEpoch=(this.resourceDocumentEpoch??0)+1;this.loadedDocument=key;this.pendingPreferences=null;this.originalQueue=[];this.styleBrush=null;this.renderer.resetNoteTags?.();this.hist=[];this.redoStack=[];this.selectedPath=null;this.selectedIdx=null;this.group=undefined;this.selectionModel=null;this.model=null;window.clearTimeout(this.followTimer);this.followBase=null;}
    if (this.model && text === this.model.text) return;
    const prev = this.model;
    const m = buildModel(text, this.host.title());

    if(key)(this.observedHistory??=new SessionHistory()).observe(key,text,Date.now());
    const w=this.pendingWrite;
    const ownEcho=!!w && !w.invalid && this.sameFile(w.file) && prev===w.source && text===w.next && !!m;
    // Existing external source is parsed anyway; own structural/style edits never scan it for names.
    if(m && (documentChanged || !this.defaultNames || (!own && !ownEcho))){
      const names=this.defaultNames??=new DefaultNodeNames();
      for(const f of m.flat)names.observe(f.node.text);
    }
    if(w){if(ownEcho && m)w.echo=m;else w.invalid=true;}
    if (!own && !ownEcho) {
      // 바깥에서 고쳤다 — 맵 쪽 되돌리기 기록은 더는 맞지 않는다
      const top = this.hist[this.hist.length - 1];
      if (!top || top.after !== text) { this.hist = []; this.redoStack = []; }
      this.watchRenames(prev, m);
    }
    this.model = m;
    if (m?.emm && m.lines.slice(m.emm.open + 1, m.emm.close >= 0 ? m.emm.close : m.lines.length).some(l => /^(levels|template|obsidian):/.test(l))) {
      this.layout = readPreferences(m).layout;
      this.host.layoutChanged?.(this.layout);
    }
    this.render();
  }

  private pendingPreferences: Partial<MapPreferences> | null = null;
  private preferencesRunning = false;
  private async changePreferences(patch: Partial<MapPreferences>): Promise<void> {
    if (!this.model || !this.sameFile(this.fileBoundary())) return;
    const queued=this.pendingPreferences;
    const desiredLayout=queued?.layout??this.layout;
    if(!('layout' in patch)&&desiredLayout&&desiredLayout!==readPreferences(this.model).layout)patch={...patch,layout:desiredLayout};
    this.pendingPreferences={...queued,...patch};
    if(queued?.settings&&patch.settings)this.pendingPreferences.settings={...queued.settings,...patch.settings,...(queued.settings.noteFont&&patch.settings.noteFont?{noteFont:{...queued.settings.noteFont,...patch.settings.noteFont}}:{})};
    if(this.preferencesRunning)return;
    this.preferencesRunning=true;
    try{
      while(!this.destroyed&&this.pendingPreferences&&this.model){
        let n=0;while(this.busy&&n++<100)await new Promise<void>(r=>window.setTimeout(r,10));
        if(this.destroyed){this.pendingPreferences=null;break;}
        if(this.busy){this.pendingPreferences=null;this.host.notice(this.host.lang==='ko'?'저장 중입니다. 잠시 후 다시 조절하세요.':'Still saving. Adjust again shortly.');break;}
        const next=this.pendingPreferences;this.pendingPreferences=null;if(!next)continue;
        const plan=planPreferences(this.model,next);
        if('refuse' in plan&&plan.refuse==='nochange'&&next.layout&&this.layout!==next.layout){this.layout=next.layout;this.host.layoutChanged?.(this.layout);this.render();}
        await this.runPlan(plan);
      }
    }finally{this.preferencesRunning=false;}
  }

  private async changeNodeLayout(layout: LayoutType | null): Promise<void> {
    const m=this.model,i=this.selectedIdx;if(!m)return;
    if(layout!==null&&!PREFERENCE_LAYOUTS.includes(layout))return;
    if(i===null||i===0){if(layout)await this.changePreferences({layout});return;}
    if(m.flat[i].depth>0 && layout && ['radial-bidirectional','tree-down','kanban'].includes(layout)){this.host.notice(this.host.lang==='ko'?'이 레이아웃은 맵 전체에만 적용합니다.':'This layout applies to the whole map only.');return;}
    await this.runPlan(planStyle(m,i,{layout:layout??undefined}));
  }

  private async foldScope(collapsed:boolean):Promise<void>{
    const m=this.model;if(!m||!m.editable)return;
    const i=this.selectedIdx,all=i===null||m.flat[i].parent<0,next=new Map(m.styles);
    const under=(idx:number)=>{for(let p=idx;p>=0;p=m.flat[p].parent)if(p===i)return true;return false;};
    for(const f of m.flat){if(!f.children.length||(collapsed&&f.depth===0)||!all&&!under(f.idx))continue;const st={...(next.get(f.path)??{})};if(collapsed)st.collapsed=true;else delete st.collapsed;if(hasNodeStyle(st))next.set(f.path,st);else next.delete(f.path);}
    const change=restyleChange(m,next);if(change)await this.runPlan({changes:[change],expect:null,expectStyles:next});
  }

  private async applyTemplate(id:string):Promise<void>{
    const m=this.model;if(!m)return;
    const tpl=[...builtinTemplates(this.host.lang),...(this.host.templates?.()??[])].find(t=>t.id===id);if(!tpl)return;
    const p=planPreferences(m,{...tpl.preferences,template:tpl.id});if('refuse' in p){await this.runPlan(p);return;}
    const next=new Map(m.styles);for(const [key,value]of next){if(value.layout){const n={...value};delete n.layout;if(hasNodeStyle(n))next.set(key,n);else next.delete(key);}}
    const styleChange=restyleChange(m,next);
    await this.runPlan({...p,changes:styleChange?[...p.changes,styleChange]:p.changes,expectStyles:next});
  }

  private async saveTemplate(name:string):Promise<void>{
    if(!this.model||!name.trim()||!this.host.storeTemplate)return;
    try{
      const tpl=templateSnapshot(name,{...readPreferences(this.model),layout:this.layout});
      type TplNode={id:string;text:string;style?:object;textAlign?:unknown;layoutType?:unknown;children?:TplNode[]};
      const clean=(node:TplNode):TplNode=>({id:node.id,text:'',...(node.style?{style:{...node.style}}:{}),...(node.textAlign?{textAlign:node.textAlign}:{}),...(node.layoutType?{layoutType:node.layoutType}:{}),...(node.children?{children:node.children.map(clean)}:{})});
      const map=this.model.map;
      tpl.original={id:tpl.id,name:tpl.name,map:{title:tpl.name,root:clean(map.root) as OriginalTemplate['map']['root'],branches:map.branches.map(clean) as OriginalTemplate['map']['branches'],settings:structuredClone(map.settings??{})},editor:{layoutType:this.layout,spacingX:readPreferences(this.model).spacingX,spacingY:readPreferences(this.model).spacingY}};
      await this.host.storeTemplate(tpl);this.renderer.openEditorPanel('templates');
    }

    catch{this.host.notice(this.host.lang==='ko'?'템플릿 저장에 실패했습니다.':'Could not save template.');}
  }
  private async deleteTemplate(id:string):Promise<void>{
    if(!id.startsWith('user-')||!this.host.removeTemplate)return;
    try{await this.host.removeTemplate(id);this.renderer.openEditorPanel('templates');}catch{this.host.notice(this.host.lang==='ko'?'템플릿 삭제에 실패했습니다.':'Could not remove template.');}
  }
  private async save():Promise<void>{
    for(let n=0;this.busy&&n<100;n++)await new Promise<void>(r=>window.setTimeout(r,10));
    if(this.busy)return;
    try{await this.host.save?.();this.host.notice(this.host.lang==='ko'?'노트에 저장했습니다.':'Saved to the note.');}catch{this.host.notice(this.host.lang==='ko'?'저장하지 못했습니다. 노트를 확인하세요.':'Could not save. Check the note.');}
  }

  /** 글에서 제목을 고치면 잠시 뒤 스타일 주소를 따라 고친다 (설계 §5.2) */
  private watchRenames(prev: Model | null, now: Model | null): void {
    if (!now || !prev || !now.styles.size) return;
    if (!this.followBase) {
      const p = planFollowRenames(prev, now);
      if (!p) return;
      this.followBase = prev;
    }
    window.clearTimeout(this.followTimer);
    this.followTimer = window.setTimeout(() => {
      const base = this.followBase;
      this.followBase = null;
      const cur = this.model;
      if (!base || !cur) return;
      const p = planFollowRenames(base, cur);
      if (p) void this.runPlan(p, { quiet: true, notice: 'followed' });
    }, FOLLOW_DELAY_MS);
  }

  private select(i: number | null, applyBrush = true): boolean {
    if(!this.sameFile(this.fileBoundary())||i!==null&&(!Number.isInteger(i)||!this.model?.flat[i]))return false;
    if(applyBrush&&this.styleBrush&&i!==null&&this.model?.flat[i]){const brush=this.styleBrush,id=this.model.flat[i].node.id;this.styleBrush=null;this.queueOriginalIds([id],(m,live)=>planOriginalStyle(m,live,brush.style,brush.align));}
    this.group=undefined;this.selectedIdx = i;this.selectionModel=this.model;
    this.selectedPath = i === null || !this.model ? null : this.model.flat[i]?.path ?? null;
    this.render();
    if (i !== null) {this.renderer.reveal(i);this.followSelectedSource();}
    return true;
  }

  private followSelectedSource():void {
    const m=this.model,i=this.selectedIdx;
    if(!m||i===null||!this.sameFile(this.fileBoundary()))return;
    const pos=sourcePosition(m,i);if(pos)this.host.followSource?.(m.text,pos);
  }

  /** Cursor navigation is read-only, bypasses brushes and never echoes to Markdown. */
  followEditorPosition(expected:string,line:number):boolean {
    const m=this.model;
    if(!m||m.text!==expected||this.busy||!this.sameFile(this.fileBoundary()))return false;
    const i=nodeAtSourceLine(m,line);if(i===null)return false;
    if(!this.renderer.prepareSourceSelection(m,i))return false;
    this.styleBrush=null;this.group=undefined;this.selectionModel=m;this.selectedIdx=i;this.selectedPath=m.flat[i].path;
    this.render();this.renderer.reveal(i);return true;
  }

  private currentSelectionSource(source:Model):boolean {
    return this.model===source&&source.editable&&!!this.loadedDocument&&!!this.host.documentKey&&this.sameFile(this.fileBoundary());
  }
  private selectMany(source:Model,indices:readonly number[],primary?:number|null):boolean {
    if(!this.currentSelectionSource(source))return false;
    const unique=[...new Set(indices)];if(unique.some(i=>!Number.isInteger(i)||!source.flat[i])||primary!=null&&!unique.includes(primary))return false;
    const i=primary??unique[0]??null;
    this.group=unique.length>1&&i!==null?{source,indices:unique,primary:i}:undefined;
    this.selectionModel=source;this.selectedIdx=i;this.selectedPath=i===null?null:source.flat[i].path;
    this.render();this.followSelectedSource();return true; // Area selection never recenters the map.
  }
  private removeOne(i:number):Promise<void> {
    if(this.group)return Promise.resolve(); // A legacy single-index event is never authority to delete a group or just its primary.
    return this.runPlan(this.model&&planDelete(this.model,i));
  }
  private async removeMany(source:Model,indices:readonly number[]):Promise<void> {
    const g=this.group;if(!this.currentSelectionSource(source)||!g||g.source!==source||this.busy)return;
    const requested=new Set(indices);if(requested.size!==g.indices.length||!g.indices.every(i=>requested.has(i)))return;
    await this.runPlan(planDeleteSelection(source,g.indices),{documentKey:this.loadedDocument,resourceSource:source});
  }

  private orphans(m: Model): string[] {
    const paths = new Set(m.flat.map((f) => f.path));
    return [...m.styles.entries()].filter(([k, v]) => hasNodeStyle(v) && !paths.has(k)).map(([k]) => k);
  }

  startRename(): void {
    if (!this.busy && this.model?.editable && this.selectedIdx !== null) this.renderer.startEdit(this.selectedIdx);
  }

  render(): void {
    const m = this.model;
    let sel: number | null = null;
    let g=this.group;
    if(g&&m!==g.source){
      const old=g.source,initial=pathOwners(old),next=m&&pathOwners(m),indices:number[]=[];
      for(const i of g.indices){const path=old.flat[i].path,j=next?.get(path);if(initial.get(path)!==i||j===undefined||j<0)break;indices.push(j);}
      if(m&&indices.length===g.indices.length){this.group=g={source:m,primary:indices[g.indices.indexOf(g.primary)],indices};}
      else {this.group=g=undefined;this.selectedPath=null;}
    }
    if(g){sel=g.primary;this.selectedPath=g.source.flat[sel].path;}
    else if (m && this.selectedPath) {
      if(this.selectionModel===m&&this.selectedIdx!==null&&m.flat[this.selectedIdx]?.path===this.selectedPath)sel=this.selectedIdx;
      else {const path=this.selectedPath,old=this.selectionModel;const ambiguousOld=old&&this.selectedIdx!=null&&old.flat[this.selectedIdx]?.path===path&&pathOwners(old).get(path)!==this.selectedIdx;
        const idx=pathOwners(m).get(path);sel=!ambiguousOld&&idx!==undefined&&idx>=0?idx:null;}
    }
    this.selectedIdx = sel;this.selectionModel=m;if(sel===null)this.selectedPath=null;
    this.renderer.render({ model: m, layout: this.layout, selected: sel, selectedIndices:g?[...g.indices]:sel===null?[]:[sel], orphans: m ? this.orphans(m) : [], readOnly: !m || !m.editable });
  }

  private showNote(i: number): void {
    const m = this.model;
    if (!m) return;
    const md = noteSource(m, m.flat[i]);
    this.renderer.showNote(i, (body) => this.host.renderMarkdown(body, md));
  }

  async runPlan(p: PlanResult | null, opt: { quiet?: boolean; notice?: StrKey; confirmed?:()=>void; notePlan?:NodeNotePlan; documentKey?:string; resourceSource?:Model } = {}): Promise<void> {
    const m = this.model;
    const file=this.fileBoundary();
    if (!m?.editable || !p || this.busy || !this.sameFile(file) || (opt.resourceSource && opt.resourceSource!==m)) return;
    const L = this.host.lang;
    if ('refuse' in p) {
      if (!opt.quiet && p.refuse !== 'nochange') this.host.notice(S(L, `refuse_${p.refuse}` as StrKey));
      return;
    }
    if(opt.documentKey && (this.host.documentKey?.()!==opt.documentKey || this.loadedDocument!==opt.documentKey || !m.editable))return;
    const v = opt.notePlan===p ? verifyNodeNotePlan(m,opt.notePlan,!m.editable) : verifyPlan(m, p);
    if (!v.ok) {
      if (!opt.quiet) this.host.notice(S(L, 'refuse_verify'));
      return;
    }
    if(!preservesOpaqueConnectors(m.text,v.text)){if(!opt.quiet)this.host.notice(L==='ko'?'지원하지 않는 연결선 메타데이터가 바뀌는 작업은 저장하지 않습니다.':'Unsupported connector metadata must remain unchanged.');return;}
    const historyMode = this.syncHistoryMode();
    const focused=this.renderer.element?.ownerDocument.activeElement as HTMLElement|null;
    const keepFocus=!!focused&&this.renderer.element.contains(focused)&&!!focused.closest('.emm-chrome-panel');
    const w:PendingWrite={source:m,file,next:v.text,invalid:false};
    if(!this.writeCurrent(w))return;
    this.busy = true;this.pendingWrite=w;
    try {
      const res = await this.host.write(m.text, v.text, p.changes);
      if(!this.writeCurrent(w))return;
      if (res !== 'ok') {
        if (!opt.quiet) this.host.notice(S(L, 'conflict'));
        return;
      }
      if (historyMode === 'local' && this.syncHistoryMode() === 'local') {
        this.hist.push({ before: m.text, after: v.text });
        if (this.hist.length > HISTORY_MAX) this.hist.shift();
        this.redoStack = [];
      }
      this.selectedPath = focusPath(m, v.model, p) ?? this.selectedPath;
      if(this.model===m)this.setText(v.text,true);else this.render();
      if(!this.writeCurrent(w)||this.model?.text!==v.text)return;
      opt.confirmed?.();
      this.followSelectedSource();
      if (opt.notice) this.host.notice(S(L, opt.notice));
      // An asynchronous save must not steal focus back from the paired editor.
      const owner=this.renderer.element?.ownerDocument,active=owner?.activeElement;
      const canFocus=!owner||!active||active===owner.body||!!this.renderer.element?.contains(active);
      if (canFocus && p.editNew && this.model && this.selectedPath) {
        const ni = this.model.flat.findIndex((f) => f.path === this.selectedPath);
        if (ni >= 0) this.renderer.startEdit(ni);
      } else if(canFocus&&keepFocus&&focused?.isConnected) focused.focus({preventScroll:true});
      else if(canFocus)this.renderer.focus();
    } finally {
      this.pendingWrite=undefined;this.busy = false;
    }
  }

  async undo():Promise<void> {await this.replay('undo');}
  async redo():Promise<void> {await this.replay('redo');}
  private async replay(direction:'undo'|'redo'):Promise<void> {
    const file=this.fileBoundary(),source=this.model;
    if(this.busy || !source?.editable || !this.sameFile(file))return;
    this.busy=true;
    try {
      const mode=this.syncHistoryMode();
      if(!this.sameFile(file)||this.model!==source)return;
      if(mode==='editor'){
        // Dispatch once to the currently bound editor. The editor owns its new text;
        // never apply or synthesize local history after its callback returns.
        await this.host[direction]?.();return;
      }
      const undo=direction==='undo',stack=undo?this.hist:this.redoStack,top=stack[stack.length-1];
      if(!top)return;
      const expected=undo?top.after:top.before,next=undo?top.before:top.after;
      if(source.text!==expected){stack.length=0;return;}
      const w:PendingWrite={source,file,next,invalid:false};this.pendingWrite=w;
      const result=await this.host.write(expected,next,[diffChange(expected,next)]);
      if(result!=='ok'||!this.writeCurrent(w)||this.syncHistoryMode()!=='local'||stack!==(undo?this.hist:this.redoStack)||top!==stack[stack.length-1])return;
      if(this.model===source)this.setText(next,true);
      if(!this.writeCurrent(w)||this.model?.text!==next||stack!==(undo?this.hist:this.redoStack))return;
      stack.pop();(undo?this.redoStack:this.hist).push(top);
    } finally {this.pendingWrite=undefined;this.busy=false;}
  }
}

/** 적용 뒤 선택할 노드의 주소 */
function focusPath(before: Model, after: Model, p: Plan): string | null {
  if (p.focus?.kind === 'path') return p.focus.path;
  if (p.focus?.kind === 'diff') {
    const a = signature(before), b = signature(after);
    for (let k = 0; k < b.length; k++) if (a[k] !== b[k]) return after.flat[k].path;
    return after.flat[after.flat.length - 1]?.path ?? null;
  }
  return null;
}

/** 두 글의 차이를 바뀐 범위 하나로 (앞뒤 같은 부분은 건드리지 않는다) */
export function diffChange(a: string, b: string): Change {
  let s = 0;
  while (s < a.length && s < b.length && a[s] === b[s]) s++;
  let e = 0;
  while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++;
  return { from: s, to: a.length - e, insert: b.slice(s, b.length - e) };
}

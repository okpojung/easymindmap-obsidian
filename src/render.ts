import {minimapWheelDelta} from './emm-minimap/minimapWheel';
import {coreViewport,hostPanForCore} from './emm-minimap/hostViewport';
// render.ts — 맵 화면 (그리기 + 조작). 'obsidian' 을 import 하지 않는다.
//
// 1단계: 보기 (글이 바뀌면 다시 그림, 노드 누르면 글의 그 줄로)
// 2단계: 맵에서 편집 — 이름 바꾸기 · 추가 · 삭제 · 끌어서 옮기기 · 순서 바꾸기
// 3단계: 색 · 접힘 (emm 블록 nodes:) · 노트 보기 · 끊긴 스타일 다시 붙이기
// 실제로 글을 고치는 일은 controller 가 한다. 이 파일은 사용자의 손짓을 사건으로 넘긴다.
// innerHTML 을 쓰지 않는다 (Obsidian 공식 검사 규칙).

import type { LayoutType } from '@emm/model';
import { computeLayout } from '@/layout/LayoutEngine';
import type { LaidOutNode } from '@/layout/types';
import { buildModel, visibleNoteCount, type Model } from './model';
import { COLOR_HEX, COLOR_NAMES } from './emmBlock';
import { S, type Lang } from './strings';
import { EditorChrome, type PanelKey } from './editorChrome';
import { fillPanel } from './panels';
import { readPreferences, effectiveLayout, PREFERENCE_LAYOUTS, type MapPreferences } from './preferences';
import { setLevelFontConfig, setLevelShapeConfig } from '@/editor/node-renderer/sizeNodeForText';
import { type MapTemplate } from './templates';
import type { OutlineItem } from './extendedEdits';
import { nodeShape } from './shapes';
import { resolveNodeStyle } from './styleRendering';
import {layoutRichBlocks,paintRichBlocks} from './richBlocks';
import { nodeStyleToCoreStyle } from './styleContract';
import { shapeTextBox } from '@/editor/node-renderer/shapeTextBounds';
import { setMeasurementDefaultFont, measureTextBlockMetrics } from '@/layout/textMeasure';
import { projectVariables, variableDisplayModel, type VariableSnapshot } from './variableConnection';
import type { VariableDefinition } from './variablePlans';
import type { VariablesPanelProps } from './emm-ui/variable-types';
import {projectNoteTags,type NoteTagSnapshot} from './noteTagConnection';
import type {NoteTagPanelProps,PanelTagAction,NodeNoteAction} from './emm-ui/note-tag-types';
import {mountNodeNoteDialog} from './noteTagDialogs';
import {projectResources,resourceProps,type ResourceBridge,type ResourceSnapshot} from './resourceConnection';
import type {ResourceKind,ResourceUpload} from './emm-ui/resource-panel-types';
import type {HistoryPanelProps} from './emm-ui/history-panel-types';
import { mountHistoryPanel, mountResourcePanel, mountNoteTagPanel, mountVariablePanel, ORIGINAL_THEMES, mountOriginalPanel, mountOriginalSearch, type OriginalPanelCallbacks, type OriginalPanelContext, type OriginalPanelMount, type OriginalTemplate } from './emm-ui';
import { mountOriginalIndicators, type OriginalIndicatorsMount } from './emm-indicators';
import { mountOriginalCreationDialog } from './emm-ui/creation-dialogs';
import { createIn } from './domFactory';
import {mountOriginalTableDialog} from './emm-ui/table-dialog';
import {mountOriginalCodeDialog} from './emm-ui/code-dialog';
import type {AttachmentTarget} from './emm-chrome/AttachmentMenu';
import {subscribeCodeRender} from './emm-ui/code-render';
import {visibleCodeBlocks,codeBlockMarkdown,replaceVisibleCodeBlock} from './codeBlocks';
import {buildMdTable,replaceMdTable} from '../vendor/emm-ui/editor/node-renderer/TableDialog';
import {parseMdTables} from '../vendor/emm-ui/editor/node-renderer/mdTable';
import { parseYearMonth } from '../vendor/emm-ui/utils/calendarNodes';
import type { OutlineItem as OriginalOutlineItem } from '../vendor/emm-ui/utils/outlineLines';

const SVG_NS = 'http://www.w3.org/2000/svg';

export const LAYOUTS: { id: LayoutType; ko: string; en: string }[] = [
  { id: 'radial-bidirectional', ko: '방사형 (양쪽)', en: 'Radial (both sides)' },
  { id: 'radial-right', ko: '방사형 (오른쪽)', en: 'Radial (right)' },
  { id: 'tree-right', ko: '트리 (오른쪽)', en: 'Tree (right)' },
  { id: 'tree-down', ko: '트리 (아래)', en: 'Tree (down)' },
  { id: 'hierarchy-right', ko: '계층', en: 'Hierarchy' },
  { id: 'process-tree-right', ko: '진행 트리', en: 'Process tree' },
  { id: 'timeline', ko: '시간배치(타임라인)', en: 'Timeline' },
  { id: 'timeline-center', ko: '시간배치(중앙노드)', en: 'Timeline (center)' },
  { id: 'kanban', ko: '칸반 보드', en: 'Kanban board' },
];

const BRANCH_COLORS = ['#0F9D8A', '#6D28D9', '#D97706', '#2563EB', '#DB2777', '#16A34A', '#DC2626', '#0891B2'];

export interface MapEvents {
  documentKey?():string|undefined;
  isCurrentModel?(m:Model):boolean;
  select(i: number | null): void;
  selectMany?(source:Model,indices:readonly number[],primary?:number|null):boolean;
  removeMany?(source:Model,indices:readonly number[]):void;
  searchSelect?(i:number):boolean|void;
  resources?:ResourceBridge;
  history?(m:Model|null):Omit<HistoryPanelProps,'t'>|null;
  historyVersion?():number|null;
  writeTag?(m:Model,i:number,a:PanelTagAction):Promise<boolean>;
  writeNote?(m:Model,i:number,a:NodeNoteAction):Promise<boolean>;
  promoteCenter?(i:number):void;
  mergeCenters?(i:number):void;
  clearStyleBrush?():void;
  rename(i: number, text: string): void;
  addChild(i: number, side?: 'left' | 'right'): void;
  addSibling(i: number): void;
  remove(i: number): void;
  move(i: number, target: number): void;
  /** Freeform canvas: put center `c` (0 = first) with its root centered at canvas (x, y). */
  moveCenter(c: number, x: number, y: number): void;
  reorder(i: number, dir: -1 | 1): void;
  toggleCollapse(i: number): void;
  color(i: number, name: string | null): void;
  showNote(i: number): void;
  jump(i: number): void;
  undo(): void;
  redo(): void;
  attachOrphan(i: number, key: string): void;
  dropOrphan(key: string): void;
  layout(l: LayoutType): void;
  preferences(patch: Partial<MapPreferences>): void;
  nodeLayout(layout: LayoutType | null): void;
  addBefore(i: number): void;
  addParent(i: number): void;
  addCenter(title: string): void;
  addOutline(i: number, items: OutlineItem[]): void;
  originalOutline(i:number,items:OriginalOutlineItem[],calendar:boolean,expected:string):Promise<boolean>;
  appendBody(i:number,body:string,expected:string):Promise<boolean>;
  replaceBody(i:number,text:string,expected:string):Promise<boolean>;
  writeVariables(snapshot:VariableSnapshot,request:VariableDefinition[]|{old:string;def:VariableDefinition}):Promise<boolean>;
  foldScope(collapsed: boolean): void;
  template(id: string): void;
  saveTemplate(name: string): void;
  deleteTemplate(id: string): void;
  copyStyle(): void;
  save(): void;
  view(mode: 'map' | 'split' | 'outline'): void;
}

export interface RenderInput {
  model: Model | null;
  layout: LayoutType;
  selected: number | null;
  selectedIndices?:readonly number[];
  orphans: string[];
  readOnly: boolean;
}

export interface MapRendererOptions {
  lang: Lang;
  events?: Partial<MapEvents>;
  compact?: boolean; // 노트 안에 끼워 넣는 작은 맵 (도구막대 없음)
  icon?: (el: HTMLElement, name: string) => void;
  templates?: () => MapTemplate[];
  originalCallbacks?: OriginalPanelCallbacks;
}

/** 노드 글에서 Markdown 표시 기호를 걷어 화면용 글자로 (원문은 바꾸지 않는다) */
export function displayText(s: string): string {
  return s
    .replace(/%%[\s\S]*?%%/g, '')
    .replace(/!\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g, '🖼 $1')
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '🖼 $1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__|==|~~)(.+?)\1/g, '$2')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1$2')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+\^[A-Za-z0-9-]+\s*$/, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .trim();
}

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, parent?: Element): SVGElementTagNameMap[K] {
  const el = (parent?.ownerDocument??document).createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  if (parent) parent.appendChild(el);
  return el;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement, text?: string): HTMLElementTagNameMap[K] {
  const e = createIn(parent?.ownerDocument??document, tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
}

/** 스타일(접힘)을 노드에 입히고 배치를 계산한다 */
export function layoutModel(m: Model, layout: LayoutType, revealPath: string | null = null, sourceIndex?:number): LaidOutNode[] {
  const revealAncestors = new Set<number>();
  const revealIndex = sourceIndex!==undefined && m.flat[sourceIndex]?.path===revealPath ? sourceIndex : revealPath === null ? -1 : m.flat.findIndex(f=>f.path===revealPath);
  for(let p=revealIndex<0?-1:m.flat[revealIndex].parent;p>=0;p=m.flat[p].parent)revealAncestors.add(p);
  const prefs = readPreferences(m);
  m.map.settings = prefs.settings;
  setLevelFontConfig(prefs.settings.levelFonts);
  setLevelShapeConfig(prefs.settings.levelShapes);
  if (typeof document !== 'undefined' && typeof getComputedStyle === 'function') {
    const host = getComputedStyle(document.body);
    setMeasurementDefaultFont(host.getPropertyValue('--font-interface') || host.fontFamily);
  }
  for (const f of m.flat) {
    const st = m.styles.get(f.path);
    const configured = st?.layout ?? (f.depth > 0 ? prefs.settings.levelLayouts?.[Math.min(f.depth, 4)] : undefined);
    if (configured && PREFERENCE_LAYOUTS.includes(configured)) f.node.layoutType = configured; else delete f.node.layoutType;
    const core = nodeStyleToCoreStyle(st ?? {});
    f.node.style = core.style;
    f.node.textAlign = core.textAlign;
    const side=(st as {side?:unknown}|undefined)?.side;
    if (side==='left'||side==='right') (f.node as {side?:'left'|'right'}).side = side;
    if (st?.collapsed && f.children.length && !revealAncestors.has(f.idx)) f.node.collapsed = true;
    else delete f.node.collapsed;
  }
  // Legacy coordinates remain in the Markdown settings but never drive this host's layout.
  (m.map as {canvasMode?:string}).canvasMode = 'mindmap';
  delete (m.map as {rootPos?:unknown}).rootPos;
  for (const c of m.map.centers ?? []) delete c.pos;
  try { return computeLayout(m.map, layout, 0, 0, { x: prefs.spacingX, y: prefs.spacingY }); }
  finally { setLevelFontConfig(); setLevelShapeConfig(); setMeasurementDefaultFont(); }
}

/** 맵 계산만 (그리지 않는다) — 시험이 쓴다 */
export function buildLayout(md: string, title: string, layout: LayoutType): { nodes: LaidOutNode[]; ms: number } | null {
  const t0 = performance.now();
  const m = buildModel(md, title);
  if (!m) return null;
  return { nodes: layoutModel(m, layout), ms: performance.now() - t0 };
}

export class MapRenderer {
  private root: HTMLElement;
  private svgEl: SVGSVGElement;
  private world: SVGGElement;
  private statusEl: HTMLElement | null = null;
  private orphanBtn: HTMLButtonElement | null = null;
  private layoutSel: HTMLSelectElement | null = null;
  private menuEl: HTMLElement | null = null;
  private noteEl: HTMLElement | null = null;
  private editor: HTMLInputElement | null = null;
  private tx = 0;
  private ty = 0;
  private scale = 1;
  private fitted = false;
  private lastBox: { minX: number; minY: number; maxX: number; maxY: number } | null = null;
  private gesture: {kind:'pan'|'box'|'node';id:number;source:Model|null;key?:string;right:boolean;node:number|null;
    x:number;y:number;tx:number;ty:number;active:boolean;mode:'replace'|'add'|'toggle';base:number[];rect?:SVGRectElement} | null=null;
  private suppressContext=false;
  private indices(input=this.input):number[]{return [...new Set(input.selectedIndices??(input.selected===null?[]:[input.selected]))].filter(i=>!!input.model?.flat[i]);}
  private get multiple(){return (this.input.selectedIndices?.length??0)>1;}
  private get single(){return this.multiple?null:this.input.selected;}
  private removeSelection(){const m=this.input.model;if(!m||this.input.readOnly)return;
    if(this.multiple){this.ev.removeMany?.(m,this.indices());return;}if(this.single!==null)this.ev.remove?.(this.single);
  }
  private selectHits(m:Model,hits:number[],base:number[],mode:'replace'|'add'|'toggle'){
    if(m!==this.input.model||this.ev.isCurrentModel?.(m)===false)return;
    const next=new Set(mode==='replace'?[]:base);for(const i of hits){if(mode==='toggle'&&next.has(i))next.delete(i);else next.add(i);}
    const indices=[...next],primary=this.input.selected;
    this.ev.selectMany?.(m,indices,mode!=='replace'&&primary!==null&&next.has(primary)?primary:indices[0]??null);
  }
  private drag: { i: number; x: number; y: number; on: boolean; target: number | null } | null = null;
  private centerOf = new Map<number, number>();
  private suppressClick = false;
  private ro: ResizeObserver | null = null;
  private offCodeRender:(()=>void)|null=null;
  private laid = new Map<number, LaidOutNode>(); // 모델 번호 → 배치
  private input: RenderInput = { model: null, layout: 'radial-bidirectional', selected: null, orphans: [], readOnly: true };
  private ev: Partial<MapEvents>;
  private chrome: EditorChrome | null = null;
  private board: HTMLElement | null = null;
  private panelKey: PanelKey | null = null;
  private panMode = false;
  private minimapOpen=false;
  private minimapNodes:LaidOutNode[]=[];
  private toggleMinimap():void{if(!this.chrome||this.board||!this.input.model)return;this.minimapOpen=!this.minimapOpen;this.updateChrome();}
  private panFromMinimap(x:number,y:number):void{if(!this.input.model||this.board||this.editor||this.gesture||!Number.isFinite(x)||!Number.isFinite(y))return;const r=this.svgEl.getBoundingClientRect(),p=hostPanForCore(r.width,r.height,x,y,this.scale);this.tx=p.tx;this.ty=p.ty;this.focusView=null;this.apply();}
  private fullscreenPlaceholder: Comment | null = null;
  private viewMode: 'map' | 'split' | 'outline' = 'map';
  private originalPanel: OriginalPanelMount | null = null;
  private historyPanel:ReturnType<typeof mountHistoryPanel>|null=null;
  private historyProps():HistoryPanelProps {
    const resolved=this.ev.history?.(this.input.model);
    return {t:ORIGINAL_THEMES[this.isDark()?'dark':'light'],...(resolved??{documentKey:'',revision:'',rows:[],loading:false,readOnly:true,error:'현재 파일의 세션 기록 공급자가 연결되어 있지 않습니다.'})};
  }
  private resourcePanel:ReturnType<typeof mountResourcePanel>|null=null;
  private resourceSnapshot:ResourceSnapshot|null=null;
  private resourceSession=0;
  private resourceProgress:ResourceUpload[]=[];
  private resourceData(m:Model,kind:ResourceKind){
    if(this.resourceSnapshot?.source!==m)this.resourceSnapshot=projectResources(m);
    const session=this.resourceSession,live=()=>!this.multiple&&this.resourcePanel!==null&&session===this.resourceSession&&this.panelKey===kind;
    return resourceProps(this.resourceSnapshot,this.single,kind,ORIGINAL_THEMES[this.isDark()?'dark':'light'],this.root.ownerDocument,this.ev.resources,live,
      i=>{if(!this.ev.searchSelect)return false;this.boardVariableTarget={source:m,index:i};this.searchRevealPath=m.flat[i].path;this.focusView=null;this.ev.searchSelect(i);return this.input.selected===i;},
      i=>{if(this.input.selected!==i)return false;const n=this.laid.get(i);if(n){const r=this.svgEl.getBoundingClientRect();this.tx=r.width/2-n.x*this.scale;this.ty=r.height/2-n.y*this.scale;this.fitted=true;this.apply();return true;}
        const el=this.board?.querySelector<HTMLElement>(`[data-i="${i}"]`);if(el)el.scrollIntoView({block:'center',inline:'center'});return !!el;},this.resourceProgress,v=>{if(live()){this.resourceProgress=v?[v]:[];this.updateChrome();}});
  }
  private attachmentEpoch=0;
  private attachmentPending=false;
  private attachmentOwner(target:AttachmentTarget):{m:Model;i:number}|null {
    const m=this.input.model,i=this.single;
    if(!m||i===null||this.input.readOnly||target.source!==m||target.nodeId!==m.flat[i]?.node.id||target.documentKey!==(this.ev.documentKey?.()??m.title)||this.ev.isCurrentModel?.(m)===false)return null;
    return {m,i};
  }
  private prepareAttachment():void {this.attachmentEpoch++;this.tagPainter=null;this.ev.clearStyleBrush?.();this.closeMenu();this.updateChrome();}
  private async openAttachmentNote(target:AttachmentTarget,type:'paragraph'|'code_block'|'table',size?:{rows:number;cols:number}):Promise<boolean> {
    const owner=this.attachmentOwner(target);if(!owner||!this.ev.writeNote||this.noteDialog||this.creationDialog||!['paragraph','code_block','table'].includes(type))return false;
    if(size&&(type!=='table'||![size.rows,size.cols].every(n=>Number.isInteger(n)&&n>=1&&n<=20)))return false;
    const {m,i}=owner,epoch=this.attachmentEpoch;let dialog:{destroy():void};
    dialog=mountNodeNoteDialog({ownerDocument:this.root.ownerDocument,nodeId:target.nodeId,snapshot:this.noteData(m).revision,mode:'add',type,initial:{type,text:''},initialSize:size,readOnly:false,
      save:async note=>this.attachmentEpoch===epoch&&this.attachmentOwner(target)?await this.ev.writeNote!(m,i,{kind:'add',note}):false},this.isDark(),()=>{if(this.noteDialog===dialog){this.noteDialog=null;this.focus();}});
    this.noteDialog=dialog;return true;
  }
  private async attachFromToolbar(target:AttachmentTarget,files?:readonly File[]):Promise<boolean> {
    const owner=this.attachmentOwner(target),bridge=this.ev.resources;if(!owner||!bridge||this.attachmentPending||files&&!files.length)return false;
    const {m,i}=owner,epoch=this.attachmentEpoch,key=target.documentKey,s=projectResources(m),kind=files&&files.every(f=>/\.(?:md|markdown)$/i.test(f.name))?'md':files?'attach':'md';
    const live=()=>this.root.isConnected&&this.attachmentEpoch===epoch&&(this.ev.documentKey?.()??this.input.model?.title)===key;
    this.attachmentPending=true;
    try{return await bridge.io(s,i,kind,this.root.ownerDocument,files?{op:'files',files}:{op:'newMd'},live,()=>{});}
    finally{this.attachmentPending=false;}
  }
  private noteTags:NoteTagSnapshot|null=null;
  private revision=0;
  private noteTagPanel:ReturnType<typeof mountNoteTagPanel>|null=null;
  private noteDialog:{destroy():void}|null=null;
  private tagPainter:string|null=null;
  private showTags=true;
  private hiddenTags=new Set<string>();
  resetNoteTags():void {this.noteTags=null;this.tagPainter=null;this.hiddenTags.clear();this.showTags=true;this.noteDialog?.destroy();this.noteDialog=null;this.chrome?.closePanel();}
  private noteData(m:Model){if(this.noteTags?.source!==m)this.noteTags=projectNoteTags(m,++this.revision);return this.noteTags;}
  private noteProps(m:Model,part:'note'|'tag'):NoteTagPanelProps {
    const s=this.noteData(m),i=this.single, live=()=>this.input.model===m && !this.multiple && this.noteTagPanel!==null;
    const resolve=(o:{nodeId:string;snapshot:number|string})=>live()&&o.snapshot===s.revision?m.byId.get(o.nodeId):undefined;
    return {t:ORIGINAL_THEMES[this.isDark()?'dark':'light'],map:s.map,snapshot:s.revision,selectedId:i===null?null:m.flat[i]?.node.id??null,readOnly:this.input.readOnly,part,showTags:this.showTags,hiddenTags:[...this.hiddenTags],tagPainter:this.tagPainter,
      onTag:async(o,a)=>{const n=resolve(o);return n!==undefined&&!s.bad.has(n)&&!this.input.readOnly&&!!this.ev.writeTag&&this.ev.writeTag(m,n,a);},
      onNote:async(o,a)=>{const n=resolve(o);return n!==undefined&&!this.input.readOnly&&!!this.ev.writeNote&&this.ev.writeNote(m,n,a);},
      onShowTags:async v=>{if(!live())return false;this.showTags=v;this.render(this.input);return true;},
      onTagHidden:async(k,v)=>{if(!live())return false;if(v)this.hiddenTags.add(k);else this.hiddenTags.delete(k);this.render(this.input);return true;},
      onTagPainter:async k=>{if(!live()||this.input.readOnly)return false;this.tagPainter=k;this.ev.clearStyleBrush?.();this.updateChrome();return true;},
      onGoToNode:async o=>{const n=resolve(o);if(n===undefined||!this.ev.searchSelect)return false;this.boardVariableTarget={source:m,index:n};this.searchRevealPath=m.flat[n].path;this.focusView=null;this.ev.searchSelect(n);const laid=this.laid.get(n);if(laid){const r=this.svgEl.getBoundingClientRect();this.tx=r.width/2-laid.x*this.scale;this.ty=r.height/2-laid.y*this.scale;this.fitted=true;this.apply();}else this.board?.querySelector<HTMLElement>(`[data-i="${n}"]`)?.scrollIntoView({block:'center',inline:'center'});return true;},
      onOpenNoteEditor:async req=>{if(resolve(req)===undefined||this.noteDialog||(!req.readOnly&&this.input.readOnly))return false;
        let dialog:{destroy():void};dialog=mountNodeNoteDialog(req,this.isDark(),()=>{if(this.noteDialog===dialog)this.noteDialog=null;});this.noteDialog=dialog;return true;}};
  }
  private canvasPick(i:number,source:Model|null,e?:MouseEvent):void {const m=this.input.model,k=this.tagPainter;if(!source||m!==source||!source.flat[i])return;
    if(e&&(e.ctrlKey||e.metaKey||e.shiftKey)){this.selectHits(source,[i],this.indices(),e.ctrlKey||e.metaKey?'toggle':'add');return;}if(!k||!m||this.input.readOnly||!this.noteTagPanel){this.ev.select?.(i);return;}
    this.ev.searchSelect?.(i);if(!this.noteData(m).chips[i]?.includes(k))void this.ev.writeTag?.(m,i,{kind:'tag-add',value:k}).catch(()=>false);
  }
  private visibleTags(i:number):string[]{const m=this.input.model;return this.showTags&&m?this.noteData(m).chips[i]?.filter(t=>!this.hiddenTags.has(t))??[]:[];}
  private variablePanel: ReturnType<typeof mountVariablePanel> | null = null;
  private variableSnapshot: VariableSnapshot | null = null;
  private valueView = false;
  private boardVariableTarget: {source:Model;index:number} | null = null;
  private variables(m:Model) {
    if(this.variableSnapshot?.source!==m)this.variableSnapshot=projectVariables(m,()=>this.root.ownerDocument.defaultView?.crypto.randomUUID?.()??'');
    return this.variableSnapshot;
  }
  private variableProps(m:Model):VariablesPanelProps {
    const s=this.variables(m),i=this.single,write=this.ev.writeVariables;
    const resolve=(id:string)=>this.input.model===m?s.byId.get(id):undefined;
    return {t:ORIGINAL_THEMES[this.isDark()?'dark':'light'],map:s.map,selectedNodeId:i===null?null:s.byIndex.get(i)??null,
      readOnlyInfo:this.input.readOnly||s.error||!write?{viewer:true}:null,unavailableReason:s.error,valueView:this.valueView,
      onValueViewChange:v=>{this.valueView=v;this.render(this.input);},
      onSetVariables:next=>write&&!this.input.readOnly?write(s,next):Promise.resolve(false),
      onRenameVariable:write?(old,def)=>this.input.readOnly?Promise.resolve(false):write(s,{old,def}):undefined,
      onSelectNode:id=>{const index=resolve(id);if(index!==undefined)this.ev.searchSelect?.(index);},
      onCenterNode:id=>{const index=resolve(id);if(index===undefined)return;this.boardVariableTarget={source:m,index};this.searchRevealPath=m.flat[index].path;this.focusView=null;this.render(this.input);
        const n=this.laid.get(index);if(n){const r=this.svgEl.getBoundingClientRect();this.tx=r.width/2-n.x*this.scale;this.ty=r.height/2-n.y*this.scale;this.fitted=true;this.apply();}
        else this.board?.querySelector<HTMLElement>(`[data-i="${index}"]`)?.scrollIntoView({block:'center',inline:'center'});}};
  }
  private renderedDocumentKey:string|undefined;
  private originalPanelKey: PanelKey | null = null;
  private indicators: OriginalIndicatorsMount | null = null;
  private indicatorHost: SVGGElement | null = null;
  private originalSearch: ReturnType<typeof mountOriginalSearch> | null = null;
  private searchRevealPath: string | null = null;
  private creationDialog: {destroy():void} | null = null;
  private focusView: {tx:number;ty:number;scale:number} | null = null;

  constructor(container: HTMLElement, private opts: MapRendererOptions) {
    this.ev = opts.events ?? {};
    this.root = el('div', opts.compact ? 'emm-map emm-compact' : 'emm-map', container);
    this.root.tabIndex = 0;
    if (!opts.compact) this.chrome = new EditorChrome(this.root, opts.lang, opts.icon ?? ((e) => { e.textContent = ''; }), {
      attachmentOpen:()=>this.prepareAttachment(),attachmentNote:(target,type,size)=>this.openAttachmentNote(target,type,size),attachmentCalendar:target=>this.openAttachmentCalendar(target),attachmentFiles:(target,files)=>this.attachFromToolbar(target,files),attachmentNewMd:target=>this.attachFromToolbar(target),
      copyStyle: () => {if(this.multiple)return;this.tagPainter=null;this.ev.copyStyle?.();this.updateChrome();}, search:()=>this.openSearch(),
      undo: () => this.ev.undo?.(), redo: () => this.ev.redo?.(), save: () => { this.editor?.blur(); this.ev.save?.(); },
      add: (anchor) => this.openAddMenu(anchor), rename: () => { if (this.input.selected !== null) this.startEdit(this.input.selected); },
      remove: () => this.removeSelection(),
      addCenter:()=>{if(!this.input.readOnly)this.ev.addCenter?.(this.opts.lang==='ko'?'새 중심주제':'New central topic');},
      promoteCenter:()=>{if(!this.multiple&&!this.input.readOnly&&this.input.selected!==null)this.ev.promoteCenter?.(this.input.selected);},
      mergeCenters:()=>{if(!this.multiple&&!this.input.readOnly&&this.input.selected!==null)this.ev.mergeCenters?.(this.input.selected);},
      fold: (v) => {if(!this.multiple)this.ev.foldScope?.(v);}, panel: (key) => this.openEditorPanel(key),
      view: (mode) => { if(mode==='split'&&this.fullscreenPlaceholder)this.toggleFullscreen(); this.viewMode = mode; if (mode === 'outline') this.openEditorPanel('outline'); else this.chrome?.closePanel(); this.ev.view?.(mode); },
      theme: () => { const isDark = this.root.classList.contains('emm-theme-dark') || (!this.root.classList.contains('emm-theme-light') && this.root.closest('.theme-dark')); this.root.classList.toggle('emm-theme-dark', !isDark); this.root.classList.toggle('emm-theme-light', !!isDark); this.updateChrome(); },
      pan: (v) => { this.panMode = v; this.root.classList.toggle('emm-pan-mode', v); }, focus: () => this.focusSelected(),
      minimap:()=>this.toggleMinimap(),minimapPan:(x,y)=>this.panFromMinimap(x,y),
      fit: () => this.fit(), zoom: (v) => this.zoomBy(v), fullscreen: () => this.toggleFullscreen(),
    });
    this.svgEl = svg('svg', { class: 'emm-svg' },this.chrome?.canvasEl??this.root);
    this.world = svg('g', {}, this.svgEl);

    this.svgEl.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    this.svgEl.addEventListener('pointerdown', (e) => this.onDown(e));
    this.svgEl.addEventListener('pointermove', (e) => this.onMove(e));
    this.svgEl.addEventListener('pointerup', (e) => this.onUp(e));
    for(const type of ['pointercancel','lostpointercapture'] as const)this.svgEl.addEventListener(type,e=>{if(e.pointerId===this.gesture?.id)this.cancelGesture();});
    // Block the compatibility click before it reaches node/toggle listeners.
    this.svgEl.addEventListener('click',e=>{if(this.suppressClick){e.preventDefault();e.stopImmediatePropagation();}},true);
    this.svgEl.addEventListener('click', (e) => {
      if (this.suppressClick) { this.suppressClick = false; return; }
      if (!(e.target as Element).closest('.emm-node')) { this.tagPainter=null;this.closeMenu();this.ev.select?.(null); }
    });
    this.svgEl.addEventListener('contextmenu', (e) => {
      // Some platforms dispatch this on down, others after up. Right release
      // handles a stationary node exactly once; a dragged pointer never opens it.
      if(this.gesture?.right||this.suppressContext){e.preventDefault();return;}
      const i = this.nodeAt(e.target as Element);
      if (i === null || this.opts.compact) return;
      e.preventDefault();
      this.ev.select?.(i);
      this.openNodeMenu(i, e.clientX, e.clientY);
    });
    this.root.addEventListener('keydown', (e) => this.onKey(e));
    if (typeof ResizeObserver !== 'undefined') {
      this.ro = new ResizeObserver(() => { if (!this.fitted && this.lastBox) this.fit(); else this.updateChrome(); });
      this.ro.observe(this.root);
    }
    this.offCodeRender=subscribeCodeRender(()=>{if(this.root.isConnected&&this.input.model)this.render(this.input);});
  }

  /** Leave this map's overlay before the host opens a different file view. */
  exitFullscreen(): void { if(this.fullscreenPlaceholder)this.toggleFullscreen(); }

  private toggleFullscreen(): void {
    if(this.fullscreenPlaceholder){this.fullscreenPlaceholder.replaceWith(this.root);this.fullscreenPlaceholder=null;this.root.classList.remove('emm-fullscreen');}
    else{this.fullscreenPlaceholder=this.root.ownerDocument.createComment('EasyMindMap fullscreen position');this.root.replaceWith(this.fullscreenPlaceholder);this.root.ownerDocument.body.appendChild(this.root);this.root.classList.add('emm-fullscreen');}
    this.fitted=false;this.fit();this.focus();
  }

  private updateChrome(): void {
    if (!this.chrome) return;
    const m = this.input.model, i = this.single;
    const prefs = m ? readPreferences(m) : null;
    const layout = m && prefs && this.input.layout !== 'kanban' ? effectiveLayout(m, i, { ...prefs, layout: this.input.layout }) : this.input.layout;
    const label = LAYOUTS.find(l => l.id === layout);
    const vr=this.svgEl?.getBoundingClientRect();
    this.chrome.update({ minimap:m&&this.input.layout!=='kanban'&&vr?{open:this.minimapOpen,nodes:this.minimapOpen?this.minimapNodes:[],...coreViewport(vr.width,vr.height,this.tx,this.ty,this.scale)}:undefined, total: m?.flat.length ?? 0, visible: this.input.layout === 'kanban' ? this.board?.querySelectorAll('[data-i]').length ?? 0 : this.laid.size,
      layout: label ? (this.opts.lang === 'ko' ? label.ko : label.en) : layout,
      scope: this.multiple ? (this.opts.lang==='ko'?`선택 ${this.indices().length}개`:`${this.indices().length} selected`) : i === null || !m ? (this.opts.lang === 'ko' ? '맵 전체' : 'Whole map') : `${this.opts.lang === 'ko' ? '선택' : 'Selected'}: ${displayText(m.flat[i]?.node.text ?? '').slice(0,32)}`,
      search:m?{map:m.map,selectedId:i===null?null:m.flat[i]?.node.id??null,documentKey:this.ev.documentKey?.()??m.title,onChoose:(id:string)=>{if(this.input.model===m)this.chooseSearchResult(id);},onClear:()=>{this.searchRevealPath=null;this.render(this.input);}}:undefined,
      attachmentTarget:m&&i!==null?{source:m,nodeId:m.flat[i].node.id,documentKey:this.ev.documentKey?.()??m.title}:null,canAttachFiles:this.ev.resources?.capabilities().files??false,canCreateMd:this.ev.resources?.capabilities().newMd??false,
      sessionVersion:this.ev.historyVersion?.()??null,
      documentTitle:m?.title,selectionIsCenter:i!==null&&!!m&&m.flat[i]?.parent<0,fullscreen:!!this.fullscreenPlaceholder,focusActive:!!this.focusView,
      canPromoteCenter:!!m&&i!==null&&m.flat[i]?.depth===1&&m.flat.every(f=>f.kind==='heading'),
      canMergeCenters:!!m&&i!==null&&m.flat[i]?.parent<0&&m.flat.filter(f=>f.parent<0).length>1&&m.flat.every(f=>f.kind==='heading'),
      zoom: this.scale, selectedCount:this.indices().length, selected: this.multiple || i !== null, readOnly: this.input.readOnly, dark: this.root.classList.contains('emm-theme-dark') || (!this.root.classList.contains('emm-theme-light') && !!this.root.closest('.theme-dark')) });
    if(this.originalSearch&&!this.chrome.panelEl.hidden)this.originalSearch.update(this.searchContext());
    if(this.historyPanel&&!this.chrome.panelEl.hidden)this.historyPanel.update(this.historyProps());
    else if(this.resourcePanel&&!this.chrome.panelEl.hidden){const k=this.panelKey;if(m&&(k==='link'||k==='attach'||k==='md'))this.resourcePanel.update(this.resourceData(m,k));else this.chrome.closePanel();}
    else if(this.noteTagPanel&&!this.chrome.panelEl.hidden){if(m&&(this.panelKey==='tag'||this.panelKey==='note'))this.noteTagPanel.update(this.noteProps(m,this.panelKey));else this.chrome.closePanel();}
    else if (this.variablePanel && !this.chrome.panelEl.hidden) { if(m)this.variablePanel.update(this.variableProps(m));else this.chrome.closePanel(); }
    else if (this.originalPanel && !this.chrome.panelEl.hidden) this.originalPanel.update(this.originalContext());
    else if (this.panelKey && !this.chrome.panelEl.hidden && !(this.chrome.panelEl.contains(document.activeElement) && document.activeElement?.matches('input,textarea,select'))) this.fillOpenPanel(this.panelKey);
    this.updateIndicators();
  }

  private chooseSearchResult(id:string):void {
    const m=this.input.model,i=m?.byId.get(id);if(!m||i===undefined)return;
    const targetPath=m.flat[i].path;this.searchRevealPath=targetPath;this.focusView=null;this.chrome?.closePanel();
    if(this.ev.searchSelect){if(this.ev.searchSelect(i)===false)return;}else this.ev.select?.(i);
    // Selection/render and panel closure are synchronous. Force the current geometry
    // instead of waiting on RAF, which Electron can throttle in a background window.
    if(!this.root.isConnected||this.searchRevealPath!==targetPath)return;
    if(this.input.model!==m||this.input.selected!==i)return;const live=m.flat[i];if(!live)return;
    const node=this.laid.get(live.idx);
    if(node){const r=this.svgEl.getBoundingClientRect();this.scale=1;this.tx=r.width/2-node.x;this.ty=r.height/2-node.y;this.fitted=true;this.apply();}
    else this.board?.querySelector<HTMLElement>(`[data-i="${live.idx}"]`)?.scrollIntoView({block:'center',inline:'center'});
    this.focus();
  }
  private searchContext() {
    const m=this.input.model!;
    return {map:m.map as OriginalPanelContext['map'],selectedId:this.input.selected===null?null:m.flat[this.input.selected]?.node.id??null,theme:this.isDark()?'dark' as const:'light' as const,
      onSelect:(id:string)=>{if(this.input.model!==m)return;const i=m.byId.get(id);if(i!==undefined)this.ev.searchSelect?.(i);},
      onJump:(id:string)=>{if(this.input.model!==m)return;const i=m.byId.get(id);if(i!==undefined)this.ev.jump?.(i);}};
  }
  private openSearch(): void {
    if(!this.chrome||!this.input.model)return;this.panelKey=null;
    this.chrome.showPanel('검색',body=>{this.originalSearch=mountOriginalSearch(body,this.searchContext());return ()=>{this.originalSearch?.destroy();this.originalSearch=null;};});
  }
  private originalContext(): OriginalPanelContext {
    const m = this.input.model!;
    const prefs = readPreferences(m);
    const templates: OriginalTemplate[] = (this.opts.templates?.() ?? []).filter(t => t.user).map(t => t.original ?? ({
      id:t.id,name:t.name,desc:t.desc,map:{title:t.name,root:{id:'root',text:t.name} as OriginalTemplate['map']['root'],branches:[],settings:t.preferences.settings},
      editor:{layoutType:t.preferences.layout ?? t.layout,spacingX:t.preferences.spacingX ?? 1,spacingY:t.preferences.spacingY ?? 1},
    }));
    return { map:m.map, selectedId:this.input.selected === null || (this.multiple && this.panelKey==='icon') ? null : m.flat[this.input.selected]?.node.id ?? null,
      multiSelectedIds:this.multiple?this.indices().map(i=>m.flat[i].node.id):[],
      prefs:{layoutType:this.input.layout,spacingX:prefs.spacingX,spacingY:prefs.spacingY,theme:this.isDark()?'dark':'light'},
      readOnly:this.input.readOnly,templates,callbacks:this.opts.originalCallbacks! };
  }

  private isDark(): boolean { return this.root.classList.contains('emm-theme-dark') || (!this.root.classList.contains('emm-theme-light') && !!this.root.closest('.theme-dark')); }

  private fillOpenPanel(key: PanelKey): void {
    const m = this.input.model;
    if (!this.chrome) return;
    if(key==='history'){
      this.chrome.showPanel(this.opts.lang==='ko'?'히스토리':'History',body=>{this.historyPanel=mountHistoryPanel(body,this.historyProps());return ()=>{this.historyPanel?.destroy();this.historyPanel=null;};});return;
    }
    if(key==='mapLinks'){this.chrome.showPanel('맵 연결',body=>{el('p','emm-panel-text',body,'EMM 서버의 연결 맵 생성·가지 분리·병합은 아직 연결되지 않았습니다. 보관함 파일 참조와 열기는 Obsidian의 기본 링크 기능을 사용하세요.');});return;}
    if(!m)return;
    if(key==='link'||key==='attach'||key==='md'){
      this.chrome.showPanel({link:'링크',attach:'첨부',md:'MD 문서'}[key],body=>{this.resourceSession++;this.resourcePanel=mountResourcePanel(body,this.resourceData(m,key));return ()=>{this.resourceSession++;this.resourcePanel?.destroy();this.resourcePanel=null;this.resourceSnapshot=null;this.resourceProgress=[];};});return;
    }
    if(key==='note'||key==='tag'){
      this.chrome.showPanel(key==='note'?'노트':'태그',body=>{this.noteTagPanel=mountNoteTagPanel(body,this.noteProps(m,key));return ()=>{this.tagPainter=null;this.noteTagPanel?.destroy();this.noteTagPanel=null;this.noteDialog?.destroy();this.noteDialog=null;};});return;
    }
    if(key==='variables'){
      this.chrome.showPanel(this.opts.lang==='ko'?'변수':'Variables',body=>{this.variablePanel=mountVariablePanel(body,this.variableProps(m));return ()=>{this.variablePanel?.destroy();this.variablePanel=null;};});return;
    }
    if (['style','layout','settings','templates','icon'].includes(key) && this.opts.originalCallbacks) {
      if (this.originalPanel && this.originalPanelKey === key && !this.chrome.panelEl.hidden) { this.originalPanel.update(this.originalContext()); return; }
      const title = {icon:'아이콘',style:'노드 스타일',layout:'레이아웃',settings:'맵 설정',templates:'템플릿'}[key as 'style'|'layout'|'settings'|'templates'|'icon'];
      this.chrome.showPanel(title,body=>{
        this.originalPanelKey=key; this.originalPanel=mountOriginalPanel(body,key as 'style'|'layout'|'settings'|'templates'|'icon',this.originalContext());
        return ()=>{this.originalPanel?.destroy();this.originalPanel=null;this.originalPanelKey=null;};
      });
      return;
    }
    if(key==='icon')throw new Error('Icon panel requires original host callbacks');
    const titles: Record<Exclude<PanelKey,'history'|'variables'|'tag'|'mapLinks'|ResourceKind>, [string,string]> = {icon:['아이콘','Icon'],layout:['레이아웃','Layout'],templates:['템플릿','Templates'],settings:['맵 설정','Map settings'],style:['노드 스타일','Node style'],note:['노트','Note'],help:['사용 방법','Help'],outline:['아웃라인','Outline']};
    this.chrome.showPanel(titles[key][this.opts.lang==='ko'?0:1], body => {
      fillPanel(key,body,{lang:this.opts.lang,model:m,preferences:{...readPreferences(m),layout:this.input.layout},selected:this.single,layouts:LAYOUTS,templates:this.opts.templates?.()??[],actions:{
        preferences:p=>this.ev.preferences?.(p),nodeLayout:l=>{if(!this.multiple)this.ev.nodeLayout?.(l);},style:p=>{if(!this.multiple&&this.input.selected!==null){ if(p?.collapsed!==undefined)this.ev.toggleCollapse?.(this.input.selected); else this.ev.color?.(this.input.selected,p?.color??null); }},
        template:id=>this.ev.template?.(id),saveTemplate:name=>this.ev.saveTemplate?.(name),deleteTemplate:id=>this.ev.deleteTemplate?.(id),select:i=>this.ev.select?.(i),showNote:i=>this.ev.jump?.(i),
      }});
      if (key === 'style' && this.input.orphans.length) {
        const b=el('button','emm-panel-btn',body,this.opts.lang==='ko'?`끊긴 꾸밈 ${this.input.orphans.length}개`:`${this.input.orphans.length} unlinked styles`);b.type='button';b.addEventListener('click',e=>this.openOrphanMenu(e.clientX,e.clientY));
      }
      if(this.input.readOnly) for(const f of body.querySelectorAll<HTMLInputElement|HTMLButtonElement|HTMLSelectElement>('input,select,button')) if(!['help','outline','note'].includes(key))f.disabled=true;
    });
  }

  openEditorPanel(key: PanelKey): void { if(['variables','attach','md'].includes(key))return; this.attachmentEpoch++;this.panelKey=key;this.fillOpenPanel(key); }

  private openAddMenu(anchor: HTMLElement): void {
    if(this.input.readOnly||this.multiple)return;
    const i=this.input.selected;
    if(i===null){this.ev.addCenter?.(this.opts.lang==='ko'?'새 중심주제':'New central topic');return;}
    const box=anchor.getBoundingClientRect(),ko=this.opts.lang==='ko';
    this.openMenu(box.left,box.bottom,menu=>{
      this.item(menu,ko?'하위 노드 추가 (Space / Tab)':'Add child (Space / Tab)',()=>this.ev.addChild?.(i));
      this.item(menu,ko?'여러 노드 추가… (Ctrl+Space)':'Add multiple nodes… (Ctrl+Space)',()=>this.openMultiAdd(i));
    });
  }

  private promptText(title:string,value:string,multi:boolean,submit:(text:string)=>void):void {
    this.root.querySelector('.emm-dialog')?.remove();
    const shade=el('div','emm-dialog',this.root);shade.setAttribute('role','dialog');shade.setAttribute('aria-modal','true');shade.setAttribute('aria-label',title);
    const form=el('form','emm-dialog-card',shade);el('h3','',form,title);
    const input=multi?el('textarea','emm-dialog-input',form):el('input','emm-dialog-input',form);input.value=value;input.setAttribute('aria-label',title);input.maxLength=multi?100000:500;
    if(multi){(input as HTMLTextAreaElement).rows=9;el('p','emm-panel-hint',form,this.opts.lang==='ko'?'한 줄에 한 노드. 탭/들여쓰기로 하위 단계. 최대 500개.':'One node per line; indent for children. Up to 500 nodes.');}
    const error=el('p','emm-dialog-error',form);error.setAttribute('role','alert');
    const buttons=el('div','emm-dialog-buttons',form),cancel=el('button','',buttons,this.opts.lang==='ko'?'취소':'Cancel'),ok=el('button','mod-cta',buttons,this.opts.lang==='ko'?'적용':'Apply');cancel.type='button';ok.type='submit';
    const close=()=>{shade.remove();this.focus();};cancel.addEventListener('click',close);
    shade.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();close();}else if(multi&&(e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();form.requestSubmit();}});
    form.addEventListener('submit',e=>{e.preventDefault();if(!input.value.trim())return;try{submit(input.value);close();}catch{error.textContent=this.opts.lang==='ko'?'입력 범위·형식을 확인하세요.':'Check the input format and limits.';}});
    input.focus();if(!multi)input.select();
  }

  private openMultiAdd(i:number):void {this.openCreationDialog('multi',i);}
  private openCreationDialog(kind:'multi'|'calendar',i:number):void {
    const model=this.input.model,node=model?.flat[i];if(!model||!node||this.input.readOnly||this.multiple)return;
    this.creationDialog?.destroy();this.closeMenu();
    const ancestors:string[]=[];for(let parent=node.parent;parent>=0;parent=model.flat[parent].parent)ancestors.push(model.flat[parent].node.text);
    const current=()=>this.root.isConnected&&this.input.model===model&&!this.input.readOnly&&!this.multiple;
    this.creationDialog=mountOriginalCreationDialog({kind,ownerDocument:this.root.ownerDocument,dark:this.isDark(),parentId:node.node.id,parentLabel:node.node.text,initial:parseYearMonth(node.node.text,ancestors),onClose:()=>{this.creationDialog=null;this.focus();},onOutline:items=>current()&&this.ev.originalOutline?this.ev.originalOutline(i,items,kind==='calendar',model.text):Promise.resolve(false),onTable:body=>current()&&this.ev.appendBody?this.ev.appendBody(i,body,model.text):Promise.resolve(false)});
  }
  private openCalendar(i:number):void {this.openCreationDialog('calendar',i);}
  /** [첨부 추가] ▸ 캘린더 추가… (Core 0f7f13ca) — 메뉴가 넘긴 대상이 지금 선택·모델과 같을 때만 연다. */
  private openAttachmentCalendar(target:AttachmentTarget):void {const owner=this.attachmentOwner(target);if(!owner||this.noteDialog||this.creationDialog)return;this.closeMenu();this.openCalendar(owner.i);}
  private openTableDialog(i:number,index?:number,size?:{rows:number;cols:number}):void {
    const model=this.input.model,node=model?.flat[i];if(!model||!node||this.input.readOnly||this.multiple)return;
    const table=index===undefined?null:parseMdTables(node.node.text)[index];if(index!==undefined&&!table)return;
    this.creationDialog?.destroy();this.closeMenu();const current=()=>this.root.isConnected&&this.input.model===model&&!this.input.readOnly&&!this.multiple;
    this.creationDialog=mountOriginalTableDialog({ownerDocument:this.root.ownerDocument,dark:this.isDark(),initialSize:size,initialMd:table?buildMdTable(table.headers,table.rows,table.aligns):undefined,onClose:()=>{this.creationDialog=null;this.focus();},onSave:md=>!current()?Promise.resolve(false):index===undefined?(this.ev.appendBody?.(i,md,model.text)??Promise.resolve(false)):(this.ev.replaceBody?.(i,replaceMdTable(node.node.text,md,index),model.text)??Promise.resolve(false))});
  }

  private openCodeDialog(i:number,index?:number):void {
    const model=this.input.model,node=model?.flat[i];if(!model||!node||this.input.readOnly||this.multiple)return;
    const block=index===undefined?null:visibleCodeBlocks(node.node.text)[index];if(index!==undefined&&!block)return;
    this.creationDialog?.destroy();this.closeMenu();const current=()=>this.root.isConnected&&this.input.model===model&&!this.input.readOnly&&!this.multiple;
    this.creationDialog=mountOriginalCodeDialog({ownerDocument:this.root.ownerDocument,dark:this.isDark(),initialLang:block?.lang,initialCode:block?.code,onClose:()=>{this.creationDialog=null;this.focus();},onSave:async(lang,code)=>{
      if(!current())return false;
      if(index===undefined)return this.ev.appendBody?.(i,codeBlockMarkdown(lang,code),model.text)??false;
      const next=replaceVisibleCodeBlock(node.node.text,index,lang,code);if(next===node.node.text)return true;
      return this.ev.replaceBody?.(i,next,model.text)??false;
    }});
  }

  private focusSelected():void {
    if(this.focusView){const saved=this.focusView;this.focusView=null;this.tx=saved.tx;this.ty=saved.ty;this.scale=saved.scale;this.apply();return;}
    this.focusView={tx:this.tx,ty:this.ty,scale:this.scale};
    const i=this.single;if(i===null)return;const n=this.laid.get(i);
    if(n){const r=this.svgEl.getBoundingClientRect();this.scale=1;this.tx=r.width/2-n.x;this.ty=r.height/2-n.y;this.apply();}
    else this.board?.querySelector<HTMLElement>(`[data-i="${i}"]`)?.scrollIntoView({block:'nearest',inline:'center'});
  }

  private renderBoard(m:Model):void {
    const source=this.input.model;
    const selectedSet=new Set(this.indices());
    const scroll=this.board?.scrollLeft??0;this.board?.remove();this.svgEl.classList.add('emm-hidden');
    this.laid.clear();this.minimapNodes=[];
    const board=this.board=el('div','emm-kanban',this.chrome?.canvasEl??this.root);board.setAttribute('aria-label',this.opts.lang==='ko'?'칸반 보드':'Kanban board');
    const prefs=readPreferences(m);let drag:number|null=null;
    const card=(i:number,parent:HTMLElement,header=false)=>{
      const f=m.flat[i],st=m.styles.get(f.path),wrap=el('div',header?'emm-board-heading':'emm-board-card',parent);wrap.dataset.i=String(i);wrap.tabIndex=0;wrap.classList.toggle('is-selected',selectedSet.has(i));wrap.setAttribute('role','button');wrap.setAttribute('aria-label',displayText(f.node.text));
      if(st?.color)wrap.style.borderColor=COLOR_HEX[st.color]??st.color;
      const font=prefs.settings.levelFonts?.[Math.min(f.depth,4)];if(font?.size)wrap.style.fontSize=font.size+'px';if(font?.family)wrap.style.fontFamily=font.family;
      const rs=resolveNodeStyle(st,{depth:f.depth,fill:'var(--background-primary)',borderColor:'var(--background-modifier-border)',textColor:'var(--text-normal)',align:font?.align});
      wrap.style.background=rs.fill;wrap.style.color=rs.textColor;wrap.style.borderColor=rs.borderColor;wrap.style.borderStyle=rs.borderStyle;wrap.style.padding=rs.paddingY+'px '+rs.paddingX+'px';
      wrap.style.fontWeight=String(rs.fontWeight);wrap.style.fontStyle=rs.fontStyle;wrap.style.textDecoration=rs.textDecoration;wrap.style.textAlign=rs.align;
      if(st?.fontSize)wrap.style.fontSize=st.fontSize+'px';if(st?.fontFamily)wrap.style.fontFamily=st.fontFamily;
      const bt=el('div','emm-board-text',wrap,displayText(f.node.text));if(rs.highlight)bt.classList.add('emm-board-highlight');
      const chips=this.visibleTags(i);if(chips.length)el('small','emm-node-tags',wrap,chips.map(t=>'#'+t).join(' '));
      wrap.addEventListener('click',e=>{e.stopPropagation();this.canvasPick(i,source,e);this.focus();});wrap.addEventListener('dblclick',e=>{e.stopPropagation();if(!this.input.readOnly)this.startEdit(i);});
      wrap.addEventListener('contextmenu',e=>{e.preventDefault();e.stopPropagation();this.ev.select?.(i);this.openNodeMenu(i,e.clientX,e.clientY);});
      wrap.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();e.stopPropagation();this.ev.select?.(i);this.focus();}});
      if(f.children.length){const b=el('button','emm-board-fold',wrap,st?.collapsed?'+':'−');b.type='button';b.title=this.opts.lang==='ko'?'접기/펼치기':'Collapse/expand';b.addEventListener('click',e=>{e.stopPropagation();if(!this.input.readOnly&&!this.multiple)this.ev.toggleCollapse?.(i);});}
      if(visibleNoteCount(f.node)){const b=el('button','emm-board-note',wrap,this.opts.lang==='ko'?'노트':'Note');b.type='button';b.addEventListener('click',e=>{e.stopPropagation();this.ev.jump?.(i);});}
      if(!this.input.readOnly&&!this.multiple&&f.parent>=0){wrap.draggable=true;wrap.addEventListener('dragstart',e=>{drag=i;e.dataTransfer?.setData('text/plain',String(i));});wrap.addEventListener('dragend',()=>{drag=null;});}
      wrap.addEventListener('dragover',e=>{if(drag!==null&&drag!==i)e.preventDefault();});wrap.addEventListener('drop',e=>{if(!this.multiple&&!this.input.readOnly&&drag!==null&&drag!==i){e.preventDefault();e.stopPropagation();this.ev.move?.(drag,i);drag=null;}});
      return wrap;
    };
    const reveal=new Set<number>();const target=this.boardVariableTarget;
    if(target && target.source===this.input.model)for(let p=m.flat[target.index].parent;p>=0;p=m.flat[p].parent)reveal.add(p);
    const descend=(i:number,parent:HTMLElement)=>{const f=m.flat[i],wrap=card(i,parent);if(reveal.has(i)||!m.styles.get(f.path)?.collapsed){const nest=el('div','emm-board-children',wrap);f.children.forEach(k=>descend(k,nest));}};
    for(const root of m.flat.filter(f=>f.parent<0)){
      const section=el('section','emm-board-section',board);card(root.idx,section,true);const columns=el('div','emm-board-columns',section);
      for(const ci of root.children){const f=m.flat[ci],column=el('div','emm-board-column',columns);card(ci,column,true);if(reveal.has(ci)||!m.styles.get(f.path)?.collapsed)f.children.forEach(k=>descend(k,column));}
    }
    board.addEventListener('click',e=>{if(!(e.target as Element).closest('[data-i]'))this.ev.select?.(null);});board.scrollLeft=scroll;
  }

  destroy(): void {
    this.cancelGesture();
    this.offCodeRender?.();this.offCodeRender=null;
    this.indicators?.destroy(); this.indicators=null;
    this.originalPanel?.destroy(); this.originalPanel=null;
    this.originalSearch?.destroy(); this.originalSearch=null;
    this.creationDialog?.destroy();this.creationDialog=null;
    this.ro?.disconnect();
    this.chrome?.destroy();
    this.fullscreenPlaceholder?.remove();
    this.root.remove();
  }

  get element(): HTMLElement { return this.root; }

  focus(): void {
    this.root.focus({ preventScroll: true });
  }

  // ── 그리기 ────────────────────────────────────────────────────────────
  render(input: RenderInput): void {
    const key=this.ev.documentKey?.()??input.model?.title;
    const selectionChanged=input.selected!==this.input.selected||(input.selectedIndices??[]).join(',')!==(this.input.selectedIndices??[]).join(',');
    if(input.model===this.input.model&&selectionChanged)this.attachmentEpoch++;
    if(this.gesture&&(input.model!==this.gesture.source||key!==this.gesture.key||input.layout!==this.input.layout||input.readOnly!==this.input.readOnly||selectionChanged))this.cancelGesture();
    if(selectionChanged||input.model!==this.input.model)this.closeMenu();
    if(this.renderedDocumentKey!==key){this.attachmentEpoch++;this.chrome?.closePanel();this.renderedDocumentKey=key;}
    this.input = input;
    if(input.readOnly || !input.model)this.tagPainter=null;
    else if(this.tagPainter && !this.noteData(input.model).chips.some(ts=>ts.includes(this.tagPainter!)))this.tagPainter=null;
    const lang = this.opts.lang;
    if (this.layoutSel) this.layoutSel.value = input.layout;
    this.indicators?.destroy(); this.indicators=null; this.indicatorHost=null;
    while (this.world.firstChild) this.world.removeChild(this.world.firstChild);
    this.laid.clear();this.minimapNodes=[];
    const raw = input.model;
    const m = raw && this.valueView && raw.flat.length ? variableDisplayModel(raw,this.variables(raw)) : raw;
    if (!m || m.flat.length === 0) {
      this.lastBox = null;
      if (this.statusEl) this.statusEl.textContent = S(lang, 'noMap');
      this.updateChrome();
      return;
    }
    if (input.layout === 'kanban' && !this.opts.compact) {
      m.map.settings=readPreferences(m).settings;
      for(const f of m.flat){const core=nodeStyleToCoreStyle(m.styles.get(f.path)??{});f.node.style=core.style;f.node.textAlign=core.textAlign;}
      this.renderBoard(m); this.updateChrome(); return; }
    this.board?.remove(); this.board = null; this.svgEl.classList.remove('emm-hidden');
    const t0 = performance.now();
    const nodes = layoutModel(m, input.layout, this.searchRevealPath,this.boardVariableTarget?.source===raw?this.boardVariableTarget?.index:undefined);
    const prefs = readPreferences(m);
    const ms = performance.now() - t0;
    const byId = new Map(nodes.map((n) => [n.id, n]));
    for (const n of nodes) {
      const i = m.byId.get(n.id);
      if (i !== undefined) this.laid.set(i, n);
    }

    // 색: 노드에 정한 색 → 없으면 1레벨 가지 색을 물려받는다
    const colorOf = new Map<string, string>();
    let k = 0;
    for (const n of nodes) {
      const i = m.byId.get(n.id);
      const own = i !== undefined ? m.styles.get(m.flat[i].path)?.color : undefined;
      const hex = own ? COLOR_HEX[own] ?? own : undefined;
      if (n.depth === 0) colorOf.set(n.id, hex ?? 'var(--emm-root, #1F2A44)');
      else if (n.depth === 1) { const auto = BRANCH_COLORS[k++ % BRANCH_COLORS.length]; colorOf.set(n.id, hex ?? auto); }
      else colorOf.set(n.id, hex ?? colorOf.get(n.parent ?? '') ?? BRANCH_COLORS[0]);
    }

    this.centerOf.clear();
    const cIdx = new Map<string, number>();
    { let ci = -1; for (const n of nodes) { if (n.depth === 0) ci++; cIdx.set(n.id, ci); const i = m.byId.get(n.id); if (i !== undefined) this.centerOf.set(i, ci); } }
    const edges = svg('g', { class: 'emm-edges' }, this.world);
    for (const n of nodes) {
      if (!n.parent) continue;
      const p = byId.get(n.parent);
      if (!p) continue;
      svg('path', { d: edgePath(p, n, input.layout), stroke: colorOf.get(n.id) ?? '#999', class: 'emm-edge', 'data-c': cIdx.get(n.id) ?? 0, 'stroke-width': n.depth === 1 ? 2.4 : 1.6 }, edges);
    }

    const layer = svg('g', { class: 'emm-nodes' }, this.world);
    const selectedSet=new Set(this.indices());
    const hostFontStyle = getComputedStyle(this.root.ownerDocument.body);
    const hostMeasureFamily = hostFontStyle.getPropertyValue('--font-interface') || hostFontStyle.fontFamily;
    for (const n of nodes) {
      const i = m.byId.get(n.id);
      if (i === undefined) continue;
      const f = m.flat[i];
      const color = colorOf.get(n.id) ?? '#999';
      const selected = selectedSet.has(i);
      const g = svg('g', { class: `emm-node emm-depth-${Math.min(n.depth, 3)}${selected ? ' is-selected' : ''}`, 'data-i': i, 'data-c': cIdx.get(n.id) ?? 0 }, layer);
      const x = n.x - n.w / 2;
      const y = n.y - n.h / 2;
      const r = n.depth === 0 ? Math.min(n.h / 2, 18) : 8;
      const own = !!m.styles.get(f.path)?.color;
      const st = m.styles.get(f.path), level = Math.min(n.depth, 4);
      const shape = st?.shape ?? prefs.settings.levelShapes?.[level] ?? 'rounded';
      const attrs: Record<string,string|number> = n.depth === 0 ? { fill: color, class: 'emm-box' + (own ? '' : ' emm-box-root-auto') }
        : n.depth === 1 || own ? { fill: color, 'fill-opacity': 0.16, stroke: color, 'stroke-width': 1.6, class: 'emm-box emm-box-tint' }
        : { fill: 'var(--background-primary)', stroke: color, class: 'emm-box emm-box-plain' };
      const font = prefs.settings.levelFonts?.[level];
      const resolved = resolveNodeStyle(st,{depth:n.depth,shape,fill:String(attrs.fill),borderColor:String(attrs.stroke ?? color),
        textColor:n.depth===0?'var(--text-on-accent, #fff)':'var(--text-normal)',fillOpacity:Number(attrs['fill-opacity'] ?? 1),
        strokeWidth:Number(attrs['stroke-width'] ?? 1.5),fontWeight:n._fontWeight,align:font?.align});
      // Host colors differ from Core's theme palette; project the actual paint only.
      this.minimapNodes.push({...n,style:{...n.style,fillColor:st?.fillColor&&st.fillColor!=='transparent'?resolved.fill:resolved.borderColor}});
      const paint = {...attrs,fill:resolved.fill,stroke:resolved.borderColor,'fill-opacity':resolved.fillOpacity,'stroke-width':resolved.strokeWidth};
      delete (paint as {class?:unknown}).class;
      const body = nodeShape(g, shape, x, y, n.w, n.h, paint,{depth:n.depth,borderStyle:resolved.borderStyle});
      body.classList.add('emm-shape-body');
      if(shape==='none') svg('path',{d:`M ${x} ${y+n.h} H ${x+n.w}`,stroke:resolved.borderColor,'stroke-width':resolved.strokeWidth,fill:'none'},g);
      if (selected) svg('rect', { x: x - 3, y: y - 3, width: n.w + 6, height: n.h + 6, rx: r + 3, class: 'emm-sel' }, g);

      const lines = (n._lines && n._lines.length ? n._lines : [n.text]).map(displayText);
      const fs = n._fontSize ?? (n.depth === 0 ? 18 : 14);
      const lh = n._lineHeight ?? Math.round(fs * 1.35);
      const rich=layoutRichBlocks(n,lines.length,fs,lh);
      const blockH = rich?.height ?? lines.length * lh;
      const align = resolved.align;
      const chosenFamily = st?.fontFamily?.trim() || font?.family?.trim();
      const ink = measureTextBlockMetrics(lines,fs,{weight:resolved.fontWeight,italic:resolved.fontStyle==='italic',family:chosenFamily && chosenFamily!=='inherit' ? chosenFamily : hostMeasureFamily});
      const innerBox = shapeTextBox(shape,n.w,n.h,resolved.paddingX,resolved.paddingY,resolved.borderStyle);
      const reserve=n.icon?26:0,iconRight=n.iconSide==='right';
      const textBox={...innerBox,left:innerBox.left+(iconRight?0:reserve),right:innerBox.right-(iconRight?reserve:0),width:innerBox.width-reserve,cx:innerBox.cx+(iconRight?-reserve:reserve)/2};
      if(n.icon){const mark=svg('text',{x:x+(iconRight?innerBox.right-13:innerBox.left+13),y:y+innerBox.cy,'font-size':20,'text-anchor':'middle','dominant-baseline':'central',class:'emm-node-icon','pointer-events':'none'},g);mark.textContent=n.icon;}
      const textX = x + (align === 'left' ? textBox.left + ink.leftOverhang : align === 'right' ? textBox.right - ink.rightOverhang : textBox.cx + (ink.leftOverhang - ink.rightOverhang)/2);
      const textCenterY = y + textBox.cy;
      if(resolved.highlight) svg('rect',{x:x+textBox.left,y:textCenterY-blockH/2,width:textBox.width,height:blockH,fill:'#FDE68A','fill-opacity':.65,rx:3,'pointer-events':'none'},g);
      const textEl = svg('text', {
        x: textX, y: textCenterY - blockH / 2 + (lh + ink.ascent - ink.descent)/2, 'font-size': fs,
        'font-weight': resolved.fontWeight, 'font-style':resolved.fontStyle, 'text-decoration':resolved.textDecoration, 'text-anchor': align === 'left' ? 'start' : align === 'right' ? 'end' : 'middle',
        class: n.depth === 0 ? 'emm-text emm-text-root' : 'emm-text',
      }, g);
      if (st?.fontFamily || font?.family) textEl.style.fontFamily = st?.fontFamily ?? font?.family ?? '';
      textEl.style.fill = resolved.textColor;
      textEl.style.fontWeight=String(resolved.fontWeight); textEl.style.fontStyle=resolved.fontStyle; textEl.style.textDecoration=resolved.textDecoration;
      lines.forEach((line, li) => {
        const ts = svg('tspan', rich?{x:textX,y:textCenterY-blockH/2+rich.lineTops[li]+(lh+ink.ascent-ink.descent)/2}:{ x: textX, dy: li === 0 ? 0 : lh }, textEl);
        ts.textContent = line;
      });
      // Substitution may introduce synthetic rich blocks. Allow the existing
      // editor only when all displayed block ordinals still denote the source.
      const rawBody=raw?.flat[i].node.text??f.node.text;
      const blocks=(text:string)=>JSON.stringify([visibleCodeBlocks(text).map(b=>[b.lang,b.code]),parseMdTables(text).map(b=>[b.headers,b.rows,b.aligns])]);
      const shifted=rich && this.valueView && rawBody!==f.node.text && blocks(rawBody)!==blocks(f.node.text);
      if(rich)paintRichBlocks(g,rich,{x:x+textBox.left,y:textCenterY-blockH/2,color:resolved.textColor,border:resolved.borderColor,fontFamily:chosenFamily&&chosenFamily!=='inherit'?chosenFamily:hostMeasureFamily,readOnly:input.readOnly || !!shifted,onEdit:(kind,ordinal)=>{if(kind==='table')this.openTableDialog(i,ordinal);else this.openCodeDialog(i,ordinal);}});
      const chips=this.visibleTags(i);if(chips.length){const label=svg('text',{x:n.x,y:y+n.h+12,'text-anchor':'middle','font-size':10,fill:'var(--text-muted)',class:'emm-node-tags','pointer-events':'none'},g);label.textContent=chips.map(t=>'#'+t).join(' ');}
      const noteCount = visibleNoteCount(f.node);
      if (noteCount > 0) {
        const mark = svg('text', { x: x + n.w - 6, y: y + 12, 'font-size': 12, 'text-anchor': 'end', class: 'emm-note-mark' }, g);
        mark.textContent = '≡';
        mark.addEventListener('click', (e) => { e.stopPropagation(); this.ev.jump?.(i); });
      }
      // 접기/펼치기 단추 — 하위가 있는 노드의 바깥쪽 끝
      const kids = f.children.length;
      if (kids && n.depth > 0 && !this.opts.compact) {
        const left = n.side === 'left';
        const cx = left ? x - 9 : x + n.w + 9;
        const collapsed = !!f.node.collapsed;
        const tg = svg('g', { class: 'emm-toggle' }, g);
        svg('circle', { cx, cy: n.y, r: collapsed ? 9 : 7, stroke: color }, tg);
        const tt = svg('text', { x: cx, y: n.y + 4, 'font-size': collapsed ? 10 : 12, 'text-anchor': 'middle' }, tg);
        tt.textContent = collapsed ? String(kids) : '−';
        tg.addEventListener('click', (e) => { e.stopPropagation(); if (!this.input.readOnly&&!this.multiple) this.ev.toggleCollapse?.(i); });
      }
      const tip = svg('title', {}, g);
      tip.textContent = f.node.text;
      g.addEventListener('click', (e) => {
        if (this.suppressClick) return;
        e.stopPropagation();
        this.closeMenu();
        this.canvasPick(i,raw,e);
        this.focus();
      });
      g.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        if (!this.input.readOnly) this.startEdit(i);
        else this.ev.jump?.(i);
      });
    }

    this.indicatorHost=svg('g',{class:'emm-original-indicators'},this.world);
    this.lastBox = boxOf(nodes);
    if (!this.fitted) this.fit();
    else this.apply();
    if (this.statusEl) {
      const parts = [S(lang, 'nodes', { n: nodes.length }), `${ms.toFixed(0)}ms`];
      if (input.readOnly) parts.unshift(S(lang, 'readonly'));
      this.statusEl.textContent = parts.join(' · ');
    }
    if (this.orphanBtn) {
      this.orphanBtn.classList.toggle('emm-hidden', !input.orphans.length);
      this.orphanBtn.textContent = S(lang, 'orphans', { n: input.orphans.length });
    }
    this.updateChrome();
  }

  private updateIndicators(): void {
    const m=this.input.model,i=this.single,n=i===null?undefined:this.laid.get(i);
    if (!this.indicatorHost || !m || i===null || !n || this.input.readOnly || this.opts.compact || this.editor || this.drag?.on) {
      this.indicators?.destroy();this.indicators=null;return;
    }
    const layout=effectiveLayout(m,i,{...readPreferences(m),layout:this.input.layout});
    const rootChildSides: ('left'|'right'|'down')[] = layout==='radial-bidirectional'?['left','right']:layout==='tree-down'?['down']:['right'];
    const context={node:n,zoom:this.scale*100,theme:this.isDark()?'dark' as const:'light' as const,rootChildSides,effLayout:layout,
      onAddChild:(side?:'left'|'right')=>this.ev.addChild?.(i,side),onAddParent:()=>this.ev.addParent?.(i),
      onAddSiblingBefore:()=>this.ev.addBefore?.(i),onAddSiblingAfter:()=>this.ev.addSibling?.(i)};
    if(this.indicators)this.indicators.update(context);else this.indicators=mountOriginalIndicators(this.indicatorHost,context);
  }

  /** 노트에 끼워 넣는 작은 맵 — 글만 받아 그린다 (보기 전용) */
  renderText(md: string, title: string, layout: LayoutType = 'radial-bidirectional'): void {
    this.render({ model: buildModel(md, title), layout, selected: null, orphans: [], readOnly: true });
  }

  // ── 이름 편집 ─────────────────────────────────────────────────────────
  startEdit(i: number, initial?: string): void {
    if(this.multiple||this.input.readOnly)return;
    if (this.input.layout === 'kanban') { const f = this.input.model?.flat[i]; if (f) this.promptText(this.opts.lang === 'ko' ? '이름 변경' : 'Rename', f.node.text, false, text => this.ev.rename?.(i, text)); return; }
    const n = this.laid.get(i);
    const m = this.input.model;
    if (!n || !m) return;
    this.closeEdit(false);
    const f = m.flat[i];
    const raw = f.titleFrom >= 0 ? m.text.slice(f.titleFrom, f.titleTo) : f.node.text;
    const box = this.screenBox(n);
    const inp = el('input', 'emm-edit', this.root);
    inp.type = 'text';
    inp.value = initial ?? raw;
    inp.style.left = `${box.left}px`;
    inp.style.top = `${box.top + box.height / 2 - 15}px`;
    inp.style.width = `${Math.max(140, box.width + 24)}px`;
    this.editor = inp;
    this.updateIndicators();
    let done = false;
    const commit = (save: boolean) => {
      if (done) return;
      done = true;
      const v = inp.value;
      this.closeEdit(false);
      this.focus();
      if (save && this.input.model===m && !this.multiple && !this.input.readOnly && v.trim() && v !== raw) this.ev.rename?.(i, v);
    };
    inp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- keyCode 229 catches IME keydown events that isComposing misses on some platforms
      if (e.isComposing || e.keyCode === 229) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); commit(true); this.ev.save?.(); }
      else if (e.key === 'Enter') { e.preventDefault(); commit(true); }
      else if (e.key === 'Escape') { e.preventDefault(); commit(false); }
    });
    inp.addEventListener('blur', () => commit(true));
    inp.focus();
    inp.select();
  }

  private closeEdit(_save: boolean): void {
    if (this.editor) {
      const e = this.editor;
      this.editor = null;
      e.remove();
      this.updateIndicators();
    }
  }

  isEditing(): boolean {
    return !!this.editor;
  }

  // ── 노트 보기 ─────────────────────────────────────────────────────────
  showNote(i: number, fill: (body: HTMLElement) => void): void {
    this.closeNote();
    const n = this.laid.get(i);
    const box = n ? this.screenBox(n) : {left:40,top:60,width:180,height:40};
    const panel = el('div', 'emm-note', this.root);
    const head = el('div', 'emm-note-head', panel);
    el('span', '', head, displayText((n?.text ?? this.input.model?.flat[i]?.node.text ?? '').split('\n')[0]));
    const x = el('button', 'emm-btn', head, '×');
    x.addEventListener('click', () => this.closeNote());
    const body = el('div', 'emm-note-body markdown-rendered', panel);
    const nf = this.input.model ? readPreferences(this.input.model).settings.noteFont : undefined;
    if (nf?.size) body.style.fontSize = nf.size + 'px'; if (nf?.family) body.style.fontFamily = nf.family;
    fill(body);
    panel.style.left = `${Math.min(box.left + box.width + 12, this.root.clientWidth - 340)}px`;
    panel.style.top = `${Math.max(44, box.top - 10)}px`;
    this.noteEl = panel;
  }

  closeNote(): void {
    this.noteEl?.remove();
    this.noteEl = null;
  }

  // ── 메뉴 ─────────────────────────────────────────────────────────────
  private openMenu(x: number, y: number, build: (menu: HTMLElement) => void): void {
    this.closeMenu();
    const menu = el('div', 'emm-menu menu', this.root);
    build(menu);
    const r = this.root.getBoundingClientRect();
    menu.style.left = `${Math.min(x - r.left, r.width - 220)}px`;
    menu.style.top = `${Math.min(y - r.top, r.height - menu.offsetHeight - 8)}px`;
    this.menuEl = menu;
  }

  closeMenu(): void {
    this.menuEl?.remove();
    this.menuEl = null;
  }

  private item(menu: HTMLElement, label: string, fn: () => void, disabled = false): void {
    const it = el('div', `emm-menu-item menu-item${disabled ? ' is-disabled' : ''}`, menu, label);
    if (!disabled) it.addEventListener('click', (e) => { e.stopPropagation(); this.closeMenu(); fn(); });
  }

  openNodeMenu(i: number, x: number, y: number): void {
    const m = this.input.model;
    if (!m||this.multiple) return;
    const f = m.flat[i];
    const L = this.opts.lang;
    const ro = this.input.readOnly;
    const isRoot = f.parent < 0;
    this.openMenu(x, y, (menu) => {
      this.item(menu, S(L, 'rename'), () => this.startEdit(i), ro || isRoot && f.kind === 'virtual');
      this.item(menu, S(L, 'addChild'), () => this.ev.addChild?.(i), ro);
      this.item(menu, S(L, 'addSibling'), () => this.ev.addSibling?.(i), ro || isRoot);
      this.item(menu, L === 'ko' ? '이전 형제 추가' : 'Add previous sibling', () => this.ev.addBefore?.(i), ro || isRoot);
      this.item(menu, L === 'ko' ? '부모 노드 추가' : 'Add parent', () => this.ev.addParent?.(i), ro || isRoot);
      this.item(menu, L === 'ko' ? '여러 노드 추가…' : 'Add multiple nodes…', () => this.openMultiAdd(i), ro);
      this.item(menu, L === 'ko' ? '달력 노드 추가…' : 'Add calendar nodes…', () => this.openCalendar(i), ro);
      this.item(menu,L==='ko'?'본문 표 추가…':'Add body table…',()=>this.openTableDialog(i),ro);
      this.item(menu,L==='ko'?'본문 코드 추가…':'Add body code…',()=>this.openCodeDialog(i),ro);
      this.item(menu, S(L, 'moveUp'), () => this.ev.reorder?.(i, -1), ro || isRoot);
      this.item(menu, S(L, 'moveDown'), () => this.ev.reorder?.(i, 1), ro || isRoot);
      if (f.children.length && f.parent >= 0) this.item(menu, S(L, f.node.collapsed ? 'expand' : 'collapse'), () => this.ev.toggleCollapse?.(i), ro);
      const sw = el('div', 'emm-swatches', menu);
      el('span', 'emm-swatch-label', sw, S(L, 'color'));
      for (const c of COLOR_NAMES) {
        const b = el('button', 'emm-swatch', sw);
        b.style.background = COLOR_HEX[c];
        b.title = c;
        b.disabled = ro;
        b.addEventListener('click', (e) => { e.stopPropagation(); this.closeMenu(); this.ev.color?.(i, c); });
      }
      const none = el('button', 'emm-swatch emm-swatch-none', sw, '×');
      none.title = S(L, 'noColor');
      none.disabled = ro;
      none.addEventListener('click', (e) => { e.stopPropagation(); this.closeMenu(); this.ev.color?.(i, null); });
      if (visibleNoteCount(f.node)) this.item(menu, S(L, 'showNote'), () => this.ev.jump?.(i));
      this.item(menu, S(L, 'showInText'), () => this.ev.jump?.(i), f.line < 0);
      for (const key of this.input.orphans) this.item(menu, S(L, 'attachOrphan', { k: key }), () => this.ev.attachOrphan?.(i, key), ro);
      this.item(menu, S(L, 'remove'), () => this.ev.remove?.(i), ro || isRoot);
    });
  }

  private openOrphanMenu(x: number, y: number): void {
    const L = this.opts.lang;
    const sel = this.single;
    this.openMenu(x, y, (menu) => {
      for (const key of this.input.orphans) {
        this.item(menu, S(L, 'attachOrphan', { k: key }), () => {
          if (sel === null) return;
          this.ev.attachOrphan?.(sel, key);
        }, sel === null || this.input.readOnly);
        this.item(menu, S(L, 'dropOrphan', { k: key }), () => this.ev.dropOrphan?.(key), this.input.readOnly);
      }
    });
  }

  // ── 키보드 ───────────────────────────────────────────────────────────
  private onKey(e: KeyboardEvent): void {
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- keyCode 229 catches IME keydown events that isComposing misses on some platforms
    if (this.editor || e.isComposing || e.keyCode === 229) return;
    const target=e.target as Element;
    if(e.key!=='Escape'&&target.closest('input,textarea,select,button,[contenteditable="true"]'))return;
    if(e.altKey&&!e.ctrlKey&&!e.metaKey&&e.key.toLowerCase()==='h'){e.preventDefault();this.toggleMinimap();return;}
    const m = this.input.model;
    const i = this.input.selected;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); if (e.shiftKey) this.ev.redo?.(); else this.ev.undo?.(); return; }
    if (mod && (e.key === 'y' || e.key === 'Y')) { e.preventDefault(); this.ev.redo?.(); return; }
    if(mod&&e.key.toLowerCase()==='s'){e.preventDefault();this.ev.save?.();return;}
    if(e.key==='Escape'&&this.gesture){e.preventDefault();this.cancelGesture();return;}
    if (e.key === 'Escape') { this.closeMenu(); this.closeNote(); this.chrome?.closePanel(); if(this.fullscreenPlaceholder)this.toggleFullscreen();else this.ev.select?.(null); return; }
    if(m&&this.multiple){if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();this.removeSelection();}return;}
    if (!m || i === null) return;
    const f = m.flat[i];
    const ro = this.input.readOnly;
    const go = (j: number | undefined) => { if (j !== undefined && j >= 0) { e.preventDefault(); this.ev.select?.(j); } };
    if (e.altKey && e.key === 'ArrowUp') { e.preventDefault(); if (!ro) this.ev.reorder?.(i, -1); return; }
    if (e.altKey && e.key === 'ArrowDown') { e.preventDefault(); if (!ro) this.ev.reorder?.(i, 1); return; }
    if(mod&&e.key==='ArrowLeft'){e.preventDefault();if(!ro&&f.parent>=0)this.ev.addParent?.(i);return;}
    if(e.key===' '){e.preventDefault();if(ro)return;if(mod&&e.shiftKey){if(f.parent>=0)this.ev.addBefore?.(i);}else if(mod)this.openMultiAdd(i);else if(e.shiftKey){if(f.parent>=0)this.ev.addSibling?.(i);}else this.ev.addChild?.(i);return;}
    switch (e.key) {
      case 'Tab': e.preventDefault(); if (!ro) this.ev.addChild?.(i); return;
      case 'Enter': e.preventDefault(); if (!ro && f.parent >= 0) this.ev.addSibling?.(i); return;
      case 'F2': e.preventDefault(); if (!ro) this.startEdit(i); return;
      case 'Delete': case 'Backspace': e.preventDefault(); if (!ro) this.ev.remove?.(i); return;
      case 'ArrowUp': { const s = m.flat[f.parent]?.children ?? []; go(s[s.indexOf(i) - 1]); return; }
      case 'ArrowDown': { const s = m.flat[f.parent]?.children ?? []; go(s[s.indexOf(i) + 1]); return; }
      case 'ArrowLeft': {
        const n = this.laid.get(i);
        if (n?.side === 'left') go(f.node.collapsed ? undefined : f.children[0]); else go(f.parent);
        return;
      }
      case 'ArrowRight': {
        const n = this.laid.get(i);
        if (n?.side === 'left') go(f.parent); else go(f.node.collapsed ? undefined : f.children[0]);
        return;
      }
    }
  }

  // ── 화면 이동 · 끌어서 옮기기 ──────────────────────────────────────────
  private nodeAt(t: Element | null): number | null {
    const g = t?.closest?.('.emm-node');
    const v = g?.getAttribute('data-i');
    return v == null ? null : Number(v);
  }

  private onDown(e:PointerEvent):void {
    if(this.gesture||(e.button!==0&&e.button!==2))return;
    this.suppressClick=false;this.suppressContext=false;
    const node=this.nodeAt(e.target as Element),right=e.button===2;
    const kind=right||this.panMode?'pan':node!==null?'node':this.input.model?'box':'pan';
    if(kind==='node'&&(e.target as Element).closest('.emm-toggle'))return;
    const mode=e.ctrlKey||e.metaKey?'toggle':e.shiftKey?'add':'replace';
    this.gesture={kind,id:e.pointerId,source:this.input.model,key:this.ev.documentKey?.()??this.input.model?.title,right,node,
      x:e.clientX,y:e.clientY,tx:this.tx,ty:this.ty,active:false,mode,base:kind==='box'?this.indices():[]};
    if(kind==='node'&&node!==null&&!this.multiple&&mode==='replace'&&!this.input.readOnly&&!this.opts.compact){
      this.drag={i:node,x:e.clientX,y:e.clientY,on:false,target:null};
    }
    // Capture at the node for an ordinary click (capturing on the SVG would
    // retarget the compatibility click away from the node and its subcontrols).
    const target=kind==='node'?e.target as Element:this.svgEl;
    this.pointerOwner=target;try{target.setPointerCapture?.(e.pointerId);}catch{this.cancelGesture();return;}
    if(kind!=='node'){e.preventDefault();this.focus();}
  }

  private onMove(e:PointerEvent):void {
    const g=this.gesture;if(!g||g.id!==e.pointerId)return;
    if(g.source!==this.input.model||g.key!==(this.ev.documentKey?.()??this.input.model?.title)){this.cancelGesture();return;}
    const dx=e.clientX-g.x,dy=e.clientY-g.y;
    if(!g.active&&(g.kind==='box'?(Math.abs(dx)+Math.abs(dy))/this.scale<=4:Math.abs(dx)+Math.abs(dy)<=3))return;
    g.active=true;
    if(g.kind==='pan'){this.tx=g.tx+dx;this.ty=g.ty+dy;this.fitted=true;this.apply();return;}
    if(g.kind==='box'){
      const r=this.svgEl.getBoundingClientRect();
      if(!g.rect){const rect=g.rect=this.svgEl.ownerDocument.createElementNS(SVG_NS,'rect');
        for(const [k,v] of Object.entries({class:'emm-selection-box',fill:'#2563eb','fill-opacity':'.08',stroke:'#2563eb','stroke-width':'1.4','stroke-dasharray':'5 3','pointer-events':'none'}))rect.setAttribute(k,v);
        this.svgEl.appendChild(rect);
      }
      for(const [k,v] of Object.entries({x:Math.min(g.x,e.clientX)-r.left,y:Math.min(g.y,e.clientY)-r.top,width:Math.abs(dx),height:Math.abs(dy)}))g.rect.setAttribute(k,String(v));
      return;
    }
    const d=this.drag;if(!d||this.multiple||this.input.readOnly)return;
    if(!d.on){d.on=true;this.root.classList.add('emm-dragging');this.updateIndicators();this.world.querySelector(`.emm-node[data-i="${d.i}"]`)?.classList.add('is-dragged');}
    const under=this.root.ownerDocument.elementFromPoint(e.clientX,e.clientY),t=under&&this.svgEl.contains(under)?this.nodeAt(under):null;
    if(t!==d.target){this.world.querySelectorAll('.is-drop').forEach(x=>x.classList.remove('is-drop'));d.target=t!==null&&t!==d.i?t:null;
      if(d.target!==null)this.world.querySelector(`.emm-node[data-i="${d.target}"]`)?.classList.add('is-drop');}
  }

  private onUp(e:PointerEvent):void {
    const g=this.gesture;if(!g||g.id!==e.pointerId)return;
    this.onMove(e);if(this.gesture!==g)return;
    const d=this.drag;
    this.finishGesture();this.suppressClick=g.active||g.right;this.suppressContext=g.right;
    if(g.kind==='box'&&g.source&&g.active){
      const r=this.svgEl.getBoundingClientRect(),x1=(Math.min(e.clientX,g.x)-r.left-this.tx)/this.scale,x2=(Math.max(e.clientX,g.x)-r.left-this.tx)/this.scale,
        y1=(Math.min(e.clientY,g.y)-r.top-this.ty)/this.scale,y2=(Math.max(e.clientY,g.y)-r.top-this.ty)/this.scale;
      const hits:number[]=[];for(const [i,n] of this.laid)if(n.x+n.w/2>=x1&&n.x-n.w/2<=x2&&n.y+n.h/2>=y1&&n.y-n.h/2<=y2)hits.push(i);
      this.selectHits(g.source,hits,g.base,g.mode);
    }else if(g.right&&!g.active&&g.node!==null&&!this.opts.compact){this.ev.select?.(g.node);this.openNodeMenu(g.node,e.clientX,e.clientY);}
    else if(g.kind==='node'&&d?.on&&d.target!==null&&!this.multiple&&!this.input.readOnly&&g.source&&this.ev.isCurrentModel?.(g.source)!==false)this.ev.move?.(d.i,d.target);
  }

  private finishGesture():void {
    const g=this.gesture;if(!g)return;this.gesture=null;g.rect?.remove();
    const capture=this.pointerOwner;this.pointerOwner=null;
    try{if(capture?.hasPointerCapture?.(g.id))capture.releasePointerCapture(g.id);}catch{/* detached capture owner */}
    if(this.drag?.on)this.endDrag();else this.drag=null;
  }
  private pointerOwner:Element|null=null;
  private cancelGesture():void {if(this.gesture){this.suppressContext=this.gesture.right;this.suppressClick=true;this.finishGesture();}}
  private endDrag(): void {
    this.drag = null;
    this.root.classList.remove('emm-dragging');
    this.world.querySelectorAll('.is-drop, .is-dragged').forEach((x) => x.classList.remove('is-drop', 'is-dragged'));
    this.updateIndicators();
  }

  private screenBox(n: LaidOutNode): { left: number; top: number; width: number; height: number } {
    const sr = this.svgEl.getBoundingClientRect();
    const rr = this.root.getBoundingClientRect();
    return {
      left: sr.left - rr.left + this.tx + (n.x - n.w / 2) * this.scale,
      top: sr.top - rr.top + this.ty + (n.y - n.h / 2) * this.scale,
      width: n.w * this.scale,
      height: n.h * this.scale,
    };
  }

  fit(): void {
    if(this.board){this.scale=1;this.board.style.setProperty('zoom','1');this.updateChrome();return;}
    if (!this.lastBox) return;
    const rect = this.svgEl.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const b = this.lastBox;
    const bw = b.maxX - b.minX + 80;
    const bh = b.maxY - b.minY + 80;
    this.scale = Math.max(0.1, Math.min(rect.width / bw, rect.height / bh, 1.4));
    this.tx = rect.width / 2 - ((b.minX + b.maxX) / 2) * this.scale;
    this.ty = rect.height / 2 - ((b.minY + b.maxY) / 2) * this.scale;
    this.fitted = true;
    this.apply();
  }

  /** Reveal folded ancestors for source navigation, without changing saved folds. */
  prepareSourceSelection(m:Model,i:number):boolean {
    if(this.input.model!==m||!m.flat[i]||this.editor||this.creationDialog||this.noteDialog||this.gesture)return false;
    this.boardVariableTarget={source:m,index:i};this.searchRevealPath=m.flat[i].path;
    this.focusView=null;this.tagPainter=null;return true;
  }

  /** 선택한 노드가 화면 밖이면 보이게 옮긴다. 입력 포커스는 바꾸지 않는다. */
  reveal(i: number): void {
    if(this.board){this.board.querySelector<HTMLElement>(`[data-i="${i}"]`)?.scrollIntoView({block:'nearest',inline:'nearest'});return;}
    const n = this.laid.get(i);
    if (!n) return;
    const rect = this.svgEl.getBoundingClientRect();
    const sx = this.tx + n.x * this.scale, sy = this.ty + n.y * this.scale;
    const pad = 40, panel=this.chrome?.panelEl;
    const covered=panel&&!panel.hidden?Math.max(0,Math.min(rect.width-2*pad,panel.getBoundingClientRect().right-rect.left)):0;
    const left=Math.max(pad,covered+pad);
    if (sx < left || sx > rect.width - pad || sy < pad || sy > rect.height - pad) {
      this.tx += (left+rect.width-pad) / 2 - sx;
      this.ty += rect.height / 2 - sy;
      this.apply();
    }
  }

  private zoomBy(f: number, cx?: number, cy?: number): void {
    const rect = this.svgEl.getBoundingClientRect();
    const px = cx ?? rect.width / 2;
    const py = cy ?? rect.height / 2;
    const ns = Math.max(0.1, Math.min(4, this.scale * f));
    this.tx = px - ((px - this.tx) * ns) / this.scale;
    this.ty = py - ((py - this.ty) * ns) / this.scale;
    this.scale = ns;
    this.apply();
  }

  private apply(): void {
    this.world.setAttribute('transform', `translate(${this.tx.toFixed(1)},${this.ty.toFixed(1)}) scale(${this.scale.toFixed(4)})`);
    this.updateChrome();
  }

  private onWheel(e: WheelEvent): void {
    if(this.gesture){e.preventDefault();return;}
    e.preventDefault();
    const rect = this.svgEl.getBoundingClientRect();
    if (e.ctrlKey || e.metaKey) this.zoomBy(Math.exp(-e.deltaY * 0.0025), e.clientX - rect.left, e.clientY - rect.top);
    else {
      // Chromium/OS may send Shift+wheel on X already; other paths retain Y.
      const {dx,dy}=minimapWheelDelta(e,rect.width,rect.height);
      this.tx -= dx; this.ty -= dy;
      this.apply();
    }
  }
}

function boxOf(nodes: LaidOutNode[]) {
  const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const n of nodes) {
    b.minX = Math.min(b.minX, n.x - n.w / 2);
    b.maxX = Math.max(b.maxX, n.x + n.w / 2);
    b.minY = Math.min(b.minY, n.y - n.h / 2);
    b.maxY = Math.max(b.maxY, n.y + n.h / 2);
  }
  return b;
}

// ── 연결선 — 공개 코어 apps/frontend/src/editor/edge-renderer/EdgeRenderer.tsx 의
//    경로 규칙을 그대로 옮겼다 (그 파일은 React 부품이라 직접 가져오지 않는다).
const RADIAL = new Set(['radial', 'both-radial', 'radial-right', 'radial-left', 'radial-bidirectional', 'free', 'freeform']);
const PROCESS = new Set(['progress-tree', 'process-tree-right', 'process-tree-right-a', 'process-tree-right-b']);
const PROCESS_SPINE_INSET = 14;

function radialPath(f: LaidOutNode, t: LaidOutNode): string {
  const left = t.side === 'left';
  const fx = left ? f.x - f.w / 2 : f.x + f.w / 2;
  const tx = left ? t.x + t.w / 2 : t.x - t.w / 2;
  const mx = (fx + tx) / 2;
  return `M ${fx} ${f.y} C ${mx} ${f.y}, ${mx} ${t.y}, ${tx} ${t.y}`;
}
function treeDownPath(f: LaidOutNode, t: LaidOutNode): string {
  const fy = f.y + f.h / 2, ty = t.y - t.h / 2, my = fy + (ty - fy) / 2;
  return `M ${f.x} ${fy} V ${my} H ${t.x} V ${ty}`;
}
function outlinePath(f: LaidOutNode, t: LaidOutNode): string {
  return `M ${f.x - f.w / 2 + 12} ${f.y + f.h / 2} V ${t.y} H ${t.x - t.w / 2}`;
}
function hierarchyPath(f: LaidOutNode, t: LaidOutNode): string {
  const left = t.side === 'left';
  const fx = left ? f.x - f.w / 2 : f.x + f.w / 2;
  const tx = left ? t.x + t.w / 2 : t.x - t.w / 2;
  const mx = fx + (tx - fx) / 2;
  return `M ${fx} ${f.y} H ${mx} V ${t.y} H ${tx}`;
}
function processPath(f: LaidOutNode, t: LaidOutNode): string {
  const fb = f.y + f.h / 2, tt = t.y - t.h / 2;
  const fs = f.x - f.w / 2 + PROCESS_SPINE_INSET, ts = t.x - t.w / 2 + PROCESS_SPINE_INSET;
  if (Math.abs(ts - fs) < 1) return `M ${fs} ${fb} V ${tt}`;
  const my = fb + (tt - fb) / 2;
  return `M ${fs} ${fb} V ${my} H ${ts} V ${tt}`;
}
function timelinePath(f: LaidOutNode, t: LaidOutNode): string {
  if (t._timelineRole === 'axis') {
    const fx = f.x + f.w / 2;
    const ty = t.y > f.y ? t.y - t.h / 2 : t.y + t.h / 2;
    return `M ${fx} ${f.y} H ${t.x} V ${ty}`;
  }
  const sx = f.x - f.w / 2 + 12;
  const fy = t.side === 'up' ? f.y - f.h / 2 : f.y + f.h / 2;
  return `M ${sx} ${fy} V ${t.y} H ${t.x - t.w / 2}`;
}
export function edgePath(f: LaidOutNode, t: LaidOutNode, mapLayout: string): string {
  const type = String(f.layoutType ?? t.layoutType ?? mapLayout);
  if (t._timelineRole !== undefined || type === 'timeline' || type === 'timeline-center') return timelinePath(f, t);
  if (RADIAL.has(type)) return radialPath(f, t);
  if (PROCESS.has(type)) return processPath(f, t);
  if (type === 'tree-down') return treeDownPath(f, t);
  if (type === 'hierarchy' || type === 'hierarchy-right') return hierarchyPath(f, t);
  return outlinePath(f, t);
}

// (an unused colour-tint helper was removed in the 0.1.5 lint cleanup)

import type {LaidOutNode} from '@/layout/types';
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { Chrome, type ChromeSlots } from './emm-chrome/Chrome';
import type { AttachmentTarget } from './emm-chrome/AttachmentMenu';
import type { MapSearchContext } from './emm-chrome/MapSearch';
import { ChromeHostContext } from './emm-chrome/context';
import { ORIGINAL_THEMES } from './emm-ui';
import { createIn } from './domFactory';
export type PanelKey = 'layout' | 'templates' | 'settings' | 'style' | 'note' | 'help' | 'outline' | 'icon' | 'variables' | 'tag' | 'link' | 'attach' | 'md' | 'history' | 'mapLinks';
export interface ChromeActions {
 undo:()=>void; redo:()=>void; save:()=>void; add:(anchor:HTMLElement)=>void;
 rename:()=>void; remove:()=>void; fold:(collapsed:boolean)=>void;
 panel:(key:PanelKey)=>void; view:(mode:'map'|'split'|'outline')=>void;
 theme:()=>void; pan:(active:boolean)=>void; focus:()=>void; fit:()=>void;
 zoom:(factor:number)=>void; fullscreen:()=>void;
 minimap?:()=>void; minimapPan?:(x:number,y:number)=>void;
 addCenter?:()=>void; promoteCenter?:()=>void; mergeCenters?:()=>void;
 search?:()=>void; copyStyle?:()=>void; pasteStyle?:()=>void;
 attachmentOpen?:()=>void;
 attachmentNote?:(target:AttachmentTarget,type:'paragraph'|'code_block'|'table',size?:{rows:number;cols:number})=>Promise<boolean>;
 /** Core 0f7f13ca: [첨부 추가] 맨 아래 캘린더 추가… — 호스트 달력 대화상자를 연다 (쓰기는 대화상자 확인 때 한 번). */
 attachmentCalendar?:(target:AttachmentTarget)=>void;
 attachmentFiles?:(target:AttachmentTarget,files:readonly File[])=>Promise<boolean>;
 attachmentNewMd?:(target:AttachmentTarget)=>Promise<boolean>;
}
export interface ChromeStatus {
 minimap?:{open:boolean;nodes:LaidOutNode[];W:number;H:number;CX:number;CY:number;zoom:number;panX:number;panY:number};
 search?:MapSearchContext;
 attachmentTarget?:AttachmentTarget|null;
 canAttachFiles?:boolean|string;canCreateMd?:boolean|string;
 total:number; visible:number; layout:string; scope:string; zoom:number;
 selected:boolean; readOnly:boolean; dark?:boolean;selectedCount?:number;
 canPromoteCenter?:boolean; canMergeCenters?:boolean;
 selectionIsCenter?:boolean; focusActive?:boolean; fullscreen?:boolean;
 undoCount?:number; redoCount?:number; sessionVersion?:number|null; documentTitle?:string; saveStatus?:string;
}
let instanceId=0;
/** Host-owned DOM canvas/panel; exactly one React root for all original chrome portals. */
export class EditorChrome {
 readonly canvasEl:HTMLDivElement;
 readonly panelEl:HTMLDivElement;
 private readonly shell:HTMLDivElement;
 private readonly panelBody:HTMLDivElement;
 private readonly panelTitle:HTMLHeadingElement;
 private readonly slots:ChromeSlots;
 private readonly reactRoot:Root;
 private readonly doc:Document;
 private activePanel:PanelKey|null=null;
 private panelCleanup:(()=>void)|undefined;
 private returnFocus:HTMLElement|null=null;
 private destroyed=false;
 private panActive=false;
 private readonly cleanups:Array<()=>void>=[];
 private status:ChromeStatus={total:0,visible:0,layout:'',scope:'',zoom:1,selected:false,readOnly:false};
 constructor(root:HTMLElement,private readonly lang:'ko'|'en',_legacyIcon:(el:HTMLElement,name:string)=>void,private readonly actions:ChromeActions){
  this.doc=root.ownerDocument;
  const el=<K extends keyof HTMLElementTagNameMap>(tag:K,cls:string,parent:HTMLElement)=>{const e=createIn(this.doc,tag);e.className=cls;parent.appendChild(e);return e;};
  this.shell=el('div','emm-chrome emm-original-chrome',root);this.shell.dataset.view='map';this.shell.dataset.panelOpen='false';
  const top=el('div','emm-chrome-top',this.shell),stage=el('div','emm-chrome-stage',this.shell),rail=el('div','emm-chrome-rail',stage),viewport=el('div','emm-chrome-viewport',stage);
  top.setAttribute('aria-label',lang==='ko'?'편집기 메뉴':'Editor menus');rail.setAttribute('aria-label',lang==='ko'?'맵 패널':'Map panels');
  this.canvasEl=el('div','emm-chrome-canvas',viewport);this.canvasEl.tabIndex=0;this.canvasEl.setAttribute('role','region');this.canvasEl.setAttribute('aria-label',lang==='ko'?'마인드맵 캔버스':'Mind map canvas');
  this.panelEl=el('div','emm-chrome-panel',viewport);this.panelEl.hidden=true;this.panelEl.setAttribute('role','region');
  const heading=el('div','emm-chrome-panel-heading',this.panelEl);this.panelTitle=el('h3','emm-chrome-panel-title',heading);this.panelTitle.id=`emm-chrome-title-${++instanceId}`;this.panelEl.setAttribute('aria-labelledby',this.panelTitle.id);
  const closeSlot=el('div','emm-chrome-panel-close',heading);this.panelBody=el('div','emm-chrome-panel-body',this.panelEl);
  const bottom=el('div','emm-chrome-bottom',this.shell);this.slots={host:root,top,rail,viewport,bottom,heading:closeSlot};
  const mount=el('div','emm-chrome-react-root',this.shell);this.reactRoot=createRoot(mount);
  const listen=(target:EventTarget,type:string,handler:EventListener)=>{target.addEventListener(type,handler);this.cleanups.push(()=>target.removeEventListener(type,handler));};
  for(const kind of ['keydown','keyup','keypress'])listen(this.shell,kind,event=>{const e=event as KeyboardEvent;if(kind==='keydown'&&e.key==='Escape'&&!this.panelEl.hidden){e.preventDefault();e.stopPropagation();this.closePanel();return;}const target=e.target as HTMLElement;if(!this.canvasEl.contains(target)||target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])'))e.stopPropagation();});
  for(const control of [top,rail,bottom,this.panelEl])for(const kind of ['pointerdown','click','dblclick','wheel'])listen(control,kind,e=>e.stopPropagation());
  this.update(this.status);
 }
 update(status:ChromeStatus):void{
  if(this.destroyed)return;
  const count=(n:number)=>Math.max(0,Number.isFinite(n)?Math.floor(n):0);
  this.status={...status,total:count(status.total),visible:count(status.visible),zoom:Number.isFinite(status.zoom)&&status.zoom>0?status.zoom:1,dark:status.dark??this.doc.body.classList.contains('theme-dark')};
  this.shell.dataset.readonly=String(status.readOnly);this.shell.dataset.selected=String(status.selected);this.shell.dataset.dark=String(this.status.dark);
  const t=ORIGINAL_THEMES[this.status.dark?'dark':'light'];for(const [key,value]of Object.entries({surface:t.surface,surfaceAlt:t.surfaceAlt,border:t.border,text:t.text,muted:t.textMuted,canvas:t.canvas}))this.shell.style.setProperty('--emm-chrome-'+key,value);
  this.render();
 }
 private render():void{
  if(this.destroyed)return;
  const ownerWindow=this.doc.defaultView;if(!ownerWindow)return;
  flushSync(()=>this.reactRoot.render(createElement(ChromeHostContext.Provider,{value:{lang:this.lang,ownerDocument:this.doc,ownerWindow}},createElement(Chrome,{slots:this.slots,status:this.status,actions:this.actions,activePanel:this.panelEl.hidden?null:this.activePanel,panel:(key:PanelKey)=>{if(this.activePanel===key&&!this.panelEl.hidden){this.closePanel();return;}this.activePanel=key;this.returnFocus=this.doc.activeElement as HTMLElement;this.actions.panel(key);this.render();},closePanel:()=>this.closePanel(),panActive:this.panActive,setPan:(active:boolean)=>{this.actions.pan(active);this.panActive=active;this.shell.dataset.pan=String(active);this.render();}}))));
  // Stable compatibility hooks for host tests, no separate SVG React roots.
  for(const b of this.shell.querySelectorAll<HTMLElement>('[data-testid]'))if(b.tagName==='BUTTON')b.dataset.action=b.dataset.testid;
 }
 private clearPanel():void{const cleanup=this.panelCleanup;this.panelCleanup=undefined;try{cleanup?.();}finally{this.panelBody.replaceChildren();}}
 showPanel(title:string,build:(body:HTMLElement)=>void|(()=>void)):void{
  if(this.destroyed)return;const opening=this.panelEl.hidden;if(opening)this.returnFocus=this.doc.activeElement as HTMLElement;
  this.clearPanel();this.panelTitle.textContent=title;const cleanup=build(this.panelBody);if(typeof cleanup==='function')this.panelCleanup=cleanup;
  this.panelEl.hidden=false;this.panelEl.dataset.panel=this.activePanel??'custom';this.shell.dataset.panelOpen='true';this.render();
  if(opening)this.slots.heading.querySelector<HTMLButtonElement>('button')?.focus({preventScroll:true});
 }
 closePanel():void{
  if(this.destroyed||this.panelEl.hidden)return;const restore=this.panelEl.contains(this.doc.activeElement);this.clearPanel();this.panelEl.hidden=true;delete this.panelEl.dataset.panel;this.activePanel=null;this.shell.dataset.panelOpen='false';this.render();
  if(restore){const target=this.returnFocus;if(target?.isConnected&&!target.matches(':disabled'))target.focus({preventScroll:true});else this.canvasEl.focus({preventScroll:true});}this.returnFocus=null;
 }
 destroy():void{if(this.destroyed)return;this.destroyed=true;try{this.clearPanel();}finally{this.reactRoot.unmount();for(const c of this.cleanups.splice(0))c();this.shell.remove();}}
}

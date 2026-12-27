import {Minimap} from '../emm-minimap/Minimap';
import { createPortal } from 'react-dom';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { MapSearch } from './MapSearch';
import { AttachmentMenu } from './AttachmentMenu';
import { OriginalIcons as I, ORIGINAL_THEMES } from '../emm-ui';
import { FloatingToolbarFrame } from '../../vendor/emm-chrome/FloatingToolbarFrame';
import {CanvasControls} from './CanvasControls';
import {HistoryButtons} from './HistoryButtons';
import { TooltipIconBtn, TooltipButton } from '../../vendor/emm-chrome/Tooltip';
import { RailIcon } from '../../vendor/emm-chrome/RailIcon';
import { ToolbarBtn } from '../../vendor/emm-chrome/ToolbarBtn';
import type { ChromeActions, ChromeStatus, PanelKey } from '../editorChrome';
import { useChromeHost } from './context';
type Tr=(ko:string,en:string)=>string;
/** Build UI commands only. Opening the menu never dispatches an edit. */
export function chromeMoreGroups(s:ChromeStatus,a:ChromeActions,panel:(k:PanelKey)=>void,narrow:boolean,tr:Tr){
 const readonly=s.readOnly?tr('읽기 전용입니다.','Read only.'):undefined,missing=tr('이 호스트에 연결되지 않았습니다.','Not connected in this host.'),select=tr('노드를 선택하세요.','Select a node.');
 const item=(id:string,label:string,icon:ReactNode,action:(()=>void)|undefined,reason?:string)=>({id,label,icon,reason:reason||(!action?missing:undefined),run:!reason&&action?action:undefined});
 const subtree=s.selected&&!s.selectionIsCenter;
 const singleOnly=(s.selectedCount??0)>1?tr('노드 하나를 선택하세요.','Select a single node.'):undefined;
 return [
 ...(narrow?[{label:tr('노드','Node'),items:[item('style-copy',tr('스타일 복사','Copy style'),<I.Brush size={16}/>,a.copyStyle,readonly||singleOnly||(!s.selected?select:undefined))]}]:[]),
 {label:tr('중심주제','Central topics'),items:[item('center-add',tr('중심주제 추가','Add central topic'),<I.Center size={16}/>,a.addCenter,readonly),item('center-promote',tr('1수준 가지를 중심주제로 승격','Promote a first-level branch'),<I.ArrowUp size={16}/>,a.promoteCenter,readonly||(!s.canPromoteCenter?tr('1수준 가지를 선택하세요.','Select a first-level branch.'):undefined)),item('center-merge',tr('선택 중심으로 병합','Merge into selected center'),<I.FolderMove size={16}/>,a.mergeCenters,readonly||(!s.canMergeCenters?tr('병합할 중심주제를 선택하세요.','Select a center eligible for merging.'):undefined))]},
 {label:tr('맵 연결','Map links'),items:[item('map-links',tr('맵 연결 패널','Map links panel'),<I.Link size={16}/>,()=>panel('mapLinks'))]},
 ...(narrow?[{label:tr('보기','View'),items:[item('expand-all',subtree?tr('하위 펼치기','Expand subtree'):tr('모두 펼치기','Expand all'),<I.BranchExpand size={16}/>,()=>a.fold(false),readonly||singleOnly),item('collapse-all',subtree?tr('하위 접기','Collapse subtree'):tr('모두 접기','Collapse all'),<I.BranchCollapse size={16}/>,()=>a.fold(true),readonly||singleOnly)]}]:[])];
}
export function moreContextMatches(prev:ChromeStatus,next:ChromeStatus,previousWidth:number,width:number){return previousWidth===width&&prev.documentTitle===next.documentTitle&&prev.search?.documentKey===next.search?.documentKey&&prev.search?.map===next.search?.map;}
export function listenChromeMore(doc:Document,root:HTMLElement,close:(restore:boolean)=>void){
 const outside=(e:Event)=>{if(!e.composedPath().includes(root))close(false);};
 const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);}};
 doc.addEventListener('pointerdown',outside,true);doc.addEventListener('click',outside,true);doc.addEventListener('keydown',key,true);
 return ()=>{doc.removeEventListener('pointerdown',outside,true);doc.removeEventListener('click',outside,true);doc.removeEventListener('keydown',key,true);};
}
export interface ChromeSlots{host:HTMLElement;top:HTMLElement;rail:HTMLElement;viewport:HTMLElement;bottom:HTMLElement;heading:HTMLElement;}
export function Chrome({slots,status,actions,panel,activePanel,closePanel,panActive,setPan}:{slots:ChromeSlots;status:ChromeStatus;actions:ChromeActions;panel:(key:PanelKey)=>void;activePanel:PanelKey|null;closePanel:()=>void;panActive:boolean;setPan:(v:boolean)=>void}){
 const {lang,ownerWindow}=useChromeHost();
 const [width,setWidth]=useState(()=>slots.host.getBoundingClientRect().width),narrow=width<700;
 const moreRoot=useRef<HTMLDivElement>(null),[anchorState,setPos]=useState<{source:ChromeStatus;hostWidth:number;width:number;left:number;above:boolean;height:number}|null>(null);
 const pos=anchorState&&moreContextMatches(anchorState.source,status,anchorState.hostWidth,width)?anchorState:null;
 const toggleMore=()=>{if(pos){setPos(null);return;}const anchor=moreRoot.current?.getBoundingClientRect();if(!anchor)return;const v=slots.viewport.getBoundingClientRect(),w=Math.max(1,Math.min(320,v.width-12)),above=v.bottom-anchor.bottom<200&&anchor.top-v.top>v.bottom-anchor.bottom;setPos({source:status,hostWidth:width,width:w,left:Math.max(v.left+6,Math.min(anchor.right-w,v.right-w-6))-anchor.left,above,height:Math.max(1,(above?anchor.top-v.top:v.bottom-anchor.bottom)-10)});};
 useLayoutEffect(()=>{if(anchorState&&!pos)setPos(null);},[anchorState,pos]);
 useLayoutEffect(()=>{if(!pos||!moreRoot.current)return;const root=moreRoot.current;return listenChromeMore(ownerWindow.document,root,restore=>{setPos(null);if(restore)root.querySelector('button')?.focus({preventScroll:true});});},[pos,ownerWindow]);
 useEffect(()=>{const update=()=>{const w=slots.host.getBoundingClientRect().width,small=w<700;setWidth(w);slots.host.dataset.emmNarrow=String(small);};const R=(ownerWindow as Window & { ResizeObserver?: typeof ResizeObserver }).ResizeObserver;const observer=R?new R(update):null;observer?.observe(slots.host);ownerWindow.addEventListener('resize',update);update();return()=>{observer?.disconnect();ownerWindow.removeEventListener('resize',update);};},[slots.host,ownerWindow]);
 const tr=(ko:string,en:string)=>lang==='ko'?ko:en,t=ORIGINAL_THEMES[status.dark?'dark':'light'];
 const railExpanded=activePanel!==null;
 const btn=(id:string,title:string,icon:ReactNode,fn:()=>void,disabled=false,active=false)=><TooltipIconBtn key={id} t={t} title={title} testId={id} disabled={disabled} active={active} onClick={fn}>{icon}</TooltipIconBtn>;
 const rail=(key:PanelKey,title:string,icon:ReactNode,disabled=false)=><div className="emm-original-rail-item" key={key}><RailIcon t={t} title={title} testId={'panel-'+key} active={activePanel===key} expanded={activePanel!==null} disabled={disabled} onClick={()=>{if(!disabled)panel(key);}}>{icon}</RailIcon></div>;
 const subtree=status.selected&&!status.selectionIsCenter;
 const multiple=(status.selectedCount??0)>1;
 return <>
 {status.minimap?.open&&actions.minimap&&actions.minimapPan&&createPortal(<Minimap key={status.search?.documentKey??'map'} t={t} {...status.minimap} compact={status.minimap.W<500} onClose={()=>actions.minimap?.()} setPan={(x,y)=>actions.minimapPan?.(x,y)}/>,slots.viewport)}
 {createPortal(<><div className="emm-chrome-group">
 <HistoryButtons status={status} actions={actions} onHistory={()=>panel('history')}/>
 <TooltipButton title={tr('저장','Save')} data-testid="save" disabled={status.readOnly} onClick={()=>actions.save()} style={{display:'inline-flex',alignItems:'center',gap:6,padding:'6px 10px',height:32,borderRadius:20,fontSize:11,border:'1px solid '+t.border,background:t.surfaceAlt,color:t.text}}><span>{status.saveStatus??tr('저장','Save')}</span></TooltipButton>
 </div><span className="emm-chrome-document-title" title={status.documentTitle}>{status.documentTitle??''}</span>{status.search&&<MapSearch t={t} context={status.search} narrow={narrow} host={slots.host}/>}<span className="emm-chrome-spacer"/>{!narrow&&btn('theme',status.dark?tr('밝은 테마로','Switch to light theme'):tr('어두운 테마로','Switch to dark theme'),status.dark?<I.Sun size={18}/>:<I.Moon size={18}/>,()=>actions.theme())}{btn('panel-help',tr('도움말','Help'),<I.Info size={18}/>,()=>panel('help'))}</>,slots.top)}
 {createPortal(<>{btn('rail-toggle',railExpanded?tr('패널 접기','Collapse panels'):tr('패널 펼치기','Expand panels'),railExpanded?<I.ChevronLeft size={18}/>:<I.ChevronRight size={18}/>,()=>railExpanded?closePanel():panel('templates'))}
 {rail('templates',tr('템플릿','Templates'),<I.Template size={21}/>)}{rail('settings',tr('맵 설정','Map settings'),<I.Settings size={21}/>)}
 {rail('history',tr('히스토리','History'),<I.History size={21}/>)}
 {rail('link',tr('링크','Links'),<I.Link size={21}/>)}
 {rail('note',tr('노트','Notes'),<I.Note size={21}/>)}{rail('tag',tr('태그','Tags'),<I.Tag size={21}/>)}
 <div style={{height:1,background:t.divider,margin:'6px 4px'}}/>
 {rail('style',tr('노드 스타일','Node style'),<I.Palette size={21}/>)}{rail('layout',tr('레이아웃','Layout'),<I.Layout size={21}/>)}{rail('icon',tr('아이콘','Icon'),<I.Smile size={21}/>)}
 <div style={{flex:1,minHeight:8}}/>{narrow&&btn('theme',status.dark?tr('밝은 테마로','Switch to light theme'):tr('어두운 테마로','Switch to dark theme'),status.dark?<I.Sun size={18}/>:<I.Moon size={18}/>,()=>actions.theme())}
 </>,slots.rail)}
 {createPortal(<FloatingToolbarFrame t={t} compact={narrow}>
 <span onClick={e=>{const b=(e.target as Element).closest('button');if(b&&!b.disabled)actions.add(b);}}><ToolbarBtn t={t} title={tr('노드 추가','Add node')} testId="add" disabled={status.readOnly||multiple}><I.NodeAdd size={16}/></ToolbarBtn></span>
 <AttachmentMenu t={t} ownerDocument={ownerWindow.document} viewport={slots.viewport} target={status.attachmentTarget??null} readOnly={status.readOnly} compact={narrow} canFiles={actions.attachmentFiles?(status.canAttachFiles??false):false} canNewMd={actions.attachmentNewMd?(status.canCreateMd??false):false} onOpen={()=>{setPos(null);actions.attachmentOpen?.();}} onFiles={(target,files)=>actions.attachmentFiles?.(target,files)??Promise.resolve(false)} onNewMd={target=>actions.attachmentNewMd?.(target)??Promise.resolve(false)} onNote={(target,type,size)=>actions.attachmentNote?.(target,type,size)??Promise.resolve(false)} onCalendar={actions.attachmentCalendar?(target=>actions.attachmentCalendar!(target)):undefined}/>
 <ToolbarBtn t={t} title={tr('삭제','Delete')} testId="remove" danger disabled={status.readOnly||!status.selected} onClick={()=>actions.remove()}><I.Trash size={16}/></ToolbarBtn>
 {!narrow&&<><ToolbarBtn t={t} title={!actions.copyStyle?tr('스타일 복사: 이 호스트에 연결되지 않았습니다.','Copy style: not connected in this host.'):tr('스타일 복사','Copy style')} testId="copy-style" disabled={!actions.copyStyle||status.readOnly||!status.selected||multiple} onClick={()=>actions.copyStyle?.()}><I.Brush size={16}/></ToolbarBtn>
 <div style={{width:1,height:18,background:t.divider,margin:'0 3px'}}/>
 <ToolbarBtn t={t} title={subtree?tr('하위 펼치기 (Alt+=)','Expand subtree (Alt+=)'):tr('모두 펼치기','Expand all')} testId="expand" disabled={status.readOnly||multiple} onClick={()=>actions.fold(false)}><I.BranchExpand size={16}/></ToolbarBtn>
 <ToolbarBtn t={t} title={subtree?tr('하위 접기 (Alt+-)','Collapse subtree (Alt+-)'):tr('모두 접기','Collapse all')} testId="fold" disabled={status.readOnly||multiple} onClick={()=>actions.fold(true)}><I.BranchCollapse size={16}/></ToolbarBtn>
 </>}
 <div ref={moreRoot} style={{position:'relative'}}><ToolbarBtn t={t} title={tr('더보기','More')} testId="m-canvas-more" ariaExpanded={!!pos} highlight={!!pos} onClick={toggleMore}><I.MoreH size={17}/></ToolbarBtn>
 {pos&&<div role="menu" aria-label={tr('더보기','More')} data-testid="m-canvas-more-panel" style={{position:'absolute',...(pos.above?{bottom:'calc(100% + 4px)'}:{top:'calc(100% + 4px)'}),left:pos.left,width:pos.width,maxHeight:pos.height,overflowY:'auto',overscrollBehavior:'contain',zIndex:20,boxSizing:'border-box',background:t.surface,border:'1px solid '+t.border,borderRadius:12,padding:6,boxShadow:t.shadowSm}}>
 {chromeMoreGroups(status,actions,panel,narrow,tr).map(g=><div key={g.label} role="group" aria-label={g.label}><small style={{color:t.textMuted}}>{g.label}</small>{g.items.map(it=><button key={it.id} type="button" role="menuitem" data-testid={'m-more-'+it.id} disabled={!!it.reason} title={it.reason??it.label} onClick={()=>{if(!it.run)return;setPos(null);it.run();}} style={{display:'flex',width:'100%',minHeight:narrow?44:32,alignItems:'center',gap:8,border:0,background:'transparent',color:it.reason?t.textMuted:t.text,textAlign:'left'}}>{it.icon}<span>{it.label}{it.reason&&<small style={{display:'block'}}>{it.reason}</small>}</span></button>)}</div>)}
 </div>}</div></FloatingToolbarFrame>,slots.viewport)}
 {createPortal(<><div className="emm-chrome-info"><span>{status.scope}: {status.layout}</span><span>{tr('전체','Total')} {status.total} · {tr('표시','Visible')} {status.visible}</span>{status.readOnly&&<span>{tr('읽기 전용','Read only')}</span>}</div><CanvasControls status={status} actions={actions} panActive={panActive} setPan={setPan} tight={width<420}/></>,slots.bottom)}
 {createPortal(btn('panel-close',tr('패널 닫기','Close panel'),<I.X size={18}/>,closePanel),slots.heading)}
 </>;
}

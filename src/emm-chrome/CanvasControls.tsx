// Host adapter of reference64 BottomStatusBar/CanvasViewButtons.
// Minimap host is adapted from validated Core af867ae.
import {OriginalIcons as I,ORIGINAL_THEMES} from '../emm-ui';
import {TooltipButton} from '../../vendor/emm-chrome/Tooltip';
import {useCoarse} from '../../vendor/emm-chrome/useViewport';
import {useChromeHost} from './context';
import type {ChromeActions,ChromeStatus} from '../editorChrome';
import type {ReactNode} from 'react';
export function CanvasControls({status:s,actions:a,panActive,setPan,tight}:{status:ChromeStatus;actions:ChromeActions;panActive:boolean;setPan:(v:boolean)=>void;tight:boolean}){
 const {lang}=useChromeHost(),coarse=useCoarse(),t=ORIGINAL_THEMES[s.dark?'dark':'light'];
 const tr=(ko:string,en:string)=>lang==='ko'?ko:en,bw=tight?32:coarse?40:34,bh=coarse?40:34;
 const button=(id:string,title:string,icon:ReactNode,run:()=>void,active=false,disabled=false)=><TooltipButton key={id} type="button" data-testid={id} data-emm-icon-button="" title={title} aria-label={title} aria-pressed={active} disabled={disabled} onClick={run} style={{width:bw,height:bh,padding:0,minWidth:0,minHeight:0,boxSizing:'border-box',flexShrink:0,border:'1px solid '+(active?t.primaryBorder:t.border),borderRadius:7,background:active?t.primarySoft:t.surface,color:active?t.primary:t.text,opacity:disabled?.4:1,display:'inline-flex',alignItems:'center',justifyContent:'center',cursor:disabled?'default':'pointer'}}>{icon}</TooltipButton>;
 return <div className="emm-chrome-bottom-controls" data-testid="canvas-view-buttons">
 {button('zoom-out',tr('축소','Zoom out'),<I.Minus size={21} strokeWidth={2.2}/>,()=>a.zoom(Math.max(.1,s.zoom-.05)/s.zoom))}
 <TooltipButton type="button" data-testid="zoom-reset" title={tr('100%로 보기','Reset to 100%')} aria-label={Math.round(s.zoom*100)+'% · '+tr('100%로 보기','Reset to 100%')} onClick={()=>a.zoom(1/s.zoom)} style={{width:tight?48:54,height:bh,padding:'0 3px',minWidth:0,minHeight:0,boxSizing:'border-box',flexShrink:0,border:'1px solid '+t.border,borderRadius:7,background:t.surface,color:t.text,fontSize:13,fontWeight:700,fontFamily:'ui-monospace,monospace',cursor:'pointer'}}>{Math.round(s.zoom*100)}%</TooltipButton>
 {button('zoom-in',tr('확대','Zoom in'),<I.Plus size={21} strokeWidth={2.2}/>,()=>a.zoom(Math.min(4,s.zoom+.05)/s.zoom))}
 {s.minimap&&a.minimap&&button('minimap-toggle',tr('미니맵 (Alt+H)','Minimap (Alt+H)'),<I.Minimap size={21} strokeWidth={2}/>,()=>a.minimap?.(),s.minimap.open)}
 {button('pan',tr('화면 이동 모드','Pan mode'),<I.Hand size={21} strokeWidth={2}/>,()=>setPan(!panActive),panActive)}
 {button('focus',s.focusActive?tr('선택 보기 해제','Clear focus'):tr('선택 노드 보기','Focus selection'),s.focusActive?<I.FocusOff size={20} strokeWidth={2}/>:<I.Focus size={20} strokeWidth={2}/>,()=>a.focus(),!!s.focusActive,!s.selected&&!s.focusActive)}
 {button('fit',tr('전체 맞춤','Fit map'),<I.FitMap size={20} strokeWidth={2}/>,()=>a.fit())}
 {button('fullscreen',tr('전체화면 전환','Toggle fullscreen'),s.fullscreen?<I.Shrink size={20} strokeWidth={2}/>:<I.Expand size={20} strokeWidth={2}/>,()=>a.fullscreen(),!!s.fullscreen)}
 </div>;
}

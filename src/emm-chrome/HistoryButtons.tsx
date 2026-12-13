import {OriginalIcons as I,ORIGINAL_THEMES} from '../emm-ui';
import {IconBtn} from '../../vendor/emm-chrome/IconBtn';
import {TooltipButton} from '../../vendor/emm-chrome/Tooltip';
import {useChromeHost} from './context';
import type {ChromeActions,ChromeStatus} from '../editorChrome';
export function HistoryButtons({status:s,actions:a,onHistory}:{status:ChromeStatus;actions:ChromeActions;onHistory:()=>void}){
 const {lang}=useChromeHost(),t=ORIGINAL_THEMES[s.dark?'dark':'light'],ko=lang==='ko';
 const version=Number.isSafeInteger(s.sessionVersion)&&s.sessionVersion!>0?s.sessionVersion:null;
 const title=version===null?(ko?'기록된 세션 버전 없음':'No session version'):(ko?`세션 버전 ${version} · 히스토리 열기. 현재 보기에서 관측한 변경 번호이며 영구 파일 버전이 아닙니다.`:`Session version ${version}. Open history. Observed changes in this view, not a persistent file version.`);
 return <div data-testid="history-controls" style={{display:'inline-flex',alignItems:'center',gap:2,flexShrink:0}}>
 <IconBtn t={t} title={ko?'실행 취소':'Undo'} testId="undo" disabled={s.readOnly||s.undoCount===0} onClick={()=>a.undo()}><I.Undo size={18}/></IconBtn>
 <TooltipButton type="button" data-testid="history-version" title={title} aria-label={title} disabled={version===null} onClick={onHistory} style={{minWidth:28,height:32,padding:'0 4px',border:0,borderRadius:5,boxShadow:'none',background:'transparent',color:t.textMuted,fontSize:12,fontWeight:700,fontFamily:'ui-monospace,monospace',fontVariantNumeric:'tabular-nums',cursor:version===null?'default':'pointer'}}>{version??'·'}</TooltipButton>
 <IconBtn t={t} title={ko?'다시 실행':'Redo'} testId="redo" disabled={s.readOnly||s.redoCount===0} onClick={()=>a.redo()}><I.Redo size={18}/></IconBtn>
 </div>;
}

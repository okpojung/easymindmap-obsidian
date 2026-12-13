// Local-session adaptation of reference64/components/left-sidebar/HistoryPanel.tsx
// (Git blob 64961488c1923d58a5e78225c8df7e339bdfb601).
// No cloud facade: the original retention, pin quota and open-new-cloud-map
// controls are not presented as local features. A preview is inert literal text.
import { Fragment, useCallback, useRef, useState, type CSSProperties } from 'react';
import { tr } from '../../vendor/emm-ui/i18n';
import { HistoryActionGate, type HistoryAction, type HistoryPanelProps, type HistoryRow } from './history-panel-types';
export type { HistoryPanelProps, HistoryRow, HistoryCapture, HistoryRequest, HistoryRowRequest } from './history-panel-types';

const layouts:Record<string,string>={ 'radial-bidirectional':'radialBoth','radial-right':'radialRight','tree-right':'treeRight','tree-down':'treeDown','hierarchy-right':'hierarchy','process-tree-right':'processTree',timeline:'timeline','timeline-center':'timelineCenter',kanban:'kanban',freeform:'freeform' };
const formatSize=(bytes:number)=>bytes===0?'0B':bytes>=1048576?`${Math.round(bytes/1048576*10)/10}MB`:`${Math.max(1,Math.round(bytes/1024))}KB`;
function detail(r:HistoryRow){
  const parts:string[]=[];
  if(r.layoutType)parts.push(Object.prototype.hasOwnProperty.call(layouts,r.layoutType)?tr('panel.history.layout.'+layouts[r.layoutType]):r.layoutType);
  if(r.nodeCount!==undefined&&Number.isInteger(r.nodeCount)&&r.nodeCount>=0)parts.push(tr('panel.history.nodesN',{n:r.nodeCount}));
  if(r.bytes!==undefined&&Number.isFinite(r.bytes)&&r.bytes>=0)parts.push(tr('panel.history.docSize',{size:formatSize(r.bytes)}));
  return parts.join(' · ');
}
function dateLabel(s?:string){
  if(!s)return '';const d=new Date(s);if(!Number.isFinite(d.getTime()))return '';
  return `${d.toLocaleDateString('ko-KR')} ${d.toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'})}`;
}
export function HistoryPanel(props:HistoryPanelProps){
  // Preserve the in-flight CAS acknowledgement across its own revision change.
  // A file switch still unmounts the old gate, even when basenames match.
  return <SessionHistory key={props.documentKey} {...props}/>;
}
function SessionHistory(p:HistoryPanelProps){
  const {t}=p;
  const root=useRef<HTMLDivElement|null>(null),live=useRef<HistoryPanelProps|null>(null);
  // Callback refs update on commit, not during potentially abandoned renders.
  const bind=useCallback((el:HTMLDivElement|null)=>{root.current=el;live.current=el?p:null;},[p]);
  const [gate]=useState(()=>new HistoryActionGate(()=>live.current));
  const [busy,setBusy]=useState<HistoryAction|null>(null);
  const [selected,setSelected]=useState<string|null>(null),[confirm,setConfirm]=useState<string|null>(null);
  const confirmedRow=useRef<string|null>(null);
  const changeConfirmation=(id:string|null)=>{confirmedRow.current=id;setConfirm(id);};
  const [preview,setPreview]=useState<{id:string;text:string}|null>(null);
  const [message,setMessage]=useState<{text:string;error:boolean}|null>(null);
  const [revision,setRevision]=useState(p.revision);
  if(revision!==p.revision){
    // Discard revision-bound controls before committing this render; an old
    // confirmation must never authorize a write against the newer revision.
    setRevision(p.revision);setSelected(null);changeConfirmation(null);setPreview(null);setMessage(null);
  }
  const rows=p.rows.filter(r=>r.documentKey===p.documentKey);
  const invalid=rows.some((r,i)=>!r.id||rows.findIndex(other=>other.id===r.id)!==i);
  const sourceReason=!p.documentKey?'선택한 파일이 없습니다.':!p.isCurrent?'현재 파일과 원문 변경 여부를 확인할 호스트가 연결되지 않았습니다.':'';
  const refreshReason=sourceReason||(!p.onRefresh?'기록 새로고침이 연결되지 않았습니다.':'');
  const previewReason=sourceReason||(!p.onPreview?'기록 미리보기가 연결되지 않았습니다.':'');
  const restoreReason=sourceReason||(p.readOnly?'읽기 전용 파일은 복원할 수 없습니다.':!p.onRestore?'파일 복원이 연결되지 않았습니다.':'');
  const box:CSSProperties={padding:'10px 12px',borderRadius:8,background:t.surfaceAlt,border:`1px solid ${t.border}`,fontSize:12,color:t.textMuted,lineHeight:1.65};
  const small:CSSProperties={fontSize:10,color:t.textSubtle,marginTop:1,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'};
  const btn:CSSProperties={flexShrink:0,fontSize:11,padding:'4px 8px',borderRadius:6,border:`1px solid ${t.border}`,background:t.surface,color:t.text,fontWeight:600};
  const blocked=busy!==null||p.loading;
  const select=(id:string)=>{setSelected(id);changeConfirmation(null);setPreview(null);setMessage(null);};
  const act=async(action:HistoryAction,id?:string)=>{
    if(!root.current||busy||p.loading||(action==='restore'&&(confirm!==id||confirmedRow.current!==id)))return;
    const pending=gate.run({documentKey:p.documentKey,revision:p.revision},action,id);
    setBusy(action);setMessage(null);
    const r=await pending;if(!live.current||r.kind==='busy')return;
    setBusy(null);
    if(r.kind==='preview'){setPreview({id:id!,text:r.text});return;}
    if(r.kind==='refused'||r.kind==='stale'){
      setPreview(null);setMessage({error:true,text:r.kind==='stale'?'파일이나 기록이 바뀌어 요청 결과를 사용하지 않았습니다. 새로고침하세요.':'작업을 완료하지 못했습니다. 현재 파일과 기록을 확인한 뒤 다시 시도하세요.'});return;
    }
    changeConfirmation(null);setPreview(null);
    setMessage({error:false,text:r.kind==='restored'?'현재 파일을 선택한 기록으로 복원했습니다.':'현재 보기 세션의 기록을 새로고침했습니다.'});
  };
  const focusRestore=()=>{
    const el=root.current;if(!el)return;
    const button=el.querySelector<HTMLButtonElement>('[data-selected="true"] [data-testid="history-restore"]');
    if(button&&el.ownerDocument.contains(button))button.focus({preventScroll:true});
  };
  return <div ref={bind} data-mm-touch="" data-testid="history-panel" style={{padding:'12px 12px 16px'}}>
    <div style={{fontSize:11,color:t.textSubtle,marginBottom:8,textTransform:'uppercase',letterSpacing:0.4,fontWeight:600}}>히스토리 · 현재 보기 세션</div>
    <div data-testid="history-scope" style={{...box,marginBottom:8}}>이 파일을 이 보기에서 편집한 기록만 표시합니다. 서버 전체 버전이나 영구 백업 목록이 아닙니다.</div>
    <div style={{display:'flex',justifyContent:'flex-end',marginBottom:6}}><button type="button" data-testid="history-refresh" style={btn} disabled={blocked||!!refreshReason} title={refreshReason||'현재 세션의 기록 다시 읽기'} onClick={()=>void act('refresh')}>{busy==='refresh'?'새로고침 중…':p.error?'다시 시도':'새로고침'}</button></div>
    {p.loading?<div role="status" style={{fontSize:12,color:t.textSubtle,padding:'8px 2px'}}>{tr('common.loading')}</div>
    :p.error||invalid?<div role="alert" data-testid="history-error" style={box}>{p.error||'기록 식별자가 없거나 중복되어 이 목록을 사용할 수 없습니다.'}</div>
    :!rows.length?<div data-testid="history-empty" style={box}>이 보기 세션에 표시할 기록이 없습니다.</div>
    :<div data-testid="history-list">{rows.map((r,i)=>{
      const active=r.id===selected,date=dateLabel(r.createdAt),info=detail(r),title=r.title||tr('panel.history.untitled');
      return <Fragment key={r.id}>
        {r.group&&r.group!==rows[i-1]?.group&&<div data-testid="history-group" style={{fontSize:11,fontWeight:600,color:t.textMuted,margin:'8px 2px 4px'}}>{r.group}</div>}
        <div data-testid="history-item" data-selected={active} style={{display:'flex',alignItems:'center',gap:8,marginBottom:5,padding:'7px 9px',borderRadius:8,background:t.surfaceAlt,border:`1px solid ${active?t.primary:t.border}`}}>
          <button type="button" data-testid="history-select" aria-pressed={active} disabled={blocked} onClick={()=>select(r.id)} style={{flex:1,minWidth:0,textAlign:'left',padding:0,border:0,background:'transparent'}}>
            <span style={{...small,display:'block',fontSize:11.5,color:t.text,fontWeight:600}}>{date||title}</span>
            {(r.version!==undefined||date)&&<span style={{...small,display:'block'}}>{[r.version===undefined?'':`v${r.version}`,date?title:''].filter(Boolean).join(' · ')}</span>}
            {info&&<span data-testid="history-detail" style={{...small,display:'block'}}>{info}</span>}
          </button>
          <button type="button" data-testid="history-preview" disabled={blocked||!!previewReason} title={previewReason||'파일을 바꾸지 않고 기록 읽기'} style={btn} onClick={()=>{select(r.id);void act('preview',r.id);}}>미리보기</button>
          <button type="button" data-testid="history-restore" disabled={blocked||!!restoreReason} title={restoreReason||'현재 파일 복원 확인'} style={btn} onClick={()=>{select(r.id);changeConfirmation(r.id);}}>파일 복원</button>
        </div>
        {active&&preview?.id===r.id&&<section data-testid="history-preview-content" style={{...box,margin:'-2px 0 8px'}}><b>기록 미리보기 (읽기 전용)</b><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',maxHeight:260,overflow:'auto'}}>{preview.text}</pre></section>}
        {active&&confirm===r.id&&!restoreReason&&<div role="group" aria-label="파일 복원 확인" data-testid="history-restore-confirm" style={{...box,margin:'-2px 0 8px',background:t.surface,borderColor:t.danger}}>
          <b>{title}</b><div>선택한 기록으로 현재 파일의 원문을 바꿉니다. 미리보기와 달리 실제 파일에 저장합니다.</div>
          <div style={{display:'flex',gap:6,justifyContent:'flex-end',marginTop:4}}>
            <button type="button" data-testid="history-restore-cancel" style={btn} disabled={blocked} onClick={()=>{changeConfirmation(null);focusRestore();}}>취소</button>
            <button type="button" data-testid="history-restore-commit" disabled={blocked} style={{...btn,background:t.danger,color:'#fff'}} onClick={()=>void act('restore',r.id)}>{busy==='restore'?'복원 중…':'현재 파일 복원'}</button>
          </div>
        </div>}
      </Fragment>;
    })}</div>}
    {message&&<div data-testid="history-toast" role={message.error?'alert':'status'} style={{marginTop:8,fontSize:11,color:message.error?t.danger:t.primary,lineHeight:1.5}}>{message.text}</div>}
    <div style={{marginTop:10,fontSize:11,color:t.textSubtle,lineHeight:1.6}}>
      {[...new Set([sourceReason,refreshReason,previewReason,restoreReason].filter(Boolean))].map(reason=><div key={reason}>{reason}</div>)}
      서버 버전의 별표 보관·이름 변경·보관 기간 관리·새 맵 열기는 이 세션에서 지원하지 않습니다.
    </div>
  </div>;
}

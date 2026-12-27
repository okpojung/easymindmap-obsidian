// Reference64 NoteTagTab, offline host adapter. No document store or network service.
import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {mapCenters,type MindNode,type SampleMap} from '../../vendor/emm-ui/model';
import {tr} from '../../vendor/emm-ui/i18n';
import {flattenNodeText} from '../../vendor/emm-ui/editor/node-renderer/searchText';
import {collectMapNotes} from '../../vendor/emm-ui/editor/inspector-panels/mapNotes';
import {collectMapTags,resolveTagColor} from '../../vendor/emm-ui/editor/inspector-panels/mapTags';
import {tagVisibilityCopy} from '../../vendor/emm-ui/editor/inspector-panels/tagVisibilityCopy';
import type {NoteTagPanelProps,NoteEditorRequest,NoteBlockType,NodeNote,PanelTagAction} from './note-tag-types';
export type {NoteTagPanelProps,NoteEditorRequest} from './note-tag-types';
const META={paragraph:['¶','inspector.note.add.paragraph'],code_block:['</>','inspector.note.add.code'],table:['⊞','inspector.note.add.table'],checklist:['☰','inspector.note.add.check']} as const;
function find(map:SampleMap,id:string|null) {
  const nodes:MindNode[]=[], stack:MindNode[]=mapCenters(map).flatMap(c=>[c.root as MindNode,...c.branches]);
  while(stack.length){const n=stack.pop()!; if(n.id===id)nodes.push(n); if(n.children)stack.push(...n.children);}
  return nodes.length===1?nodes[0]:undefined;
}
function InspectorSection({t,title,children}:{t:NoteTagPanelProps['t'];title:string;children:ReactNode}) {
 return <section style={{padding:'14px 14px 12px',borderBottom:'1px solid '+t.divider}}><b style={{fontSize:10.5,color:t.textSubtle,display:'block',marginBottom:10}}>{title}</b>{children}</section>;
}
export function noteDialogRequest(get:()=>NoteTagPanelProps|null,doc:Document,id:string,type:NoteBlockType,index:number|undefined,mode:NoteEditorRequest['mode'],report:(s:string)=>void):NoteEditorRequest {
 const p=get(); if(!p)throw Error('패널이 닫혔습니다.');
 const owner={nodeId:id,snapshot:p.snapshot},node=find(p.map,id); if(!node)throw Error('노드가 없거나 모호합니다.');
 const visible=(node.notes??[]).filter(n=>!(n.type==='code_block'&&n.lang?.toLowerCase()==='emm'));
 const block=index===undefined?undefined:visible[index]; if((mode==='add')!==(index===undefined) || index!==undefined && (!block || block.type!==type))throw Error('노트가 변경되었습니다.');
 const initial:NodeNote=block?((({id,...rest})=>rest)(block)):{type,text:'',...(type==='checklist'?{checked:false}:{})};
 let pending=false,done=false;const readOnly=p.readOnly||mode==='preview'||initial.html!==undefined;
 return {...owner,ownerDocument:doc,mode,type,index,noteId:block?.id,initial:{...initial},readOnly,save:async draft=>{
   const now=get();if(pending||done)return false;
   if(initial.html!==undefined || draft && 'html' in draft){report('HTML 노트는 MMD에 손실 없이 저장할 수 없습니다.');return false;}
   if(readOnly||!now||now.readOnly||now.snapshot!==owner.snapshot){report('읽기 전용이거나 원문이 변경되었습니다.');return false;}
   if(!draft || draft.type!==type || Object.keys(draft).some(k=>!['type','text',...(type==='code_block'?['lang']:type==='checklist'?['checked']:[])].includes(k))){report('지원하지 않는 노트 필드입니다.');return false;}
   if(typeof draft.text!=='string'||!draft.text.trim()||draft.text.length>100000 || (type==='code_block' && draft.lang?.toLowerCase()==='emm') || (type==='checklist'&&(typeof draft.checked!=='boolean'||draft.text.includes('\n')))){report('지원하지 않는 노트 내용입니다.');return false;}
   pending=true;try{const success=await now.onNote(owner,index===undefined?{kind:'add',note:{...draft}}:{kind:'replace',index,note:{...draft}}); if(success!==true)throw Error('노트 저장이 거절되었습니다. 초안은 유지됩니다.');done=true;report('');return true;}catch(e){report(e instanceof Error?e.message:'노트 저장에 실패했습니다.');return false;}finally{pending=false;}
 }};
}
export async function commitPanelTag(p:NoteTagPanelProps,id:string,action:PanelTagAction):Promise<boolean> {
 const node=find(p.map,id);if(p.readOnly||!node)return false;
 const tags=node.tags??[];
 if(action.kind==='tag-add'||action.kind==='tag-edit'){
// eslint-disable-next-line no-control-regex -- rejects control characters in tag values
   if(!action.value||action.value!==action.value.trim()||action.value.length>128||/[\x00-\x1f\x7f\u2028\u2029]/.test(action.value)||tags.includes(action.value)||node.tag===action.value)return false;
   if(action.kind==='tag-add'&&tags.length>=64)return false;
 }
 const valid=(i:number)=>Number.isInteger(i)&&i>=0&&i<tags.length;
 if(action.kind!=='tag-add'&&!valid(action.index))return false;
 if(action.kind==='tag-move'&&(!valid(action.to)||action.to===action.index))return false;
 return (await p.onTag({nodeId:id,snapshot:p.snapshot},action))===true;
}
export function NoteTagPanel(p:NoteTagPanelProps) {
 const {map,t,selectedId,showTags,hiddenTags,tagPainter,readOnly,part='all',coarse=false}=p,visibilityCopy=tagVisibilityCopy.ko;
 const latest=useRef<NoteTagPanelProps|null>(p);latest.current=p;useEffect(()=>{latest.current=p;return()=>{latest.current=null;};},[p]);
 const panel=useRef<HTMLDivElement>(null), locked=useRef(false); const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const [tagDraft,setTagDraft]=useState(''),[dragTag,setDragTag]=useState<string|null>(null),[overTag,setOverTag]=useState<string|null>(null);
 const node=useMemo(()=>find(map,selectedId),[map,selectedId]),disabled=readOnly||!node||busy,editableTags=!!node?.tags;
 const tags=node?.tags??(node?.tag?[node.tag]:[]); const nodeDisabled=disabled?{opacity:0.5}:undefined;
 const mapTags=useMemo(()=>part==='note'?[]:collectMapTags(map),[map,part]),visibilityTags=useMemo(()=>part==='note'?[]:collectMapTags(map,{includeAuto:true}),[map,part]);
 const shownTags=mapTags,manualTagNames=new Set(mapTags.map(([v])=>v));
 const rows=useMemo(()=>part==='tag'?[]:collectMapNotes(map),[map,part]);
 const owner=(nodeId:string)=>({nodeId,snapshot:p.snapshot});
 const run=async(fn:()=>Promise<boolean>,after?:()=>void)=>{if(locked.current)return false;locked.current=true;setBusy(true);try{if(await fn()!==true)throw Error('요청이 거절되었습니다. 변경 사항을 확인하세요.');if(latest.current){setError('');after?.();}return true;}catch(e){if(latest.current)setError(e instanceof Error?e.message:'요청을 완료하지 못했습니다.');return false;}finally{locked.current=false;if(latest.current)setBusy(false);}};
 const tag=(nodeId:string,action:PanelTagAction,after?:()=>void)=>!disabled&&run(()=>commitPanelTag(p,nodeId,action),after);
// eslint-disable-next-line no-control-regex -- rejects control characters in the tag draft
 const commitTag=()=>{const v=tagDraft.trim();if(!selectedId||disabled)return;if(!v||v.length>128||tags.includes(v)||/[\x00-\x1f\x7f\u2028\u2029]/.test(v)){setError('비어 있거나 중복되거나 너무 긴 태그입니다.');return;}void tag(selectedId,{kind:'tag-add',value:v},()=>setTagDraft(''));};
 const removeNodeTag=(id:string,v:string)=>editableTags&&tag(id,{kind:'tag-delete',index:tags.indexOf(v)});
 const moveNodeTag=(id:string,v:string,to:number)=>editableTags&&tag(id,{kind:'tag-move',index:tags.indexOf(v),to});
 const pickPainter=(v:string)=>!readOnly&&run(()=>p.onTagPainter(v===tagPainter?null:v));
 const setShowTags=(v:boolean)=>run(()=>p.onShowTags(v)),toggleTagHidden=(v:string)=>run(()=>p.onTagHidden(v,!hiddenTags.includes(v)));
 const open=(id:string,type:NoteBlockType,index?:number,mode:NoteEditorRequest['mode']='add')=>run(async()=>{const doc=panel.current?.ownerDocument;if(!doc)return false;return p.onOpenNoteEditor(noteDialogRequest(()=>latest.current,doc,id,type,index,mode,setError));});
 const btn={fontSize:11,padding:'3px 6px',borderRadius:4,border:'1px solid '+t.border,background:t.surface,color:t.text,cursor:'pointer'};
 return <div ref={panel} data-testid="note-tag-panel" aria-busy={busy}>
 {error&&<div role="alert" style={{padding:8,color:'#b91c1c'}}>{error}</div>}
    {part !== 'note' && (
      <label data-testid="tags-show-toggle" data-mm-touch="" style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
        minHeight: 44, boxSizing: 'border-box', padding: '8px 12px', margin: '0 0 2px',
        borderBottom: `1px solid ${t.divider}`, cursor: 'pointer',
      }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: t.text }}>{visibilityCopy.all}</span>
        <input type="checkbox" role="switch" disabled={busy} checked={showTags}
          onChange={(e) => { void setShowTags(e.target.checked); }}
          style={{ width: 20, height: 20, flexShrink: 0, accentColor: t.primary, cursor: 'pointer' }} />
      </label>
    )}
    {part !== 'note' && <InspectorSection t={t} title={visibilityCopy.title}>
      <div data-testid="tag-visibility-list" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <p style={{ margin: '0 0 4px', fontSize: 12, lineHeight: 1.5, color: t.textMuted }}>{showTags ? visibilityCopy.hint : visibilityCopy.off}</p>
        {visibilityTags.map(([name, count]) => {
          const visible = !hiddenTags.includes(name);
          const tc = resolveTagColor(name, t);
          return <div key={name} data-tag-name={name} style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 36 }}>
            <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere', fontSize: 12, fontWeight: 600, color: t.text }}>
              <span style={{ background: tc.bg, color: tc.text, border: '1px solid ' + tc.border, padding: '3px 6px', borderRadius: 4 }}>{name}</span>
              <span style={{ marginLeft: 6, color: t.textMuted, fontWeight: 400 }}>{count}{!manualTagNames.has(name) ? ' · ' + visibilityCopy.auto : ''}</span>
            </span>
            <button type="button" data-testid="map-tag-visibility" disabled={busy} aria-pressed={visible}
              aria-label={tr(visible ? 'inspector.tags.hideTag' : 'inspector.tags.showTag', { tag: name })}
              title={tr(visible ? 'inspector.tags.hideTag' : 'inspector.tags.showTag', { tag: name })}
              onClick={() => { void toggleTagHidden(name); }}
              style={{ minWidth: 84, minHeight: coarse ? 44 : 36, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5, border: '1px solid ' + (visible ? t.primaryBorder : t.border), borderRadius: 5, background: visible ? t.primarySoft : t.surface, color: visible ? t.primary : t.textMuted, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}>
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>{!visible && <path d="m3 3 18 18"/>}</svg>
              {visible ? visibilityCopy.shown : visibilityCopy.hidden}
            </button>
          </div>;
        })}
        {!visibilityTags.length && <p data-testid="tag-visibility-empty" style={{ margin: 0, fontSize: 12, color: t.textMuted, lineHeight: 1.5 }}>{visibilityCopy.empty}</p>}
      </div>
    </InspectorSection>}
    <div data-mm-touch="" style={undefined}>
      {part !== 'note' && <>
      <InspectorSection t={t} title={tr('inspector.note.tags')}>
        <div style={nodeDisabled}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}>
          {tags.map((tagName, idx) => {
            const tc = resolveTagColor(tagName, t);
            return (
              <span key={tagName}
                tabIndex={disabled||!editableTags?-1:0} onKeyDown={e=>{if(!e.altKey||disabled||!selectedId)return;const to=idx+(e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0);if(to!==idx&&to>=0&&to<tags.length){e.preventDefault();void moveNodeTag(selectedId,tagName,to);}}}
                draggable={!disabled && editableTags && tags.length > 1}
                title={tags.length > 1 ? tr('editor.node.dragTag') : undefined}
                onDragStart={(e) => { setDragTag(tagName); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', tagName); }}
                onDragOver={(e) => { if (dragTag && dragTag !== tagName) { e.preventDefault(); setOverTag(tagName); } }}
                onDragLeave={() => setOverTag((v) => (v === tagName ? null : v))}
                onDrop={(e) => { e.preventDefault(); if (dragTag && selectedId && dragTag !== tagName) void moveNodeTag(selectedId, dragTag, idx); setDragTag(null); setOverTag(null); }}
                onDragEnd={() => { setDragTag(null); setOverTag(null); }}
                style={{
                cursor: tags.length > 1 ? 'grab' : undefined,
                opacity: dragTag === tagName ? 0.5 : 1,
                boxShadow: overTag === tagName ? `inset 3px 0 0 ${t.primary}` : undefined,
                fontSize: 11, fontWeight: 600,
                padding: '3px 7px', borderRadius: 3,
                background: tc.bg, color: tc.text,
                border: `1px solid ${tc.border}`,
                display: 'inline-flex', alignItems: 'center', gap: 4,
                letterSpacing: 0.2,
              }}>
                #{tagName}
                {/* 단추로 — 키보드·화면 낭독기로도 지울 수 있게. 손가락이면 누를 자리를 넓힌다 */}
                <button
                  type="button"
                  data-mm-small=""
                  disabled={disabled || !editableTags} aria-label={`${tr('common.delete')} #${tagName}`}
                  title={tr('common.delete')}
                  onClick={() => { if (selectedId) void removeNodeTag(selectedId, tagName); }}
                  style={{
                    opacity: 0.6, cursor: 'pointer', fontSize: coarse ? 15 : 11, lineHeight: 1,
                    border: 'none', background: 'transparent', color: 'inherit',
                    padding: coarse ? '6px 6px' : 0, margin: coarse ? '-6px -6px -6px 0' : 0,
                  }}
                >×</button>
              </span>
            );
          })}
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          <input
            disabled={disabled} value={tagDraft}
            onChange={(e) => setTagDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) commitTag(); }}
            placeholder={tr('inspector.note.tagPlaceholder')}
            style={{
              flex: 1, fontSize: 11, padding: '4px 7px', borderRadius: 4,
              border: `1px solid ${t.border}`, background: t.surface, color: t.text,
              outline: 'none',
            }}
          />
          <button type="button" disabled={disabled || !tagDraft.trim()} onClick={commitTag} style={{
            fontSize: 11, padding: '4px 8px', borderRadius: 4,
            border: `1px solid ${t.primaryBorder}40`, background: t.primarySoft,
            color: t.primary, cursor: 'pointer', fontWeight: 600,
          }}>{tr('inspector.content.add')}</button>
        </div>
        </div>
        {mapTags.length > 0 && (
          <div data-testid="map-tags" style={{ marginTop: 10 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: t.textMuted, marginBottom: 4 }}>{visibilityCopy.paint}</div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {shownTags.map(([g, n]) => {
                const tc = resolveTagColor(g, t);
                const on = tagPainter === g;
                const has = tags.includes(g);
                return (
                  <div key={g} data-tag-name={g} style={{ display: 'inline-flex', alignItems: 'stretch', maxWidth: '100%', gap: 2 }}>
                  <button type="button" data-testid="map-tag" disabled={busy || readOnly} aria-pressed={on}
                    title={on ? tr('inspector.tags.painterOff') : tr('inspector.tags.painterPick', { tag: g })}
                    onClick={() => { void pickPainter(g); }}
                    style={{
                      fontSize: 11, fontWeight: 600, padding: '3px 7px', borderRadius: 3, cursor: 'pointer',
                      minWidth: 0, overflowWrap: 'anywhere', textAlign: 'left',
                      background: tc.bg, color: tc.text, letterSpacing: 0.2,
                      border: on ? `2px solid ${t.primary}` : `1px solid ${tc.border}`,
                      margin: on ? -1 : 0, boxShadow: on ? `0 0 0 2px ${t.primarySoft}` : undefined,
                      opacity: has && !on ? 0.55 : 1,
                    }}>
                    #{g} <span style={{ opacity: 0.6, fontWeight: 500 }}>{n}</span>
                  </button>

                  </div>
                );
              })}
              {!shownTags.length && <span style={{ fontSize: 11, color: t.textSubtle }}>{tr('inspector.tags.noMatch')}</span>}
            </div>
            <div data-testid="tag-painter-hint" style={{
              marginTop: 6, fontSize: 11, lineHeight: 1.5, borderRadius: 4,
              padding: tagPainter ? '5px 7px' : 0,
              background: tagPainter ? t.primarySoft : 'transparent',
              color: tagPainter ? t.primary : t.textSubtle, fontWeight: tagPainter ? 600 : 400,
            }}>
              {tagPainter ? tr('inspector.tags.painterOn', { tag: tagPainter }) : tr('inspector.tags.painterHint')}
            </div>
          </div>
        )}
      </InspectorSection>

      </>}
      {part!=='tag' && <div data-testid="map-notes">
        <div data-testid="notes-toolbar" style={{position:'sticky',top:0,zIndex:5,background:t.surface,padding:'10px 12px',borderBottom:'1px solid '+t.divider}}><b style={{fontSize:12}}>{tr('inspector.note.title')}</b>
          <div style={{display:'flex',flexWrap:'wrap',gap:3,margin:'7px 0'}}>{(Object.keys(META) as NoteBlockType[]).map(type=><button type="button" key={type} data-testid={'note-add-'+type} style={{...btn,background:t.primarySoft,color:t.primary}} disabled={disabled} onClick={()=>{if(selectedId)void open(selectedId,type);}}>+{tr(META[type][1])}</button>)}</div>
          <div data-testid="notes-summary" style={{fontSize:11,color:t.textMuted}}>{tr('inspector.notes.count',{all:rows.length,sel:rows.filter(r=>r.nodeId===selectedId).length})}</div>
        </div><div style={{display:'flex',flexDirection:'column',gap:6,padding:12}}>
        {!rows.length&&<small>{tr('inspector.notes.emptyMap')}</small>}
        {rows.map(({nodeId,nodeText,index,block})=>{const sel=nodeId===selectedId,rich=block.html!==undefined,off=readOnly||busy||rich;
          const doNote=(a:Parameters<typeof p.onNote>[1])=>!off&&run(()=>p.onNote(owner(nodeId),a));
          return <div key={nodeId+'/'+index} data-testid="map-note-row" data-note-node={nodeId} data-note-type={block.type} onClick={e=>{if(!(e.target as Element).closest('button,input'))void run(()=>p.onGoToNode(owner(nodeId)));}} style={{ border:'1px solid '+(sel?t.primaryBorder:t.border),borderRadius:6,padding:8,background:sel?t.primarySoft:t.surfaceAlt}}>
            <div style={{display:'flex',alignItems:'center',gap:5,fontSize:11}}><b>{META[block.type][0]} {tr(META[block.type][1])}</b><span style={{flex:1}}/>
              {([-1,1] as const).map(step=><button type="button" key={step} aria-label={step<0?'노트 위로':'노트 아래로'} style={btn} disabled={off||index+step<0||!rows.some(r=>r.nodeId===nodeId&&r.index===index+step)} onClick={()=>{void doNote({kind:'move',index,to:index+step});}}>{step<0?'↑':'↓'}</button>)}
              <button type="button" data-testid="map-note-edit" style={btn} disabled={off} onClick={()=>{void open(nodeId,block.type,index,'edit');}}>{tr('common.edit')}</button>
              <button type="button" data-testid="map-note-remove" style={btn} disabled={off} onClick={()=>{if(panel.current?.ownerDocument.defaultView?.confirm(tr('inspector.notes.removeConfirm')))void doNote({kind:'delete',index});}}>{tr('common.delete')}</button>
            </div>
            {rich&&<small>HTML 노트: MMD에서 원문 보존 편집을 지원하지 않습니다.</small>}
            <button type="button" data-testid="map-note-node" style={{...btn,border:0,color:t.primary,width:'100%',textAlign:'left',background:'transparent'}} onClick={()=>{void run(()=>p.onGoToNode(owner(nodeId)));}}>{tr('inspector.notes.owner',{name:flattenNodeText(nodeText)||'—'})}</button>
            <div style={{display:'flex',gap:5}}>{block.type==='checklist'&&<input type="checkbox" data-testid="map-note-check" aria-label={tr('inspector.note.checklist')} disabled={off} checked={!!block.checked} onChange={e=>{void doNote({kind:'check',index,checked:e.target.checked});}}/>}
            <button type="button" data-testid="map-note-preview" onClick={()=>{void open(nodeId,block.type,index,'preview');}} style={{...btn,border:0,background:'transparent',textAlign:'left',whiteSpace:'pre-wrap',overflow:'hidden',display:'-webkit-box',WebkitLineClamp:3,WebkitBoxOrient:'vertical'}}>{block.text||'—'}</button></div>
          </div>;
        })}</div></div>}
    </div></div>;
}

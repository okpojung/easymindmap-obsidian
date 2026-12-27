// Offline presentation adapter for reference64 NodeResourcesTab + ContentTab's picker/paste UI.
import { Component, createRef, type CSSProperties, type ReactNode } from 'react';
import { I } from '../../vendor/emm-ui/components/icons';
import { tr } from '../../vendor/emm-ui/i18n';
import type { ResourceActionName as Action, ResourceLinkDraft, ResourcePanelProps as Props, ResourceRow as Row, ResourceTabProps } from './resource-panel-types';
export type * from './resource-panel-types';

const labels: Record<Action,string> = { move:'참조 순서 변경',reference:'기존 파일 참조 추가',add:'링크 추가', edit:'고치기', delete:'참조 제거', files:'파일 첨부', paste:'붙여넣기', newMd:'새 MD 만들기', open:'열기', download:'내려받기', select:'노드 선택', center:'가운데로 이동', copy:'주소 복사' };
const callback = { move:'onMove',reference:'onReference',add:'onAdd', edit:'onEdit', delete:'onDelete', files:'onFiles', paste:'onPaste', newMd:'onNewMd', open:'onOpen', download:'onDownload', select:'onSelect', center:'onCenter', copy:'onCopy' } as const;
const writes = new Set<Action>(['reference','move','add','edit','delete','files','paste','newMd']);
const keyOf = (r: Row) => JSON.stringify([r.nodeId,r.kind,r.source ?? '',r.id]);
const mdName = /\.(md|markdown)$/i;
const flex: CSSProperties = {display:'flex', alignItems:'center', gap:6};
const stack: CSSProperties = {display:'flex', flexDirection:'column', gap:4};
const ellipsis: CSSProperties = {overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap'};
const unavailable = (action: Action) => `${labels[action]}: 보관함 호스트에 연결되지 않았습니다.`;
function refusal(p: Props, a: Action, row?: Row): string {
  if (row?.kind === 'link' && row.source === 'markdown' && (a === 'edit' || a === 'delete') && row.capabilities?.[a]===undefined) return '원문 Markdown 링크는 원본 노트에서 수정하거나 삭제하세요.';
  if (writes.has(a) && p.readOnly) return '읽기 전용: 변경할 수 없습니다.';
  if (writes.has(a) && (!p.selectedId || (row && row.nodeId !== p.selectedId))) return tr('inspector.res.pickNode');
  const cap = p.capabilities[a], perRow = row?.capabilities?.[a];
  if (typeof cap === 'string' && cap) return cap;
  if (typeof perRow === 'string' && perRow) return perRow;
  if (cap !== true || (perRow !== undefined && perRow !== true) || typeof p[callback[a]] !== 'function') return unavailable(a);
  return '';
}
function split(url: string) { const match = /^(https?:\/\/)/i.exec(url.trim()); return { proto: match?.[1].toLowerCase() ?? 'https://', rest: match ? url.trim().slice(match[0].length) : url }; }
function linkDraft(proto: string, rest: string, label: string): ResourceLinkDraft | null {
  const s = rest.trim();
  if (!s || /^[a-z][\w+.-]*:\/\//i.test(s) || /^(mailto|tel|javascript|data):/i.test(s)) return null;
  const url = proto + s;
// eslint-disable-next-line no-control-regex -- rejects control characters and backslashes in pasted URLs
  if (!/^https?:\/\/[^/\\?#\s]+/i.test(url) || /[\s\\\x00-\x1f\x7f]/.test(url) || url.length > 2048) return null;
  try { new URL(url); } catch { return null; }
  return label.trim() ? { url, label:label.trim() } : { url };
}
function size(n?: number) { return !n ? '' : n < 1024 ? `${n}B` : n < 1048576 ? `${(n/1024).toFixed(1)}KB` : `${(n/1048576).toFixed(1)}MB`; }
// Original MarkdownFileIcon geometry from ui-work/core2/apps/frontend/src/components/icons/MarkdownFileIcon.tsx.
// Inline because this asset isn't vendored in the isolated plugin; no import from the web app.
function MdIcon() { return <svg data-testid="md-file-icon" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 1.5h9.5L20 7v14a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 21V3a1.5 1.5 0 0 1 1-1.5z" fill="#fff" stroke="#475569" strokeWidth="1.2" strokeLinejoin="round"/><path d="M14.5 1.5V6a1 1 0 0 0 1 1H20" fill="#e2e8f0" stroke="#475569" strokeWidth="1.2" strokeLinejoin="round"/><rect x="2" y="11" width="16" height="9" rx="2" fill="#d97706"/><text x="10" y="18" textAnchor="middle" fontFamily="Arial, Helvetica, sans-serif" fontSize="7" fontWeight="700" fill="#fff">MD</text></svg>; }
const blank = () => ({proto:'https://',rest:'',label:''});
const initial = () => ({ addOpen:false, referencePath:'', addSnapshot:undefined as object|undefined, add:blank(), edit:null as Row | null, draft:blank(), files:[] as readonly File[], error:'', busy:false, copied:'' });

export class ResourcePanel extends Component<Props,ReturnType<typeof initial>> {
  state = initial();
  private list = createRef<HTMLDivElement>();
  private picker = createRef<HTMLInputElement>();
  private mounted = false;
  private locked = false;
  private epoch = 0;
  private timer?: {win:Window; id:number};
  componentDidMount() { this.mounted = true; this.scroll(); }
  componentWillUnmount() { this.mounted = false; this.epoch++; this.clearTimer(); }
  componentDidUpdate(prev: Props) {
    if (prev.kind !== this.props.kind || prev.selectedId !== this.props.selectedId) {
      this.epoch++; this.clearTimer(); this.setState({...initial(),busy:this.locked}); this.scroll();
    } else if (prev.rows !== this.props.rows && this.firstSelected(prev) !== this.firstSelected(this.props)) this.scroll();
  }
  private firstSelected(p: Props) { const r = p.rows.find(r => r.kind === p.kind && r.nodeId === p.selectedId); return r && keyOf(r); }
  private scroll() { this.list.current?.querySelector<HTMLElement>('[data-current="true"]')?.scrollIntoView?.({block:'nearest'}); }
  private clearTimer() { if (this.timer) this.timer.win.clearTimeout(this.timer.id); this.timer = undefined; }
  private reason(a:Action,r?:Row) {
    if(a==='edit' && r && this.state.edit===r && !this.props.rows.includes(r))return '원문이 변경되었습니다. 초안을 취소하고 다시 여세요.';
    if(this.state.addOpen && ['add','files','paste','reference'].includes(a)&&this.state.addSnapshot!==this.props.snapshot)return '원문이 변경되었습니다. 추가 칸을 닫고 다시 여세요.';
    return refusal(this.props,a,r) || (this.state.busy ? '처리 중입니다.' : ''); }
  /** Run the host callback in the originating gesture, lock synchronously, never optimistically update rows. */
  /** Last in-flight host operation. Handlers stay void for React; contract tests await this instead. */
  pending: Promise<unknown> = Promise.resolve();
  private run(a:Action, work:()=>Promise<boolean>, row?:Row, done?:()=>void, navigation=false): Promise<void> {
    const p = this.runImpl(a, work, row, done, navigation);
    this.pending = p;
    return p;
  }
  private async runImpl(a:Action, work:()=>Promise<boolean>, row?:Row, done?:()=>void, navigation=false) {
    if (!this.mounted || this.locked || this.reason(a,row)) return;
    const epoch = this.epoch, kind = this.props.kind;
    const relevant = () => this.mounted && (this.epoch === epoch || (navigation && kind === this.props.kind && this.props.selectedId === row?.nodeId));
    this.locked = true; this.setState({busy:true,error:''});
    try {
      if (await work() !== true) throw new Error(`${labels[a]} 작업이 완료되지 않았습니다.`);
      if (relevant()) done?.();
    } catch (e) { if (relevant()) this.setState({error:e instanceof Error && e.message ? e.message : `${labels[a]} 작업에 실패했습니다.`}); }
    finally { this.locked = false; if (this.mounted) this.setState({busy:false}); }
  }
  private navigate(r:Row) {
    const from = this.props.selectedId, kind = this.props.kind;
    if (this.reason('center',r)) return;
    return this.run('select',async () => {
      if (await this.props.onSelect!(r.nodeId) !== true) return false;
      if (!this.mounted || this.props.kind !== kind || (this.props.selectedId !== from && this.props.selectedId !== r.nodeId) || refusal(this.props,'center',r)) return false;
      if (await this.props.onCenter!(r.nodeId) !== true) throw new Error('노드를 선택했지만 가운데로 이동하지 못했습니다.');
      return true;
    },r,undefined,true);
  }
  private button(id:string, title:string, icon:ReactNode, reason:string, click:()=>unknown, compact=false) {
    const t = this.props.t;
    return <button type="button" data-testid={id} aria-label={title} title={reason || title} disabled={!!reason}
      onClick={() => { if (!reason && !this.locked) return click(); }} style={{fontFamily:'inherit', fontSize:11, fontWeight:600, flexShrink:0, borderRadius:compact?5:4, border:`1px solid ${compact?t.border:t.primaryBorder}`, background:compact?t.surface:t.primarySoft, color:t.primary, cursor:reason?'not-allowed':'pointer',opacity:reason?0.55:1,...(compact?{width:24,height:24,padding:0,display:'inline-flex',alignItems:'center',justifyContent:'center'}:{padding:'4px 9px'})}}>{icon}</button>;
  }
  private hints(...reasons:string[]) { return [...new Set(reasons.filter(r => r && r !== '처리 중입니다.'))].map(r=><div key={r} style={{fontSize:10.5,color:this.props.t.textMuted,lineHeight:1.45}}>{r}</div>); }
  private styleInput():CSSProperties { const t=this.props.t; return {minWidth:0,fontSize:11,padding:'5px 7px',borderRadius:4,border:`1px solid ${t.border}`,background:t.surface,color:t.text,fontFamily:'inherit'}; }
  private form(edit?: Row) {
    const d = edit ? this.state.draft : this.state.add, isLink = !edit || edit.kind === 'link';
    const update = (diff:Partial<typeof d>) => { if(edit) this.setState({draft:{...d,...diff}}); else this.setState({add:{...d,...diff}}); };
    const reason = this.reason(edit?'edit':'add',edit), value=linkDraft(d.proto,d.rest,d.label);
    const invalid = isLink ? (!value?'HTTP 또는 HTTPS 주소를 입력하세요.':'') : (!d.label.trim()?'표시 이름을 입력하세요.':'');
    const commit = () => {
      if (reason || invalid) return;
      if (!edit && value) return this.run('add',()=>this.props.onAdd!(this.props.selectedId!,value),undefined,()=>this.setState({addOpen:false,add:blank()}));
      if (!edit) return;
      const name = d.label.trim();
      return this.run('edit',()=>edit.kind==='link' ? this.props.onEdit!({kind:'link',row:edit,draft:value!}) : this.props.onEdit!({kind:'reference-name',row:edit,...(edit.path!==undefined?{path:d.rest}:{}),name:edit.kind==='md'&&!mdName.test(name)? name+(edit.name.match(mdName)?.[0]??'.md'):name}),edit,()=>this.setState({edit:null}));
    };
    return <form data-testid={edit?'res-editor':'link-form'} onSubmit={e=>{e.preventDefault(); void commit();}} style={stack}>
      <input data-testid={edit?'res-edit-label':'link-add-label'} aria-label={isLink?'링크 표시 이름':'참조 표시 이름'} placeholder={isLink?'링크 표시 이름 (선택)':'참조 표시 이름'} value={d.label} maxLength={512} disabled={!!reason||edit?.source==='markdown'} onChange={e=>update({label:e.currentTarget.value})} style={this.styleInput()} />
      {isLink && <div style={flex}><select aria-label="주소 형식" value={d.proto} disabled={!!reason} onChange={e=>update({proto:e.currentTarget.value})} style={this.styleInput()}><option>https://</option><option>http://</option></select><input data-testid={edit?'res-edit-url':'link-add-url'} aria-label="주소" placeholder="www.example.com/…" value={d.rest} disabled={!!reason} onChange={e=>{const v=e.currentTarget.value; update(/^https?:\/\//i.test(v.trim())?split(v):{rest:v});}} style={{...this.styleInput(),flex:1}} /></div>}
      {edit?.source==='markdown'&&<small>원문 링크는 URL만 변경할 수 있습니다. 라벨은 원본 노트에서 변경하세요.</small>}
      {!isLink && edit?.path!==undefined && <label style={{fontSize:11}}>보관함 상대 경로<input data-testid="res-edit-path" aria-label="참조 경로" value={d.rest} disabled={!!reason} onChange={e=>update({rest:e.currentTarget.value})} style={this.styleInput()}/></label>}
      {!isLink && <small>참조 정보만 변경합니다. 보관함 파일은 이동하거나 이름을 바꾸지 않습니다.</small>}
      <div style={{...flex,justifyContent:'flex-end'}}>{this.button(edit?'res-save':'link-add-commit',edit?'저장':'링크 추가',edit?'저장':'추가',reason||invalid,commit)}{edit && this.button('res-cancel','취소','취소',this.state.busy?'처리 중입니다.':'',()=>this.setState({edit:null,error:''}))}</div>
    </form>;
  }
  private sendFiles(files:readonly File[],nodeId:string,kind:'attach'|'md') {
    if (!files.length || this.locked || this.props.selectedId!==nodeId || this.props.kind!==kind || this.reason('files')) return;
    this.setState({files});
    if (kind==='md' && files.some(f=>!mdName.test(f.name))) { this.setState({error:'MD 패널에서는 .md 또는 .markdown 파일만 첨부할 수 있습니다.'}); return; }
    return this.run('files',()=>this.props.onFiles!(nodeId,kind,files),undefined,()=>{ if(this.picker.current) this.picker.current.value=''; this.setState({files:[]}); });
  }
  private addArea(nodeId:string) {
    const {kind,t}=this.props, fileReason=this.reason('files'), addReason=this.reason('add'), pasteReason=this.reason('paste');
    const zone:CSSProperties={display:'block',width:'100%',boxSizing:'border-box',padding:'8px 10px',borderRadius:5,textAlign:'center',border:`1px dashed ${t.border}`,background:t.surfaceAlt,color:t.textMuted,fontSize:11.5};
    const paste = (doc:Document) => this.run('paste',async()=>{
      if(kind==='attach') return this.props.onPaste!({kind,nodeId,ownerDocument:doc});
      if(kind!=='link') return false;
      let text=''; const epoch=this.epoch;
      const ok=await this.props.onPaste!({kind,nodeId,ownerDocument:doc,stageUrl:v=>{text=v;}});
      if(ok!==true) return false;
      const words=text.trim().split(/\s+/); const url=words.find(s=>/^https?:\/\//i.test(s)) ?? words.find(s=>/^[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/.test(s));
      const sp=url && split(url); if(!sp || !linkDraft(sp.proto,sp.rest,'')) throw new Error('클립보드에 HTTP 또는 HTTPS 주소가 없습니다.');
      if(this.mounted && epoch===this.epoch) this.setState(s=>({add:{...s.add,...sp}})); return true;
    });
    return <div data-testid="res-add" style={{...stack,marginTop:8}}>
      {kind==='link'? <>{this.form()}<div data-testid="link-drop" aria-disabled={!!addReason} style={zone} onDragOver={e=>e.preventDefault()} onDrop={e=>{
        e.preventDefault(); if(addReason || this.locked) return;
        const text=e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain');
        const url=text.split(/\r?\n/).map(s=>s.trim()).find(s=>/^https?:\/\//i.test(s));
        if(!url){this.setState({error:'HTTP 또는 HTTPS 주소를 끌어 놓으세요.'}); return;}
        const sp=split(url), draft=linkDraft(sp.proto,sp.rest,this.state.add.label); this.setState({add:{...this.state.add,...sp}});
        if(!draft){this.setState({error:'올바른 주소가 아닙니다.'});return;}
        void this.run('add',()=>this.props.onAdd!(nodeId,draft),undefined,()=>this.setState({addOpen:false,add:blank()}));
      }}>주소를 여기에 끌어 놓으세요</div></> : <>
        {this.props.onReference && <><label style={{fontSize:11}}>기존 보관함 파일 경로<input data-testid="res-reference-path" placeholder={kind==='md'?'문서/메모.md':'자료/문서.pdf'} style={this.styleInput()} disabled={!!this.reason('reference')} value={this.state.referencePath} onChange={e=>this.setState({referencePath:e.currentTarget.value})}/></label>{this.button('res-reference-add','파일 복사 없이 참조 추가','참조 추가',this.reason('reference')||(!this.state.referencePath?'보관함 상대 경로를 입력하세요.':''),()=>this.run('reference',()=>this.props.onReference!(nodeId,this.state.referencePath),undefined,()=>this.setState({referencePath:'',addOpen:false})))}{this.hints(this.reason('reference'))}</>}
        {kind==='md' && <b style={{fontSize:10.5}}>MD 파일 붙이기</b>}
        <button type="button" data-testid="res-picker" disabled={!!fileReason} title={fileReason || '파일 선택'} style={zone} onClick={()=>{if(!this.reason('files')) this.picker.current?.click();}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault(); void this.sendFiles(Array.from(e.dataTransfer.files),nodeId,kind);}}>{kind==='md'?'MD 파일':'파일'} 선택 또는 끌어 놓기</button>
        <input key={JSON.stringify([nodeId,kind])} ref={this.picker} data-testid="res-file-input" type="file" hidden multiple disabled={!!fileReason} accept={kind==='md'?'.md,.markdown,text/markdown':'.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.hwp,.hwpx,.zip,audio/*,video/*,image/*'} onChange={e=>{void this.sendFiles(Array.from(e.currentTarget.files??[]),nodeId,kind);}}/>
        {!!this.state.files.length && <div style={{fontSize:11}}>{this.state.files.map(f=>f.name).join(', ')} {this.button('res-retry','선택 파일 다시 첨부','다시 시도',fileReason,()=>this.sendFiles(this.state.files,nodeId,kind))}</div>}
      </>}
      {kind!=='md' && <button type="button" data-testid="res-paste" style={zone} disabled={!!pasteReason} title={pasteReason || labels.paste} onClick={e=>{void paste(e.currentTarget.ownerDocument);}}>{kind==='link'?'클립보드의 주소 붙여넣기':'첨부파일로 이미지 붙여넣기'}</button>}
      {this.hints(kind==='link'?addReason:fileReason,kind==='md'?'':pasteReason)}
    </div>;
  }
  private row(r:Row) {
    const {t,selectedId}=this.props, selected=r.nodeId===selectedId, link=r.kind==='link', key=keyOf(r);
    const name=link?r.label||r.url:r.name, sub=link?[r.label?r.url:'',r.source==='markdown'?'원문 Markdown 링크':'플러그인 로컬 링크'].filter(Boolean).join(' · '):[r.source==='markdown'?'원문 첨부':'플러그인 로컬 참조',r.path,size(r.size)].filter(Boolean).join(' · ');
    const nav=this.reason('select',r)||this.reason('center',r), edit=this.reason('edit',r), del=this.reason('delete',r), open=this.reason('open',r), extra=this.reason(link?'copy':'download',r);
    const editing=selected && this.state.edit && keyOf(this.state.edit)===key;
    return <div key={key} data-source={r.source} data-testid="res-row" data-res-node={r.nodeId} data-current={selected} style={{padding:'6px 8px',borderRadius:6,border:`1px solid ${selected?t.primaryBorder:t.border}`,background:selected?t.primarySoft:t.surfaceAlt}}>
      {editing?this.form(this.state.edit!):<div style={flex}>
        <button type="button" data-testid="res-select" disabled={!!nav} aria-current={selected?'true':undefined} title={nav || `${r.nodeText} 선택 후 가운데로 이동`} onClick={()=>{void this.navigate(r);}} style={{...flex,flex:1,minWidth:0,textAlign:'left',padding:0,border:0,boxShadow:'none',background:'transparent',cursor:nav?'default':'pointer'}}>
          <span aria-hidden="true" style={{display:'flex',color:t.accent}}>{link?<I.Link size={13}/>:r.kind==='md'?<MdIcon/>:r.media==='image'?'🖼':r.media==='audio'?'🎤':r.media==='video'?'🎬':'📄'}</span>
          <span style={{minWidth:0}}><b data-testid="res-name" title={name} style={{display:'block',...ellipsis,fontSize:11.5,color:link?t.accent:t.text}}>{name}</b><span style={{display:'block',...ellipsis,fontSize:10,color:t.textSubtle}}>{sub && sub+' · '}노드: {r.nodeText || '제목 없음'}</span></span>
        </button>
        {this.button('res-open','열기',r.kind==='md'?'✍':'↗',open,()=>this.run('open',()=>this.props.onOpen!(r),r),true)}
        {selected && <>{link? <button type="button" data-testid="res-copy" aria-label="주소 복사" title={extra||'주소 복사'} disabled={!!extra} style={{padding:3,color:t.text}} onClick={e=>{const doc=e.currentTarget.ownerDocument; void this.run('copy',()=>this.props.onCopy!(r,doc),r,()=>{const win=doc.defaultView; if(!win)return; this.clearTimer(); this.setState({copied:key}); this.timer={win,id:win.setTimeout(()=>this.setState({copied:''}),1400)};});}}>{this.state.copied===key?<I.Check size={12}/>:<I.Copy size={12}/>}</button> : this.button('res-download','내려받기',<I.Download size={12}/>,extra,()=>this.run('download',()=>this.props.onDownload!(r),r),true)}
          {this.props.onMove&&r.source==='local'&&([-1,1] as const).map(dir=><span key={dir}>{this.button(dir<0?'res-move-up':'res-move-down',dir<0?'위로':'아래로',dir<0?'↑':'↓',this.reason('move',r)||(!(dir<0?r.moveUp:r.moveDown)?'이 방향으로 이동할 수 없습니다.':''),()=>this.run('move',()=>this.props.onMove!(r,dir),r),true)}</span>)}
          {this.button('res-edit','고치기',<I.Pencil size={12}/>,edit,()=>this.setState({error:'',edit:r,draft:link?{...split(r.url),label:r.label??''}:{...blank(),rest:r.path??'',label:r.kind==='md'?r.name.replace(mdName,''):r.name}}),true)}
          <button type="button" data-testid="res-remove" aria-label="참조 제거" disabled={!!del} title={del || '참조만 제거합니다. 보관함 파일은 삭제하지 않습니다.'} style={{padding:3,color:t.danger}} onClick={e=>{if(this.reason('delete',r)||this.locked)return; const win=e.currentTarget.ownerDocument.defaultView; if(!win){this.setState({error:'제거 여부를 확인할 수 없습니다.'});return;} if(!win.confirm(`「${name}」 참조만 제거할까요? 보관함 파일은 삭제하지 않습니다.`))return; void this.run('delete',()=>this.props.onDelete!(r,'reference-only'),r);}}><I.Trash size={12}/></button>
        </>}
      </div>}
      {this.hints(nav,open,...(selected?[edit,del,extra,this.state.edit&&editing?this.reason('edit',this.state.edit):'']:[]))}
    </div>;
  }
  render() {
    const {kind,t,rows,selectedId,progress=[]}=this.props, visible=rows.filter(r=>r.kind===kind), selected=visible.filter(r=>r.nodeId===selectedId);
    const target=this.props.selectedText ?? rows.find(r=>r.nodeId===selectedId)?.nodeText ?? selectedId;
    const reason=this.reason(kind==='link'?'add':'files'), paste=kind==='md'?'':this.reason('paste');
    const toggleReason=this.state.busy?'처리 중입니다.':this.state.addOpen?'':reason && (kind==='md'||paste) && (kind==='link'||this.reason('reference')) ? reason : '';
    return <div data-mm-touch="" data-testid={'res-'+kind} aria-busy={this.state.busy} style={{color:t.text}}>
      <div data-testid="res-head" style={{position:'sticky',top:0,zIndex:3,background:t.surface,borderBottom:`1px solid ${t.divider}`,padding:'8px 12px'}}>
        <div style={flex}><b style={{fontSize:12.5,whiteSpace:'nowrap'}}>{tr(`inspector.res.${kind}.list`)}</b><span data-testid="res-count" style={{...ellipsis,fontSize:11,color:t.textMuted}}>{tr('inspector.res.count',{all:visible.length,sel:selected.length})}</span><span style={{flex:1}}/>
          {kind==='md' && this.button('md-new-open','새 MD 만들고 열기','＋ 추가',this.reason('newMd'),()=>this.run('newMd',()=>this.props.onNewMd!(selectedId!)))}
          <button type="button" data-testid="res-add-toggle" disabled={!!toggleReason} title={toggleReason || (kind==='md'?'MD 파일 붙이기':'추가 입력칸')} aria-label={this.state.addOpen?'추가 칸 닫기':'추가 칸 펼치기'} aria-expanded={this.state.addOpen} style={{padding:'4px 8px',fontSize:11.5,background:t.primarySoft,color:t.primary,border:`1px solid ${t.primaryBorder}`,borderRadius:4}} onClick={()=>{if(!this.locked && !toggleReason)this.setState(s=>({addOpen:!s.addOpen,addSnapshot:this.props.snapshot,add:blank(),files:[],referencePath:'',error:''}));}}>{this.state.addOpen?'닫기':kind==='md'?'📎':'＋ 추가'}</button>
        </div>
        <div style={{...ellipsis,fontSize:10.5,color:selectedId?t.primary:t.textSubtle,marginTop:4}}>{selectedId?`선택한 노드: ${target}`:tr('inspector.res.pickNode')}</div>
        <small style={{fontSize:10,color:t.textMuted}}>로컬 링크·첨부는 플러그인 전용 참조입니다. Core 왕복은 검증되지 않았습니다.</small>
        {this.hints(toggleReason,kind==='md'?this.reason('newMd'):'',toggleReason?paste:'')}
        {this.state.addOpen && selectedId && this.addArea(selectedId)}
        {progress.filter(p=>p.kind===kind && p.nodeId===selectedId).map((p,i)=><div key={i} style={{fontSize:11}}>{p.name} <progress aria-label={p.name} max={p.total && p.total>0?p.total:undefined} value={p.total && p.total>0?p.loaded:undefined}/> {p.loaded} B{p.total!==undefined && ` / ${p.total} B`}</div>)}
        {this.state.error && <div role="alert" data-testid="res-error" style={{fontSize:10.5,color:t.danger,marginTop:5}}>{this.state.error}</div>}
      </div>
      <div ref={this.list} style={{...stack,gap:5,padding:'8px 12px'}}>{visible.length?visible.map(r=>this.row(r)):<div style={{padding:'6px 2px',fontSize:11.5,color:t.textMuted}}>{tr(`inspector.res.${kind}.empty`)}</div>}</div>
    </div>;
  }
}
export function LinkTab(p:ResourceTabProps) { return <ResourcePanel {...p} kind="link"/>; }
export function AttachTab(p:ResourceTabProps) { return <ResourcePanel {...p} kind="attach"/>; }
export function MdTab(p:ResourceTabProps) { return <ResourcePanel {...p} kind="md"/>; }

// Core64 ConnectorPanel: 1b546a2634123bcd46d49d9ef6bc790cadbed18d.
import { createRoot } from 'react-dom/client';
import type { ConnectorArrows, ConnectorDash, ConnectorLabelPlace, ConnectorLabelShape, ConnectorShape, ConnectorSide } from '@emm/model';
import type { ConnectorSpec } from '../connectorPlans';
import { InspectorSection, InspectorRow } from '../../vendor/emm-ui/editor/inspector-panels/InspectorSection';
import { COLOR_PALETTE, normalizeHex } from '../../vendor/emm-ui/editor/inspector-panels/colorUtils';
import { tr } from '../../vendor/emm-ui/i18n';
import { ConnectorPanelSession, validColor, type ConnectorPanelProps } from './connector-panel-state';
export type { ConnectorPanelProps, ConnectorApplyResult } from './connector-panel-state';
// ConnectorLayer defaults (6111a30031a8317e63adcaf1f2a5d6301c8008ec); no runtime canvas import.
const CONNECTOR_DEFAULTS = { shape:'rounded', width:1.6, color:'#2563EB', dash:'solid', arrows:'end' } as const;
const CONNECTOR_WIDTH_MAX = 8;
function ColorField({t,color,change}:{t:ConnectorPanelProps['t'];color:string;change:(v:string)=>void}) {
  // The vendor ColorSwatchInput requires a document/history store. Keep the original palette,
  // but edit this draft only, including alpha HEX values supported by the declaration.
  return <details><summary data-testid="color-field" aria-label="선 색 고르기" style={{padding:'4px 6px',borderRadius:6,border:'1px solid '+t.border,background:t.surface,cursor:'pointer',fontSize:11}}>
    <span style={{display:'inline-block',verticalAlign:'middle',width:18,height:18,borderRadius:4,background:validColor(color)?color:t.surface,border:'1px solid '+t.border}}/> {color.toUpperCase()}
  </summary><div style={{display:'grid',gridTemplateColumns:'repeat(8,minmax(0,1fr))',gap:3,margin:'6px 0'}}>
    {COLOR_PALETTE.map(v=><button type="button" key={v} title={v} aria-label={v} data-testid="color-swatch" onClick={()=>change(v)} style={{background:v,border:'1px solid '+t.border,borderRadius:4,height:18,padding:0}}/>)}
  </div><input aria-label="HEX 색" data-testid="color-hex" maxLength={9} spellCheck={false} value={color} style={{width:94}} onChange={e=>change(e.target.value)}/>
    <input aria-label="다른 색 선택" type="color" value={normalizeHex(color)??'#000000'} onChange={e=>change(e.target.value)}/>
  </details>;
}
const SHAPES: { key: ConnectorShape; label: string; icon: React.ReactNode }[] = [
  { key: 'elbow', label: 'inspector.conn.shape.elbow', icon: (
    <svg width="34" height="18" viewBox="0 0 34 18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 4 H17 V14 H32" />
    </svg>
  ) },
  { key: 'rounded', label: 'inspector.conn.shape.rounded', icon: (
    <svg width="34" height="18" viewBox="0 0 34 18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 4 H13 Q17 4 17 8 V10 Q17 14 21 14 H32" />
    </svg>
  ) },
];

const DASHES: { key: ConnectorDash; label: string; dash?: string }[] = [
  { key: 'solid', label: 'inspector.style.border.solid' },
  { key: 'dashed', label: 'inspector.style.border.dashed', dash: '6 4' },
  { key: 'dotted', label: 'inspector.style.border.dotted', dash: '1 4' },
];

const ARROWS: { key: ConnectorArrows; label: string }[] = [
  { key: 'none', label: 'inspector.style.shape.none' },
  { key: 'end', label: 'inspector.conn.arrow.end' },
  { key: 'start', label: 'inspector.conn.arrow.start' },
  { key: 'both', label: 'inspector.conn.arrow.both' },
];

// 닿는 면 (2026-09-23 사용자 요청: "시작 면과 끝 면을 설정할 수 있게") — auto 는 상대 노드 쪽
const SIDES: { key: ConnectorSide; label: string; hint: string }[] = [
  { key: 'auto', label: 'inspector.conn.side.auto', hint: 'inspector.conn.side.autoHint' },
  { key: 'top', label: 'inspector.conn.side.top', hint: 'inspector.conn.side.topHint' },
  { key: 'bottom', label: 'inspector.conn.side.bottom', hint: 'inspector.conn.side.bottomHint' },
  { key: 'left', label: 'inspector.style.align.left', hint: 'inspector.conn.side.leftHint' },
  { key: 'right', label: 'inspector.style.align.right', hint: 'inspector.conn.side.rightHint' },
];

const PLACES: { key: ConnectorLabelPlace; label: string; hint: string }[] = [
  { key: 'center', label: 'inspector.conn.place.center', hint: 'inspector.conn.place.centerHint' },
  { key: 'above', label: 'inspector.conn.side.top', hint: 'inspector.conn.place.aboveHint' },
  { key: 'below', label: 'inspector.conn.side.bottom', hint: 'inspector.conn.place.belowHint' },
  { key: 'branch', label: 'inspector.conn.place.branch', hint: 'inspector.conn.place.branchHint' },
];

const LABEL_SHAPES: { key: ConnectorLabelShape; label: string; icon: React.ReactNode }[] = [
  { key: 'none', label: 'inspector.style.shape.none', icon: <span style={{ display: 'inline-block', width: 22, height: 14, border: '1.5px dashed currentColor', borderRadius: 3, opacity: 0.4 }} /> },
  { key: 'rounded', label: 'inspector.style.shape.rounded', icon: <span style={{ display: 'inline-block', width: 22, height: 14, border: '1.5px solid currentColor', borderRadius: 6 }} /> },
  { key: 'rectangle', label: 'inspector.style.shape.rectangle', icon: <span style={{ display: 'inline-block', width: 22, height: 14, border: '1.5px solid currentColor', borderRadius: 2 }} /> },
  { key: 'pill', label: 'inspector.style.shape.pill', icon: <span style={{ display: 'inline-block', width: 22, height: 14, border: '1.5px solid currentColor', borderRadius: 999 }} /> },
  { key: 'ellipse', label: 'inspector.style.shape.ellipse', icon: <span style={{ display: 'inline-block', width: 18, height: 14, border: '1.5px solid currentColor', borderRadius: '50%' }} /> },
];


export function ConnectorPanel({session:s}:{session:ConnectorPanelSession}) {
  const {t,rows,selected,readOnly}=s.props, epoch=s.epoch, error=s.error;
  const row=s.draft?.row??s.current, c=s.draft?.fields??row?.spec??{};
  const patch=(p:Partial<Omit<ConnectorSpec,'from'|'to'>>)=>s.change(epoch,p);
  const shape=c.shape??CONNECTOR_DEFAULTS.shape,width=c.width??CONNECTOR_DEFAULTS.width;
  const dash=c.dash??CONNECTOR_DEFAULTS.dash,arrows=c.arrows??CONNECTOR_DEFAULTS.arrows;
  const color=c.color??CONNECTOR_DEFAULTS.color,labelText=c.label??'';
  const fromSide=c.fromSide??'auto',toSide=c.toSide??'auto',place=c.labelPlace??'center',labelShape=c.labelShape??'rounded';
  const box:React.CSSProperties={margin:'8px 14px',color:t.textMuted,fontSize:12,lineHeight:1.5};
  const button:React.CSSProperties={padding:'5px 10px',borderRadius:6,border:'1px solid '+t.border,background:t.surfaceAlt,color:t.text,fontSize:12};
  const chip = (active: boolean): React.CSSProperties => ({
    padding: '6px 0 5px', borderRadius: 6, fontSize: 11, cursor: 'pointer',
    background: active ? t.primarySoft : t.surfaceAlt,
    color: active ? t.primary : t.textMuted,
    border: `1px solid ${active ? t.primaryBorder : t.border}`,
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3,
    fontWeight: active ? 600 : 500,
  });


  return <div data-testid="connector-panel" style={{color:t.text,background:t.surface}}>
    <InspectorSection t={t} title="연결선 목록">
      {error?<div role="alert" data-testid="connector-read-error">연결선 선언을 읽을 수 없습니다: {error}</div>
        :rows.length===0?<div data-testid="connector-empty">연결선이 없습니다.</div>
        :<select data-testid="connector-select" aria-label="연결선 선택" disabled={s.pending} value={selected??''} style={{width:'100%'}}
          onChange={e=>s.select(epoch,e.target.value===''?null:Number(e.target.value))}>
          <option value="">연결선을 선택하세요</option>
          {rows.map(r=><option key={r.number} value={r.number}>#{r.number} · {r.spec.label?r.spec.label+' · ':''}{r.spec.from} → {r.spec.to}</option>)}
        </select>}
    </InspectorSection>
    {readOnly&&<div style={box}>읽기 전용입니다.</div>}
    {!error&&!row&&selected!==null&&<div role="alert" style={box}>선택한 연결선이 현재 원문에 없습니다.</div>}
    {s.stale&&<div role="alert" style={box}>원문이 바뀌었습니다. 이전 초안은 저장할 수 없습니다. 취소한 뒤 현재 원문에서 다시 편집하세요.</div>}
    {s.message&&<div role="alert" style={box}>{s.message}</div>}
    {row&&(!error||s.draft)&&<>
      <fieldset disabled={!s.writable||s.confirming} style={{border:0,padding:0,margin:0,minWidth:0}}>
      <div style={{
        margin: '10px 14px 0', padding: '7px 10px', borderRadius: 7,
        background: t.primarySoft, border: `1px solid ${t.primaryBorder}`,
        color: t.primary, fontSize: 11.5, fontWeight: 700, lineHeight: 1.5,
        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
      }} title={`${row.spec.from} → ${row.spec.to}`}>
        {tr('inspector.conn.header', { from: row.spec.from, to: row.spec.to })}
      </div>

      <InspectorSection t={t} title={tr('inspector.conn.shapeTitle')}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 4 }}>
          {SHAPES.map((s) => (
            <button type="button" key={s.key} title={tr(s.label)} data-testid={`connector-shape-${s.key}`}
              onClick={() => patch({ shape: s.key })} style={chip(shape === s.key)}>
              {s.icon}
              <span style={{ fontSize: 9.5 }}>{tr(s.label)}</span>
            </button>
          ))}
        </div>
      </InspectorSection>

      <InspectorSection t={t} title={tr('inspector.conn.sidesTitle')}>
        <InspectorRow t={t} label={tr('inspector.conn.fromSide')}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 3 }}>
            {SIDES.map((s) => (
              <button type="button" key={s.key} title={tr(s.hint)} data-testid={`connector-from-side-${s.key}`} onClick={() => patch({ fromSide: s.key === 'auto' ? undefined : s.key })}
                style={{ ...chip(fromSide === s.key), padding: '6px 0', fontSize: 10.5 }}>
                {tr(s.label)}
              </button>
            ))}
          </div>
        </InspectorRow>
        <InspectorRow t={t} label={tr('inspector.conn.toSide')}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 3 }}>
            {SIDES.map((s) => (
              <button type="button" key={s.key} title={tr(s.hint)} data-testid={`connector-to-side-${s.key}`} onClick={() => patch({ toSide: s.key === 'auto' ? undefined : s.key })}
                style={{ ...chip(toSide === s.key), padding: '6px 0', fontSize: 10.5 }}>
                {tr(s.label)}
              </button>
            ))}
          </div>
        </InspectorRow>
        <div style={{ fontSize: 10.5, color: t.textMuted, lineHeight: 1.5, marginBottom: 8 }}>
          {tr('inspector.conn.sidesHelp')}
        </div>
        <InspectorRow t={t} label={tr('inspector.conn.offset')}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: t.textMuted, flexWrap: 'wrap' }}>
            <span data-testid="connector-offset" style={{ fontVariantNumeric: 'tabular-nums', minWidth: 44, color: t.text }}>
              {c.offset ? `${c.offset > 0 ? '+' : ''}${c.offset}px` : tr('inspector.conn.offsetDefault')}
            </span>
            {c.offset!==undefined && (
              <button type="button" data-testid="connector-offset-reset" onClick={() => s.change(epoch,{offset:undefined},'')}
                style={{ fontSize: 10.5, padding: '3px 8px', borderRadius: 5, border: `1px solid ${t.border}`, background: t.surfaceAlt, color: t.textMuted, cursor: 'pointer' }}>
                {tr('inspector.conn.offsetReset')}
              </button>
            )}
            <input type="text" aria-label="줄기 위치(px)" data-testid="connector-offset-input" style={{width:68}} placeholder="기본"
              value={s.draft?.offsetText??String(c.offset??'')} onChange={e=>{const v=e.target.value;s.change(epoch,{offset:v===''?undefined:Number(v)},v);}} />
          </div>
        </InspectorRow>
      </InspectorSection>

      <InspectorSection t={t} title={tr('inspector.conn.lineTitle')}>
        <InspectorRow t={t} label={tr('inspector.conn.width')}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="range" min={0.5} max={CONNECTOR_WIDTH_MAX} step={0.5} value={width}
              data-testid="connector-width"
              onChange={(e) => patch({ width: Number(e.target.value) })}
              style={{ flex: 1, accentColor: t.primary }}
            />
            <span style={{ fontSize: 11, color: t.textMuted, width: 34, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{width}px</span>
          </div>
        </InspectorRow>
        <InspectorRow t={t} label={tr('inspector.conn.dash')}>
          <div style={{ display: 'flex', gap: 4 }}>
            {DASHES.map((d) => (
              <button type="button" key={d.key} data-testid={`connector-dash-${d.key}`} onClick={() => patch({ dash: d.key })}
                style={{ ...chip(dash === d.key), flex: 1 }}>
                <svg width="30" height="8" viewBox="0 0 30 8"><line x1="1" y1="4" x2="29" y2="4" stroke="currentColor" strokeWidth="1.8" strokeDasharray={d.dash} strokeLinecap="round" /></svg>
                <span style={{ fontSize: 9.5 }}>{tr(d.label)}</span>
              </button>
            ))}
          </div>
        </InspectorRow>
        <InspectorRow t={t} label={tr('inspector.conn.arrows')}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }}>
            {ARROWS.map((a) => (
              <button type="button" key={a.key} data-testid={`connector-arrows-${a.key}`} onClick={() => patch({ arrows: a.key })}
                style={{ ...chip(arrows === a.key), padding: '6px 0', whiteSpace: 'nowrap', fontSize: 10.5 }}>
                {tr(a.label)}
              </button>
            ))}
          </div>
        </InspectorRow>
        <InspectorRow t={t} label={tr('inspector.conn.color')}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <ColorField key={epoch} color={color} t={t} change={v=>patch({color:v})}/>
            </div>
            {c.color!==undefined && (
              <button type="button" data-testid="connector-color-reset" onClick={() => patch({ color: undefined })}
                style={{ fontSize: 10.5, padding: '3px 8px', borderRadius: 5, border: `1px solid ${t.border}`, background: t.surfaceAlt, color: t.textMuted, cursor: 'pointer' }}>
                {tr('inspector.conn.colorDefault')}
              </button>
            )}
          </div>
        </InspectorRow>
      </InspectorSection>

      <InspectorSection t={t} title={tr('inspector.conn.labelTitle')}>
        <input type="text" maxLength={2048} aria-label="연결선 라벨"
          data-testid="connector-label-text"
          value={labelText}
          placeholder="선에 붙일 한 줄 (비우면 없음)"
          onChange={(e) => patch({ label: e.target.value || undefined })}
          style={{
            width: '100%', boxSizing: 'border-box', minHeight: 32,
            padding: '6px 8px', borderRadius: 6, border: `1px solid ${t.border}`,
            background: t.surfaceAlt, color: t.text, fontSize: 12.5, fontFamily: 'inherit', outline: 'none',
            marginBottom: 8,
          }}
        />
        <InspectorRow t={t} label={tr('inspector.conn.place')}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }}>
            {PLACES.map((p) => (
              <button type="button" key={p.key} title={tr(p.hint)} data-testid={`connector-place-${p.key}`} disabled={!labelText} onClick={() => patch({ labelPlace: p.key })}
                style={{ ...chip(place === p.key), padding: '6px 0', fontSize: 10.5 }}>
                {tr(p.label)}
              </button>
            ))}
          </div>
        </InspectorRow>
        <InspectorRow t={t} label={tr('inspector.conn.labelShape')}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 4 }}>
            {LABEL_SHAPES.map((s) => (
              <button type="button" key={s.key} title={tr(s.label)} data-testid={`connector-label-shape-${s.key}`} disabled={!labelText} onClick={() => patch({ labelShape: s.key })}
                style={chip(labelShape === s.key)}>
                {s.icon}
                <span style={{ fontSize: 9.5 }}>{tr(s.label)}</span>
              </button>
            ))}
          </div>
        </InspectorRow>
      </InspectorSection>


      </fieldset>
      {s.problem&&<div role="alert" style={box}>{s.problem}</div>}
      <div style={{...box,display:'flex',gap:6}}>
        <button type="button" style={button} data-testid="connector-save" disabled={!s.writable||!s.changed||!!s.problem||s.confirming} onClick={()=>void s.apply(epoch,'edit')}>{s.pending?'처리 중…':'저장'}</button>
        <button type="button" style={button} data-testid="connector-cancel" disabled={!s.draft||s.pending||s.confirming} onClick={()=>s.cancel(epoch)}>취소</button>
      </div>
      <InspectorSection t={t} title={tr('common.delete')}>
        {s.confirming?<div role="group" aria-label="연결선 삭제 확인" style={box}>
          #{row.number} 연결선을 삭제할까요? 끝 노드는 유지됩니다.
          <div><button type="button" disabled={!s.writable} style={button} data-testid="connector-delete-confirm" onClick={()=>void s.apply(epoch,'delete')}>삭제 확인</button>
          <button type="button" disabled={s.pending} style={button} onClick={()=>s.confirmDelete(epoch,false)}>돌아가기</button></div>
        </div>:<button type="button" data-testid="connector-delete" disabled={!s.writable||!!Object.keys(row.unknown).length}
          onClick={()=>s.confirmDelete(epoch,true)} style={{width:'100%',height:32,borderRadius:7,fontSize:12.5,fontWeight:600,border:'1px solid '+t.danger+'55',background:t.danger+'12',color:t.danger}}>이 연결선 삭제</button>}
        {!!Object.keys(row.unknown).length&&<div style={box}>알 수 없는 속성이 있어 이 연결선은 삭제할 수 없습니다.</div>}
      </InspectorSection>
    </>}
  </div>;
}

export function mountConnectorPanel(el:HTMLElement,props:ConnectorPanelProps) {
  const root=createRoot(el);
  const render=()=>root.render(<ConnectorPanel session={session}/>);
  const session=new ConnectorPanelSession(props,render);
  let destroyed=false;render();
  return {update:(next:ConnectorPanelProps)=>session.update(next),destroy(){
    if(destroyed)return;destroyed=true;session.destroy();root.unmount();
  }};
}

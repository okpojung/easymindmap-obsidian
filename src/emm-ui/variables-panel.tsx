// VariablesPanel.tsx, reference64 blob d3910c3d26c941c202073f7e34568138a919fa36.
// Offline edition (mapId=null, dbOn=false): no cloud, DB, Pro or store dependencies.
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { VariablesPanelProps, VariablePanelNode } from './variable-types';
export type { VariablesPanelProps, VariablePanelMap, VariablePanelNode } from './variable-types';
import type { ThemeTokens } from '../../vendor/emm-ui/components/design-tokens/theme';
import { tr } from '../../vendor/emm-ui/i18n';
import { I } from '../../vendor/emm-ui/components/icons';
import { contrastRatio, normalizeHex, COLOR_PALETTE } from '../../vendor/emm-ui/editor/inspector-panels/colorUtils';
import { flattenNodeText } from '../../vendor/emm-ui/editor/node-renderer/searchText';
import { DEFAULT_FORMAT, FORMAT_PRESETS, VARIABLE_TYPES, countSpecString, evaluateVariables, nodeContext, normFill, parseCountSpec, valueProblem, variableResults, variableUsage, type CountKind, type MapVariable, type VariableType } from '../../vendor/emm-ui/utils/variables/mapVariables';
import { nameProblem } from '../../vendor/emm-ui/utils/variables/varSyntax';
import { FUNCTION_NAMES } from '../../vendor/emm-ui/utils/variables/formula';

const persistedId = (s: string) => /^[a-f\d]{8}-[a-f\d]{4}-[1-8][a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(s);
const MONO = "ui-monospace, 'Cascadia Mono', 'Consolas', 'D2Coding', monospace";
type Draft = { orig: string | null; name: string; type: VariableType; format: string; value: string };

export function VariablesPanel({ t, unavailableReason, map, selectedNodeId: requestedId, readOnlyInfo, valueView, onValueViewChange, onSetVariables, onRenameVariable, onSelectNode, onCenterNode }: VariablesPanelProps) {
  const readOnly = !!readOnlyInfo;
  const panel = useRef<HTMLDivElement>(null);
  const presetsId = useId();
  const vars = useMemo(() => map.settings?.variables ?? [], [map.settings?.variables]);
  const results = useMemo(() => variableResults(map), [map]);
  const context = useMemo(() => nodeContext(map), [map]);
  const selectedNodeId = requestedId && persistedId(requestedId) && context?.nodeText(requestedId) !== undefined ? requestedId : null;
  const nodeTitle = (id?: string) => { const text = id ? context?.nodeText(id) : undefined; return text === undefined ? null : flattenNodeText(text) || '—'; };
  const goToNode = (id: string) => { onSelectNode(id); onCenterNode(id); };
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const [error, setError] = useState('');
  const [recent, setRecent] = useState<string[]>([]);
  const remember = (v: string) => setRecent(xs => [v, ...xs.filter(x => x !== v)].slice(0, 8));
  /** 이 맵에서 노드가 직접 고른 배경색들 (노드 수 변수의 배경색 조건 고르기) — 많이 쓴 순 */
  const usedFills = useMemo(() => {
    const cnt = new Map<string, number>();
    const walk = (n: VariablePanelNode) => {
      const f = n.style?.fillColor; if (f) { const k = normFill(f); cnt.set(k, (cnt.get(k) ?? 0) + 1); }
      n.children?.forEach(walk);
    };
    walk(map.root); map.branches.forEach((b) => walk(b));
    for (const c of map.centers ?? []) { walk(c.root); c.branches.forEach((b) => walk(b)); }
    return [...cnt.entries()].sort((a, b) => b[1] - a[1]);
  }, [map]);
  const shapeLabel = (k: string) => { const o = SHAPE_OPTIONS.find((x) => x.key === k); return o ? tr(o.label) : k; };
  const fillLabel = (c: string) => (c === 'transparent' ? tr('inspector.color.none') : c.toUpperCase());
  /** 노드 수 설명 — '맵 전체 · 도형: 둥근' */
  const countDesc = (raw?: string) => {
    const sp = parseCountSpec(raw);
    const scope = sp.target ? tr('editor.var.count.scopeOf', { name: nodeTitle(sp.target) ?? tr('editor.var.node.missing') }) : tr('editor.var.count.scopeMap');
    const cond = sp.kind === 'shape' ? tr('editor.var.count.condShape', { v: shapeLabel(sp.val) })
      : sp.kind === 'fill' ? tr('editor.var.count.condFill', { v: fillLabel(normFill(sp.val)) }) : tr('editor.var.count.condAll');
    return scope + ' · ' + cond;
  };
  /** 노드 참조 새 이름 — nd_1, nd_2 … 비어 있는 첫 번호 */
  const nextNodeName = () => { let i = 1; while (vars.some((v) => v.name === 'nd_' + i)) i++; return 'nd_' + i; };
  const usage = useMemo(() => variableUsage(map), [map]);
  const unregistered = useMemo(() => [...usage.keys()].filter((n) => !vars.some((v) => v.name === n) && (usage.get(n)?.nodes ?? 0) > 0), [usage, vars]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const draftMap = useRef(map);
  const [copied, setCopied] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const usedText = (name: string) => {
    const u = usage.get(name);
    if (!u || (!u.nodes && !u.formulas.length)) return '';
    return [u.nodes ? tr('editor.var.usedNodes', { n: u.nodes }) : '', u.formulas.length ? tr('editor.var.usedFormulas', { list: u.formulas.join(', ') }) : ''].filter(Boolean).join(' · ');
  };
  const isUsed = (name: string) => { const u = usage.get(name); return !!u && (u.nodes > 0 || u.formulas.length > 0); };

  const timer = useRef<{ win: Window; id: number } | null>(null);
  useEffect(() => () => { if (timer.current) timer.current.win.clearTimeout(timer.current.id); }, []);
  const copy = async (name: string) => {
    const win = panel.current?.ownerDocument.defaultView;
    try {
      if (!win?.navigator.clipboard?.writeText) throw new Error();
      await win.navigator.clipboard.writeText('[&' + name + ']');
      if (!panel.current) return;
      setCopied(name); setError('');
      if (timer.current) timer.current.win.clearTimeout(timer.current.id);
      timer.current = { win, id: win.setTimeout(() => setCopied(null), 1500) };
    } catch { setCopied(null); setError('클립보드에 복사하지 못했습니다.'); }
  };
  const startNew = (name = '') => { if (locked.current || readOnly) return; draftMap.current=map; setError(''); setMsg(null); setDraft({ orig: null, name, type: 'number', format: DEFAULT_FORMAT.number, value: '' }); };
  const startEdit = (v: MapVariable) => { if (locked.current || readOnly) return; draftMap.current=map; setError(''); setMsg(null); setDraft({ orig: v.name, name: v.name, type: v.type, format: v.format ?? DEFAULT_FORMAT[v.type], value: v.value ?? '' }); };
  const commit = async (write: () => Promise<boolean>): Promise<boolean> => {
    if (readOnly || locked.current) return false;
    locked.current = true; setBusy(true); setError(''); setMsg(null);
    try { if (await write() === true) return true; } catch { /* Refused or failed: retain draft. */ }
    finally { locked.current = false; setBusy(false); }
    setError('변경 사항을 저장하지 못했습니다.'); return false;
  };
  const remove = async (v: MapVariable) => {
    if (readOnly || locked.current || isUsed(v.name)) return;
    if (!panel.current?.ownerDocument.defaultView?.confirm(tr('editor.var.confirmDelete', { name: v.name }))) return;
    await commit(() => onSetVariables(vars.filter(x => x.name !== v.name)));
  };
  // ── 편집 칸 검사 ──
  const others = draft ? vars.filter((v) => v.name !== draft.orig).map((v) => v.name) : [];
  const nameErr = draft ? nameProblem(draft.name.trim(), others) : null;
  const renamed = !!draft?.orig && draft.name.trim() !== draft.orig;
  const renameBlocked = !!draft?.orig && draft.name.trim() !== draft.orig && isUsed(draft.orig);
  const valErr = draft ? valueProblem(draft.type, draft.value) : null;
  const asDef = (d: Draft): MapVariable => {
    const fmt = d.format.trim();
    return { name: d.name.trim(), type: d.type, ...(fmt && fmt !== DEFAULT_FORMAT[d.type] ? { format: fmt } : {}), ...(d.value !== '' ? { value: d.value } : {}) };
  };
  const preview = draft && !nameErr
    ? evaluateVariables([...vars.filter((x) => x.name !== draft.orig), asDef(draft)], context).get(asDef(draft).name)?.display ?? ''
    : '';
  const target = draft?.type === 'node' ? draft.value : draft?.type === 'count' ? parseCountSpec(draft.value).target : '';
  const invalidId = !!target && !persistedId(target);
  const invalid = !!nameErr || !!valErr || invalidId;
  const save = async () => {
    if (!draft || invalid || readOnly || locked.current) return;
    if(draftMap.current!==map){setError('편집 중 원문이 바뀌었습니다. 취소한 뒤 최신 변수에서 다시 시작하세요.');return;}
    const def = asDef(draft), old = draft.orig;
    if (old && !vars.some(x => x.name === old)) { setError('원래 변수를 찾을 수 없습니다.'); return; }
    if (renameBlocked && !onRenameVariable) return;
    const ok = await commit(() => renameBlocked ? onRenameVariable!(old!, def) : onSetVariables(old ? vars.map(x => x.name === old ? def : x) : [...vars, def]));
    if (!ok) return;
    setDraft(null); setMsg(tr(old ? 'editor.var.saved' : 'editor.var.added', { name: def.name }));
  };
  const box: CSSProperties = { border: '1px solid ' + t.border, borderRadius: 8, background: t.surface };
  const input: CSSProperties = { width: '100%', boxSizing: 'border-box', height: 30, padding: '0 8px', borderRadius: 6, border: '1px solid ' + t.border, background: t.surface, color: t.text, fontSize: 12.5 };
  const iconBtn = (danger = false, disabled = false): CSSProperties => ({
    width: 26, height: 26, borderRadius: 6, border: '1px solid ' + t.border, background: t.surfaceAlt ?? t.surface,
    color: disabled ? t.textSubtle : danger ? '#B91C1C' : t.text, cursor: disabled ? 'not-allowed' : 'pointer', fontSize: 12.5, opacity: disabled ? 0.5 : 1,
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  });
  const label: CSSProperties = { fontSize: 11.5, fontWeight: 700, color: t.textMuted, margin: '8px 0 3px', display: 'block' };

  return (
    <div ref={panel} data-testid="variables-panel" style={{ display: 'flex', flexDirection: 'column', minHeight: '100%' }}>
      <div style={{ padding: '10px 12px', flex: 1 }}>
        <p style={{ margin: '0 0 10px', fontSize: 12, color: t.textMuted, lineHeight: 1.6 }}>{tr('editor.var.help')}</p>
        {!readOnly && !draft && (
          <button type="button" data-testid="var-add" disabled={busy} onClick={() => startNew()}
            style={{ width: '100%', height: 32, borderRadius: 7, border: '1px dashed ' + t.primaryBorder, background: t.primarySoft, color: t.primary, fontWeight: 700, fontSize: 12.5, cursor: 'pointer', marginBottom: 10 }}>
            {tr('editor.var.add')}
          </button>
          )}
          {!readOnly && !draft && (
          <button type="button" data-testid="var-add-node" disabled={busy || !selectedNodeId}
            title={selectedNodeId ? '' : tr('editor.var.node.pickHint')}
            onClick={() => { if (!selectedNodeId || readOnly || locked.current) return; draftMap.current=map; setError(''); setMsg(null); setDraft({ orig: null, name: nextNodeName(), type: 'node', format: 'first', value: selectedNodeId }); }}
            style={{ width: '100%', height: 30, borderRadius: 7, border: '1px dashed ' + t.border, background: t.surfaceAlt ?? t.surface, color: selectedNodeId ? t.text : t.textSubtle, fontWeight: 600, fontSize: 12, cursor: selectedNodeId ? 'pointer' : 'not-allowed', marginBottom: 10 }}>
            {tr('editor.var.node.addFromSel')}
          </button>
        )}
        {unavailableReason && <div role="status">{unavailableReason}</div>}
        {error && <div role="alert" style={{ color: '#B91C1C', fontSize: 12 }}>{error}</div>}
        {msg && !draft && <div role="status" style={{ fontSize: 12, color: '#15803D', marginBottom: 8 }}>{msg}</div>}

        {draft && !readOnly && (
          <fieldset data-testid="var-editor" disabled={busy} style={{ ...box, margin: 0, minWidth: 0, padding: 10, marginBottom: 12, borderColor: t.primaryBorder }}>
            <b style={{ fontSize: 13 }}>{draft.orig ? tr('editor.var.editTitle', { name: draft.orig }) : tr('editor.var.newTitle')}</b>
            <label style={label}>{tr('editor.var.name')}</label>
            <input data-testid="var-name" value={draft.name} maxLength={40} autoFocus onChange={(e) => setDraft({ ...draft, name: e.target.value })} style={{ ...input, fontFamily: MONO }} />
            {draft.name && nameErr && <div style={{ fontSize: 11.5, color: '#B91C1C', marginTop: 3 }}>{tr('editor.' + nameErr)}</div>}
            {renameBlocked && <div data-testid="var-rename-blocked" style={{ fontSize: 11.5, color: '#B45309', marginTop: 3, lineHeight: 1.5 }}>{tr('editor.var.renameBlocked', { where: usedText(draft.orig!) })}</div>}
            <label style={label}>{tr('editor.var.type')}</label>
            <select data-testid="var-type" value={draft.type}
              onChange={(e) => {
                const ty = e.target.value as VariableType;
                if (ty === 'node') setDraft({ ...draft, type: ty, format: 'first', value: draft.type === 'node' ? draft.value : (selectedNodeId ?? ''), name: draft.name.trim() ? draft.name : nextNodeName() });
                else if (ty === 'count') setDraft({ ...draft, type: ty, format: DEFAULT_FORMAT.count, value: draft.type === 'count' ? draft.value : '' });
                else setDraft({ ...draft, type: ty, format: DEFAULT_FORMAT[ty], value: draft.type === 'node' || draft.type === 'count' ? '' : draft.value });
              }} style={input}>
              {VARIABLE_TYPES.map((ty) => <option key={ty} value={ty}>{tr('editor.var.type.' + ty)}</option>)}
            </select>
            <label style={label}>{tr('editor.var.format')}</label>
            {draft.type === 'node' ? (
              <select data-testid="var-format" value={draft.format === 'all' ? 'all' : 'first'}
                onChange={(e) => setDraft({ ...draft, format: e.target.value })} style={input}>
                <option value="first">{tr('editor.var.node.first')}</option>
                <option value="all">{tr('editor.var.node.all')}</option>
              </select>
            ) : <>
            <input data-testid="var-format" list={presetsId} value={draft.format} onChange={(e) => setDraft({ ...draft, format: e.target.value })}
              placeholder={draft.type === 'phone' ? tr('editor.var.phoneAuto') : ''} style={{ ...input, fontFamily: MONO }} />
            <datalist id={presetsId}>{FORMAT_PRESETS[draft.type].map((f) => <option key={f} value={f} />)}</datalist>
            </>}
            <label style={label}>{draft.type === 'formula' ? tr('editor.var.formula') : draft.type === 'node' ? tr('editor.var.node.target') : draft.type === 'count' ? tr('editor.var.count.scope') : tr('editor.var.value')}</label>
            {draft.type === 'count' ? (() => {
              const sp = parseCountSpec(draft.value);
              const upd = (p: Partial<{ target: string; kind: CountKind; val: string }>) => setDraft({ ...draft, value: countSpecString({ ...sp, ...p }) });
              const chip = (on: boolean) => ({ flex: 1, height: 28, borderRadius: 6, fontSize: 12, fontWeight: 700, cursor: 'pointer',
                border: '1px solid ' + (on ? t.primaryBorder : t.border), background: on ? t.primarySoft : t.surface, color: on ? t.primary : t.text }) as CSSProperties;
              return (
                <div data-testid="var-count" style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button type="button" data-testid="var-count-scope-map" onClick={() => upd({ target: '' })} style={chip(!sp.target)}>{tr('editor.var.count.scopeMap')}</button>
                    <button type="button" data-testid="var-count-scope-node" disabled={!selectedNodeId && !sp.target}
                      title={selectedNodeId ? '' : tr('editor.var.node.pickHint')}
                      onClick={() => upd({ target: sp.target || selectedNodeId || '' })} style={chip(!!sp.target)}>{tr('editor.var.count.scopeNode')}</button>
                  </div>
                  {sp.target && (
                    <>
                      <div style={{ fontSize: 12, padding: '5px 8px', borderRadius: 6, border: '1px solid ' + t.border, background: t.surfaceAlt ?? t.surface,
                        color: nodeTitle(sp.target) !== null ? t.text : '#B45309', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {nodeTitle(sp.target) ?? tr('editor.var.node.missing')}
                      </div>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button type="button" data-testid="var-count-pick" disabled={!selectedNodeId}
                          title={selectedNodeId ? '' : tr('editor.var.node.pickHint')}
                          onClick={() => selectedNodeId && upd({ target: selectedNodeId })}
                          style={{ flex: 1, height: 28, borderRadius: 6, border: '1px solid ' + t.primaryBorder, background: t.primarySoft, color: t.primary, fontWeight: 700, fontSize: 12, cursor: selectedNodeId ? 'pointer' : 'not-allowed', opacity: selectedNodeId ? 1 : 0.5 }}>
                          {tr('editor.var.node.pick')}
                        </button>
                        {nodeTitle(sp.target) !== null && (
                          <button type="button" onClick={() => goToNode(sp.target)} title={tr('editor.var.node.go')}
                            style={{ height: 28, padding: '0 10px', borderRadius: 6, border: '1px solid ' + t.border, background: t.surface, color: t.text, fontSize: 12, cursor: 'pointer' }}>↗</button>
                        )}
                      </div>
                    </>
                  )}
                  <label style={label}>{tr('editor.var.count.cond')}</label>
                  <select data-testid="var-count-kind" value={sp.kind}
                    onChange={(e) => { const k = e.target.value as CountKind; upd({ kind: k, val: k === 'shape' ? (sp.kind === 'shape' ? sp.val : 'rounded') : k === 'fill' ? (sp.kind === 'fill' ? sp.val : (usedFills[0]?.[0] ?? '')) : '' }); }}
                    style={input}>
                    <option value="">{tr('editor.var.count.condAll')}</option>
                    <option value="shape">{tr('editor.var.count.byShape')}</option>
                    <option value="fill">{tr('editor.var.count.byFill')}</option>
                  </select>
                  {sp.kind === 'shape' && (
                    <select data-testid="var-count-shape" value={sp.val} onChange={(e) => upd({ val: e.target.value })} style={input}>
                      {SHAPE_OPTIONS.map((o) => <option key={o.key} value={o.key}>{tr(o.label)}</option>)}
                    </select>
                  )}
                  {sp.kind === 'fill' && (
                    <>
                      <ColorSwatchInput ownerDocument={panel.current!.ownerDocument} recent={recent} remember={remember} t={t} value={sp.val || '#FEF3C7'} label={tr('editor.var.count.byFill')}
                        onNone={() => upd({ val: 'transparent' })} onChange={(v) => upd({ val: normFill(v) })} />
                      {usedFills.length > 0 && (
                        <div data-testid="var-count-fills" style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                          <span style={{ width: '100%', fontSize: 11, color: t.textSubtle }}>{tr('editor.var.count.usedFills')}</span>
                          {usedFills.slice(0, 16).map(([c, n]) => (
                            <button key={c} type="button" title={fillLabel(c) + ' · ' + n} onClick={() => upd({ val: c })}
                              style={{ display: 'flex', alignItems: 'center', gap: 4, height: 24, padding: '0 6px', borderRadius: 6, cursor: 'pointer', fontSize: 11,
                                border: '1px solid ' + (normFill(sp.val) === c ? t.primary : t.border), background: t.surface, color: t.text }}>
                              <span style={{ width: 12, height: 12, borderRadius: 3, border: '1px solid ' + t.border,
                                background: c === 'transparent' ? 'repeating-conic-gradient(#d4d4d4 0% 25%, #fff 0% 50%) 50% / 6px 6px' : c }} />{n}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                  <div style={{ fontSize: 11, color: t.textSubtle, lineHeight: 1.5 }}>{tr('editor.var.count.help')}</div>
                </div>
              );
            })() : draft.type === 'node' ? (
              <div data-testid="var-node" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ fontSize: 12, padding: '5px 8px', borderRadius: 6, border: '1px solid ' + t.border, background: t.surfaceAlt ?? t.surface,
                  color: draft.value && nodeTitle(draft.value) !== null ? t.text : '#B45309', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {draft.value ? (nodeTitle(draft.value) ?? tr('editor.var.node.missing')) : tr('editor.var.node.none')}
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button type="button" data-testid="var-node-pick" disabled={!selectedNodeId}
                    title={selectedNodeId ? '' : tr('editor.var.node.pickHint')}
                    onClick={() => selectedNodeId && setDraft({ ...draft, value: selectedNodeId })}
                    style={{ flex: 1, height: 28, borderRadius: 6, border: '1px solid ' + t.primaryBorder, background: t.primarySoft, color: t.primary, fontWeight: 700, fontSize: 12, cursor: selectedNodeId ? 'pointer' : 'not-allowed', opacity: selectedNodeId ? 1 : 0.5 }}>
                    {tr('editor.var.node.pick')}
                  </button>
                  {draft.value && nodeTitle(draft.value) !== null && (
                    <button type="button" onClick={() => goToNode(draft.value)} title={tr('editor.var.node.go')}
                      style={{ height: 28, padding: '0 10px', borderRadius: 6, border: '1px solid ' + t.border, background: t.surface, color: t.text, fontSize: 12, cursor: 'pointer' }}>↗</button>
                  )}
                </div>
                <div style={{ fontSize: 11, color: t.textSubtle, lineHeight: 1.5 }}>{tr('editor.var.node.help')}</div>
              </div>
            ) : draft.type === 'formula' ? (
              <textarea data-testid="var-value" value={draft.value} rows={3} onChange={(e) => setDraft({ ...draft, value: e.target.value })}
                placeholder={tr('editor.var.ph.formula')} style={{ ...input, height: 'auto', padding: 8, fontFamily: MONO, resize: 'vertical' }} />
            ) : (
              <input data-testid="var-value" value={draft.value} onChange={(e) => setDraft({ ...draft, value: e.target.value })}
                placeholder={tr('editor.var.ph.' + draft.type)} style={input} />
            )}
            {draft.type === 'formula' && (
              <div style={{ fontSize: 11, color: t.textSubtle, marginTop: 3, lineHeight: 1.5 }}>
                {tr('editor.var.formulaHelp', { names: vars.filter((v) => v.name !== draft.orig).map((v) => v.name).slice(0, 8).join(', ') || '—', fns: FUNCTION_NAMES.slice(0, 12).join(', ') })}
              </div>
            )}
            {invalidId && <div role="alert">현재 원문에서 확인할 수 있는 노드를 선택하세요.</div>}
            {valErr && <div style={{ fontSize: 11.5, color: '#B91C1C', marginTop: 3 }}>{tr('editor.' + valErr)}</div>}
            <div data-testid="var-preview" style={{ marginTop: 8, padding: '6px 8px', borderRadius: 6, background: t.surfaceAlt ?? t.surface, fontSize: 12.5 }}>
              <span style={{ color: t.textMuted }}>{tr('editor.var.preview')} </span>
              <b style={{ color: preview.startsWith('#') ? '#B91C1C' : t.text }}>{preview || tr('editor.var.noValue')}</b>
            </div>
            <div style={{ display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
              {renameBlocked ? (
                <button type="button" data-testid="var-rename-all" disabled={invalid || !onRenameVariable || busy} onClick={() => void save()}
                  style={{ flex: 1, height: 30, borderRadius: 7, border: 'none', background: t.primary, color: '#fff', fontWeight: 700, fontSize: 12, cursor: 'pointer', opacity: invalid || !onRenameVariable ? 0.5 : 1 }}>
                  {tr('editor.var.renameAll')}
                </button>
              ) : (
                <button type="button" data-testid="var-save" disabled={invalid || busy} onClick={() => void save()}
                  style={{ flex: 1, height: 30, borderRadius: 7, border: 'none', background: t.primary, color: '#fff', fontWeight: 700, fontSize: 12.5, cursor: 'pointer', opacity: invalid ? 0.5 : 1 }}>
                  {tr('editor.var.save')}
                </button>
              )}
              <button type="button" onClick={() => setDraft(null)} style={{ height: 30, padding: '0 12px', borderRadius: 7, border: '1px solid ' + t.border, background: 'transparent', color: t.textMuted, fontSize: 12.5, cursor: 'pointer' }}>{tr('editor.var.cancel')}</button>
            </div>
          </fieldset>
        )}

        {vars.length === 0 && !draft && <div style={{ fontSize: 12.5, color: t.textMuted, padding: '8px 2px' }}>{tr('editor.var.empty')}</div>}
        {vars.map((v,index) => {
          const r = results.get(v.name);
          const used = isUsed(v.name);
          return (
            <div key={v.name} data-testid="var-row" style={{ ...box, padding: '8px 10px', marginBottom: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <code style={{ flex: 1, minWidth: 0, fontFamily: MONO, fontSize: 12.5, fontWeight: 700, color: '#1D4ED8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>[&amp;{v.name}]</code>
                <button type="button" data-testid="var-copy" title={tr('editor.var.copyTip', { name: v.name })} onClick={() => { void copy(v.name); }}
                  style={{ ...iconBtn(), color: copied === v.name ? '#15803D' : t.text }}>{copied === v.name ? '✓' : '⧉'}</button>
                {!readOnly && <button type="button" data-testid="var-edit" disabled={busy} title={tr('editor.var.edit')} onClick={() => startEdit(v)} style={iconBtn()}>✎</button>}
                {!readOnly && (
                  <button type="button" data-testid="var-delete" title={used ? tr('editor.var.deleteBlocked', { where: usedText(v.name) }) : tr('editor.var.delete')}
                    disabled={used || busy || v.name === draft?.orig} onClick={() => { void remove(v); }} style={iconBtn(true, used)}>🗑</button>
                )}
              </div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'baseline', marginTop: 4, fontSize: 11.5, color: t.textMuted, flexWrap: 'wrap' }}>
                <span style={{ padding: '0 6px', borderRadius: 8, background: t.surfaceAlt ?? t.surface, border: '1px solid ' + t.border }}>{tr('editor.var.type.' + v.type)}</span>
                <span style={{ fontFamily: MONO }}>{v.type === 'node' ? tr(v.format === 'all' ? 'editor.var.node.all' : 'editor.var.node.first') : (v.format ?? DEFAULT_FORMAT[v.type])}</span>
              </div>
              {v.type === 'count' && <div data-testid="var-count-row" style={{ marginTop: 3, fontSize: 11, color: t.textMuted }}>{countDesc(v.value)}</div>}
              <div style={{ marginTop: 4, fontSize: 12.5, display: 'flex', gap: 6, alignItems: 'baseline' }}>
                <b data-testid="var-display" style={{ color: r?.display?.startsWith('#') ? '#B91C1C' : t.text, wordBreak: 'break-all' }}>{r?.display ?? tr('editor.var.noValue')}</b>
                {v.type === 'formula' && <span style={{ fontFamily: MONO, fontSize: 11, color: t.textSubtle, wordBreak: 'break-all' }}>= {v.value}</span>}
              </div>
              {v.type === 'node' && (() => {
                const title = nodeTitle(v.value);
                return (
                  <div data-testid="var-node-row" style={{ marginTop: 3, fontSize: 11, display: 'flex', gap: 6, alignItems: 'center', color: title === null ? '#B91C1C' : t.textMuted }}>
                    <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {title === null ? tr('editor.var.node.missing') : tr('editor.var.node.points', { name: title })}
                    </span>
                    {title !== null && v.value && (
                      <button type="button" data-testid="var-node-go" onClick={() => goToNode(v.value!)} title={tr('editor.var.node.go')}
                        style={{ ...iconBtn(), width: 22, height: 22, fontSize: 11 }}>↗</button>
                    )}
                  </div>
                );
              })()}
              {used && <div style={{ marginTop: 3, fontSize: 11, color: t.textSubtle }}>{usedText(v.name)}</div>}
              {!readOnly && vars.length>1 && <div style={{display:'flex',gap:4,justifyContent:'flex-end'}}>{([-1,1] as const).map(delta=>{const to=index+delta,disabled=busy||!!draft||to<0||to>=vars.length;return <button key={delta} type="button" data-testid={delta<0?'var-move-up':'var-move-down'} aria-label={delta<0?'위로 이동':'아래로 이동'} disabled={disabled} style={iconBtn(false,disabled)} onClick={()=>{if(disabled)return;const next=vars.slice();next.splice(to,0,next.splice(index,1)[0]);void commit(()=>onSetVariables(next));}}>{delta<0?'↑':'↓'}</button>;})}</div>}
            </div>
          );
        })}

        {unregistered.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: '#B45309', marginBottom: 4 }}>{tr('editor.var.unregistered')}</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {unregistered.map((n) => (
                <button key={n} type="button" data-testid="var-register" disabled={readOnly || busy} onClick={() => startNew(n)} title={tr('editor.var.registerTip')}
                  style={{ fontFamily: MONO, fontSize: 11.5, padding: '2px 8px', borderRadius: 10, border: '1px solid #FDBA74', background: '#FFF7ED', color: '#C2410C', cursor: readOnly ? 'default' : 'pointer' }}>
                  [&amp;{n}] ＋
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 변수관리 밑의 보기 전환 — 값으로 보기 = 대시보드맵을 퍼블리싱한 것처럼 값이 들어간 맵 */}
      <div style={{ position: 'sticky', bottom: 0, padding: '8px 12px', borderTop: '1px solid ' + t.divider, background: t.surface }}>
        <div style={{ display: 'flex', gap: 4 }}>
          {([false, true] as const).map((on) => {
            const active = (valueView || !!readOnlyInfo?.dashboard) === on;
            return (
              <button key={String(on)} type="button" data-testid={on ? 'var-view-value' : 'var-view-var'} aria-pressed={active}
                disabled={!!readOnlyInfo?.dashboard} onClick={() => onValueViewChange(on)}
                style={{
                  flex: 1, height: 30, borderRadius: 7, fontSize: 12.5, fontWeight: 700, cursor: readOnlyInfo?.dashboard ? 'default' : 'pointer',
                  border: '1px solid ' + (active ? t.primaryBorder : t.border), background: active ? t.primarySoft : t.surfaceAlt ?? t.surface, color: active ? t.primary : t.text,
                }}>
                {on ? tr('editor.var.viewValue') : tr('editor.var.viewVar')}
              </button>
            );
          })}
        </div>
        {readOnlyInfo?.dashboard && <div style={{ fontSize: 11, color: t.textSubtle, marginTop: 4 }}>{tr('editor.var.dashboardAlways')}</div>}
      </div>
    </div>
  );
}

// Original StyleTab labels/order without its document and inspector stores.
const SHAPE_OPTIONS = [
  { key: 'none',          label: 'inspector.style.shape.none' },
  { key: 'rounded',       label: 'inspector.style.shape.rounded' },
  { key: 'rectangle',     label: 'inspector.style.shape.rectangle' },
  { key: 'pill',          label: 'inspector.style.shape.pill' },
  { key: 'ellipse',       label: 'inspector.style.shape.ellipse' },
  { key: 'hexagon',       label: 'inspector.style.shape.hexagon' },
  { key: 'diamond',       label: 'inspector.style.shape.diamond' },
  { key: 'parallelogram', label: 'inspector.style.shape.parallelogram' },
  { key: 'arrow-left',  label: 'inspector.style.shape.arrowLeft' },
  { key: 'arrow-right', label: 'inspector.style.shape.arrowRight' },
  { key: 'cylinder',    label: 'inspector.style.shape.cylinder' },
  { key: 'document',    label: 'inspector.style.shape.document' },
  { key: 'offpage',     label: 'inspector.style.shape.offpage' },
  { key: 'pentagon',    label: 'inspector.style.shape.pentagon' },
  { key: 'house',       label: 'inspector.style.shape.house' },
  { key: 'card',        label: 'inspector.style.shape.card' },
  { key: 'stored-data', label: 'inspector.style.shape.storedData' },
  { key: 'tape',        label: 'inspector.style.shape.tape' },
  { key: 'drum',        label: 'inspector.style.shape.drum' },
  { key: 'star',        label: 'inspector.style.shape.star' },
];

interface ColorSwatchProps {
  ownerDocument: Document;
  recent: string[];
  remember: (color: string) => void;
  t: ThemeTokens;
  value: string;
  onChange?: (v: string) => void;
  /** 이 색과 짝이 되는 색(채움↔글자) — 주면 창 아래에 글자 대비를 보여 준다 */
  contrastWith?: string;
  /** '기본값으로' — 노드별 색을 지워 레벨·가지 기본 색으로 돌린다 */
  onReset?: () => void;
  /** 창 제목 (예: 채움색) */
  label?: string;
  /** '배경색 없음' — 주면 창에 단추가 생기고 누르면 이 함수를 부른다 (값은 'transparent') */
  onNone?: () => void;
}

/** Original vendored InspectorSection color picker, confined to the local draft and owner window. */
function ColorSwatchInput({ ownerDocument, recent, remember, t, value, onChange, contrastWith, onReset, label, onNone }: ColorSwatchProps) {
  /** 'transparent' = 배경색 없음 (2026-11-11) — 견본은 바둑판 무늬로 보여 준다 */
  const win = ownerDocument.defaultView!;
  const isNone = value === 'transparent';
  const CHECKER = 'repeating-conic-gradient(#d4d4d4 0% 25%, #ffffff 0% 50%) 50% / 8px 8px';
  const coarse = win.matchMedia?.('(pointer: coarse)').matches;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const inputRef = useRef<HTMLInputElement | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const [hex, setHex] = useState(value.toUpperCase());
  const [hexBad, setHexBad] = useState(false);
  // Color changes only update the draft.
  // 칸 값이 바뀌면(다른 노드 선택·되돌리기) 입력칸도 따라간다
  useEffect(() => { setHex(value.toUpperCase()); setHexBad(false); }, [value]);

  // 창 밖을 누르거나 Esc · 스크롤 · 창 크기 변경이면 닫는다
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const tgt = e.target as Node;
      if (popRef.current?.contains(tgt) || btnRef.current?.contains(tgt)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
    const onScroll = (e: Event) => {
      if (popRef.current && e.target instanceof win.Node && popRef.current.contains(e.target)) return;
      setOpen(false);
    };
    const onResize = () => setOpen(false);
    ownerDocument.addEventListener('mousedown', onDown, true);
    ownerDocument.addEventListener('keydown', onKey, true);
    win.addEventListener('scroll', onScroll, true);
    win.addEventListener('resize', onResize);
    return () => {
      ownerDocument.removeEventListener('mousedown', onDown, true);
      ownerDocument.removeEventListener('keydown', onKey, true);
      win.removeEventListener('scroll', onScroll, true);
      win.removeEventListener('resize', onResize);
    };
  }, [open, ownerDocument, win]);

  const POP_W = 236;
  const toggle = () => {
    if (!onChange) return;
    if (open) { setOpen(false); return; }
    const r = btnRef.current?.getBoundingClientRect();
    if (r) {
      // 창 높이 어림 — 최근 색 줄·대비 줄이 있으면 더 길다 (아래가 모자라면 위로 연다)
      const estH = 250 + (recent.length ? 44 : 0) + (contrastWith ? 40 : 0);
      const below = r.bottom + 6;
      const top = below + estH > win.innerHeight - 8 ? Math.max(8, r.top - 6 - estH) : below;
      const left = Math.max(8, Math.min(r.left, win.innerWidth - POP_W - 8));
      setPos({ left, top });
    }
    setHex(value.toUpperCase());
    setHexBad(false);
    setOpen(true);
  };

  /** 팔레트·최근 색·HEX·스포이드 — 한 번 = undo 한 단계 */
  const apply = (raw: string) => {
    const n = normalizeHex(raw);
    if (!n) { setHexBad(true); return false; }
    setHexBad(false);
    setHex(n);
    onChangeRef.current?.(n.toLowerCase());
    remember(n);
    return true;
  };

  const eyeDropperCtor = (win as unknown as { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper;
  const pickFromScreen = async () => {
    if (!eyeDropperCtor) return;
    try {
      const res = await new eyeDropperCtor().open();
      apply(res.sRGBHex);
    } catch { /* 사용자가 Esc 로 취소 */ }
  };
  const openNative = () => {
    const el = inputRef.current;
    if (!el) return;
    setOpen(false);
    try {
      (el as HTMLInputElement & { showPicker?: () => void }).showPicker?.();
      if (!(el as HTMLInputElement & { showPicker?: () => void }).showPicker) el.click();
    } catch { el.click(); }
  };

  const ratio = contrastWith && !isNone && contrastWith !== 'transparent' ? contrastRatio(value, contrastWith) : null;
  const level = ratio == null ? null : ratio >= 4.5 ? 'good' : ratio >= 3 ? 'large' : 'bad';
  const levelColor = level === 'good' ? '#15803D' : level === 'large' ? '#B45309' : '#B91C1C';
  const levelBg = level === 'good' ? '#DCFCE7' : level === 'large' ? '#FEF3C7' : '#FEE2E2';

  const sw = (c: string, key: string) => {
    const active = normalizeHex(value) === c;
    return (
      <button key={key} type="button" title={c} aria-label={c}
        data-testid="color-swatch"
        onClick={() => apply(c)}
        style={{
          width: 22, height: 22, padding: 0, borderRadius: 5, cursor: 'pointer',
          background: c, flexShrink: 0,
          border: active ? `2px solid ${t.primary}` : `1px solid ${t.border}`,
          boxShadow: active ? `0 0 0 1px ${t.surface} inset` : undefined,
        }} />
    );
  };
  const smallBtn = (content: ReactNode, onClick: () => void, title: string, testId: string) => (
    <button type="button" title={title} aria-label={title} data-testid={testId} onClick={onClick}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4,
        height: 26, padding: '0 8px', borderRadius: 6, cursor: 'pointer',
        fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap',
        background: t.surfaceAlt, color: t.text, border: `1px solid ${t.border}`,
      }}>{content}</button>
  );

  return (
    <div style={{ position: 'relative' }}>
      <button
        ref={btnRef}
        type="button"
        data-testid="color-field"
        aria-haspopup="dialog"
        aria-expanded={open}
        title={tr('inspector.color.open')}
        onClick={toggle}
        style={{
          display: 'flex', alignItems: 'center', gap: 6, width: '100%',
          padding: '4px 6px', borderRadius: 6, minHeight: coarse ? 40 : undefined, boxSizing: 'border-box',
          border: `1px solid ${open ? t.primary : t.border}`, background: t.surface,
          cursor: onChange ? 'pointer' : 'default', textAlign: 'left',
        }}>
        <span style={{
          width: 18, height: 18, borderRadius: 4, flexShrink: 0,
          background: isNone ? CHECKER : value, border: `1px solid ${t.border}`,
        }} />
        <span style={{
          fontSize: 11, fontFamily: isNone ? undefined : 'ui-monospace, monospace',
          color: t.textMuted,
        }}>{isNone ? tr('inspector.color.none') : value.toUpperCase()}</span>
        <span style={{ marginLeft: 'auto', color: t.textMuted, fontSize: 10 }}>▾</span>
      </button>
      {onChange && (
        <input
          ref={inputRef}
          type="color"
          tabIndex={-1}
          aria-hidden
          value={normalizeHex(value)?.toLowerCase() ?? '#000000'}
          onChange={(e) => apply(e.target.value)}
          style={{ width: 0, height: 0, opacity: 0, position: 'absolute', left: 0, bottom: 0, pointerEvents: 'none', border: 0, padding: 0 }}
        />
      )}
      {open && pos && (
        <div
          ref={popRef}
          role="dialog"
          aria-label={label ?? tr('inspector.color.open')}
          data-testid="color-popover"
          style={{
            position: 'fixed', left: pos.left, top: pos.top, zIndex: 1000, width: POP_W,
            maxHeight: `calc(100vh - ${Math.round(pos.top) + 8}px)`, overflowY: 'auto',
            boxSizing: 'border-box', padding: 10, borderRadius: 10,
            background: t.surface, border: `1px solid ${t.border}`,
            boxShadow: '0 12px 32px rgba(40,30,10,0.22)',
            display: 'flex', flexDirection: 'column', gap: 8,
          }}>
          {label && <div style={{ fontSize: 12, fontWeight: 700, color: t.text }}>{label}</div>}
          <div style={{ fontSize: 10, fontWeight: 700, color: t.textSubtle }}>{tr('inspector.color.palette')}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 22px)', gap: 5 }}>
            {COLOR_PALETTE.map((c) => sw(c, 'p' + c))}
          </div>
          {recent.length > 0 && (
            <>
              <div style={{ fontSize: 10, fontWeight: 700, color: t.textSubtle }}>{tr('inspector.color.recent')}</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 22px)', gap: 5 }}>
                {recent.map((c) => sw(c, 'r' + c))}
              </div>
            </>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{
              width: 26, height: 26, borderRadius: 6, flexShrink: 0,
              background: normalizeHex(hex) ?? value, border: `1px solid ${t.border}`,
            }} />
            <input
              data-testid="color-hex"
              aria-label={tr('inspector.color.hex')}
              aria-invalid={hexBad}
              value={hex}
              spellCheck={false}
              maxLength={7}
              onChange={(e) => { setHex(e.target.value.toUpperCase()); setHexBad(false); }}
              onKeyDown={(e) => {
                e.stopPropagation(); // 캔버스 단축키(Delete 등)로 새지 않게
                if (e.key === 'Enter') { e.preventDefault(); apply(hex); }
              }}
              onBlur={() => { if (normalizeHex(hex) && normalizeHex(hex) !== normalizeHex(value)) apply(hex); }}
              onPaste={(e) => {
                const txt = e.clipboardData.getData('text');
                if (normalizeHex(txt)) { e.preventDefault(); apply(txt); }
              }}
              style={{
                flex: 1, minWidth: 0, height: 26, boxSizing: 'border-box', padding: '0 8px',
                borderRadius: 6, fontSize: 12.5, fontWeight: 700,
                fontFamily: 'ui-monospace, monospace', letterSpacing: 0.3,
                background: t.surface, color: t.text, outline: 'none',
                border: `1.5px solid ${hexBad ? '#DC2626' : t.primary}`,
              }} />
            {eyeDropperCtor && smallBtn(<I.Pipette size={14} />, () => void pickFromScreen(), tr('inspector.color.eyedropper'), 'color-eyedropper')}
          </div>
          {hexBad && (
            <div style={{ fontSize: 10.5, color: '#B91C1C', marginTop: -4 }}>{tr('inspector.color.hexInvalid')}</div>
          )}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {onNone && smallBtn(<><span style={{ width: 12, height: 12, borderRadius: 3, background: CHECKER, border: `1px solid ${t.border}` }} />{tr('inspector.color.none')}</>,
              () => { onNone(); setOpen(false); }, tr('inspector.color.none'), 'color-none')}
            {onReset && smallBtn(tr('inspector.color.reset'), () => { onReset(); setOpen(false); }, tr('inspector.color.reset'), 'color-reset')}
            {smallBtn(tr('inspector.color.more'), openNative, tr('inspector.color.moreTitle'), 'color-more')}
          </div>
          {ratio != null && level && (
            <div data-testid="color-contrast" style={{
              fontSize: 11, fontWeight: 700, borderRadius: 6, padding: '5px 8px',
              color: levelColor, background: levelBg,
            }}>
              {tr(level === 'good' ? 'inspector.color.contrastGood'
                : level === 'large' ? 'inspector.color.contrastLarge'
                : 'inspector.color.contrastBad', { ratio: ratio.toFixed(1) })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

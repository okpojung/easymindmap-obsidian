// Host adaptation of EMM core 64fe3eb586118f38ed927f4e7e42382877e5f302 editor/canvas/AttachmentAddMenu.
// Original paperclip+ trigger, item order, icons and data-testid values are kept. All I/O and dialogs are
// callbacks owned by the parent: no auth/server/store imports. onNote(true) only means the note window opened.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import type { ThemeTokens } from '../../vendor/emm-ui/components/design-tokens/theme';
import { I } from '../../vendor/emm-ui/components/icons';
import coreCopy from '../../vendor/emm-ui/editor/canvas/attachment-add-copy';
import { TABLE_GRID_MAX, TABLE_MIN_COLS, TABLE_MIN_ROWS } from '../../vendor/emm-ui/editor/node-renderer/TableDialog';
import { TooltipButton } from '../../vendor/emm-chrome/Tooltip';
import { useCoarse } from '../../vendor/emm-chrome/useViewport';
import { useChromeHost } from './context';

export type AttachmentTarget = { source: object; nodeId: string; documentKey: string };
export type NoteKind = 'paragraph' | 'code_block' | 'table';
export interface AttachmentMenuProps {
  t: ThemeTokens;
  ownerDocument: Document;
  viewport: HTMLElement;
  target: AttachmentTarget | null;
  readOnly: boolean;
  compact?: boolean;
  canFiles: boolean | string;
  canNewMd: boolean | string;
  onOpen?(): void;
  onFiles(target: AttachmentTarget, files: readonly File[]): Promise<boolean>;
  onNewMd(target: AttachmentTarget): Promise<boolean>;
  onNote(target: AttachmentTarget, type: NoteKind, size?: { rows: number; cols: number }): Promise<boolean>;
  /** Core 0f7f13ca: [첨부 추가] 맨 아래 "캘린더 추가…" — opens the host calendar dialog (no write here). */
  onCalendar?(target: AttachmentTarget): void;
}

const hostCopyByLang = {
  ko: { add: '노트 추가', pick: '노드를 먼저 선택하세요', readOnly: '읽기 전용입니다', busy: '처리 중입니다', file: '파일 첨부', mdEditor: 'MD 문서 편집', paragraph: '문단 노트', code: '코드 노트', table: '표 노트', fileOff: '파일 첨부를 사용할 수 없습니다', mdOff: 'MD 문서를 만들 수 없습니다', noteOff: '노트를 열 수 없습니다', targetChanged: '대상이 바뀌어 취소했습니다', failed: '처리하지 못했습니다', added: '처리했습니다', noteFailed: '노트 창을 열지 못했습니다', close: '닫기', calendar: '캘린더 추가…', calendarHint: '주(월~일) · 월(YYYY/MM) · 분기 · 반기 · 1년 — 노드 또는 표', calendarOff: '캘린더를 열 수 없습니다', gridSize: (r: number, c: number) => `${r}행 × ${c}열`, gridHint: ' — 클릭하여 선택' },
  en: { add: 'Add note', pick: 'Select a node first', readOnly: 'Read-only', busy: 'Working', file: 'Attach file', mdEditor: 'Edit MD document', paragraph: 'Paragraph note', code: 'Code note', table: 'Table note', fileOff: 'File attachment is unavailable', mdOff: 'Cannot create an MD document', noteOff: 'Cannot open notes', targetChanged: 'Cancelled because the target changed', failed: 'Could not complete', added: 'Done', noteFailed: 'Could not open the note window', close: 'Close', calendar: 'Add calendar…', calendarHint: 'Week (Mon–Sun) · month (YYYY/MM) · quarter · half · year — nodes or table', calendarOff: 'Cannot open the calendar', gridSize: (r: number, c: number) => `${r} rows × ${c} cols`, gridHint: ' — click to choose' },
};

const copyByLang={ko:{...hostCopyByLang.ko,...coreCopy.ko,add:hostCopyByLang.ko.add,file:coreCopy.ko.md,busy:coreCopy.ko.uploading},en:{...hostCopyByLang.en,...coreCopy.en,add:hostCopyByLang.en.add,file:coreCopy.en.md,busy:coreCopy.en.uploading}};

export type ItemId = 'file' | 'md' | 'paragraph' | 'code' | 'table' | 'calendar';
/** Disabled reason, or null when the item can be used. Never reports success for missing capability. */
export function attachmentItemReasons(p: { target: AttachmentTarget | null; readOnly: boolean; busy?: boolean; canFiles: boolean | string; canNewMd: boolean | string; hasFiles: boolean; hasMd: boolean; hasNote: boolean; hasCalendar?: boolean }, lang: 'ko' | 'en' = 'ko'): Record<ItemId, string | null> {
  const c = copyByLang[lang];
  const base = p.readOnly ? c.readOnly : !p.target ? c.pick : p.busy ? c.busy : null;
  const cap = (v: boolean | string, has: boolean, fallback: string) => base ?? (typeof v === 'string' ? (v || fallback) : v !== true ? fallback : !has ? fallback : null);
  const note = base ?? (p.hasNote ? null : c.noteOff);
  const calendar = base ?? (p.hasCalendar === false ? c.calendarOff : null);
  return { file: cap(p.canFiles, p.hasFiles, c.fileOff), md: cap(p.canNewMd, p.hasMd, c.mdOff), paragraph: note, code: note, table: note, calendar };
}

type Box = { left: number; top: number; right: number; bottom: number };
/** Clamp a popup into bounds ∩ window; flips above the anchor when below does not fit (bottom toolbar). */
export function placeAttachmentPopup(anchor: Box, size: { width: number; height: number }, bounds: Box, win: { width: number; height: number }, align: 'left' | 'right', edge = 8, gap = 6) {
  const b = { left: Math.max(bounds.left, 0), top: Math.max(bounds.top, 0), right: Math.min(bounds.right, win.width), bottom: Math.min(bounds.bottom, win.height) };
  const maxW = Math.max(0, b.right - b.left - edge * 2), maxH = Math.max(0, b.bottom - b.top - edge * 2);
  const width = Math.min(size.width, maxW), height = Math.min(size.height, maxH);
  let left = align === 'right' ? anchor.right - width : anchor.left;
  left = Math.max(b.left + edge, Math.min(left, b.right - edge - width));
  let top = anchor.bottom + gap;
  if (top + height > b.bottom - edge) { const above = anchor.top - gap - height; top = above >= b.top + edge ? above : Math.max(b.top + edge, b.bottom - edge - height); }
  return { left, top, width, maxHeight: maxH };
}

export function sameTarget(a: AttachmentTarget | null, b: AttachmentTarget | null) { return !!a && !!b && a.source === b.source && a.nodeId === b.nodeId && a.documentKey === b.documentKey; }

const PAPERCLIP_PLUS = <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 15 7-7a3 3 0 0 0-4.2-4.2L4 11.6a5 5 0 0 0 7.1 7.1l4.4-4.4M7.6 13.6l6.7-6.7" /><path d="M19 15v7m-3.5-3.5h7" /></svg>;

function useOwnedPopup(open: boolean, doc: Document, viewport: HTMLElement, trigger: React.RefObject<HTMLElement>, popup: React.RefObject<HTMLElement>, align: 'left' | 'right', deps: unknown[]) {
  const [pos, setPos] = useState<ReturnType<typeof placeAttachmentPopup> | null>(null);
  const win = doc.defaultView ?? window;
  useLayoutEffect(() => {
    if (!open) { setPos(null); return; }
    const place = () => {
      const a = trigger.current?.getBoundingClientRect(), p = popup.current, v = viewport.getBoundingClientRect();
      if (!a || !p) return;
      const next = placeAttachmentPopup(a, { width: p.scrollWidth || p.offsetWidth, height: p.scrollHeight || p.offsetHeight }, v, { width: win.innerWidth, height: win.innerHeight }, align);
      setPos((old) => old && old.left === next.left && old.top === next.top && old.width === next.width && old.maxHeight === next.maxHeight ? old : next);
    };
    place();
    win.addEventListener('resize', place); win.addEventListener('scroll', place, true);
    const RO = (win as unknown as { ResizeObserver?: typeof ResizeObserver }).ResizeObserver;
    const ro = RO ? new RO(place) : null; ro?.observe(viewport);
    return () => { win.removeEventListener('resize', place); win.removeEventListener('scroll', place, true); ro?.disconnect(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deps are spread from the caller; re-placing on every render would loop
  }, [open, doc, viewport, align, ...deps]);
  return pos;
}

function TableGrid({ t, doc, viewport, anchor, align, coarse, onPick, onClose }: { t: ThemeTokens; doc: Document; viewport: HTMLElement; anchor: React.RefObject<HTMLElement>; align: 'left' | 'right'; coarse: boolean; onPick(r: number, c: number): void; onClose(): void }) {
  const { lang } = useChromeHost();
  const c = copyByLang[lang];
  const win = doc.defaultView ?? window;
  const root = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState({ r: TABLE_MIN_ROWS, c: TABLE_MIN_COLS });
  const vw = Math.min(viewport.getBoundingClientRect().width || win.innerWidth, win.innerWidth);
  const cell = Math.max(10, Math.min(coarse ? 24 : 16, Math.floor((vw - 16 - 16 - 2 * (TABLE_GRID_MAX - 1) - 6) / TABLE_GRID_MAX)));
  const pos = useOwnedPopup(true, doc, viewport, anchor, root, align, [cell]);
  const clamp = (r: number, k: number) => ({ r: Math.max(TABLE_MIN_ROWS, Math.min(TABLE_GRID_MAX, r)), c: Math.max(TABLE_MIN_COLS, Math.min(TABLE_GRID_MAX, k)) });
  useEffect(() => {
    root.current?.focus();
    const outside = (e: Event) => { const path = e.composedPath?.() ?? []; if (!root.current || (!path.includes(root.current) && !root.current.contains(e.target as Node) && !anchor.current?.contains(e.target as Node))) onClose(); };
    doc.addEventListener('pointerdown', outside, true);
    return () => doc.removeEventListener('pointerdown', outside, true);
  }, [doc, onClose]);
  const key = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
    const d: Record<string, [number, number]> = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1] };
    if (d[e.key]) { e.preventDefault(); setHover((h) => clamp(h.r + d[e.key][0], h.c + d[e.key][1])); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(hover.r, hover.c); }
  };
  return createPortal(<div ref={root} tabIndex={-1} data-testid="table-grid-picker" role="group" aria-label={c.table} onKeyDown={key} onMouseDown={(e) => e.preventDefault()}
    style={{ position: 'fixed', left: pos?.left ?? -9999, top: pos?.top ?? -9999, zIndex: 100020, visibility: pos ? 'visible' : 'hidden', boxSizing: 'border-box', maxWidth: Math.max(0, vw - 16), maxHeight: pos?.maxHeight, overflow: 'auto', background: t.surface, border: `1.5px solid ${t.border}`, borderRadius: 9, padding: 8, boxShadow: '0 6px 18px rgba(60,45,15,0.28)', display: 'flex', flexDirection: 'column', gap: 6, outline: 'none' }}>
    <div style={{ fontSize: 12, color: t.text, fontWeight: 600 }}>{c.gridSize(hover.r, hover.c)}<span style={{ color: t.textMuted, fontWeight: 400 }}>{c.gridHint}</span></div>
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${TABLE_GRID_MAX}, ${cell}px)`, gap: 2 }} onMouseLeave={() => setHover({ r: TABLE_MIN_ROWS, c: TABLE_MIN_COLS })}>
      {Array.from({ length: TABLE_GRID_MAX * TABLE_GRID_MAX }, (_, i) => {
        const r = Math.floor(i / TABLE_GRID_MAX) + 1, k = (i % TABLE_GRID_MAX) + 1, on = r <= hover.r && k <= hover.c;
        return <div key={i} data-grid-cell={`${r}x${k}`} onMouseEnter={() => setHover(clamp(r, k))} onClick={() => onPick(Math.max(TABLE_MIN_ROWS, r), Math.max(TABLE_MIN_COLS, k))}
          style={{ width: cell, height: cell, boxSizing: 'border-box', border: `1px solid ${on ? t.primary : t.border}`, background: on ? (t.primarySoft ?? 'rgba(200,120,20,0.25)') : t.surface, borderRadius: 2, cursor: 'pointer' }} />;
      })}
    </div>
  </div>, doc.body);
}

export function AttachmentMenu(props: AttachmentMenuProps) {
  const { t, ownerDocument: doc, viewport, target, readOnly, compact, canFiles, canNewMd, onOpen } = props;
  const { lang } = useChromeHost();
  const c = copyByLang[lang];
  const coarse = useCoarse();
  const [open, setOpen] = useState(false), [grid, setGrid] = useState(false), [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null);
  const box = useRef<HTMLSpanElement>(null), trigger = useRef<HTMLButtonElement>(null), menu = useRef<HTMLDivElement>(null), fileInput = useRef<HTMLInputElement>(null), noticeBox = useRef<HTMLDivElement>(null);
  const cur = useRef({ target, readOnly, props });
  cur.current = { target, readOnly, props };
  const gen = useRef(0);
  const fileTarget = useRef<AttachmentTarget | null>(null);
  const reasons = attachmentItemReasons({ target, readOnly, busy, canFiles, canNewMd, hasFiles: typeof props.onFiles === 'function', hasMd: typeof props.onNewMd === 'function', hasNote: typeof props.onNote === 'function', hasCalendar: typeof props.onCalendar === 'function' }, lang);
  const triggerReason = readOnly ? c.readOnly : !target ? c.pick : busy ? c.busy : c.add;
  const enabled = !!target && !readOnly && !busy;
  const align = compact ? 'right' : 'left';
  // Document, source snapshot, selection or read-only change: close everything and orphan pending work.
  useEffect(() => { gen.current++; setOpen(false); setGrid(false); setBusy(false); setNotice(null); fileTarget.current = null; if (fileInput.current) fileInput.current.value = ''; },
    [target?.source, target?.nodeId, target?.documentKey, readOnly, doc, viewport]);
  const live = (g: number, tg: AttachmentTarget) => g === gen.current && !cur.current.readOnly && sameTarget(cur.current.target, tg);
  const pos = useOwnedPopup(open, doc, viewport, trigger, menu, align, []);
  const npos = useOwnedPopup(!!notice, doc, viewport, trigger, noticeBox, 'right', [notice]);
  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    const inside = (e: Event) => { const path = e.composedPath?.() ?? []; return path.includes(box.current as EventTarget) || path.includes(menu.current as EventTarget) || !!menu.current?.contains(e.target as Node) || !!box.current?.contains(e.target as Node); };
    const outside = (e: Event) => { if (!inside(e)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); trigger.current?.focus(); } };
    doc.addEventListener('pointerdown', outside, true); doc.addEventListener('keydown', esc, true);
    return () => { doc.removeEventListener('pointerdown', outside, true); doc.removeEventListener('keydown', esc, true); };
  }, [open, doc]);
  useEffect(() => {
    if (!notice) return;
    const away = (e: Event) => { if (!noticeBox.current?.contains(e.target as Node)) setNotice(null); };
    doc.addEventListener('pointerdown', away, true); return () => doc.removeEventListener('pointerdown', away, true);
  }, [notice, doc]);
  const fail = (e: unknown) => setNotice({ error: true, text: e instanceof Error && e.message ? e.message : c.failed });
  const run = async (tg: AttachmentTarget, work: () => Promise<boolean>, okText: string | null) => {
    const g = gen.current;
    setBusy(true); setNotice(null);
    try {
      const done = await work();
      if (!live(g, tg)) return;
      if (done === true) { if (okText) setNotice({ error: false, text: okText }); } else setNotice({ error: true, text: c.failed });
    } catch (e) { if (live(g, tg)) fail(e); }
    finally { if (g === gen.current) setBusy(false); }
  };
  const openNote = (type: NoteKind, size?: { rows: number; cols: number }) => {
    const tg = cur.current.target;
    if (!tg || readOnly || typeof props.onNote !== 'function') return;
    setOpen(false); setGrid(false);
    const g = gen.current;
    // Resolved true means the host window actually opened; it is not a save confirmation.
    void (async () => {
      try { const opened = await props.onNote(tg, type, size); if (live(g, tg) && opened !== true) setNotice({ error: true, text: c.noteFailed }); }
      catch (e) { if (live(g, tg)) fail(e); }
    })();
  };
  const key = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); setOpen(false); trigger.current?.focus(); return; }
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
      e.preventDefault();
      const items = [...(menu.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
      if (!items.length) return;
      const i = items.indexOf(doc.activeElement as HTMLButtonElement);
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items[next]?.focus();
    }
  };
  const itemStyle: CSSProperties = { width: '100%', minHeight: 38, padding: '8px 10px', display: 'flex', alignItems: 'center', gap: 10, border: 0, borderRadius: 6, background: t.surface, color: t.text, textAlign: 'left', fontSize: 13, cursor: 'pointer' };
  const item = (id: ItemId, testid: string, label: string, icon: React.ReactNode, onClick: () => void) => {
    const reason = reasons[id];
    return <button type="button" role="menuitem" data-testid={testid} disabled={!!reason} aria-disabled={!!reason} title={reason ?? label} style={{ ...itemStyle, opacity: reason ? 0.45 : 1, cursor: reason ? 'default' : 'pointer' }} onClick={() => { if (!reason) onClick(); }}>{icon}{label}</button>;
  };
  const iconBox = (n: React.ReactNode) => <span style={{ width: 24, display: 'inline-flex', justifyContent: 'center' }}>{n}</span>;
  const vw = Math.min(viewport.getBoundingClientRect().width || 9999, (doc.defaultView ?? window).innerWidth);
  return <span ref={box} data-attachment-add="" style={{ position: compact ? 'static' : 'relative', display: 'inline-flex' }}>
    <TooltipButton ref={trigger} type="button" data-testid="attachment-add" data-emm-icon-button="" aria-label={c.add} title={triggerReason} aria-description={triggerReason} aria-haspopup="menu" aria-expanded={open} disabled={!enabled}
      onClick={() => { if (!enabled) return; setGrid(false); onOpen?.(); setOpen((v) => !v); }}
      style={{ padding:0,minWidth:0,minHeight:0,boxSizing:'border-box',flexShrink:0,width: coarse ? 40 : 32, height: coarse ? 40 : 32, border: 0, borderRadius: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: open ? t.primarySoft : 'transparent', color: enabled ? t.text : t.textSubtle, opacity: enabled ? 1 : 0.45, cursor: enabled ? 'pointer' : 'default' }}>{<I.Note size={21}/>}</TooltipButton>
    {open && createPortal(<div ref={menu} data-testid="attachment-add-menu" role="menu" aria-label={c.add} onKeyDown={key}
      style={{ position: 'fixed', left: pos?.left ?? -9999, top: pos?.top ?? -9999, visibility: pos ? 'visible' : 'hidden', zIndex: 100010, boxSizing: 'border-box', width: Math.min(250, Math.max(0, vw - 16)), maxHeight: pos?.maxHeight, overflowY: 'auto', padding: 5, background: t.surface, color: t.text, border: '1px solid ' + t.border, borderRadius: 8, boxShadow: t.shadowSm }}>
      {item('paragraph', 'attachment-add-paragraph', c.paragraph, <b style={{ width: 24 }}>¶</b>, () => openNote('paragraph'))}
      {item('code', 'attachment-add-code', c.code, <b style={{ width: 24 }}>&lt;/&gt;</b>, () => openNote('code_block'))}
      {item('table', 'attachment-add-table', c.table, <b style={{ width: 24 }}>⊞</b>, () => { setOpen(false); setGrid(true); })}
      {typeof props.onCalendar === 'function' && <button type="button" role="menuitem" data-testid="attachment-add-calendar" disabled={!!reasons.calendar} aria-disabled={!!reasons.calendar} title={reasons.calendar ?? c.calendarHint}
        style={{ ...itemStyle, opacity: reasons.calendar ? 0.45 : 1, cursor: reasons.calendar ? 'default' : 'pointer', borderTop: '1px solid ' + t.divider, borderRadius: '0 0 6px 6px', marginTop: 3, paddingTop: 10 }}
        onClick={() => { const tg = cur.current.target; if (reasons.calendar || !tg) return; setOpen(false); props.onCalendar!(tg); }}><span style={{ width: 24, display: 'inline-flex', justifyContent: 'center', fontSize: 15 }} aria-hidden="true">📅</span>{c.calendar}</button>}
    </div>, doc.body)}
    {grid && !reasons.table && <TableGrid t={t} doc={doc} viewport={viewport} anchor={trigger} align={align} coarse={coarse} onClose={() => { setGrid(false); trigger.current?.focus(); }} onPick={(r, k) => openNote('table', { rows: r, cols: k })} />}
    {notice && createPortal(<div ref={noticeBox} role={notice.error ? 'alert' : 'status'} data-testid="attachment-add-notice"
      style={{ position: 'fixed', left: npos?.left ?? -9999, top: npos?.top ?? -9999, visibility: npos ? 'visible' : 'hidden', zIndex: 100010, boxSizing: 'border-box', maxWidth: Math.max(0, Math.min(320, vw - 16)), minWidth: Math.min(180, Math.max(0, vw - 16)), padding: 9, borderRadius: 8, border: '1px solid ' + t.border, background: t.surface, color: notice.error ? t.danger : t.text, fontSize: 12 }}>{notice.text}<button type="button" aria-label={c.close} onClick={() => setNotice(null)} style={{ marginLeft: 8, color: t.text, background: 'transparent', border: 0 }}>×</button></div>, doc.body)}
  </span>;
}

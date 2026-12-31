// CalendarNodeDialog — host adaptation of EMM core 0f7f13ca6003db0a8b690f13fb1cb68a7e0803f2
// apps/frontend/src/editor/dialogs/CalendarNodeDialog.tsx (2026-12-13 redesign: [첨부 추가] ▸ "캘린더 추가…").
//   · 주 (월~일)   — 날짜 하나 → 그 주의 노드(`[NN주] 시작 ~ 끝`)와 날짜 노드 7개. 노드로만.
//   · 월 (YYYY/MM) — 그 달의 주 노드·날짜 노드, 또는 선택 노드 내용에 달력 표 한 장.
//   · 분기 · 반기 · 1년 — `YYYY/MM` 월 노드(원하면 각 달 아래 주·날짜 노드까지).
//     코어의 "달마다 표 노드" 모드(monthTableOutline)는 이 호스트의 원문 쓰기 계획(planOriginalOutline)이
//     표 본문을 가진 노드 묶음을 아직 지원하지 않아 **선택할 수 없게** 두고 이유를 보여 준다 (가짜 성공 금지).
// Host contract (unchanged from the previous vendored copy): no global store — the parent owns the
// pinned source model and performs the single atomic write via onOutline / onTable (Promise<boolean>).
// Portal into ownerDocument (pop-out windows), data-emm-dialog-key for the focus guard, busy/error states.

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ThemeTokens } from '../../components/design-tokens/theme';
import { DialogXButton } from '../../components/ui/DialogXButton';
import type { OutlineItem } from '../../utils/outlineLines';
import {
  calendarPreview, calendarTable, monthsOutline, monthsPreview, singleWeekOutline,
  unitMonths, weekOutline, weekPreview, type CalendarUnit, type WeekStart, type YearMonth,
} from '../../utils/calendarNodes';
import { holidayTableCovers } from '../../utils/koreanHolidays';
import { useTr } from '../../i18n';
import { rich } from '../../i18n/rich';

interface Props {
  t: ThemeTokens;
  parentId: string;
  parentLabel: string;
  initial: YearMonth;
  onClose: () => void;
  ownerDocument: Document;
  dialogKey: string;
  onOutline: (items: OutlineItem[]) => Promise<boolean>;
  onTable: (markdown: string) => Promise<boolean>;
}

const UNITS: CalendarUnit[] = ['week', 'month', 'quarter', 'half', 'year'];
const pad2 = (n: number) => String(n).padStart(2, '0');
const isoDate = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const parseIso = (s: string): Date | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]) ? d : null;
};
const HOST_NA = { ko: '이 Obsidian 플러그인에서는 분기·반기·1년의 "표" 모드(달마다 표 노드)를 아직 지원하지 않습니다. 한 달 단위로 표를 넣거나 노드 모드를 쓰세요.', en: 'This Obsidian plugin does not yet support the table mode for quarter/half/year (one table node per month). Insert a single month as a table, or use node mode.' };
const HOST_ERR = { ko: ['원문이 변경됐거나 적용할 수 없는 위치입니다. 원문을 확인하고 다시 열어 주세요.', '적용하지 못했습니다. 원문을 확인해 주세요.'], en: ['The source changed or this position cannot be written. Check the note and reopen.', 'Could not apply. Check the note.'] };

export function CalendarNodeDialog({ t, parentLabel, initial, onClose, ownerDocument, onOutline, onTable, dialogKey }: Props) {
  const tr = useTr();
  const ko = tr('editor.calendar.title') === '캘린더 추가';
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const close = () => { if (!busy) onClose(); };
  const today = useMemo(() => new Date(), []);
  // 글에서 년월이 읽히면 "월"부터, 년도만이면 "1년", 아무것도 없으면 "주" 가 기본
  const [unit, setUnit] = useState<CalendarUnit>(initial.month ? 'month' : initial.year ? 'year' : 'week');
  const [year, setYear] = useState<string>(String(initial.year ?? today.getFullYear()));
  const [month, setMonth] = useState<string>(String(initial.month ?? today.getMonth() + 1));
  const [quarter, setQuarter] = useState<string>(String(Math.floor(((initial.month ?? today.getMonth() + 1) - 1) / 3) + 1));
  const [half, setHalf] = useState<string>((initial.month ?? today.getMonth() + 1) <= 6 ? '1' : '2');
  const [date, setDate] = useState<string>(isoDate(initial.year && initial.month ? new Date(initial.year, initial.month - 1, 1) : today));
  const [asTable, setAsTable] = useState(false);
  const [withWeeks, setWithWeeks] = useState(false);
  const [weekStart, setWeekStart] = useState<WeekStart>(1);
  const firstRef = useRef<HTMLSelectElement | null>(null);
  useEffect(() => { firstRef.current?.focus(); }, []);

  const y = Number(year);
  const yearOk = /^\d{4}$/.test(year) && y >= 1900 && y <= 2199;
  const m = Number(month);
  const weekDate = parseIso(date);
  // 호스트 제한: 표 모드는 "월" 에서만 (분기·반기·1년의 표 노드 묶음은 미지원)
  const tableAllowed = unit === 'month';
  const tableMode = tableAllowed && asTable;
  const months = unit === 'quarter' ? unitMonths('quarter', Number(quarter)) : unit === 'half' ? unitMonths('half', Number(half)) : unitMonths('year');
  const valid = unit === 'week' ? !!weekDate : yearOk;

  const preview = useMemo(() => {
    if (unit === 'week') return weekDate ? weekPreview(weekDate, weekStart) : tr('editor.calendar.dateInvalid');
    if (!yearOk) return tr('editor.calendar.yearInvalid');
    if (unit === 'month') return calendarPreview(y, m, tableMode, weekStart);
    return monthsPreview(y, months, false, withWeeks);
  }, [unit, weekDate, weekStart, yearOk, y, m, tableMode, months, withWeeks, tr]);
  const showsDays = unit === 'week' || (unit === 'month' && !tableMode) || (unit !== 'month' && withWeeks);
  const holidayYear = unit === 'week' ? weekDate?.getFullYear() : yearOk ? y : undefined;
  const holidayNote = showsDays && holidayYear
    ? (holidayTableCovers(holidayYear) ? tr('editor.calendar.holidayNote') : tr('editor.calendar.holidayPartial', { y: holidayYear }))
    : null;

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true); setError('');
    try {
      let ok: boolean;
      if (unit === 'week') ok = weekDate ? await onOutline(singleWeekOutline(weekDate, weekStart)) : false;
      else if (tableMode) ok = await onTable(calendarTable(y, m, weekStart));
      else if (unit === 'month') ok = await onOutline(weekOutline(y, m, weekStart));
      else ok = await onOutline(monthsOutline(y, months, withWeeks, weekStart));
      if (ok) onClose(); else setError((ko ? HOST_ERR.ko : HOST_ERR.en)[0]);
    } catch { setError((ko ? HOST_ERR.ko : HOST_ERR.en)[1]); }
    finally { setBusy(false); }
  };

  const field: React.CSSProperties = {
    height: 30, padding: '0 8px', borderRadius: 6, border: `1px solid ${t.border}`,
    background: t.surfaceAlt, color: t.text, fontSize: 13, outline: 'none',
  };
  const lbl: React.CSSProperties = { fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' };
  const row: React.CSSProperties = { display: 'flex', gap: 10, alignItems: 'center', marginBottom: 10, flexWrap: 'wrap' };
  const radio = (checked: boolean, disabled: boolean, label: string, onPick: () => void, testId: string, title?: string) => (
    <label title={title} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: disabled ? t.textSubtle : t.text, cursor: disabled ? 'default' : 'pointer' }}>
      <input type="radio" name={`calendar-mode-${dialogKey}`} data-testid={testId} checked={checked} disabled={disabled} onChange={onPick} />
      {label}
    </label>
  );
  const yearInput = (
    <>
      <label style={lbl}>{tr('editor.calendar.year')}</label>
      <input
        data-testid="calendar-year"
        value={year}
        inputMode="numeric"
        onChange={(e) => setYear(e.target.value.replace(/\D/g, '').slice(0, 4))}
        style={{ ...field, width: 72, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}
      />
    </>
  );
  const tableTitle = unit === 'week' ? tr('editor.calendar.modeTableWeekNA') : !tableAllowed ? (ko ? HOST_NA.ko : HOST_NA.en) : tr('editor.calendar.asTableTitle');

  return createPortal(
    <div
      onClick={close}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        e.stopPropagation();
        if (e.key === 'Escape') { e.preventDefault(); close(); }
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void submit(); }
      }}
      data-mm-dialog-overlay=""
      style={{
        position: 'fixed', inset: 0, zIndex: 120000,
        background: 'rgba(0,0,0,0.35)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        data-testid="calendar-dialog" data-emm-dialog-key={dialogKey} role="dialog" aria-modal="true" aria-label={tr('editor.calendar.title')}
        data-mm-dialog=""
        data-mm-touch=""
        style={{
          position: 'relative', width: 440, maxWidth: '92vw',
          background: t.surface, color: t.text,
          borderRadius: 12, border: `1px solid ${t.border}`,
          boxShadow: '0 12px 40px rgba(0,0,0,0.3)',
          padding: 18, fontFamily: 'inherit',
          maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto', boxSizing: 'border-box',
        }}
      >
        <DialogXButton t={t} testId="calendar-dialog-x" onClose={close} disabled={busy} />
        <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 4, paddingRight: 34 }}>{tr('editor.calendar.title')}</div>
        <div style={{ fontSize: 11.5, color: t.textMuted, marginBottom: 12, lineHeight: 1.5 }}>
          {rich(tr('editor.calendar.desc'), { parent: <b style={{ color: t.text }}>{parentLabel}</b> }, { color: t.text })}
        </div>

        <div style={row}>
          <label style={lbl}>{tr('editor.calendar.unit')}</label>
          <select ref={firstRef} data-testid="calendar-unit" value={unit} onChange={(e) => setUnit(e.target.value as CalendarUnit)} style={{ ...field, width: 170, cursor: 'pointer' }}>
            {UNITS.map((u) => <option key={u} value={u}>{tr(`editor.calendar.unit.${u}`)}</option>)}
          </select>
        </div>

        {unit === 'week' && (
          <div style={row}>
            <label style={lbl}>{tr('editor.calendar.date')}</label>
            <input data-testid="calendar-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ ...field, width: 160 }} />
          </div>
        )}
        {unit === 'month' && (
          <div style={row}>
            {yearInput}
            <label style={{ ...lbl, marginLeft: 4 }}>{tr('editor.calendar.month')}</label>
            <select data-testid="calendar-month" value={month} onChange={(e) => setMonth(e.target.value)} style={{ ...field, width: 110, cursor: 'pointer' }}>
              {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={String(i + 1)}>{pad2(i + 1)}</option>)}
            </select>
            <span style={{ fontSize: 11.5, color: t.textMuted }}>{yearOk ? `${y}/${pad2(m)}` : ''}</span>
          </div>
        )}
        {unit === 'quarter' && (
          <div style={row}>
            {yearInput}
            <label style={{ ...lbl, marginLeft: 4 }}>{tr('editor.calendar.quarter')}</label>
            <select data-testid="calendar-quarter" value={quarter} onChange={(e) => setQuarter(e.target.value)} style={{ ...field, width: 'auto', flex: 1, minWidth: 150, maxWidth: 330, cursor: 'pointer' }}>
              {[1, 2, 3, 4].map((q) => <option key={q} value={String(q)}>{tr('editor.calendar.quarterOption', { n: q })}</option>)}
            </select>
          </div>
        )}
        {unit === 'half' && (
          <div style={row}>
            {yearInput}
            <label style={{ ...lbl, marginLeft: 4 }}>{tr('editor.calendar.half')}</label>
            <select data-testid="calendar-half" value={half} onChange={(e) => setHalf(e.target.value)} style={{ ...field, width: 150, cursor: 'pointer' }}>
              <option value="1">{tr('editor.calendar.halfFirst')}</option>
              <option value="2">{tr('editor.calendar.halfSecond')}</option>
            </select>
          </div>
        )}
        {unit === 'year' && <div style={row}>{yearInput}</div>}

        <div style={{ ...row, gap: 14 }}>
          <span style={lbl}>{tr('editor.calendar.mode')}</span>
          {radio(!tableMode, false, tr('editor.calendar.modeNodes'), () => setAsTable(false), 'calendar-mode-nodes')}
          {radio(tableMode, !tableAllowed, tr('editor.calendar.modeTable'), () => setAsTable(true), 'calendar-mode-table', tableTitle)}
        </div>
        {!tableAllowed && unit !== 'week' && (
          <div data-testid="calendar-host-table-na" style={{ fontSize: 11, color: t.textMuted, marginBottom: 8, lineHeight: 1.5 }}>{ko ? HOST_NA.ko : HOST_NA.en}</div>
        )}
        {unit !== 'week' && unit !== 'month' && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, marginBottom: 10, cursor: 'pointer' }}>
            <input type="checkbox" data-testid="calendar-with-weeks" checked={withWeeks} onChange={(e) => setWithWeeks(e.target.checked)} />
            {tr('editor.calendar.withWeeks')}
          </label>
        )}
        {(showsDays || tableMode) && (
          <div style={row}>
            <label style={lbl}>{tr('editor.calendar.weekStart')}</label>
            <select data-testid="calendar-week-start" value={String(weekStart)} onChange={(e) => setWeekStart(e.target.value === '0' ? 0 : 1)} style={{ ...field, width: 150, cursor: 'pointer' }}>
              <option value="1">{tr('editor.calendar.weekStartMon')}</option>
              <option value="0">{tr('editor.calendar.weekStartSun')}</option>
            </select>
          </div>
        )}
        {holidayNote && (
          <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 8 }}>{holidayNote}</div>
        )}
        <div
          data-testid="calendar-preview"
          style={{
            fontSize: 12, padding: '8px 10px', borderRadius: 7, marginBottom: 14,
            background: t.surfaceAlt, border: `1px dashed ${t.border}`, color: valid ? t.text : t.danger,
          }}
        >
          {preview}
        </div>
        {error && <div role="alert" style={{ color: t.danger, marginBottom: 8 }}>{error}</div>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button
            onClick={close}
            style={{ height: 32, padding: '0 14px', borderRadius: 7, border: `1px solid ${t.border}`, background: t.surface, color: t.text, cursor: 'pointer', fontSize: 12.5 }}
          >{tr('editor.dlg.cancelEsc')}</button>
          <button
            data-testid="calendar-dialog-save"
            onClick={() => void submit()}
            disabled={!valid || busy}
            style={{
              height: 32, padding: '0 16px', borderRadius: 7, border: 'none',
              background: valid ? t.primary : t.border, color: '#fff', cursor: valid ? 'pointer' : 'default',
              fontSize: 12.5, fontWeight: 700,
            }}
          >{tr('editor.dlg.okCtrlEnter')}</button>
        </div>
      </div>
    </div>,
    ownerDocument.body,
  );
}

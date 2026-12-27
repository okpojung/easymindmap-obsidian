// 순수 확장 편집계획. 원문 재직렬화 없이 삽입만 하고 verifyPlan으로 닫는다.
// 지원: heading/list의 앞 형제·부모, 실제 heading 문서의 # 중심,
// heading/list/virtual 아래의 중첩 불릿 outline. virtual 자체의 부모/형제/중심은 거부.
// 부모 삽입은 선택 subtree의 기존 스타일 경로가 있으면 거부한다.
import { parsedText, verifyPlan, withInsertionOwnership, type Plan, type PlanResult } from './edits';
import { lineEnd, sigOf, signature, type Change, type FlatNode, type Model } from './model';

export interface OutlineItem { text: string; children?: OutlineItem[] }
const MAX_TEXT = 500, MAX_ITEMS = 500, MAX_DEPTH = 12;

// 줄 주입/숨은 제어문자/빈 제목을 허용하지 않는다. 입력을 임의로 잘라내지 않는다.
function titleOf(value: unknown): string | null {
// eslint-disable-next-line no-control-regex -- rejects control characters in outline titles
  if (typeof value !== 'string' || value.length > MAX_TEXT || /[\x00-\x1f\x7f\u2028\u2029]/.test(value)) return null;
  return value.trim() || null;
}
function selected(m: Model, i: number): FlatNode | undefined {
  return Number.isInteger(i) && i >= 0 ? m.flat[i] : undefined;
}
function subtreeStop(m: Model, f: FlatNode): number {
  let end = f.idx + 1;
  while (end < m.flat.length && m.flat[end].depth > f.depth) end++;
  return end;
}
function textOf(title: string, marker = ''): string {
  return /^\d/.test(marker) ? `${marker} ${parsedText(title)}` : parsedText(title);
}
function insertion(changes: Change[], at: number, text: string): void {
  const same = changes.find((c) => c.from === at && c.to === at);
  if (same) same.insert += text;
  else changes.push({ from: at, to: at, insert: text });
}
function checked(m: Model, plan: Plan): PlanResult {
  // 범위 검증도 여기에서 수행한다. 이 모듈의 계획은 삭제/교체를 하지 않는다.
  if (plan.changes.some((c) => !Number.isInteger(c.from) || c.from < 0 || c.from > m.text.length || c.to !== c.from)) return { refuse: 'verify' };
  const sorted = [...plan.changes].sort((a, b) => a.from - b.from);
  if (sorted.some((c, k) => k > 0 && c.from === sorted[k - 1].from)) return { refuse: 'verify' };
  withInsertionOwnership(m, plan);
  return verifyPlan(m, plan).ok ? plan : { refuse: 'verify' };
}

/** 번호목록은 선택 항목의 번호를 재사용한다. 기존 번호를 재번호화하지 않는다. */
export function planAddSiblingBefore(m: Model, i: number, title: string): PlanResult {
  if (!m.editable) return { refuse: 'readonly' };
  const f = selected(m, i), t = titleOf(title);
  if (!f || !t) return { refuse: 'kind' };
  if (f.parent < 0) return { refuse: 'root' };
  if (f.kind !== 'heading' && f.kind !== 'list') return { refuse: 'kind' };
  if (f.depth > MAX_DEPTH) return { refuse: 'depth' };
  const marker = f.kind === 'list' ? f.marker : '';
  const line = f.kind === 'heading' ? `${'#'.repeat(f.level)} ${t}` : `${f.indent}${marker} ${t}`;
  const at = m.lineStart[f.line];
  const expect = signature(m);
  expect.splice(i, 0, sigOf(f.depth, { text: textOf(t, marker) }));
  return checked(m, { changes: [{ from: at, to: at, insert: line + m.nl + (f.kind === 'heading' ? m.nl : '') }], expect, focus: { kind: 'diff' }, editNew: true });
}

/** heading은 실제 노드의 #만 증가, list는 선택 subtree의 비어 있지 않은 줄을 들여쓴다.
 * 들여쓰기 때문에 펜스/노트의 해석이 바뀌는 목록은 verify 거부(원문을 다시 쓰지 않는다).
 */
export function planAddParent(m: Model, i: number, title: string): PlanResult {
  if (!m.editable) return { refuse: 'readonly' };
  const f = selected(m, i), t = titleOf(title);
  if (!f || !t) return { refuse: 'kind' };
  if (f.parent < 0) return { refuse: 'root' };
  if (f.kind !== 'heading' && f.kind !== 'list') return { refuse: 'kind' };
  const end = subtreeStop(m, f), nodes = m.flat.slice(i, end);
  if (nodes.some((n) => n.depth + 1 > MAX_DEPTH)) return { refuse: 'depth' };
  // emm nodes:를 재직렬화하면 알 수 없는 속성이 사라질 수 있다. 경로 변경은 이 모듈 범위 밖.
  if ([...m.styles.keys()].some((key) => key === f.path || key.startsWith(f.path + ' > '))) return { refuse: 'kind' };
  const changes: Change[] = [];
  const at = m.lineStart[f.line];
  const marker = f.kind === 'list' ? f.marker : '';
  if (f.kind === 'heading') {
    if (nodes.some((n) => n.kind === 'heading' && n.level >= 6)) return { refuse: 'depth' };
    insertion(changes, at, `${'#'.repeat(f.level)} ${t}${m.nl}${m.nl}`);
    for (const n of nodes) {
      if (n.kind !== 'heading') continue;
      // 파서가 실제 heading으로 매핑한 줄만 수정한다. 펜스 내부 #는 절대 탐색/교체하지 않는다.
      const prefix = /^( {0,3})#{1,6}(?:\s|$)/.exec(m.lines[n.line]);
      if (!prefix || n.line < f.line || n.line > f.end) return { refuse: 'kind' };
      insertion(changes, m.lineStart[n.line] + prefix[1].length, '#');
    }
  } else {
    if (f.indent.includes('\t') || nodes.some((n) => n.kind !== 'list' || n.line > f.end)) return { refuse: 'indent' };
    const pad = ' '.repeat(marker.length + 1);
    insertion(changes, at, `${f.indent}${marker} ${t}${m.nl}`);
    for (let row = f.line; row <= f.end; row++) {
      const line = m.lines[row];
      if (!line.trim()) continue;
      if (!line.startsWith(f.indent) || /^[ \t]*\t/.test(line)) return { refuse: 'indent' };
      insertion(changes, m.lineStart[row], pad);
    }
  }
  const expect = signature(m);
  expect.splice(i, end - i, sigOf(f.depth, { text: textOf(t, marker) }), ...nodes.map((n) => sigOf(n.depth + 1, n.node)));
  return checked(m, { changes, expect, focus: { kind: 'diff' }, editNew: true });
}

/** 새 중심은 문서 끝에 # 제목으로만 추가한다. 가상 중심을 물리 중심으로 변환하지 않는다. */
export function planAddCenter(m: Model, title: string): PlanResult {
  if (!m.editable) return { refuse: 'readonly' };
  if (m.virtual) return { refuse: 'root' };
  const t = titleOf(title);
  if (!t) return { refuse: 'kind' };
  const expect = [...signature(m), sigOf(0, { text: parsedText(t) })];
  const at = m.text.length;
  const prefix = m.text.endsWith(m.nl + m.nl) ? '' : m.text.endsWith(m.nl) ? m.nl : m.nl + m.nl;
  return checked(m, { changes: [{ from: at, to: at, insert: `${prefix}# ${t}${m.nl}` }], expect, focus: { kind: 'diff' }, editNew: true });
}

/** 최대 500노드/제목 500 UTF-16 단위/outline 12단계/최종 맵 depth 12.
 * 기존 heading 자식보다 앞, 기존 list 자식 뒤에 불릿 목록 한 덩어리만 삽입한다.
 * 번호목록 옆에도 신규 outline은 '-'를 쓴다. 기존 번호·기호·노트는 건드리지 않는다.
 */
export function planAddOutline(m: Model, i: number, items: OutlineItem[], options: { calendarLabels?: boolean } = {}): PlanResult {
  if (!m.editable) return { refuse: 'readonly' };
  const p = selected(m, i);
  if (!p || !['heading', 'list', 'virtual'].includes(p.kind)) return { refuse: 'kind' };
  if (!Array.isArray(items) || items.length === 0) return { refuse: 'nochange' };
  const rows: { text: string; depth: number }[] = [];
  const seen = new Set<object>();
  let error: 'kind' | 'depth' | null = null;
  const visit = (list: OutlineItem[], depth: number): void => {
    if (depth > MAX_DEPTH || p.depth + depth > MAX_DEPTH) { error = 'depth'; return; }
    if (list.length > MAX_ITEMS) { error = 'kind'; return; }
    for (const item of list) {
      if (error) return;
      if (!item || typeof item !== 'object' || seen.has(item) || rows.length >= MAX_ITEMS) { error = 'kind'; return; }
      seen.add(item);
      const parts = options.calendarLabels && typeof item.text === 'string' ? item.text.split('\n') : [item.text];
      const text = parts.length <= 2 && parts.every((line, k) => titleOf(line) && (k === 0 || /^\[[^\]\r\n]+\]$/.test(line))) && parts.join('\n').length <= MAX_TEXT ? parts.map(line=>titleOf(line)!).join('\n') : null;
      if (!text || (item.children !== undefined && !Array.isArray(item.children))) { error = 'kind'; return; }
      rows.push({ text, depth });
      if (item.children?.length) visit(item.children, depth + 1);
    }
  };
  visit(items, 1);
  if (error) return { refuse: error };
  const kids = p.children.map((k) => m.flat[k]);
  if (kids.some((k) => k.kind !== 'heading' && k.kind !== 'list')) return { refuse: 'kind' };
  const lists = kids.filter((k) => k.kind === 'list');
  // heading/list가 비정상 순서로 섞였으면 위치를 추측하지 않는다.
  if (kids.slice(0, lists.length).some((k) => k.kind !== 'list')) return { refuse: 'kind' };
  const indent = lists[0]?.indent ?? (p.kind === 'list' ? p.indent + ' '.repeat(p.marker.length + 1) : '');
  if (indent.includes('\t')) return { refuse: 'indent' };
  const body = rows.map((r) => {const pad=indent+'  '.repeat(r.depth-1),[head,...rest]=r.text.split('\n');return `${pad}- ${head}`+rest.map(line=>m.nl+pad+'  '+line).join('');}).join(m.nl);
  let at: number, insert: string, pos: number;
  if (lists.length) {
    const last = lists[lists.length - 1];
    at = lineEnd(m, last.insertionEnd); insert = m.nl + body; pos = subtreeStop(m, last);
  } else if (kids.length) {
    at = m.lineStart[kids[0].line]; insert = body + m.nl + m.nl; pos = kids[0].idx;
  } else if (p.kind === 'virtual') {
    at = m.text.length; insert = (at && !m.text.endsWith(m.nl) ? m.nl : '') + body + m.nl; pos = i + 1;
  } else {
    at = lineEnd(m, p.insertionEnd); insert = (p.kind === 'heading' ? m.nl + m.nl : m.nl) + body; pos = i + 1;
  }
  const expect = signature(m);
  expect.splice(pos, 0, ...rows.map((r) => sigOf(p.depth + r.depth, { text: r.text.split('\n').map(line=>parsedText(line)).join('\n') })));
  // 개요·달력은 이름이 이미 입력되어 있다. 첫 항목의 이름 편집기를 다시 열지 않는다.
  return checked(m, { changes: [{ from: at, to: at, insert }], expect, focus: { kind: 'diff' }, editNew: false });
}

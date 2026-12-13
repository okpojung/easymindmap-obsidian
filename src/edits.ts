// edits.ts — 맵에서 고친 것을 '바뀐 범위만' 원문 변경으로 바꾸고, 쓰기 전에 확인한다.
//
// 설계 30번 §6.2·§6.3:
//   · 고치지 않은 줄은 한 글자도 바꾸지 않는다.
//   · 변경을 적용한 글을 다시 해석해, 기대한 맵과 **정확히 같을 때만** 쓴다.
//     (노드 글자·깊이·노트까지 비교한다. 다르면 쓰지 않고 이유를 돌려준다.)

import { parseMarkdownToMap } from '@emm/parse';
import {
  applyChanges, buildModel, lineEnd, notesBag, pathSegment, sigOf, signature,
  type Change, type FlatNode, type Model,
} from './model';
import { findEmmBlock, readStyles, renderSection, hasNodeStyle, styleSignature, type NodeStyle } from './emmBlock';

export type Refusal =
  | 'root' | 'readonly' | 'kind' | 'depth' | 'cycle' | 'indent' | 'verify' | 'nochange' | 'noSibling';

export interface Plan {
  changes: Change[];
  /** 적용 뒤 기대하는 노드 서명 (null = 스타일만 바꾸는 계획 — 서명이 그대로여야 한다) */
  expect: string[] | null;
  /** 적용 뒤 기대하는 스타일 (스타일 계획일 때) */
  expectStyles?: Map<string, NodeStyle>;
  /** 적용 뒤 선택할 노드를 찾는 단서 */
  focus?: { kind: 'diff' } | { kind: 'path'; path: string };
  /** 새로 만든 노드는 곧바로 이름 편집 */
  editNew?: boolean;
  /** 지우는 계획 — 이 글 안에 있던 노트는 사라져도 된다 */
  removed?: string;
  /** 추가 메타데이터도 쓰기 전 재파싱한 결과에서 확인한다. */
  checkAfter?: (after: Model) => boolean;
}

export type PlanResult = Plan | { refuse: Refusal };

/** 삽입 계획에만 적용: 기존 원문 앵커로 노트 주인을 대응시킨다.
 * 제목/경로/생성 ID는 중복될 수 있으므로 식별자로 쓰지 않는다.
 * 부모 추가의 #/들여쓰기 삽입도 오른쪽 편향 앵커가 같은 원문 줄을 가리킨다.
 */
export function withInsertionOwnership(m: Model, plan: Plan): Plan {
  const previous = plan.checkAfter;
  const noteKey = (f: FlatNode): string => JSON.stringify((f.node.notes ?? [])
    .filter((n) => !(n.type === 'code_block' && String((n as { lang?: string }).lang ?? '').toLowerCase() === 'emm'))
    .map((n) => {
      const note = n as { type: string; text: string; lang?: string; checked?: boolean };
      return [note.type, note.text, note.lang ?? null, note.checked ?? null];
    }));
  const original = m.flat.map((f) => ({ f, notes: noteKey(f) }));
  plan.checkAfter = (after) => {
    const changes = plan.changes;
    if (changes.some((c) => c.to !== c.from || !Number.isInteger(c.from) || c.from < 0 || c.from > m.text.length)) return false;
    const byLine = new Map(after.flat.filter((f) => f.line >= 0).map((f) => [f.line, f]));
    const used = new Set<number>();
    for (const { f, notes } of original) {
      let match: FlatNode | undefined;
      if (f.kind === 'virtual') {
        // 가상 중심을 실제 중심으로 바꾸는 것은 삽입의 동일성 범위 밖이다.
        if (!m.virtual || !after.virtual || f.idx !== 0 || after.flat[0]?.kind !== 'virtual') return false;
        match = after.flat[0];
      } else {
        if (f.line < 0) return false;
        const anchor = f.titleFrom >= 0 ? f.titleFrom : m.lineStart[f.line];
        const shifted = anchor + changes.reduce((delta, c) => delta + (c.from <= anchor ? c.insert.length : 0), 0);
        let lo = 0, hi = after.lineStart.length;
        while (lo < hi) {
          const mid = (lo + hi) >>> 1;
          if (after.lineStart[mid] <= shifted) lo = mid + 1; else hi = mid;
        }
        match = byLine.get(lo - 1);
      }
      if (!match || used.has(match.idx) || noteKey(match) !== notes) return false;
      used.add(match.idx);
    }
    return !previous || previous(after);
  };
  return plan;
}

// ── 추상 트리: 기대 결과를 계산하는 데만 쓴다 ─────────────────────────────
interface T { text: string; node: { text: string; notes?: unknown }; sig: string; kids: T[] }

function toForest(m: Model): T[] {
  const mk = (i: number): T => {
    const f = m.flat[i];
    return { text: f.node.text, node: f.node, sig: '', kids: f.children.map(mk) };
  };
  return m.flat.filter((f) => f.parent < 0).map((f) => mk(f.idx));
}

function forestSig(forest: T[]): string[] {
  const out: string[] = [];
  const walk = (t: T, d: number) => {
    out.push(sigOf(d, { text: t.text }));
    t.kids.forEach((k) => walk(k, d + 1));
  };
  forest.forEach((t) => walk(t, 0));
  return out;
}

/** 원문 순서(깊이 우선) 번호로 추상 트리의 노드를 찾는다 */
function locate(forest: T[], idx: number): { list: T[]; pos: number; t: T } {
  let n = 0;
  let found: { list: T[]; pos: number; t: T } | null = null;
  const walk = (list: T[]) => {
    for (let p = 0; p < list.length && !found; p++) {
      if (n === idx) { found = { list, pos: p, t: list[p] }; return; }
      n++;
      walk(list[p].kids);
    }
  };
  walk(forest);
  if (!found) throw new Error('locate');
  return found;
}

/** 파서가 이 글을 노드 글자로 어떻게 읽는지 (링크 표기 등을 똑같이 걷어 낸다) */
export function parsedText(title: string): string {
  const m = parseMarkdownToMap(`# r\n\n- ${title}\n`, 'r');
  return m?.branches[0]?.text ?? title;
}

function newNode(text: string, marker = ''): T {
  const t = /^\d/.test(marker) ? `${marker} ${parsedText(text)}` : parsedText(text);
  return { text: t, node: { text: t }, sig: '', kids: [] };
}

// ── 줄 모양 ─────────────────────────────────────────────────────────────
const isOrdered = (marker: string) => /^\d/.test(marker);
function nextMarker(marker: string): string {
  const m = /^(\d+)([.)])$/.exec(marker);
  return m ? `${Number(m[1]) + 1}${m[2]}` : marker;
}
function clean(title: string): string {
  return title.replace(/[\r\n]+/g, ' ').trim();
}

/** P 의 하위로 새 노드를 넣을 모양과 자리 */
function childSlot(m: Model, P: FlatNode, insertionOnly = false): { form: 'heading' | 'list'; level: number; indent: string; marker: string; at: number; blank: boolean } | null {
  const endOf = (f: FlatNode) => insertionOnly ? f.insertionEnd : f.end;
  const kids = P.children.map((c) => m.flat[c]);
  const listKids = kids.filter((k) => k.kind === 'list');
  const headKids = kids.filter((k) => k.kind === 'heading');
  if (P.kind === 'list') {
    const first = listKids[0];
    const indent = first ? first.indent : P.indent + ' '.repeat(P.marker.length + 1);
    const marker = first ? (isOrdered(first.marker) ? nextMarker(listKids[listKids.length - 1].marker) : first.marker) : '-';
    return { form: 'list', level: 0, indent, marker, at: lineEnd(m, endOf(P)), blank: false };
  }
  if (P.kind === 'heading' || P.kind === 'virtual') {
    if (headKids.length && !listKids.length) {
      const level = Math.min(6, (P.kind === 'virtual' ? 1 : P.level) + 1);
      if (P.kind === 'heading' && P.level >= 6) return null;
      return { form: 'heading', level, indent: '', marker: '', at: lineEnd(m, P.kind === 'virtual' ? m.lines.length - 1 : endOf(P)), blank: true };
    }
    if (listKids.length) {
      const last = listKids[listKids.length - 1];
      const marker = isOrdered(last.marker) ? nextMarker(last.marker) : listKids[0].marker;
      return { form: 'list', level: 0, indent: listKids[0].indent, marker, at: lineEnd(m, endOf(last)), blank: false };
    }
    // 하위가 없다 — 중심(#)이면 ## 견출, 그 밖의 견출은 목록 항목
    if (P.kind === 'heading' && P.level === 1) {
      return { form: 'heading', level: 2, indent: '', marker: '', at: lineEnd(m, endOf(P)), blank: true };
    }
    const at = P.kind === 'virtual' ? lineEnd(m, Math.max(m.bodyLine, m.lines.length - 1)) : lineEnd(m, endOf(P));
    return { form: 'list', level: 0, indent: '', marker: '-', at, blank: P.kind === 'heading' };
  }
  return null;
}

function lineFor(slot: { form: 'heading' | 'list'; level: number; indent: string; marker: string }, title: string): string {
  return slot.form === 'heading' ? `${'#'.repeat(slot.level)} ${title}` : `${slot.indent}${slot.marker} ${title}`;
}

// ── 계획 ────────────────────────────────────────────────────────────────
export function planRename(m: Model, i: number, title: string): PlanResult {
  if (!m.editable) return { refuse: 'readonly' };
  const f = m.flat[i];
  if (!Number.isInteger(i) || !f) return { refuse: 'kind' };
  if (f.kind !== 'heading' && f.kind !== 'list') return { refuse: f.kind === 'virtual' ? 'root' : 'kind' };
  const t = clean(title);
  const firstLine = m.text.slice(f.titleFrom, f.titleTo);
  if (t === firstLine) return { refuse: 'nochange' };
  const forest = toForest(m);
  const hit = locate(forest, i);
  // 여러 줄 노드(목록 이어지는 줄)는 첫 줄만 바꾼다
  const rest = f.node.text.split('\n').slice(1);
  const head = f.kind === 'list' && /^\d/.test(f.marker) ? `${f.marker} ${parsedText(t)}` : parsedText(t);
  hit.t.text = [head, ...rest].join('\n');
  const changes: Change[] = [{ from: f.titleFrom, to: f.titleTo, insert: t }];
  return planIdentityEdit(m, changes, forestSig(forest), i, m.flat.map(n => n.line));
}

export function planAddChild(m: Model, i: number, title: string): PlanResult {
  if (!m.editable) return { refuse: 'readonly' };
  const P = m.flat[i];
  const slot = childSlot(m, P, true);
  if (!slot) return { refuse: slot === null && P.kind === 'heading' ? 'depth' : 'kind' };
  const t = clean(title);
  const insert = (slot.blank ? m.nl + m.nl : m.nl) + lineFor(slot, t);
  const forest = toForest(m);
  const hit = locate(forest, i);
  // 목록 자식은 마지막 목록 자식 뒤, 견출 자식은 맨 뒤
  const kids = P.children.map((c) => m.flat[c]);
  const lastList = kids.filter((k) => k.kind === 'list').length;
  const pos = slot.form === 'list' ? lastList : hit.t.kids.length;
  hit.t.kids.splice(pos, 0, newNode(t, slot.form === 'list' ? slot.marker : ''));
  return withInsertionOwnership(m, { changes: [{ from: slot.at, to: slot.at, insert }], expect: forestSig(forest), focus: { kind: 'diff' }, editNew: true });
}

export function planAddSibling(m: Model, i: number, title: string): PlanResult {
  if (!m.editable) return { refuse: 'readonly' };
  const f = m.flat[i];
  if (f.parent < 0) return { refuse: 'root' };
  if (f.kind !== 'heading' && f.kind !== 'list') return { refuse: 'kind' };
  const t = clean(title);
  const slot = f.kind === 'heading'
    ? { form: 'heading' as const, level: f.level, indent: '', marker: '' }
    : { form: 'list' as const, level: 0, indent: f.indent, marker: nextMarker(f.marker) };
  const insert = (f.kind === 'heading' ? m.nl + m.nl : m.nl) + lineFor(slot, t);
  const at = lineEnd(m, f.insertionEnd);
  const forest = toForest(m);
  const hit = locate(forest, i);
  hit.list.splice(hit.pos + 1, 0, newNode(t, slot.form === 'list' ? slot.marker : ''));
  return withInsertionOwnership(m, { changes: [{ from: at, to: at, insert }], expect: forestSig(forest), focus: { kind: 'diff' }, editNew: true });
}

/** 노드와 그 하위 줄 전체를 지운다 */
function spanRemoval(m: Model, f: FlatNode): Change {
  const from = m.lineStart[f.line];
  // 뒤따르는 빈 줄 하나는 같이 치운다 — 안 치우면 빈 줄이 겹쳐 글 모양이 늘어난다
  let last = f.end;
  const prevBlank = f.line === 0 || !m.lines[f.line - 1].trim();
  if (prevBlank && last + 1 < m.lines.length && !m.lines[last + 1].trim()) last++;
  const to = last + 1 < m.lines.length ? m.lineStart[last + 1] : m.text.length;
  // 마지막 줄이면 앞의 줄바꿈을 같이 지운다
  if (to === m.text.length && from > 0) return { from: from - m.nl.length, to, insert: '' };
  return { from, to, insert: '' };
}

export function planDelete(m: Model, i: number): PlanResult {
  if (!m.editable) return { refuse: 'readonly' };
  const f = m.flat[i];
  if (!Number.isInteger(i) || !f) return { refuse: 'kind' };
  if (f.parent < 0) return { refuse: 'root' };
  if (f.kind !== 'heading' && f.kind !== 'list') return { refuse: 'kind' };
  const refuse = { refuse: 'verify' } as const;
  const forest = toForest(m), hit = locate(forest, i);
  hit.list.splice(hit.pos, 1);
  const rmv = spanRemoval(m, f), changes = [rmv], owners = pathOwners(m);
  const deleted = (n: number) => n === i || isDescendant(m, n, i);
  const keep = new Map(m.styles);
  if (!keyEdits(m, new Map([...keep.keys()].map(k => [k,k])))) return refuse;
  const section = m.emm && readStyles(m.lines,m.emm).section;
  let line = section ? section[0]+1 : 0;
  for (const [key, style] of m.styles) {
    const ids = owners.get(key) ?? [];
    const raw = style._source!;
    line += raw.prefix?.length ?? 0;
    if (ids.some(deleted)) {
      if (ids.length !== 1) return refuse;
      keep.delete(key);
      // Remove just this owner's key/payload, not a same-prefix sibling's block.
      // Standalone comments (including column-zero comments) stay byte-for-byte.
      for (let j=0; j<=raw.lines.length; j++) {
        const l=line+j;
        if (j && (!m.lines[l].trim() || m.lines[l].trimStart().startsWith('#'))) continue;
        const from=m.lineStart[l], to=m.lineStart[l+1] ?? m.text.length;
        if (from < rmv.to && rmv.from < to) return refuse;
        changes.push({from,to,insert:''});
      }
    }
    line += 1+raw.lines.length;
  }
  const survivors=m.flat.filter(n=>!deleted(n.idx));
  const expected=applyChanges(m.text,changes);
  const plan: Plan={changes, expect:forestSig(forest), expectStyles:keep, focus:{kind:'path',path:m.flat[f.parent].path},
    removed:m.text.slice(rmv.from,rmv.to), checkAfter: after=> {
      if(!after.editable || after.text!==expected || after.flat.length!==survivors.length || after.styles.size!==keep.size) return false;
      for(const [key,v] of keep) if(!after.styles.has(key) || styleSignature(after.styles.get(key)!)!==styleSignature(v)) return false;
      return survivors.every((n,j)=>{
        const g=after.flat[j];
        if(n.path!==g.path || n.kind!==g.kind || notesOf(n)!==notesOf(g)) return false;
        if(n.line<0) return g.line===n.line && n.kind==='virtual';
        const pos=m.lineStart[n.line];
        const shift=changes.reduce((d,c)=>d+(c.to<=pos?c.insert.length-(c.to-c.from):0),0);
        return after.lineStart[g.line]===pos+shift;
      });
    }};
  return verifyPlan(m,plan).ok ? plan : refuse;
}

function isDescendant(m: Model, a: number, of: number): boolean {
  for (let p = m.flat[a].parent; p >= 0; p = m.flat[p].parent) if (p === of) return true;
  return false;
}

/** N 의 서브트리 줄들을 새 자리 모양으로 바꾼 글 */
function reformSpan(m: Model, N: FlatNode, slot: { form: 'heading' | 'list'; level: number; indent: string }): string | null {
  const lines = m.lines.slice(N.line, N.end + 1);
  if (N.kind === 'heading' && slot.form === 'heading') {
    const delta = slot.level - N.level;
    const out: string[] = [];
    let inFence = false;
    for (const l of lines) {
      if (/^\s{0,3}(`{3,}|~{3,})/.test(l)) inFence = !inFence;
      const h = !inFence && /^( {0,3})(#{1,6})(\s.*|$)/.exec(l);
      if (h) {
        const lv = h[2].length + delta;
        if (lv < 1 || lv > 6) return null;
        out.push(`${h[1]}${'#'.repeat(lv)}${h[3]}`);
      } else out.push(l);
    }
    return out.join(m.nl);
  }
  if (N.kind === 'list' && slot.form === 'list') {
    const base = N.indent;
    const out: string[] = [];
    for (const l of lines) {
      if (!l.trim()) { out.push(l); continue; }
      if (!l.startsWith(base)) return null; // 덜 들여쓴 줄이 섞여 있다 — 옮기면 뜻이 바뀐다
      out.push(slot.indent + l.slice(base.length));
    }
    return out.join(m.nl);
  }
  return null;
}

// A list item's Markdown span stops at an unindented quote. Only extend it
// when the entire source gap is one callout matching this leaf's only note.
// Do not guess how to divide multiple notes, child sections or other blocks.
function trailingCallout(m: Model, f: FlatNode, destIndent: string): {end:number; suffix:string} | null {
  if (f.kind!=='list' || f.children.length || f.end!==f.line || f.insertionEnd<=f.end+1 || f.node.notes?.length!==1) return null;
  const note=f.node.notes[0];
  if (note.type!=='paragraph') return null;
  const gap=m.lines.slice(f.end+1,f.insertionEnd+1), first=gap.findIndex(l=>l.trim()!=='');
  if (first<1) return null;
  const quote=gap.slice(first);
  if (!/^> \[![A-Za-z][\w-]*\]/.test(quote[0]) || !quote.every(l=>/^>(?: |$)/.test(l))) return null;
  if (quote.map(l=>l.replace(/^> ?/,'')).join('\n')!==note.text) return null;
  const indent=destIndent+' '.repeat(f.marker.length+1);
  return {end:f.insertionEnd, suffix:m.nl+[...gap.slice(0,first),...quote.map(l=>indent+l)].join(m.nl)};
}

export function planMove(m: Model, i: number, target: number): PlanResult {
  if (!m.editable) return { refuse: 'readonly' };
  const N = m.flat[i];
  const P = m.flat[target];
  if (!Number.isInteger(i) || !Number.isInteger(target) || !N || !P) return { refuse: 'kind' };
  if (N.parent < 0) return { refuse: 'root' };
  if (target === i || isDescendant(m, target, i)) return { refuse: 'cycle' };
  if (N.parent === target) return { refuse: 'nochange' };
  if (N.kind !== 'heading' && N.kind !== 'list') return { refuse: 'kind' };
  let slot = childSlot(m, P);
  if (!slot) return { refuse: 'kind' };
  // 목록 항목은 목록으로, 견출은 견출 아래 견출로만 옮긴다
  if (N.kind === 'list' && slot.form === 'heading') {
    slot = { form: 'list', level: 0, indent: '', marker: N.marker, at: lineEnd(m, P.end), blank: true };
  }
  if (N.kind === 'heading' && slot.form !== 'heading') {
    if (P.kind !== 'heading' || P.level >= 6) return { refuse: 'kind' };
    slot = { form: 'heading', level: P.level + 1, indent: '', marker: '', at: lineEnd(m, P.end), blank: true };
  }
  // reformSpan joins with m.nl; a mixed-EOL source cannot be moved byte-for-byte.
  if (m.nl === '\r\n' && /(^|[^\r])\n/.test(m.text)) return { refuse: 'verify' };
  const body = reformSpan(m, N, slot);
  if (body === null) return { refuse: slot.form === 'list' ? 'indent' : 'depth' };
  const tail=slot.form==='list' ? trailingCallout(m,N,slot.indent) : null;
  const insert = (slot.blank ? m.nl + m.nl : m.nl) + body + (tail?.suffix ?? '');
  const rm = spanRemoval(m, tail ? {...N,end:tail.end} : N);
  if (slot.at > rm.from && slot.at < rm.to) return { refuse: 'cycle' };
  const forest = toForest(m);
  const from = locate(forest, i);
  const moved = from.t;
  from.list.splice(from.pos, 1);
  // 대상 번호는 지운 뒤 다시 찾는다 (앞에 있던 노드를 뺐으면 번호가 당겨진다)
  const size = countSubtree(m, i);
  const tIdx = target > i ? target - size : target;
  const to = locate(forest, tIdx);
  const kids = P.children.map((c) => m.flat[c]).filter((c) => c.idx !== i);
  const pos = slot.form === 'list' ? kids.filter((k) => k.kind === 'list').length : to.t.kids.length;
  to.t.kids.splice(pos, 0, moved);
  const changes: Change[] = [rm, { from: slot.at, to: slot.at, insert }];
  // reformSpan changes markers/indentation, never the number or order of the moved lines.
  const countNL = (s: string) => (s.match(/\n/g) ?? []).length;
  const removedLines = countNL(m.text.slice(rm.from, rm.to));
  const insertedLines = countNL(insert);
  const firstMoved = countNL(m.text.slice(0, slot.at)) - (rm.to <= slot.at ? removedLines : 0) + (slot.blank ? 2 : 1);
  const lines = m.flat.map(f => {
    if (f.line < 0) return -1;
    if (f.line >= N.line && f.line <= N.end) return firstMoved + f.line - N.line;
    const pos = m.lineStart[f.line];
    return f.line + (slot.at <= pos ? insertedLines : 0) - (rm.to <= pos ? removedLines : 0);
  });
  return planIdentityEdit(m, changes, forestSig(forest), i, lines);
}

export function planReorder(m: Model, i: number, dir: -1 | 1): PlanResult {
  if (!m.editable) return { refuse: 'readonly' };
  const N = m.flat[i];
  if (N.parent < 0) return { refuse: 'root' };
  const sibs = m.flat[N.parent].children;
  const k = sibs.indexOf(i);
  const s = sibs[k + dir];
  if (s === undefined) return { refuse: 'noSibling' };
  const S = m.flat[s];
  if (S.kind !== N.kind || S.indent !== N.indent || S.level !== N.level) return { refuse: 'kind' };
  const text = m.lines.slice(N.line, N.end + 1).join(m.nl);
  const sep = N.kind === 'heading' ? m.nl + m.nl : m.nl;
  const rm = spanRemoval(m, N);
  const ins: Change = dir < 0
    ? { from: m.lineStart[S.line], to: m.lineStart[S.line], insert: text + sep }
    : { from: lineEnd(m, S.end), to: lineEnd(m, S.end), insert: sep + text };
  const forest = toForest(m);
  const hit = locate(forest, i);
  const [moved] = hit.list.splice(hit.pos, 1);
  hit.list.splice(hit.pos + dir, 0, moved);
  return { changes: [rm, ins], expect: forestSig(forest), focus: { kind: 'path', path: N.path } };
}

function countSubtree(m: Model, i: number): number {
  return 1 + m.flat[i].children.reduce((a, c) => a + countSubtree(m, c), 0);
}

// ── 스타일 (emm 블록의 nodes:) ──────────────────────────────────────────
/** null: nothing moved; false: two source blocks would have the same key. */
function remapKeys(styles: Map<string, NodeStyle>, destination: (k: string) => string): Map<string, NodeStyle> | null | false {
  const out = new Map<string, NodeStyle>();
  let changed = false;
  for (const [key, value] of styles) {
    const next = destination(key);
    if (out.has(next)) return false;
    out.set(next, value);
    changed ||= next !== key;
  }
  return changed ? out : null;
}
export function renameKeys(styles: Map<string, NodeStyle>, from: string, to: string): Map<string, NodeStyle> | null | false {
  return remapKeys(styles, k => k === from || k.startsWith(from + ' > ') ? to + k.slice(from.length) : k);
}

function notesOf(f: FlatNode): string {
  return JSON.stringify((f.node.notes ?? []).filter(n => !(n.type === 'code_block' && n.lang?.toLowerCase() === 'emm'))
    .map(n => [n.type, n.text, n.lang, n.checked, n.html]));
}

// Match source lines, not mutable paths, labels or parse-generated IDs. Rename and
// header-only patches keep line counts; move supplies its exact splice permutation.
function matchLines(before: Model, after: Model, lines: number[]): FlatNode[] | null {
  if (!after.editable || before.flat.length !== after.flat.length || before.virtual !== after.virtual) return null;
  const byLine = new Map(after.flat.map(f => [f.line, f]));
  const claimed = new Set<number>(), out: FlatNode[] = [];
  for (const f of before.flat) {
    const g = byLine.get(lines[f.idx]);
    if (!g || g.kind !== f.kind || (g.line < 0 && g.kind !== 'virtual') || claimed.has(g.idx)) return null;
    claimed.add(g.idx); out.push(g);
  }
  return out;
}

function pathOwners(model: Model): Map<string, number[]> {
  const result = new Map<string, number[]>();
  for (const f of model.flat) {
    const indices = result.get(f.path);
    if (indices) indices.push(f.idx); else result.set(f.path, [f.idx]);
  }
  return result;
}

// The metadata payload is opaque. Only replace the address token, never re-render
// a nodes: section (even unknown properties, blank lines, comments and EOLs matter).
function keyEdits(m: Model, destinations: Map<string, string>): Change[] | null {
  const changes: Change[] = [], b = m.emm;
  if (!b) return m.styles.size ? null : changes;
  if (b.close < 0 || findEmmBlock(m.lines, b.close + 1) || m.flat.some(f => f.line >= b.open && f.line <= b.close)) return null;
  const sections = m.lines.slice(b.open + 1, b.close).filter(l => /^nodes:\s*$/.test(l));
  if (sections.length > 1) return null;
  const section = readStyles(m.lines, b).section;
  if (!section) return m.styles.size ? null : changes;
  let line = section[0] + 1;
  for (const [key, style] of m.styles) {
    const raw = style._source;
    if (!raw || raw.path !== key) return null;
    for (const l of raw.prefix ?? []) { if (m.lines[line++] !== l || (l.trim() && !l.trimStart().startsWith('#'))) return null; }
    const header = line++;
    if (m.lines[header] !== raw.keyLine) return null;
    const match = /^(  )(\S.*?)([ \t]*:[ \t]*)$/.exec(raw.keyLine);
    if (!match) return null;
    const next = destinations.get(key)!;
    if (next !== key) {
      const safeBare = /^[\w가-힣]/.test(next) && !/[:#"'{}\[\],&*!|>%@`]|^\s|\s$/.test(next.replace(/ > /g, ''));
      const encoded = match[2].startsWith("'") ? "'" + next.replace(/'/g,"''") + "'" : !match[2].startsWith('"') && safeBare ? next : JSON.stringify(next);
      const from = m.lineStart[header] + match[1].length;
      changes.push({ from, to: from + match[2].length, insert: encoded });
    }
    for (const l of raw.lines) {
      // readStyles folds repeated path headers into _source.lines; never edit such a map.
      if (m.lines[line++] !== l || (l.trim() && !l.trimStart().startsWith('#') && !/^ {3,}/.test(l))) return null;
    }
  }
  return line >= section[1] ? changes : null;
}

function planIdentityEdit(before: Model, content: Change[], expect: string[], focus: number, lines: number[], initial = before): PlanResult {
  const refusal = { refuse: 'verify' } as const;
  const body = content.length ? buildModel(applyChanges(initial.text, content), initial.title) : initial;
  const matched = body && matchLines(before, body, lines);
  if (!body || !matched) return refusal;
  const oldOwners = pathOwners(before), owners = pathOwners(body), destinations = new Map<string, string>();
  for (const key of initial.styles.keys()) {
    const old = oldOwners.get(key) ?? [];
    const next = old.length === 1 ? matched[old[0]].path : key;
    const targets = owners.get(next) ?? [];
    // Orphans must stay orphaned. Ambiguous owned metadata cannot be reassigned.
    if (old.length > 1 || targets.length !== old.length || (old.length && targets[0] !== matched[old[0]].idx)) return refusal;
    destinations.set(key, next);
  }
  const next = remapKeys(initial.styles, k => destinations.get(k)!);
  if (next === false) return refusal;
  const headers = keyEdits(initial, destinations);
  if (!headers || headers.some(h => content.some(c => c.from < h.to && c.to > h.from))) return refusal;
  if (!content.length && !headers.length) return { refuse: 'nochange' };
  const want = next ?? initial.styles;
  const plan: Plan = { changes: [...content, ...headers], expect, expectStyles: want, focus: { kind: 'path', path: matched[focus].path },
    checkAfter: after => {
      const final = matchLines(before, after, lines);
      if (!final || final.some((f, i) => f.path !== matched[i].path || f.idx !== matched[i].idx || notesOf(f) !== notesOf(before.flat[i])) || after.styles.size !== want.size) return false;
      for (const [key, style] of want) {
        const actual = after.styles.get(key)?._source;
        if (!actual || !style._source || JSON.stringify([actual.prefix, actual.lines]) !== JSON.stringify([style._source.prefix, style._source.lines])) return false;
      }
      return true;
    } };
  return verifyPlan(initial, plan).ok ? plan : refusal;
}

/** 스타일 표를 emm 블록에 반영하는 변경 하나 (블록이 없으면 만든다) */
export function restyleChange(m: Model, next: Map<string, NodeStyle> | null): Change | null {
  if (!next) return null;
  const section = renderSection(next, m.nl);
  const b = m.emm;
  if (b) {
    const { section: sec } = readStyles(m.lines, b);
    if (sec) {
      if (b.close<0 || m.flat.some(f=>f.line>=b.open && f.line<=b.close)) return null;
      // With no path keys, readStyles has nowhere to store raw prefix comments.
      // Retain that prefix in place, inserting only the newly rendered entries.
      if (!m.styles.size && section) {
        const at=lineEnd(m,sec[1]-1);
        return {from:at,to:at,insert:section.slice('nodes:'.length)};
      }
      // A dropped block can contain section-level comments. Refuse an operation
      // that would discard or reorder any unindented comment as a side effect.
      const comments=(ls:string[])=>ls.filter(l=>l.startsWith('#'));
      if (JSON.stringify(comments(m.lines.slice(sec[0],sec[1])))!==JSON.stringify(comments(section.split(m.nl)))) return null;
      const from = m.lineStart[sec[0]];
      const to = lineEnd(m, sec[1] - 1);
      // 앞의 줄바꿈은 다른 설정 삽입점의 경계다. nodes: 안쪽만 지워 같은 위치의 설정 추가와 겹치지 않게 한다.
      return section ? { from, to, insert: section } : { from, to, insert: '' };
    }
    if (!section) return null;
    const closeLine = b.close >= 0 ? b.close : b.open + 1;
    const at = m.lineStart[closeLine];
    return { from: at, to: at, insert: section + m.nl };
  }
  if (!section) return null;
  const fence = '```';
  const block = `${fence}emm${m.nl}${section}${m.nl}${fence}`;
  const root = m.flat[0];
  if (root && root.kind === 'heading') {
    const at = lineEnd(m, root.line);
    return { from: at, to: at, insert: m.nl + m.nl + block };
  }
  const at = m.lineStart[m.bodyLine] ?? m.text.length;
  return { from: at, to: at, insert: block + m.nl + m.nl };
}

export function planStyle(m: Model, i: number, patch: Partial<NodeStyle> | null): PlanResult {
  if (!m.editable) return { refuse: 'readonly' };
  const f = m.flat[i];
  const next = new Map(m.styles);
  const cur = { ...(next.get(f.path) ?? {}) };
  if (patch === null) { delete cur.color; } else Object.assign(cur, patch);
  if (!cur.color) delete cur.color;
  if (patch && 'collapsed' in patch && !cur.collapsed) delete cur.collapsed;
  if (hasNodeStyle(cur)) next.set(f.path, cur); else next.delete(f.path);
  const ch = restyleChange(m, next);
  if (!ch) return { refuse: 'nochange' };
  return { changes: [ch], expect: null, expectStyles: next, focus: { kind: 'path', path: f.path } };
}

/** 끊긴 스타일 칸(key)을 노드 i 에 다시 붙인다 */
export function planAttachStyle(m: Model, i: number, key: string): PlanResult {
  if (!m.editable) return {refuse:'readonly'};
  const target=m.flat[i];
  if (!Number.isInteger(i) || !target) return {refuse:'kind'};
  const st=m.styles.get(key);
  if (!st || key===target.path) return {refuse:'nochange'};
  const owners=pathOwners(m);
  if (owners.has(key) || owners.get(target.path)?.length!==1 || m.styles.has(target.path)) return {refuse:'verify'};
  const dest=new Map([...m.styles.keys()].map(k=>[k,k===key?target.path:k]));
  const changes=keyEdits(m,dest);
  if (!changes || changes.length!==1) return {refuse:'verify'};
  const next=new Map([...m.styles].map(([k,v])=>[dest.get(k)!,v]));
  const expected=applyChanges(m.text,changes);
  const plan:Plan={changes,expect:null,expectStyles:next,focus:{kind:'path',path:target.path},
    checkAfter:after=>after.text===expected && after.styles.size===next.size && !after.styles.has(key) && pathOwners(after).get(target.path)?.length===1 && after.styles.has(target.path)};
  return verifyPlan(m,plan).ok ? plan : {refuse:'verify'};
}

export function planDropStyle(m: Model, key: string): PlanResult {
  const next = new Map(m.styles);
  if (!next.delete(key)) return { refuse: 'nochange' };
  const ch = restyleChange(m, next);
  return ch ? { changes: [ch], expect: null, expectStyles: next } : { refuse: 'nochange' };
}

/** 글에서 제목을 고친 것을 알아채 스타일 주소를 따라 고치는 계획 (설계 §5.2 · 3단계) */
export function planFollowRenames(base: Model, now: Model): PlanResult | null {
  if (!base.editable || !now.editable || base.flat.length !== now.flat.length || base.lines.length !== now.lines.length) return null;
  const typed: Change[] = [];
  let focus = 0;
  for (const a of base.flat) {
    const b = now.flat[a.idx];
    if (a.line !== b.line || a.depth !== b.depth || a.parent !== b.parent || a.kind !== b.kind) return null;
    if (a.titleFrom < 0 || b.titleFrom < 0) continue;
    const text = now.text.slice(b.titleFrom, b.titleTo);
    if (text !== base.text.slice(a.titleFrom, a.titleTo)) { typed.push({ from: a.titleFrom, to: a.titleTo, insert: text }); focus = a.idx; }
  }
  if (!typed.length || typed.length > 3 || applyChanges(base.text, typed) !== now.text) return null;
  const p = planIdentityEdit(base, [], signature(now), focus, base.flat.map(f => f.line), now);
  return 'refuse' in p && p.refuse === 'nochange' ? null : p;
}

/** 계획을 적용해 보고 기대와 같은지 확인한다. 같으면 새 글을 돌려준다 */
export function verifyPlan(m: Model, plan: Plan): { ok: true; text: string; model: Model } | { ok: false } {
  let text: string;
  try { text = applyChanges(m.text, plan.changes); } catch { return { ok: false }; }
  const after = buildModel(text, m.title);
  if (!after) return { ok: false };
  const sig = signature(after);
  const want = plan.expect ?? signature(m);
  if (sig.length !== want.length || sig.some((s, k) => s !== want[k])) return { ok: false };
  // 노트 글: 지운 글 안에 있던 것만 사라질 수 있고, 새로 생기면 안 된다
  const before = notesBag(m), after2 = notesBag(after);
  const pool = new Map<string, number>();
  for (const n of before) pool.set(n, (pool.get(n) ?? 0) + 1);
  for (const n of after2) {
    const c = pool.get(n) ?? 0;
    if (!c) return { ok: false };
    pool.set(n, c - 1);
  }
  for (const [n, c] of pool) {
    if (!c) continue;
    const firstLine = n.slice(n.indexOf(':') + 1).split('\n')[0].trim();
    if (!plan.removed || !plan.removed.includes(firstLine)) return { ok: false };
  }
  if (plan.expectStyles) {
    const a = [...after.styles].filter(([, v]) => hasNodeStyle(v)).map(([k, v]) => `${k}|${styleSignature(v)}`).sort();
    const b = [...plan.expectStyles].filter(([, v]) => hasNodeStyle(v)).map(([k, v]) => `${k}|${styleSignature(v)}`).sort();
    if (a.join('\n') !== b.join('\n')) return { ok: false };
  }
  try { if (plan.checkAfter && !plan.checkAfter(after)) return { ok: false }; } catch { return { ok: false }; }
  return { ok: true, text, model: after };
}

export { findEmmBlock };

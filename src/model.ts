// model.ts — 노트 글 한 장을 '편집할 수 있는 맵 모델'로 읽는다.
//
// 해석은 공개 코어의 emm-parser 가 한다(규칙이 두 벌이 되지 않게). 이 파일은
// 파서가 남긴 노드별 원문 줄(_srcLine)을 원문 위치(줄·글자 위치)로 바꾸고,
// 노드마다 '어떤 모양의 줄인가'(견출/목록)와 서브트리 범위를 붙인다.
// 'obsidian' 을 import 하지 않는다 — 시험에서도 그대로 돈다.

import { parseMarkdownToMap } from '@emm/parse';
import { setextToAtx } from '@emm/setext';
import type { MindNode, SampleMap } from '@emm/model';
import { findEmmBlock, readStyles, type EmmBlock, type NodeStyle } from './emmBlock';

export interface Change {
  from: number;
  to: number;
  insert: string;
}

export type NodeKind = 'heading' | 'list' | 'virtual' | 'other';

export interface FlatNode {
  idx: number;
  node: MindNode;
  depth: number;
  parent: number; // -1 = 중심
  children: number[];
  line: number; // 원문 줄 (-1 = 가상 중심)
  insertionEnd: number; // 삽입 전용: 다음 DFS 서브트리 밖 노드 앞까지, 끝 빈 줄 제외
  end: number; // 서브트리 마지막 줄(포함, 끝의 빈 줄 제외)
  kind: NodeKind;
  level: number; // 견출 레벨 1~6 (목록·가상은 0)
  indent: string; // 목록 들여쓰기 원문
  marker: string; // 목록 기호 원문 (- * + 1. 1))
  titleFrom: number; // 제목 글자 범위 (원문 위치)
  titleTo: number;
  path: string; // 스타일 주소: 중심 > 가지 > 하위
}

export interface Model {
  text: string;
  title: string;
  map: SampleMap;
  flat: FlatNode[];
  byId: Map<string, number>;
  lines: string[]; // 줄 끝 \r 제거
  lineStart: number[]; // 줄 시작 위치 (원문)
  nl: string; // 파일의 줄바꿈
  virtual: boolean; // 견출이 없어 파일 이름을 중심으로 세웠나
  bodyLine: number; // 머리말 뒤 본문이 시작하는 줄
  editable: boolean;
  reason?: string;
  emm: EmmBlock | null;
  styles: Map<string, NodeStyle>;
}

const HEADING_RE = /^( {0,3})(#{1,6})(?:[ \t]+(.*?))?[ \t]*$/;
const LIST_RE = /^([ \t]*)([-*+]|\d{1,9}[.)])(?:[ \t]+(.*?))?[ \t]*$/;
const FENCE_RE = /^\s{0,3}(`{3,}|~{3,})/;

/** 파서와 같은 규칙으로 머리말이 끝나는 줄(본문 시작 줄)을 센다 */
export function bodyStartLine(lines: string[]): number {
  const fence = /^---\s*$/;
  if (!lines.length || !fence.test(lines[0].replace(/^\uFEFF/, ''))) return 0;
  for (let i = 1; i < lines.length; i++) {
    if (fence.test(lines[i])) {
      let start = i + 1;
      if (start < lines.length && !lines[start].trim()) start++;
      return start;
    }
  }
  return 0;
}

/** 코드블록 밖에 견출(`#` 또는 `===` 밑줄)이 있나 */
export function hasHeading(lines: string[], from: number): boolean {
  let inFence = false;
  for (let i = from; i < lines.length; i++) {
    const l = lines[i];
    if (FENCE_RE.test(l)) { inFence = !inFence; continue; }
    if (inFence) continue;
    if (/^\s{0,3}#{1,6}(\s|$)/.test(l)) return true;
    if (i > from && /^\s{0,3}=+\s*$/.test(l) && lines[i - 1].trim() !== '') return true;
  }
  return false;
}

export function pathSegment(text: string): string {
  return (text.split('\n')[0] ?? '').replace(/>/g, '＞').trim();
}

function centersOf(map: SampleMap): { root: MindNode; branches: MindNode[] }[] {
  return [{ root: map.root, branches: map.branches }, ...(map.centers ?? [])];
}

export function buildModel(text: string, title: string): Model | null {
  const rawLines = text.split('\n');
  const lines = rawLines.map((l) => l.replace(/\r$/, ''));
  const lineStart: number[] = [];
  let off = 0;
  for (const l of rawLines) {
    lineStart.push(off);
    off += l.length + 1;
  }
  const nl = text.includes('\r\n') ? '\r\n' : '\n';
  const bodyLine = bodyStartLine(lines);
  const virtual = !hasHeading(lines, bodyLine);
  // 견출이 하나도 없으면 파일 이름을 중심으로 세운다 (화면에서만 — 파일은 그대로).
  // 견출이 있으면 원문 그대로 넘긴다 — 파서가 머리말을 걷어낸 뒤 줄을 센다(bodyLine 과 같은 규칙).
  const src = virtual ? `# ${title}\n\n${lines.slice(bodyLine).join('\n')}` : lines.join('\n');
  const shift = virtual ? 2 : 0;
  // EMM's standard `blocks: note` declaration disambiguates adjacent body quotes
  // from separated paragraph notes. Ordinary Markdown keeps the existing rules.
  const declaration = findEmmBlock(lines, bodyLine);
  const bodyQuotes = !!declaration && declaration.close >= 0 && lines.slice(declaration.open + 1, declaration.close).some(line => /^blocks:\s*['"]?note['"]?\s*(?:#.*)?$/.test(line));
  const map = parseMarkdownToMap(src, title, { sourceLines: true, adjacentQuoteIsBody: bodyQuotes });
  if (!map) return null;

  const flat: FlatNode[] = [];
  const visit = (node: MindNode, depth: number, parent: number, kids: MindNode[] | undefined, parentPath: string) => {
    const idx = flat.length;
    const seg = pathSegment(node.text);
    const path = parentPath ? `${parentPath} > ${seg}` : seg;
    const sl = (node as { _srcLine?: number })._srcLine;
    const line = sl === undefined ? -1 : sl - shift < 0 ? -1 : sl - shift + bodyLine;
    flat.push({
      idx, node, depth, parent, children: [], line, end: line, insertionEnd: line, kind: 'other', level: 0,
      indent: '', marker: '', titleFrom: -1, titleTo: -1, path,
    });
    if (parent >= 0) flat[parent].children.push(idx);
    for (const c of kids ?? []) visit(c, depth + 1, idx, c.children, path);
  };
  for (const c of centersOf(map)) visit(c.root, 0, -1, c.branches, '');

  const byId = new Map(flat.map((f) => [f.node.id, f.idx]));

  // 노드 줄의 모양 · 제목 범위
  for (const f of flat) {
    if (f.line < 0) {
      if (virtual && f.depth === 0 && f.idx === 0) f.kind = 'virtual';
      continue;
    }
    const l = lines[f.line] ?? '';
    const h = HEADING_RE.exec(l);
    const li = h ? null : LIST_RE.exec(l);
    if (h) {
      f.kind = 'heading';
      f.level = h[2].length;
      const t = h[3] ?? '';
      const at = l.indexOf(t, h[1].length + h[2].length);
      f.titleFrom = lineStart[f.line] + (t ? at : l.length);
      f.titleTo = f.titleFrom + t.length;
    } else if (li) {
      f.kind = 'list';
      f.indent = li[1];
      f.marker = li[2];
      const t = li[3] ?? '';
      const at = t ? l.indexOf(t, li[1].length + li[2].length) : l.length;
      f.titleFrom = lineStart[f.line] + at;
      f.titleTo = f.titleFrom + t.length;
    }
  }

  // 서브트리 끝: 서브트리 다음(깊이 우선 순서) 노드의 줄 바로 앞까지, 끝의 빈 줄은 뺀다
  const subtreeLast = (i: number): number => {
    const f = flat[i];
    return f.children.length ? subtreeLast(f.children[f.children.length - 1]) : i;
  };
  for (const f of flat) {
    if (f.line < 0) continue;
    const after = subtreeLast(f.idx) + 1;
    let stop = lines.length;
    for (let j = after; j < flat.length; j++) if (flat[j].line >= 0) { stop = flat[j].line; break; }
    let e = stop - 1;
    while (e > f.line && !lines[e].trim()) e--;
    f.insertionEnd = e;
    // 목록 항목은 들여쓰기가 항목보다 깊은 줄까지만 그 항목이다 (Markdown 규칙).
    // 빈 줄 뒤 들여쓰지 않은 문단·콜아웃은 그 절의 것이다.
    if (f.kind === 'list') {
      for (let j = f.line + 1; j <= e; j++) {
        const l = lines[j];
        if (!l.trim()) continue;
        const ind = l.length - l.trimStart().length;
        if (ind <= f.indent.length) { e = j - 1; break; }
      }
    }
    while (e > f.line && !lines[e].trim()) e--;
    f.end = e;
  }

  // 편집 가능 여부 — 확인이 안 되면 쓰지 않는다
  let editable = true;
  let reason: string | undefined;
  const bodyLines = lines.slice(bodyLine);
  if (setextToAtx(bodyLines).length !== bodyLines.length) {
    editable = false;
    reason = 'setext';
  } else if (flat.some((f) => f.kind !== 'virtual' && f.line < 0)) {
    editable = false;
    reason = 'unmapped';
  } else {
    for (let i = 1; i < flat.length; i++) {
      if (flat[i].line >= 0 && flat[i - 1].line >= 0 && flat[i].line <= flat[i - 1].line) {
        editable = false;
        reason = 'order';
        break;
      }
    }
  }

  const emm = findEmmBlock(lines, bodyLine);
  const styles = emm ? readStyles(lines, emm).styles : new Map<string, NodeStyle>();
  for(const f of flat){const style=styles.get(f.path);if(style?.icon!==undefined)f.node.icon=style.icon;if(style?.iconSide!==undefined)f.node.iconSide=style.iconSide;}
  return { text, title, map, flat, byId, lines, lineStart, nl, virtual, bodyLine, editable, reason, emm, styles };
}

/** 원문 줄 i 의 끝 위치(줄바꿈 앞) */
export function lineEnd(m: Model, i: number): number {
  return m.lineStart[i] + m.lines[i].length;
}

/** 노드 구조 비교용 서명 — 깊이 · 글자 */
export function signature(m: Model): string[] {
  return m.flat.map((f) => sigOf(f.depth, f.node));
}

export function sigOf(depth: number, node: { text: string }): string {
  return `${depth}\u0002${node.text}`;
}

/** 문서 전체 노트 묶음 (emm 선언 블록은 뺀다) — 노트 글이 사라지거나 늘지 않았는지 본다 */
export function notesBag(m: Model): string[] {
  const out: string[] = [];
  for (const f of m.flat) {
    for (const n of f.node.notes ?? []) {
      if (n.type === 'code_block' && String((n as { lang?: string }).lang ?? '').toLowerCase() === 'emm') continue;
      out.push(`${n.type}:${n.text}`);
    }
  }
  return out.sort();
}

/** 여러 변경을 원문에 적용 (위치는 모두 원문 기준, 겹치지 않아야 한다) */
export function applyChanges(text: string, changes: Change[]): string {
  const sorted = [...changes].sort((a, b) => b.from - a.from || b.to - a.to);
  let out = text;
  for (const c of sorted) out = out.slice(0, c.from) + c.insert + out.slice(c.to);
  return out;
}

export function visibleNoteCount(node: MindNode): number {
  return (node.notes ?? []).filter(n=>!(n.type==='code_block'&&String((n as {lang?:string}).lang??'').toLowerCase()==='emm')).length;
}

/** 이 노드에 붙은 노트를 Markdown 으로 (파서가 붙인 노트 그대로 — 맵의 ≡ 표시와 같다) */
export function noteSource(m: Model, f: FlatNode): string {
  const parts: string[] = [];
  for (const n of f.node.notes ?? []) {
    const lang = String((n as { lang?: string }).lang ?? '');
    if (n.type === 'code_block' && lang.toLowerCase() === 'emm') continue;
    const text = String(n.text ?? '');
    if (n.type === 'code_block') parts.push('```' + lang + '\n' + text + '\n```');
    else if (n.type === 'checklist') parts.push(`- [${(n as { checked?: boolean }).checked ? 'x' : ' '}] ${text}`);
    else if (/quote/i.test(n.type) || /^\[![\w-]+\]/.test(text)) parts.push(text.split('\n').map((l) => '> ' + l).join('\n'));
    else parts.push(text);
  }
  if (parts.length) return parts.join('\n\n');
  return rawNoteSource(m, f);
}

/** 원문에서 제목 줄 다음 ~ 첫 자식 앞 */
function rawNoteSource(m: Model, f: FlatNode): string {
  if (f.line < 0) return '';
  const firstChild = f.children.map((c) => m.flat[c]).find((c) => c.line >= 0);
  const stop = firstChild ? firstChild.line - 1 : f.end;
  const out = m.lines.slice(f.line + 1, stop + 1).filter((_, k) => !m.emm || m.emm.close < 0 || f.line + 1 + k < m.emm.open || f.line + 1 + k > m.emm.close);
  // 목록 항목의 이어지는 줄은 들여쓰기를 걷어 보여 준다
  const strip = f.kind === 'list' ? f.indent.length + f.marker.length + 1 : 0;
  return out.map((l) => (strip && l.startsWith(' '.repeat(Math.min(strip, l.length - l.trimStart().length))) ? l.slice(Math.min(strip, l.length - l.trimStart().length)) : l)).join('\n').trim();
}

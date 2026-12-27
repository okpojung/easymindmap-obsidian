// emmBlock.ts — 노트의 ```emm 선언 블록에서 노드별 스타일(nodes:)을 읽고 쓴다.
//
// 설계 30번 §5 (D4): 맵이 노트에 남기는 정보는 첫 견출 아래 emm 코드블록 하나에만.
// 노드는 '경로'(중심 > 가지 > 하위)로 가리킨다 — connectors: 와 같은 방식.
//
//   ```emm
//   nodes:
//     프로젝트 계획 > 1단계 기획:
//       color: teal
//       collapsed: true
//   ```
//
// ★ nodes: 칸만 읽고 고친다. 블록의 다른 줄(map·levels·connectors)은 한 글자도 바꾸지 않는다.

export interface EmmBlock {
  open: number; // 여는 펜스 줄
  close: number; // 닫는 펜스 줄 (-1 = 안 닫힘)
  fence: string;
}

import { EXTENDED_STYLE_FIELDS, isExtendedStyleValue, parseExtendedStyleValue, splitStyleScalar, type ExtendedNodeStyle } from './styleContract';

export interface NodeStyle extends ExtendedNodeStyle {
  icon?: string;
  iconSide?: 'left' | 'right';
  color?: string;
  side?: 'left' | 'right';
  collapsed?: boolean;
  layout?: import('@emm/model').LayoutType;
  shape?: string;
  fontSize?: number;
  textColor?: string;
  fontFamily?: string;
  align?: 'left' | 'center' | 'right';
  /** 읽지 못하는 속성·주석도 노드 꾸밈 변경 때 보존한다. */
  _source?: { path: string; keyLine: string; lines: string[]; prefix?: string[]; original?: Record<string, unknown> };
}

const STYLE_FIELDS: Record<string, keyof NodeStyle> = { icon:'icon', 'icon-side':'iconSide', color: 'color', side: 'side', collapsed: 'collapsed', layout: 'layout', shape: 'shape', 'font-size': 'fontSize', 'text-color': 'textColor', 'font-family': 'fontFamily', align: 'align', ...EXTENDED_STYLE_FIELDS };
function clearedComment(line: string): string | undefined {
  const match = /^ {4}([\w-]+)\s*:\s*(.*)$/.exec(line);
  const comment = match && splitStyleScalar(match[2]).comment;
  return comment ? '    ' + comment.trimStart() : undefined;
}
function untouchedSource(s: NodeStyle): string[] {
  return (s._source?.lines ?? []).flatMap(line => {
    if (!line.trim()) return [];
    const hit = /^ {4}([\w-]+)\s*:\s*(.*)$/.exec(line), field = hit && STYLE_FIELDS[hit[1]];
    if (!field || (s._source?.original?.[field] === undefined && s[field] === undefined)) return [line];
    if (s[field] === undefined && s._source?.original?.[field] !== undefined) {
      const comment = clearedComment(line); return comment ? [comment] : [];
    }
    return [];
  });
}
export function hasNodeStyle(s: NodeStyle): boolean {
  if (s.icon || s.iconSide || s.side || s.color || s.collapsed || s.layout || s.shape || s.fontSize || s.textColor || s.fontFamily || s.align) return true;
  if (Object.values(EXTENDED_STYLE_FIELDS).some(field => isExtendedStyleValue(field, s[field]))) return true;
  if (s._source?.prefix?.some(l => l.trim()) || untouchedSource(s).length) return true;
  return (s._source?.lines ?? []).some(line => {
    if (!line.trim()) return false;
    const hit = /^ {4}([\w-]+)\s*:\s*(.*)$/.exec(line), field = hit && STYLE_FIELDS[hit[1]];
    return !!field && Object.is(s[field], s._source?.original?.[field]);
  });
}
export function styleSignature(s: NodeStyle): string {
  return JSON.stringify([s.icon ?? '', s.iconSide ?? '', s.side ?? '', s.color ?? '', !!s.collapsed, s.layout ?? '', s.shape ?? '', s.fontSize ?? null, s.textColor ?? '', s.fontFamily ?? '', s.align ?? '', ...Object.values(EXTENDED_STYLE_FIELDS).map(field => s[field] ?? null), untouchedSource(s), s._source?.prefix?.filter(l => l.trim()) ?? []]);
}

export const COLOR_NAMES = ['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink', 'gray'] as const;
export const COLOR_HEX: Record<string, string> = {
  red: '#DC2626', orange: '#EA580C', yellow: '#CA8A04', green: '#16A34A', teal: '#0F9D8A',
  blue: '#2563EB', purple: '#7C3AED', pink: '#DB2777', gray: '#64748B',
};

const OPEN_RE = /^\s{0,3}(`{3,}|~{3,})\s*emm\s*$/i;

export function findEmmBlock(lines: string[], from: number): EmmBlock | null {
  let inFence: string | null = null;
  for (let i = from; i < lines.length; i++) {
    const l = lines[i];
    const f = /^\s{0,3}(`{3,}|~{3,})/.exec(l);
    if (inFence) {
      if (f && f[1][0] === inFence[0] && f[1].length >= inFence.length && !l.trim().slice(f[1].length).trim()) inFence = null;
      continue;
    }
    if (OPEN_RE.test(l)) {
      const fence = OPEN_RE.exec(l)![1];
      for (let j = i + 1; j < lines.length; j++) {
        const c = /^\s{0,3}(`{3,}|~{3,})\s*$/.exec(lines[j]);
        if (c && c[1][0] === fence[0] && c[1].length >= fence.length) return { open: i, close: j, fence };
        // Only an actual closing fence terminates this search; # can be a declaration comment.
      }
      return { open: i, close: -1, fence };
    }
    if (f) inFence = f[1];
  }
  return null;
}

function unquote(k: string): string {
  const t = k.trim();
  if (t.startsWith('"')) {
    try { const parsed: unknown = JSON.parse(t); return typeof parsed === 'string' ? parsed : t.slice(1, -1); } catch { return t.slice(1, -1); }
  }
  if (t.startsWith("'") && t.endsWith("'")) return t.slice(1, -1).replace(/''/g, "'");
  return t;
}

function quoteKey(k: string): string {
  return /^[\w가-힣]/.test(k) && !/[:#"'{}[\],&*!|>%@`]|^\s|\s$/.test(k.replace(/ > /g, '')) ? k : JSON.stringify(k);
}

/** nodes: 칸을 읽는다. section = nodes: 줄부터 칸이 끝나는 줄(포함하지 않음)까지 */
export function readStyles(lines: string[], b: EmmBlock): { styles: Map<string, NodeStyle>; section: [number, number] | null } {
  const styles = new Map<string, NodeStyle>();
  const end = b.close >= 0 ? b.close : lines.length;
  let start = -1;
  for (let i = b.open + 1; i < end; i++) if (/^nodes:\s*$/.test(lines[i])) { start = i; break; }
  if (start < 0) return { styles, section: null };
  let stop = start + 1;
  let cur: string | null = null;
  const prefix: string[] = [];
  for (; stop < end; stop++) {
    const l = lines[stop];
    if (!l.trim() || /^\s*#/.test(l)) { if (cur) styles.get(cur)!._source?.lines.push(l); else prefix.push(l); continue; }
    if (!/^\s/.test(l)) break; // 다음 최상위 키
    const ind = l.length - l.trimStart().length;
    const body = l.trim();
    if (ind <= 2 || cur === null) {
      // 노드 경로 줄: `  경로:` — 끝의 콜론으로 자른다 (따옴표 키 안의 콜론은 그대로)
      const m = /^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|.+?)\s*:\s*$/.exec(body);
      if (m) {
        cur = unquote(m[1]);
        if (!styles.has(cur)) styles.set(cur, { _source: { path: cur, keyLine: l, lines: [], ...(styles.size === 0 ? { prefix: [...prefix] } : {}) } });
        else styles.get(cur)!._source?.lines.push(l);
      } else if (cur) styles.get(cur)!._source?.lines.push(l); else prefix.push(l);
      continue;
    }
    if (cur === null) continue;
    const st = styles.get(cur)!;
    st._source?.lines.push(l);
    const kv = /^([\w-]+)\s*:\s*(.*)$/.exec(body);
    if (!kv || ind !== 4) continue;
    const raw = kv[2].trim().replace(/\s+#.*$/, '');
    let v = raw.replace(/^["']|["']$/g, '');
    if (raw.startsWith('"')) { try { const parsed: unknown = JSON.parse(raw); if (typeof parsed === 'string') v = parsed; } catch { /* 원문은 그대로 보존 */ } }
    const extended = EXTENDED_STYLE_FIELDS[kv[1] as keyof typeof EXTENDED_STYLE_FIELDS];
    if (extended) {
      const parsed = parseExtendedStyleValue(extended, kv[2]);
      if (parsed !== undefined) (st as unknown as Record<string, unknown>)[extended] = parsed;
    }
    // eslint-disable-next-line no-control-regex -- stored icon tokens must not contain control characters
    if (kv[1] === 'icon' && v && v.length<=64 && !/[\x00-\x1f\x7f]/.test(v)) st.icon=v;
    if (kv[1] === 'icon-side' && (v==='left'||v==='right')) st.iconSide=v;
    if (kv[1] === 'side' && (v === 'left' || v === 'right')) st.side = v;
    if (kv[1] === 'color' && v) st.color = v;
    if (kv[1] === 'collapsed' && (v==='true'||v==='false')) st.collapsed = v === 'true';
    if (kv[1] === 'layout' && v) st.layout = v as NodeStyle['layout'];
    if (kv[1] === 'shape' && v) st.shape = v;
    if (kv[1] === 'font-size' && Number.isFinite(Number(v)) && Number(v) >= 8 && Number(v) <= 72) st.fontSize = Number(v);
    if (kv[1] === 'text-color' && v) st.textColor = v;
    if (kv[1] === 'font-family' && v) st.fontFamily = v;
    if (kv[1] === 'align' && ['left', 'center', 'right'].includes(v)) st.align = v as NodeStyle['align'];
  }
  for(const st of styles.values())if(st._source)st._source.original=Object.fromEntries(Object.values(STYLE_FIELDS).map(key=>[key,st[key]]));
  while (stop > start + 1 && !lines[stop - 1].trim()) stop--;
  return { styles, section: [start, stop] };
}

export function renderSection(styles: Map<string, NodeStyle>, nl: string): string {
  const out: string[] = ['nodes:'];
  for (const [k, s] of styles) {
    if (!hasNodeStyle(s)) continue;
    if (s._source?.prefix) out.push(...s._source.prefix);
    out.push(s._source?.path === k ? s._source.keyLine : `  ${quoteKey(k)}:`);
    const seen = new Set<string>();
    const value = (key: string): string | null => {
      const v = s[STYLE_FIELDS[key]];
      if (v === undefined || v === null || v === '' || (key === 'collapsed' && v === false)) return null;
      if ((key === 'side'||key==='icon-side') && v !== 'left' && v !== 'right') return null;
      // eslint-disable-next-line no-control-regex -- icon tokens from the emm block must not contain control characters
      if(key==='icon'&&(typeof v!=='string'||v.length>64||/[\x00-\x1f\x7f]/.test(v)))return null;
      const extended = EXTENDED_STYLE_FIELDS[key as keyof typeof EXTENDED_STYLE_FIELDS];
      if (extended && !isExtendedStyleValue(extended, v)) return null;
      if (typeof v === 'string') return key === 'font-family' || key==='icon' || /[:\n\r]/.test(v) ? JSON.stringify(v) : v;
      return String(v);
    };
    for (const line of s._source?.lines ?? []) {
      const match = /^ {4}([\w-]+)\s*:\s*(.*)$/.exec(line);
      if (!match || !(match[1] in STYLE_FIELDS)) { out.push(line); continue; }
      const key = match[1]; seen.add(key);
      if(s._source?.original && Object.is(s[STYLE_FIELDS[key]],s._source.original[STYLE_FIELDS[key]])){out.push(line);continue;}
      const v = value(key);
      if (v === null) { const comment = clearedComment(line); if (comment) out.push(comment); continue; }
      const { scalar: old, comment } = splitStyleScalar(match[2]);
      out.push(old === v ? line : `    ${key}: ${v}${comment}`);
    }
    for (const key of Object.keys(STYLE_FIELDS)) {
      const v = value(key);
      if (!seen.has(key) && v !== null) out.push(`    ${key}: ${v}`);
    }
  }
  while (out.length > 1 && !out[out.length - 1].trim()) out.pop();
  return out.length > 1 ? out.join(nl) : '';
}

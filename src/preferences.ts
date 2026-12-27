// Pure, range-based map preferences. No document serialization or Obsidian dependency.
import type { LayoutType, MapSettings, ShapeType } from '@emm/model';
import { STYLE_SHAPES } from './styleContract';
import { readDeclaration, expandTemplateId } from '@emm/declaration';
import { type Model, type Change, lineEnd } from './model';
import { type Plan, type PlanResult, verifyPlan } from './edits';

export interface MapPreferences { layout: LayoutType; spacingX: number; spacingY: number; settings: MapSettings; template?: string }
type CheckedPlan = Plan & { checkAfter: (after: Model) => boolean };
export const PREFERENCE_LAYOUTS: readonly LayoutType[] = ['radial-bidirectional', 'radial-right', 'tree-right', 'tree-down', 'hierarchy-right', 'process-tree-right', 'timeline', 'timeline-center', 'kanban'];
const LAYOUTS = new Set<string>(PREFERENCE_LAYOUTS);
const SHAPES = new Set<string>(STYLE_SHAPES);
const MANAGED = new Set(['layout', 'spacing-x', 'spacing-y', 'settings', 'template']);
function fail(): never { throw new Error('unsafe preferences'); }
const clamp = (n: unknown, lo: number, hi: number): number => typeof n === 'number' && Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fail();
function layout(v: unknown): LayoutType { const s = typeof v === 'string' ? expandTemplateId(v) : undefined; return s && LAYOUTS.has(s) ? s as LayoutType : fail(); }
const plain = (v: unknown): v is Record<string, unknown> => { if (!v || typeof v !== 'object' || Array.isArray(v)) return false; const proto: unknown = Object.getPrototypeOf(v); return proto === Object.prototype || proto === null; };
function bounded(v: unknown, depth = 0, count = { n: 0 }): void {
  if (++count.n > 2048 || depth > 12) fail();
  if (v === null || typeof v === 'boolean') return;
  if (typeof v === 'string') { if (v.length > 8192) fail(); return; }
  if (typeof v === 'number') { if (!Number.isFinite(v)) fail(); return; }
  if (Array.isArray(v)) { if (v.length > 256) fail(); v.forEach(x => bounded(x, depth + 1, count)); return; }
  if (!plain(v)) fail();
  for (const k of Object.keys(v)) { if (['__proto__', 'prototype', 'constructor'].includes(k)) fail(); bounded(v[k], depth + 1, count); }
}
// JSON.parse alone silently drops duplicate object keys. Refuse that lossy input.
function parseSettingsJSON(text: string): unknown {
  if (text.length > 32768) fail();
  const parsed: unknown = JSON.parse(text);
  const stack: (Set<string> | null)[] = [];
  const tokens = /"(?:[^"\\]|\\.)*"|[{}[\]:,]/g;
  let token: RegExpExecArray | null;
  while ((token = tokens.exec(text))) {
    const t = token[0];
    if (t === '{') stack.push(new Set());
    else if (t === '[') stack.push(null);
    else if (t === '}' || t === ']') stack.pop();
    else if (t[0] === '"' && /^\s*:/.test(text.slice(tokens.lastIndex))) {
      const keys = stack[stack.length - 1]; const key: unknown = JSON.parse(t);
      if (typeof key !== 'string' || !keys || keys.has(key)) fail(); keys.add(key);
    }
  }
  return parsed;
}
function settings(v: unknown): MapSettings {
  bounded(v); if (!plain(v) || JSON.stringify(v).length > 32768) fail();
  const s: Record<string, unknown> = structuredClone(v);
  // Freeform canvas: the original model stores a canvas mode plus center positions.
  // Markdown has no coordinates, so they live in this bounded settings JSON:
  // freePos[0] = first center, freePos[k+1] = SampleMap.centers[k]; null = automatic.
  if ('canvasMode' in s && s.canvasMode !== 'mindmap' && s.canvasMode !== 'freeform') fail();
  if ('freePos' in s) {
    const fp = s.freePos;
    if (!Array.isArray(fp) || fp.length > 64) fail();
    s.freePos = (fp as unknown[]).map((p: unknown) => {
      if (p === null) return null;
      if (!plain(p) || Object.keys(p).some(k => k !== 'dx' && k !== 'dy')) fail();
      const round = (n: unknown) => Math.round(clamp(n, -1e6, 1e6) * 10) / 10;
      return { dx: round(p.dx), dy: round(p.dy) };
    });
  }
  const font = (f: unknown, note = false) => {
    if (!plain(f)) fail();
    if ('size' in f) f.size = clamp(f.size, 8, 72);
    // eslint-disable-next-line no-control-regex -- font family names must not contain CR, LF or NUL
    if ('family' in f && (typeof f.family !== 'string' || f.family.length > 256 || /[\r\n\x00]/.test(f.family))) fail();
    if (!note && 'align' in f && !(['left', 'center', 'right'] as unknown[]).includes(f.align)) fail();
  };
  for (const key of ['levelFonts', 'levelShapes', 'levelLayouts']) {
    if (!(key in s)) continue;
    const raw = s[key];
    if (!Array.isArray(raw) || raw.length > 5) fail();
    const arr = raw as unknown[];
    arr.forEach((x: unknown, i: number) => {
      if (key === 'levelFonts') font(x);
      else if (x != null) {
        if (key === 'levelLayouts') arr[i] = layout(x);
        else if (typeof x !== 'string' || !SHAPES.has(x)) fail();
      }
    });
  }
  if ('noteFont' in s) font(s.noteFont, true);
  return s;
}
// Merge unknown future keys instead of silently discarding them in a partial edit.
const indexInto = (v: unknown, i: number): unknown => Array.isArray(v) ? (v as unknown[])[i] : plain(v) ? v[String(i)] : undefined;
function merge(a: unknown, b: unknown): unknown {
  if (Array.isArray(b)) return (b as unknown[]).map((x, i) => { const prior = indexInto(a, i); return plain(x) && plain(prior) ? merge(prior, x) : x; });
  if (!plain(b)) return b;
  const out: Record<string, unknown> = { ...(plain(a) ? a : {}) };
  for (const k of Object.keys(b)) out[k] = plain(b[k]) || Array.isArray(b[k]) ? merge(out[k], b[k]) : b[k];
  return out;
}
const stable = (v: unknown): string => JSON.stringify(v, (_k: string, x: unknown) => plain(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x);
interface Entry { key: string; line: number; end: number; indent: number; from: number; to: number; raw: string; children: Entry[] }
interface Doc { open: number; close: number; entries: Entry[] }
function scalar(raw: string): string {
  if (!raw) return '';
  if (raw[0] === '"') { const x: unknown = JSON.parse(raw); return typeof x === 'string' ? x : fail(); }
  if (raw[0] === "'") { if (!/^'(?:[^']|'')*'$/.test(raw)) fail(); return raw.slice(1, -1).replace(/''/g, "'"); }
  if (/^[{[|>&*!]/.test(raw)) fail();
  return raw;
}
function valueEnd(s: string): number {
  let q = '', escape = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (escape) escape = false; else if (q === '"' && c === '\\') escape = true; else if (c === q) { if (q === "'" && s[i + 1] === "'") i++; else q = ''; } }
    else if (c === '"' || c === "'") q = c;
    else if (c === '#' && (i === 0 || /\s/.test(s[i - 1]))) return s.slice(0, i).trimEnd().length;
  }
  if (q) fail();
  return s.trimEnd().length;
}
function inspect(m: Model): Doc | null {
  let found: Doc | null = null;
  for (let i = m.bodyLine; i < m.lines.length; i++) {
    const f = /^( {0,3})(`{3,}|~{3,})(.*)$/.exec(m.lines[i]); if (!f) continue;
    const info = f[3].trim(); const ours = /^emm(?:\s|$)/i.test(info);
    let j = i + 1; const close = new RegExp('^ {0,3}' + f[2][0] + '{' + f[2].length + ',}[ \\t]*$');
    while (j < m.lines.length && !close.test(m.lines[j])) j++;
    if (j === m.lines.length) fail();
    if (ours) {
      if (found || info.toLowerCase() !== 'emm' || f[1]) fail();
      found = { open: i, close: j, entries: [] };
      const stack: Entry[] = [];
      for (let k = i + 1; k < j; k++) {
        const l = m.lines[k]; if (!l.trim() || /^\s*#/.test(l)) continue;
        const kv = /^( *)([^\s].*?):[ \t]*(.*)$/.exec(l); if (!kv || /^\s*\t/.test(l)) fail();
        const indent = kv[1].length;
        while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop()!.end = k;
        const raw = kv[3]; const at = l.length - raw.length; const len = valueEnd(raw);
        const key = kv[2].startsWith('"') || kv[2].startsWith("'") ? scalar(kv[2]) : kv[2];
        const e: Entry = { key, line: k, end: j, indent, from: m.lineStart[k] + at, to: m.lineStart[k] + at + len, raw: raw.slice(0, len), children: [] };
        (stack.length ? stack[stack.length - 1].children : found.entries).push(e); stack.push(e);
      }
      for (const key of ['obsidian', 'levels', 'template', 'map']) if (found.entries.filter(e => e.key === key).length > 1) fail();
      const ob = found.entries.find(e => e.key === 'obsidian');
      if (ob) { if (ob.raw) fail(); for (const key of MANAGED) { const es = ob.children.filter(e => e.key === key); if (es.length > 1 || es.some(e => e.children.length || !e.raw)) fail(); } }
      const ls = found.entries.find(e => e.key === 'levels');
      if (ls) { if (ls.raw) fail(); const seen = new Set<string>(); for (const e of ls.children) { if (seen.has(e.key) || e.raw || !/^[1-6]$/.test(e.key)) fail(); seen.add(e.key); for (const key of ['layout', 'shape', 'font']) { const es = e.children.filter(v => v.key === key); if (es.length > 1 || es.some(v => v.children.length || !v.raw)) fail(); } } }
    }
    i = j;
  }
  return found;
}
function core(m: Model, doc: Doc | null): MapPreferences {
  const p: MapPreferences = { layout: 'radial-bidirectional', spacingX: 1, spacingY: 1, settings: {} };
  // Strip only comments for interpretation; never write this temporary text back.
  const source = doc ? ['```emm', ...m.lines.slice(doc.open + 1, doc.close).map(l => l.slice(0, valueEnd(l))), '```'].join('\n') : '';
  const d = readDeclaration(source);
  const safeLayout = (v: unknown) => { try { return layout(v); } catch { return undefined; } };
  const put = <T,>(a: T[], i: number, v: T, empty: T = null as T): void => { i = Math.min(i, 4); while (a.length <= i) a.push(empty); a[i] = v; };
  if (d.template) p.template = expandTemplateId(d.template);
  if (!d.levels) {
    const patterns: Record<string, LayoutType[]> = { 'tree-progtree': ['tree-right', 'process-tree-right', 'tree-right', 'process-tree-right'], 'progtree-tree': ['process-tree-right', 'tree-right'] };
    const pat = patterns[p.template ?? ''];
    if (pat) { p.layout = pat[0]; p.settings.levelLayouts = [null, ...Array.from({ length: 4 }, (_, i) => pat[Math.min(i + 1, pat.length - 1)])]; }
    else p.layout = safeLayout(p.template) ?? p.layout;
  } else {
    const layouts: (LayoutType | null)[] = [], shapes: (ShapeType | null)[] = [], fonts: { size?: number }[] = [];
    let ll: [number, LayoutType] | undefined, ls: [number, ShapeType] | undefined, lf: [number, number] | undefined;
    for (const lv of Object.keys(d.levels).map(Number).sort((a, b) => a - b)) {
      const s = d.levels[lv], l = safeLayout(s.layout);
      // Root layout is the global fallback, not an explicit child-level override.
      if (l) { if (lv === 1) p.layout = l; if (lv > 1 && l !== 'kanban' && l !== 'timeline' && l !== 'timeline-center') { put(layouts, lv - 1, l); ll = [lv, l]; } }
      if (SHAPES.has(s.shape)) { put(shapes, lv - 1, s.shape as ShapeType); ls = [lv, s.shape as ShapeType]; }
      const n = Number(s.font); if (s.font && Number.isFinite(n) && n > 0) { put(fonts, lv, { size: clamp(n, 8, 72) }, {}); lf = [lv, clamp(n, 8, 72)]; }
    }
    const backfill = <T,>(a: (T | null)[], last: [number, T] | undefined): void => { if (last) for (let i = Math.min(last[0], 4); i <= 4; i++) if (a[i] == null) put(a, i, last[1]); };
    backfill(layouts, ll); backfill(shapes, ls);
    if (lf) for (let i = Math.min(lf[0] + 1, 4); i <= 4; i++) if (!fonts[i]?.size) put(fonts, i, { size: lf[1] }, {});
    if (layouts.length) p.settings.levelLayouts = layouts;
    if (shapes.length) p.settings.levelShapes = shapes;
    if (fonts.length) p.settings.levelFonts = fonts;
  }
  return p;
}
function read(m: Model, doc: Doc | null): MapPreferences {
  const p = core(m, doc); const ob = doc?.entries.find(e => e.key === 'obsidian');
  for (const e of ob?.children ?? []) {
    if (!MANAGED.has(e.key)) continue;
    const v = scalar(e.raw);
    if (e.key === 'layout') p.layout = layout(v);
    if (e.key === 'spacing-x') p.spacingX = clamp(Number(v), .9, 3);
    if (e.key === 'spacing-y') p.spacingY = clamp(Number(v), .9, 3);
    if (e.key === 'settings') { if (v.length > 32768) fail(); p.settings = settings(parseSettingsJSON(v)); }
    // eslint-disable-next-line no-control-regex -- template ids must not contain CR, LF or NUL
    if (e.key === 'template') { if (v.length > 128 || /[\r\n\x00]/.test(v)) fail(); p.template = v; }
  }
  return p;
}
export function readPreferences(m: Model): MapPreferences {
  try { return read(m, inspect(m)); } catch { try { return core(m, inspect(m)); } catch { return { layout: 'radial-bidirectional', spacingX: 1, spacingY: 1, settings: {} }; } }
}
export function effectiveLayout(m: Model, i: number | null, prefs: MapPreferences): LayoutType {
  if (i == null || !Number.isInteger(i) || !m.flat[i]) return prefs.layout;
  const seen = new Set<number>(); let at = i;
  while (at >= 0 && m.flat[at] && !seen.has(at)) { seen.add(at); const n = m.flat[at]; if (n.node.layoutType) { try { return layout(n.node.layoutType); } catch { /* 선언의 알 수 없는 레이아웃은 무시한다 */ } } at = n.parent; }
  const a = prefs.settings.levelLayouts; const d = m.flat[i].depth;
  if (a && d > 0) for (let k = Math.min(d, a.length - 1, 4); k >= 1; k--) if (a[k]) { try { return layout(a[k]); } catch { /* 설정의 알 수 없는 레이아웃은 무시한다 */ } }
  return prefs.layout;
}
export function planPreferences(m: Model, patch: Partial<MapPreferences>): PlanResult {
  if (!m.editable) return { refuse: 'readonly' };
  try {
    const doc = inspect(m); const before = read(m, doc);
    if (!plain(patch) || Object.keys(patch).some(k => !['layout', 'spacingX', 'spacingY', 'settings', 'template'].includes(k))) fail();
    const next: MapPreferences = { ...before };
    if ('layout' in patch) next.layout = layout(patch.layout);
    if ('spacingX' in patch) next.spacingX = clamp(patch.spacingX, .9, 3);
    if ('spacingY' in patch) next.spacingY = clamp(patch.spacingY, .9, 3);
    if ('settings' in patch) {
      bounded(patch.settings);
      const merged = merge(before.settings, patch.settings) as Record<string, unknown>;
      // Arrays replace their known fields; retain only future fields from old entries.
      if (plain(patch.settings) && Array.isArray(patch.settings.levelFonts)) {
        const mergedFonts = merged.levelFonts;
        patch.settings.levelFonts.forEach((font, i) => {
          if (!plain(font)) return;
          const target = Array.isArray(mergedFonts) ? (mergedFonts as unknown[])[i] : undefined;
          if (!plain(target)) return;
          for (const key of ['size', 'family', 'align']) if (!(key in font)) delete target[key];
        });
      }
      next.settings = settings(merged);
    }
    // eslint-disable-next-line no-control-regex -- template ids must not contain CR, LF or NUL
    if ('template' in patch) { if (typeof patch.template !== 'string' || patch.template.length > 128 || /[\r\n\x00]/.test(patch.template)) fail(); next.template = patch.template; }
    const changes: Change[] = []; const additions = new Map<number, string[]>();
    const add = (at: number, text: string) => additions.set(at, [...(additions.get(at) ?? []), text]);
    const set = (entries: Entry[], key: string, value: string, end: number, indent: number) => {
      const e = entries.find(x => x.key === key);
      if (e) { if (e.children.length) fail(); if (e.raw !== value) changes.push({ from: e.from, to: e.to, insert: value }); }
      else add(end, ' '.repeat(indent) + key + ': ' + value + m.nl);
    };
    const values: Record<string, string> = {};
    if ('layout' in patch && next.layout !== before.layout) values.layout = next.layout;
    if ('spacingX' in patch && next.spacingX !== before.spacingX) values['spacing-x'] = String(next.spacingX);
    if ('spacingY' in patch && next.spacingY !== before.spacingY) values['spacing-y'] = String(next.spacingY);
    if ('settings' in patch && stable(next.settings) !== stable(before.settings)) values.settings = JSON.stringify(JSON.stringify(next.settings));
    if ('template' in patch && next.template !== before.template) values.template = JSON.stringify(next.template);
    // Never reproject lossy, inherited UI defaults onto unrelated source levels.
    // A null value deletes only this known scalar, leaving comments and future fields.
    const levels: Record<number, Record<string, string | null>> = {};
    const ls = doc?.entries.find(e => e.key === 'levels');
    const put = (lv: number, key: string, value: string | null) => { (levels[lv] ??= {})[key] = value; };
    if ('layout' in values) put(1, 'layout', next.layout);
    for (const [key, field] of [['levelShapes', 'shape'], ['levelLayouts', 'layout'], ['levelFonts', 'font']] as const) {
      if (!plain(patch.settings) || !(key in patch.settings)) continue;
      const old = before.settings[key] ?? [], array = next.settings[key] ?? [];
      for (let lv = 1; lv <= 6; lv++) {
        // Font indexing is intentionally source level = font array index.
        if (field === 'layout' && lv === 1) continue;
        const index = Math.min(field === 'font' ? lv : lv - 1, 4);
        const prev = field === 'font' ? (old[index] as { size?: number } | null | undefined)?.size : old[index];
        const value = field === 'font' ? (array[index] as { size?: number } | null | undefined)?.size : array[index];
        const entry = ls?.children.find(e => e.key === String(lv));
        const existing = entry?.children.find(e => e.key === field);
        // Missing trailing entries and explicit nulls are replacement-array resets.
        const reset = value == null;
        if (stable(prev) === stable(value) && !reset) continue;
        if (!entry && lv > (field === 'font' ? 4 : 5)) continue;
        if (value != null && !(field === 'layout' && ['kanban', 'timeline', 'timeline-center'].includes(String(value)))) put(lv, field, String(value));
        else if (existing) {
          const raw = scalar(existing.raw);
          const known = field === 'shape' ? SHAPES.has(raw) : field === 'font' ? Number.isFinite(Number(raw)) && Number(raw) > 0 : (() => { try { layout(raw); return true; } catch { return false; } })();
          if (known) put(lv, field, null);
        }
      }
    }
    const remove = (e: Entry) => {
      const from = m.lineStart[e.line], tail = m.lines[e.line].slice(e.to - from);
      // Keep the exact trailing comment (and following standalone comments).
      changes.push({ from, to: tail.trim() ? e.to : lineEnd(m, e.line), insert: tail.trim() ? ' '.repeat(e.indent) : '' });
    };
    const renderProps = (s: Record<string, string | null>) => Object.entries(s).filter(([, v]) => v !== null).map(([k, v]) => '    ' + k + ': ' + v + m.nl).join('');
    const renderLevels = () => Object.entries(levels).map(([lv, s]) => renderProps(s) ? '  ' + lv + ':' + m.nl + renderProps(s) : '').join('');
    if (!Object.keys(values).length && !Object.keys(levels).length) return { refuse: 'nochange' };
    if (!doc) {
      const root = m.flat.find(f => f.parent < 0 && f.line >= 0);
      const at = root ? lineEnd(m, root.line) : (m.lineStart[m.bodyLine] ?? m.text.length);
      const text = '```emm' + m.nl + (renderLevels() ? 'levels:' + m.nl + renderLevels() : '') + 'obsidian:' + m.nl + Object.entries(values).map(([k, v]) => `  ${k}: ${v}${m.nl}`).join('') + '```' + m.nl;
      changes.push({ from: at, to: at, insert: (root ? m.nl + m.nl : '') + text + (root ? '' : m.nl) });
    } else {
      const end = m.lineStart[doc.close]; const ob = doc.entries.find(e => e.key === 'obsidian');
      if (ob) for (const [k, v] of Object.entries(values)) set(ob.children, k, v, m.lineStart[ob.end], ob.indent + 2);
      else if (Object.keys(values).length) add(end, 'obsidian:' + m.nl + Object.entries(values).map(([k, v]) => `  ${k}: ${v}${m.nl}`).join(''));
      if (!ls && renderLevels()) add(end, 'levels:' + m.nl + renderLevels());
      else if (ls) for (const [lv, props] of Object.entries(levels)) {
        const e = ls.children.find(x => x.key === lv);
        if (e) for (const [k, v] of Object.entries(props)) {
          if (v === null) { const child = e.children.find(x => x.key === k); if (child) remove(child); }
          else set(e.children, k, v, m.lineStart[e.end], e.indent + 2);
        }
        else if (renderProps(props)) add(m.lineStart[ls.end], '  ' + lv + ':' + m.nl + renderProps(props));
      }
    }
    for (const [at, text] of additions) changes.push({ from: at, to: at, insert: text.join('') });
    if (!changes.length) return { refuse: 'nochange' };
    const expected = stable(next);
    const plan: CheckedPlan = { changes, expect: null, expectStyles: m.styles, checkAfter: after => { try { return stable(read(after, inspect(after))) === expected; } catch { return false; } } };
    const verified = verifyPlan(m, plan);
    return verified.ok && plan.checkAfter(verified.model) ? plan : { refuse: 'verify' };
  } catch { return { refuse: 'verify' }; }
}

// Pure original-panel boundary: one verified Markdown transaction, never map serialization.
import type { OriginalTemplate } from './emm-ui/types';
import type { LayoutType, MapSettings } from '@emm/model';
import { type Model, signature } from './model';
import { restyleChange, verifyPlan, planAddChild, type Plan, type PlanResult } from './edits';
import { type NodeStyle, hasNodeStyle } from './emmBlock';
import { coreStyleToNodeStyle, type CoreStyleV03 } from './styleContract';
import { planPreferences, readPreferences, PREFERENCE_LAYOUTS, type MapPreferences } from './preferences';

const refusal = (): PlanResult => ({ refuse: 'verify' });
const stable = (x: unknown) => JSON.stringify(x, (_k: string, v: unknown) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, (v as Record<string, unknown>)[k]])) : v);
const notes = (m: Model) => stable(m.flat.map(f => [f.path, f.parent, f.node.text, (f.node.notes ?? []).filter(n => !(n.type === 'code_block' && String((n as {lang?:string}).lang).toLowerCase() === 'emm')).map(({id: _id, ...note}) => note)]));
function targets(m: Model, ids: string[]): number[] | null {
  if (Array.isArray(ids)) ids = ids.map(id => id === 'root' && !m.byId.has(id) ? m.flat.find(f => f.parent < 0)!.node.id : id);
  if (!Array.isArray(ids) || !ids.length || ids.some(id => typeof id !== 'string' || !m.byId.has(id))) return null;
  const indices = [...new Set(ids)].map(id => m.byId.get(id)!);
  // Paths are the durable address. Never silently edit two identically named nodes.
  if (indices.some(i => m.flat.some(f => f.idx !== i && f.path === m.flat[i].path))) return null;
  return indices;
}
function put(styles: Map<string, NodeStyle>, path: string, patch: Partial<NodeStyle>) {
  const next = { ...styles.get(path), ...patch };
  if (hasNodeStyle(next)) styles.set(path, next); else styles.delete(path);
}
function diff(before: string, after: string) {
  let from = 0, to = before.length, end = after.length;
  while (from < to && from < end && before[from] === after[from]) from++;
  while (to > from && end > from && before[to - 1] === after[end - 1]) { to--; end--; }
  return { from, to, insert: after.slice(from, end) };
}
/** Preferences are evaluated first so a missing emm block is inserted exactly once. */
function transaction(m: Model, styles: Map<string, NodeStyle>, prefs?: Partial<MapPreferences>): PlanResult {
  if (!m.editable) return { refuse: 'readonly' };
  let current = m;
  if (prefs) {
    const pp = planPreferences(m, prefs);
    if ('refuse' in pp) { if (pp.refuse !== 'nochange') return pp; }
    else { const pv = verifyPlan(m, pp); if (!pv.ok) return refusal(); current = pv.model; }
  }
  const ch = restyleChange(current, styles);
  if (ch) { const sv = verifyPlan(current, { changes: [ch], expect: null, expectStyles: styles }); if (!sv.ok) return refusal(); current = sv.model; }
  if (current.text === m.text) return { refuse: 'nochange' };
  const expectedPrefs = stable(readPreferences(current)), originalNotes = notes(m);
  const plan: Plan = { changes: [diff(m.text, current.text)], expect: null, expectStyles: styles,
    checkAfter: after => notes(after) === originalNotes && stable(readPreferences(after)) === expectedPrefs };
  return verifyPlan(m, plan).ok ? plan : refusal();
}
export function planOriginalStyle(m: Model, ids: string[], patch: CoreStyleV03, textAlign?: NodeStyle['align']): PlanResult {
  if (!m.editable) return { refuse: 'readonly' };
  const selected = targets(m, ids); if (!selected || !patch || typeof patch !== 'object' || Array.isArray(patch)) return refusal();
  const converted = arguments.length > 3 ? coreStyleToNodeStyle(patch, textAlign) : coreStyleToNodeStyle(patch);
  // Invalid or unsupported properties fail the entire multi-selection, not a partial subset.
  const mapKey = (k: string) => k === 'shapeType' ? 'shape' : k === 'padding' ? 'paddingPreset' : k;
  if (Object.keys(patch).some(k => !Object.prototype.hasOwnProperty.call(converted, mapKey(k))) || (arguments.length > 3 && !Object.prototype.hasOwnProperty.call(converted, 'align'))) return refusal();
  const styles = new Map(m.styles); for (const i of selected) put(styles, m.flat[i].path, converted);
  return transaction(m, styles);
}
export function planOriginalAlign(m: Model, ids: string[], align: NodeStyle['align']): PlanResult {
  return planOriginalStyle(m, ids, {}, align);
}
const hierarchy = (v: unknown): v is LayoutType => typeof v === 'string' && PREFERENCE_LAYOUTS.includes(v as LayoutType) && v !== 'kanban';
function effective(m: Model, i: number, fallback: LayoutType): LayoutType {
  for (let at = i; at >= 0; at = m.flat[at].parent) {
    const f = m.flat[at], own = m.styles.get(f.path)?.layout ?? f.node.layoutType;
    if (hierarchy(own)) return own;
  }
  const levels = readPreferences(m).settings.levelLayouts ?? [];
  for (let k = Math.min(m.flat[i].depth, levels.length - 1, 4); k >= 1; k--) if (hierarchy(levels[k])) return levels[k]!;
  return fallback;
}
export function planOriginalLayout(m: Model, ids: string[], layout: LayoutType, includeChildren: boolean, currentLayout?: LayoutType): PlanResult {
  if (!m.editable) return { refuse: 'readonly' };
  const selected = targets(m, ids); if (!selected || typeof includeChildren !== 'boolean') return refusal();
  const firstRoot = m.flat.find(f => f.parent < 0)!.idx;
  if (!hierarchy(layout) && !(layout === 'kanban' && selected.length === 1 && selected[0] === firstRoot)) return refusal();
  if (['radial-bidirectional', 'tree-down'].includes(layout) && selected.some(i => m.flat[i].parent >= 0)) return refusal();
  const before = readPreferences(m), fallback = hierarchy(currentLayout) ? currentLayout : hierarchy(before.layout) ? before.layout : hierarchy(m.styles.get(m.flat[firstRoot].path)?.layout ?? m.flat[firstRoot].node.layoutType) ? (m.styles.get(m.flat[firstRoot].path)?.layout ?? m.flat[firstRoot].node.layoutType)! : 'radial-right';
  const styles = new Map(m.styles), changesFirst = selected.includes(firstRoot);
  if (changesFirst) for (const f of m.flat.filter(f => f.parent < 0 && f.idx !== firstRoot)) {
    const existing = m.styles.get(f.path)?.layout ?? f.node.layoutType;
    if (!hierarchy(existing)) put(styles, f.path, { layout: fallback });
  }
  if (!includeChildren) for (const i of selected) {
    if (m.flat[i].parent < 0) continue;
    for (const child of m.flat[i].children) {
      const f = m.flat[child];
      if (f.children.length && !(m.styles.get(f.path)?.layout ?? f.node.layoutType)) put(styles, f.path, { layout: effective(m, i, fallback) });
    }
  }
  const clear = (i: number) => { for (const child of m.flat[i].children) { put(styles, m.flat[child].path, { layout: undefined }); clear(child); } };
  if (includeChildren) for (const i of selected) clear(i);
  for (const i of selected) put(styles, m.flat[i].path, { layout });
  return transaction(m, styles, changesFirst ? { layout, ...(includeChildren ? { settings: { levelLayouts: [] } } : {}) } : undefined);
}

export function planOriginalTemplate(m: Model, template: OriginalTemplate): PlanResult {
  if (!m.editable) return { refuse: 'readonly' };
  try {
    const tpl = template.map;
    if (!tpl?.root || !Array.isArray(tpl.branches) || tpl.canvasMode === 'freeform') return refusal();
    const levelStyles: (CoreStyleV03 | undefined)[] = [], layouts: (LayoutType | undefined)[] = [];
    let count = 0;
    interface TplWalkNode { style?: CoreStyleV03; layoutType?: LayoutType; children?: TplWalkNode[] }
    const walk = (nodes: TplWalkNode[], depth: number) => {
      if (depth > 128) throw new Error('template depth');
      for (const n of nodes) {
        if (++count > 20000) throw new Error('template count');
        if (levelStyles[depth] === undefined && n.style) levelStyles[depth] = n.style;
        if (layouts[depth] === undefined && n.layoutType) layouts[depth] = n.layoutType;
        levelStyles.length = Math.max(levelStyles.length, depth + 1); layouts.length = Math.max(layouts.length, depth + 1);
        walk(n.children ?? [], depth + 1);
      }
    }; walk(tpl.branches, 1);
    const firstRoot = m.flat.find(f => f.parent < 0)!.idx;
    const inFirst = (i: number) => { while (m.flat[i].parent >= 0) i = m.flat[i].parent; return i === firstRoot; };
    const fields = ['shape','fillColor','borderColor','textColor','fontSize','fontFamily','borderStyle','paddingPreset','fontWeight','fontStyle','strike','underline','highlight'] as const;
    const colorKeys = ['fillColor', 'borderColor', 'textColor'] as const;
    const tallies = new Map<string, Map<string, number>>();
    for (const f of m.flat) if (f.depth > 0 && inFirst(f.idx)) for (const key of colorKeys) {
      const k = f.depth + ':' + key, t = tallies.get(k) ?? new Map<string,number>(), value = m.styles.get(f.path)?.[key] ?? '';
      t.set(value, (t.get(value) ?? 0) + 1); tallies.set(k, t);
    }
    const styles = new Map(m.styles);
    for (const f of m.flat) {
      if (!inFirst(f.idx)) continue; // Original applyTemplateStyles does not replace secondary centers.
      const base = f.depth === 0 ? tpl.root.style : levelStyles[Math.min(f.depth, Math.max(1, levelStyles.length - 1))];
      const converted = coreStyleToNodeStyle(base ?? {}), patch: Partial<NodeStyle> = {};
      for (const field of fields) (patch as Record<string, unknown>)[field] = (converted as Record<string, unknown>)[field];
      if (f.depth === 0) {
        if (tpl.root.textAlign !== undefined) patch.align = tpl.root.textAlign;
        if (tpl.root.layoutType !== undefined) patch.layout = tpl.root.layoutType;
      } else {
        for (const key of colorKeys) {
          const cur = m.styles.get(f.path)?.[key], tally = tallies.get(f.depth + ':' + key)!;
          let majority = '', max = -1; for (const [v,n] of tally) if (n > max) { majority = v; max = n; }
          if (cur && cur !== majority) patch[key] = cur;
        }
        if (f.depth < layouts.length) patch.layout = layouts[f.depth];
      }
      if (patch.layout !== undefined && !hierarchy(patch.layout)) return refusal();
      put(styles, f.path, patch);
    }
    const settings: Record<string, unknown> = { ...tpl.settings };
    // Known settings replace, while unknown future metadata remains owned by the note.
    for (const key of ['levelFonts','levelShapes','levelLayouts']) if (!(key in settings)) settings[key] = [];
    const prefs: Partial<MapPreferences> = { settings: settings as MapSettings, template: template.id };
    const lt = template.editor?.layoutType ?? tpl.root.layoutType;
    if (lt) prefs.layout = lt;
    if (template.editor?.spacingX !== undefined) prefs.spacingX = template.editor.spacingX;
    if (template.editor?.spacingY !== undefined) prefs.spacingY = template.editor.spacingY;
    return transaction(m, styles, prefs);
  } catch { return refusal(); }
}

export function planOriginalAddChild(m: Model, i: number, text: string, side?: 'left' | 'right'): PlanResult {
  if (!m.editable) return { refuse: 'readonly' };
  if (!m.flat[i] || (side !== undefined && side !== 'left' && side !== 'right')) return refusal();
  const first = planAddChild(m, i, text);
  if (side === undefined || m.flat[i].parent >= 0 || 'refuse' in first) return first;
  const added = verifyPlan(m, first); if (!added.ok) return refusal();
  const parent = added.model.flat.find(f => f.path === m.flat[i].path);
  const candidates = parent?.children.map(j => added.model.flat[j]).filter(f => !m.flat.some(old => old.path === f.path)) ?? [];
  if (candidates.length !== 1) return refusal();
  const styles = new Map(added.model.styles); put(styles, candidates[0].path, { side });
  const styled = transaction(added.model, styles); if ('refuse' in styled) return styled;
  const final = verifyPlan(added.model, styled); if (!final.ok) return refusal();
  const plan: Plan = { ...first, changes: [diff(m.text, final.text)], expect: signature(final.model), expectStyles: final.model.styles,
    checkAfter: after => notes(after) === notes(final.model) && stable(readPreferences(after)) === stable(readPreferences(final.model)) };
  return verifyPlan(m, plan).ok ? plan : refusal();
}

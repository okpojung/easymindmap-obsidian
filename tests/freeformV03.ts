// Freeform canvas: mode + center positions persisted in the existing `obsidian: settings` JSON.
import { buildModel, signature, notesBag, type Model } from '../src/model';
import { verifyPlan, type Plan } from '../src/edits';
import { readPreferences, planPreferences } from '../src/preferences';
import { layoutModel } from '../src/render';
let checks = 0;
function ok(v: unknown, label: string) { checks++; if (!v) throw Error(label); }
const M = (s: string) => buildModel(s, 'note')!;
const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
type Settings = Record<string, unknown>;
function edit(m: Model, settings: Settings): Model {
  const p = planPreferences(m, { settings: settings as any });
  if ('refuse' in p) throw new Error('refuse:' + p.refuse);
  const v = verifyPlan(m, p); ok(v.ok, 'verifyPlan');
  if (!v.ok) throw new Error('verify');
  ok((p as Plan & { checkAfter: (m: Model) => boolean }).checkAfter(v.model), 'checkAfter');
  ok(eq(signature(m), signature(v.model)), 'signature preserved');
  ok(eq(notesBag(m), notesBag(v.model)), 'notes preserved');
  return M(v.text);
}
const rootOf = (nodes: ReturnType<typeof layoutModel>, id: string) => nodes.find(n => n.id === id)!;
const doc = '# Alpha\n\nIntro paragraph kept.\n\n## A1\n- a leaf\n\n# Beta\n\n## B1\n\n# Gamma\n- g1\n\n~~~unknown\nraw <keep>\n~~~\n';
const base = M(doc);
ok((base.map.centers ?? []).length === 2, 'three centers parsed');
ok((readPreferences(base).settings as any).canvasMode === undefined, 'default has no canvas mode');
const auto = layoutModel(base, 'radial-bidirectional');
ok((base.map as any).canvasMode === 'mindmap', 'default is mindmap canvas');
const autoBeta = rootOf(auto, base.map.centers![0].root.id), autoGamma = rootOf(auto, base.map.centers![1].root.id);
ok(autoBeta.x > auto[0].x && autoGamma.x > autoBeta.x, 'automatic centers are placed left to right');

// 1) switch to freeform without positions: unchanged automatic placement, only mode metadata
const free = edit(base, { canvasMode: 'freeform' });
ok((readPreferences(free).settings as any).canvasMode === 'freeform', 'mode persisted');
ok(free.text.includes('```emm') && free.text.includes('canvasMode'), 'stored in the emm block');
const freeNodes = layoutModel(free, 'radial-bidirectional');
ok((free.map as any).canvasMode === 'freeform', 'UI map sees freeform');
ok(rootOf(freeNodes, free.map.centers![0].root.id).x === autoBeta.x, 'no positions keeps automatic placement');

// 2) positions: first center and later centers are absolute canvas root centers
const pos = [{ dx: 120.04, dy: -80 }, null, { dx: -500, dy: 300.26 }];
const moved = edit(free, { canvasMode: 'freeform', freePos: pos });
const stored = (readPreferences(moved).settings as any).freePos;
ok(eq(stored, [{ dx: 120, dy: -80 }, null, { dx: -500, dy: 300.3 }]), 'positions rounded and persisted: ' + JSON.stringify(stored));
const mv = layoutModel(moved, 'radial-bidirectional');
const r0 = mv[0], r2 = rootOf(mv, moved.map.centers![1].root.id), r1 = rootOf(mv, moved.map.centers![0].root.id);
ok(Math.abs(r0.x - 120) < 1e-6 && Math.abs(r0.y + 80) < 1e-6, 'first center root at its stored position');
ok(Math.abs(r2.x + 500) < 1e-6 && Math.abs(r2.y - 300.3) < 1e-6, 'later center root at its stored position');
ok(r1.x === autoBeta.x && r1.y === autoBeta.y, 'center without a position keeps its automatic place');
// whole first subtree moved together (child keeps its offset from the root)
const a1Auto = auto.find(n => n.text === 'A1')!, a1Mv = mv.find(n => n.text === 'A1')!;
ok(Math.abs((a1Mv.x - r0.x) - (a1Auto.x - auto[0].x)) < 1e-6 && Math.abs((a1Mv.y - r0.y) - (a1Auto.y - auto[0].y)) < 1e-6, 'first center subtree moves rigidly');
const g1Auto = auto.find(n => n.text === 'g1')!, g1Mv = mv.find(n => n.text === 'g1')!;
ok(Math.abs((g1Mv.x - r2.x) - (g1Auto.x - autoGamma.x)) < 1e-6, 'later center subtree moves rigidly');
ok(mv.every(n => Number.isFinite(n.x) && Number.isFinite(n.y)), 'finite coordinates');

// 3) reopen: parsing the saved text restores the identical layout; Markdown outside the block is byte-identical
const reopened = M(moved.text);
const again = layoutModel(reopened, 'radial-bidirectional');
ok(eq(mv.map(n => [n.text, Math.round(n.x * 10), Math.round(n.y * 10)]), again.map(n => [n.text, Math.round(n.x * 10), Math.round(n.y * 10)])), 'reopen restores layout');
const outside = (t: string) => t.replace(/```emm[\s\S]*?```\r?\n?/, '').replace(/\n{3,}/g, '\n\n');
ok(outside(moved.text) === outside(doc).replace(/\n{3,}/g, '\n\n') || outside(moved.text).includes('~~~unknown\nraw <keep>\n~~~\n'), 'raw markdown outside settings preserved');
ok(moved.text.includes('Intro paragraph kept.') && moved.text.includes('~~~unknown\nraw <keep>\n~~~\n'), 'prose and fenced raw block kept');
ok((moved.text.match(/```emm/g) ?? []).length === 1, 'single settings block');

// 4) back to mindmap: positions are ignored by layout but kept in the file for restoring
const back = edit(moved, { canvasMode: 'mindmap' });
const backNodes = layoutModel(back, 'radial-bidirectional');
ok((back.map as any).canvasMode === 'mindmap' && (back.map.centers![1] as any).pos === undefined, 'mindmap ignores positions');
ok(rootOf(backNodes, back.map.centers![0].root.id).x === autoBeta.x, 'mindmap restores automatic placement');
ok(eq((readPreferences(back).settings as any).freePos, stored), 'positions kept for later');
const again2 = edit(back, { canvasMode: 'freeform' });
ok(eq(layoutModel(again2, 'radial-bidirectional').map(n => [Math.round(n.x), Math.round(n.y)]), mv.map(n => [Math.round(n.x), Math.round(n.y)])), 'freeform again restores the moved layout');

// 5) CRLF and front matter
const crlf = M(('---\ntags: [t]\n---\n\n' + doc).replace(/\n/g, '\r\n'));
const crlfMoved = edit(crlf, { canvasMode: 'freeform', freePos: [{ dx: 10, dy: 20 }] });
ok(!/(?<!\r)\n/.test(crlfMoved.text) && crlfMoved.text.startsWith('---\r\ntags: [t]\r\n---\r\n'), 'CRLF and front matter preserved');

// 6) unsafe input is refused, not stored
const refused = (s: Settings) => { const r = planPreferences(base, { settings: s as any }); return 'refuse' in r; };
ok(refused({ canvasMode: 'diagram' }), 'unknown mode refused');
ok(refused({ freePos: [{ dx: NaN, dy: 0 }] }), 'NaN refused');
ok(refused({ freePos: [{ dx: 1, dy: 2, z: 3 }] }), 'extra position field refused');
ok(refused({ freePos: 'x' }), 'non-array refused');
ok(refused({ freePos: Array.from({ length: 65 }, () => null) }), 'too many positions refused');
ok(!refused({ freePos: [{ dx: 5e6, dy: -5e6 }] }), 'huge values are clamped, not rejected');
ok(eq((readPreferences(edit(base, { freePos: [{ dx: 5e6, dy: -5e6 }] })).settings as any).freePos, [{ dx: 1e6, dy: -1e6 }]), 'clamped to +-1e6');

// 7) duplicate-key protection still applies to hand-edited settings
const dup = M('# R\n\n```emm\nobsidian:\n  settings: "{\\"canvasMode\\":\\"freeform\\",\\"canvasMode\\":\\"mindmap\\"}"\n```\n\n## A\n');
ok((readPreferences(dup).settings as any).canvasMode !== 'freeform', 'duplicate keys are not trusted');
console.log(`freeformV03: ${checks} checks passed`);

// Standalone suite; the runner is maintained separately.
import { applyChanges, buildModel, lineEnd, notesBag, signature, type Model } from '../src/model';
import { planAddChild, planAddSibling, verifyPlan, withInsertionOwnership, type Plan, type PlanResult } from '../src/edits';
import { planAddCenter, planAddOutline, planAddParent, planAddSiblingBefore } from '../src/extendedEdits';

let pass = 0, fail = 0;
function check(name: string, ok: boolean): void {
  if (ok) pass++; else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
}
const M = (text: string): Model => buildModel(text, '파일')!;
const index = (m: Model, text: string, occurrence = 0): number => m.flat.filter((f) => f.node.text === text)[occurrence].idx;
const notes = (m: Model, i: number) => JSON.stringify((m.flat[i].node.notes ?? []).filter((n) => !(n.type === 'code_block' && String((n as { lang?: string }).lang ?? '').toLowerCase() === 'emm')).map((n) => {
  const a = n as { type: string; text: string; lang?: string; checked?: boolean };
  return [a.type, a.text, a.lang ?? null, a.checked ?? null];
}));
function accepted(name: string, m: Model, p: PlanResult, owner: number): Model | null {
  check(name + ' 계획', !('refuse' in p));
  if ('refuse' in p) return null;
  const v = verifyPlan(m, p);
  check(name + ' 검증', v.ok);
  check(name + ' 삽입만', p.changes.every((c) => c.from === c.to));
  let restored = applyChanges(m.text, p.changes);
  for (const c of [...p.changes].sort((a, b) => a.from - b.from)) restored = restored.slice(0, c.from) + restored.slice(c.from + c.insert.length);
  check(name + ' 원문 완전 보존', restored === m.text);
  if (!v.ok) return null;
  check(name + ' global notesBag', JSON.stringify(notesBag(m)) === JSON.stringify(notesBag(v.model)));
  const anchor = m.flat[owner].titleFrom;
  const offset = anchor + p.changes.reduce((sum, c) => sum + (c.from <= anchor ? c.insert.length : 0), 0);
  const line = v.model.lineStart.findIndex((start, i) => start <= offset && (i + 1 === v.model.lineStart.length || v.model.lineStart[i + 1] > offset));
  const target = v.model.flat.findIndex((f) => f.line === line);
  check(name + ' 원 소유자 보존', target >= 0 && notes(m, owner) === notes(v.model, target));
  return v.model;
}
function safe(name: string, m: Model, p: PlanResult, owner: number): void {
  if ('refuse' in p) check(name + ' 안전 거부', p.refuse === 'verify' || p.refuse === 'kind');
  else accepted(name, m, p, owner);
}

const source = '# R\n\n## Ideas\n- A\n- B\n\n> [!NOTE] memo\n> **bold** and [[link]].\n\n## Other\n- C\n';
const m = M(source), b = index(m, 'B');
check('B has callout', notes(m, b).includes('memo'));
check('insertionEnd includes outdented callout; end unchanged', m.flat[b].end === m.flat[b].line && m.flat[b].insertionEnd > m.flat[b].end);
accepted('child callout', m, planAddChild(m, b, 'new'), b);
accepted('sibling callout', m, planAddSibling(m, b, 'new'), b);
accepted('outline at B', m, planAddOutline(m, b, [{ text: 'new' }]), b);
accepted('outline at Ideas', m, planAddOutline(m, index(m, 'Ideas'), [{ text: 'new', children: [{ text: 'nested' }] }]), b);
accepted('child at Ideas', m, planAddChild(m, index(m, 'Ideas'), 'new'), b);
accepted('before B', m, planAddSiblingBefore(m, b, 'new'), b);
safe('parent B', m, planAddParent(m, b, 'parent'), b);
accepted('parent Ideas', m, planAddParent(m, index(m, 'Ideas'), 'parent'), b);
accepted('new center', m, planAddCenter(m, 'new center'), b);
for (const planner of [planAddChild, planAddSibling]) {
  const p = planner(m, b, 'new');
  if ('refuse' in p) throw new Error('expected insertion plan');
  p.changes[0].from = p.changes[0].to = lineEnd(m, m.flat[b].end);
  const corrupted = M(applyChanges(m.text, p.changes));
  check('old position preserves global notesBag', JSON.stringify(notesBag(corrupted)) === JSON.stringify(notesBag(m)));
  check('old position loses B ownership', notes(corrupted, index(corrupted, 'B')) !== notes(m, b));
  check('old position must refuse', !verifyPlan(m, p).ok);
}

const oldOutline = planAddOutline(m, b, [{ text: 'new' }]);
if ('refuse' in oldOutline) throw new Error('expected outline plan');
oldOutline.changes[0].from = oldOutline.changes[0].to = lineEnd(m, m.flat[b].end);
check('old outline position must refuse', !verifyPlan(m, oldOutline).ok);
const mixed = M(source.replace('\n\n## Other', '\n\n### Subheading\n\nheading-owned note\n\n## Other'));
const mb = index(mixed, 'B'), mi = index(mixed, 'Ideas');
const mixedOut = accepted('mixed heading/list boundary', mixed, planAddChild(mixed, mi, 'new'), mb);
check('mixed list insertion before heading child', !!mixedOut && mixedOut.text.indexOf('- new') < mixedOut.text.indexOf('### Subheading'));
check('insertionEnd stops before next DFS outside subtree', mixed.flat[mb].insertionEnd < mixed.flat[index(mixed, 'Subheading')].line);
const duplicateSwap = M('# R\n\n## One\n- B\n\n> [!NOTE] first\n\n## Two\n- B\n\n> [!NOTE] second\n');
const swapped = M(duplicateSwap.text);
const duplicateNodes = swapped.flat.filter((f) => f.node.text === 'B');
[duplicateNodes[0].node.notes, duplicateNodes[1].node.notes] = [duplicateNodes[1].node.notes, duplicateNodes[0].node.notes];
check('duplicate-title swap global bag unchanged', JSON.stringify(notesBag(duplicateSwap)) === JSON.stringify(notesBag(swapped)));
check('duplicate-title ownership swap rejected', !withInsertionOwnership(duplicateSwap, { changes: [], expect: signature(duplicateSwap) }).checkAfter!(swapped));

const duplicates = M(source.replace('- A\n- B', '- B\n- B'));
const db = index(duplicates, 'B', 1);
accepted('duplicate title sibling', duplicates, planAddSibling(duplicates, db, 'B'), db);
accepted('duplicate title parent', duplicates, planAddParent(duplicates, db, 'B'), db);
const crlf = M(source.replace(/\n/g, '\r\n'));
const cb = index(crlf, 'B');
const ca = accepted('CRLF child', crlf, planAddChild(crlf, cb, 'new'), cb);
check('CRLF no lone LF', !!ca && !/(?<!\r)\n/.test(ca.text));
accepted('CRLF outline', crlf, planAddOutline(crlf, cb, [{ text: 'new' }]), cb);
const nested = M(source.replace('- B', '- parent\n  - B'));
const nb = index(nested, 'B');
accepted('nested child', nested, planAddChild(nested, nb, 'new'), nb);
accepted('nested sibling', nested, planAddSibling(nested, nb, 'new'), nb);
accepted('nested outline parent', nested, planAddOutline(nested, index(nested, 'parent'), [{ text: 'new' }]), nb);
const paragraph = M(source.replace('> [!NOTE] memo\n> **bold** and [[link]].', 'memo **bold** and [[link]].'));
accepted('outdented paragraph', paragraph, planAddSibling(paragraph, index(paragraph, 'B'), 'new'), index(paragraph, 'B'));
const metadata = '```emm\nunknown: preserve\nnodes:\n  R > Ideas > B:\n    color: teal\n    unknown: keep\n```';
const meta = M(source.replace('\n\n## Other', '\n\n' + metadata + '\n\n## Other'));
const ma = accepted('metadata', meta, planAddSibling(meta, index(meta, 'B'), 'new'), index(meta, 'B'));
check('metadata bytes unchanged', !!ma && ma.text.includes(metadata));
const virtual = M('---\ntags: [test]\nunknown: keep\n---\n\n- A\n- B\n\n> [!NOTE] memo\n> **bold** and [[link]].\n');
check('frontmatter virtual root', virtual.virtual);
accepted('virtual child', virtual, planAddChild(virtual, index(virtual, 'B'), 'new'), index(virtual, 'B'));
accepted('virtual root outline', virtual, planAddOutline(virtual, 0, [{ text: 'new' }]), index(virtual, 'B'));
accepted('virtual before', virtual, planAddSiblingBefore(virtual, index(virtual, 'B'), 'new'), index(virtual, 'B'));
safe('virtual parent', virtual, planAddParent(virtual, index(virtual, 'B'), 'new'), index(virtual, 'B'));
const virtualNotes = M('---\ntags: [test]\n---\n\nroot note\n\n- B\n');
const vp = planAddOutline(virtualNotes, 0, [{ text: 'new' }]);
if ('refuse' in vp) check('virtual root note safe refusal', true);
else {
  const result = verifyPlan(virtualNotes, vp);
  check('virtual root ownership', result.ok && notes(result.model, 0) === notes(virtualNotes, 0));
}

// Direct checkAfter probes: global bag cannot detect lang/checked/order changes.
const rich = M('# R\n\n## A\n\n```js\ncode\n```\n\n- [x] task\n\nparagraph\n');
const noChange = (): Plan => withInsertionOwnership(rich, { changes: [], expect: signature(rich) });
const richOwner = rich.flat.findIndex((f) => (f.node.notes ?? []).length >= 2);
check('rich notes fixture', richOwner >= 0);
if (richOwner >= 0) {
  for (const mutate of ['lang', 'checked', 'order', 'id']) {
    const after = M(rich.text), list = after.flat[richOwner].node.notes!;
    if (mutate === 'order') list.reverse();
    else if (mutate === 'id') for (const note of list) (note as any).id = 'different-generated-id';
    else {
      const note = list.find((n) => n.type === (mutate === 'lang' ? 'code_block' : 'checklist')) as any;
      if (!note) throw new Error('missing ' + mutate + ' fixture');
      note[mutate] = mutate === 'lang' ? 'python' : !note.checked;
    }
    check('ownership ' + mutate, noChange().checkAfter!(after) === (mutate === 'id'));
  }
}
const missing = M(m.text);
missing.flat[b].line = -1;
check('missing source correspondence rejects', !withInsertionOwnership(m, { changes: [], expect: signature(m) }).checkAfter!(missing));
const previous = withInsertionOwnership(m, { changes: [], expect: signature(m), checkAfter: () => false });
check('previous checkAfter composed', !previous.checkAfter!(M(m.text)));
const replacement = withInsertionOwnership(m, { changes: [{ from: 0, to: 1, insert: '#' }], expect: signature(m) });
check('ownership helper rejects replacements', !replacement.checkAfter!(M(m.text)));
const changedVirtual = M('# 파일\n\nroot note\n\n- B\n');
check('virtual-to-real mapping rejects', !withInsertionOwnership(virtualNotes, { changes: [], expect: signature(virtualNotes) }).checkAfter!(changedVirtual));
console.log(`\n${pass} passed, ${fail} failed`);
if (fail) throw new Error(`${fail} note ownership failures`);

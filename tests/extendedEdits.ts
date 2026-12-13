// standalone: tools/esb/package/esbuild.exe tests/extendedEdits.ts --bundle --tsconfig=tsconfig.json --target=es2020 --platform=node --format=cjs --outfile=tests/.extendedEdits.cjs
// node --preserve-symlinks --preserve-symlinks-main tests/.extendedEdits.cjs
import { buildModel, applyChanges, notesBag, sigOf, signature, type Model } from '../src/model';
import { verifyPlan, type PlanResult } from '../src/edits';
import { planAddSiblingBefore, planAddParent, planAddCenter, planAddOutline, type OutlineItem } from '../src/extendedEdits';

let pass = 0, fail = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (ok) pass++; else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? '\n      ' + detail : ''}`);
}
const M = (text: string): Model => buildModel(text, '파일')!;
const idx = (m: Model, text: string) => m.flat.findIndex((f) => f.node.text === text);
function output(m: Model, p: PlanResult): string {
  if ('refuse' in p) return `REFUSE:${p.refuse}`;
  const v = verifyPlan(m, p);
  check('반환 계획은 재검증 성공', v.ok);
  check('모든 변경은 원문 위치의 삽입만', p.changes.every((c) => c.from === c.to && c.from >= 0 && c.to <= m.text.length));
  check('기존 원문은 삽입 구간을 제거하면 바이트 동일', (() => {
    let text = applyChanges(m.text, p.changes);
    for (const c of [...p.changes].sort((a, b) => a.from - b.from)) {
      const at = c.from;
      text = text.slice(0, at) + text.slice(at + c.insert.length);
    }
    return text === m.text;
  })());
  if (v.ok) check('노트 묶음 보존', JSON.stringify(notesBag(m)) === JSON.stringify(notesBag(v.model)));
  return v.ok ? v.text : 'VERIFY-FAIL';
}
function eq(name: string, got: string, want: string): void { check(name, got === want, `want ${JSON.stringify(want)} got ${JSON.stringify(got)}`); }
function refused(name: string, p: PlanResult, reason?: string): void { check(name, 'refuse' in p && (!reason || p.refuse === reason), JSON.stringify(p)); }

const source = '# R\n\n## A\n- one\n  - child\n- two\n\n## B\n';
const m = M(source);
eq('앞 목록 형제', output(m, planAddSiblingBefore(m, idx(m, 'one'), 'new')), source.replace('- one', '- new\n- one'));
eq('앞 heading 형제', output(m, planAddSiblingBefore(m, idx(m, 'B'), 'new')), source.replace('## B', '## new\n\n## B'));
eq('목록 부모는 subtree만 들여쓰기', output(m, planAddParent(m, idx(m, 'one'), 'parent')), source.replace('- one\n  - child', '- parent\n  - one\n    - child'));
eq('heading 부모와 subtree', output(m, planAddParent(m, idx(m, 'A'), 'parent')), source.replace('## A', '## parent\n\n### A'));
eq('중심 추가', output(m, planAddCenter(m, 'Second')), source + '\n# Second\n');
const outline: OutlineItem[] = [{ text: '2026', children: [{ text: '11월', children: [{ text: '14일' }, { text: '15일' }] }] }, { text: '2027' }];
const nested = '- 2026\n  - 11월\n    - 14일\n    - 15일\n- 2027';
eq('heading의 목록 뒤 nested outline', output(m, planAddOutline(m, idx(m, 'A'), outline)), source.replace('- two', '- two\n' + nested));
eq('heading 자식 앞에 목록 outline', output(m, planAddOutline(m, 0, [{ text: 'intro' }])), source.replace('## A', '- intro\n\n## A'));
eq('목록 선택의 자식 뒤 outline', output(m, planAddOutline(m, idx(m, 'one'), [{ text: 'next', children: [{ text: 'deep' }] }])), source.replace('  - child', '  - child\n  - next\n    - deep'));
const leaf = M('# R\n\n###### leaf\n');
eq('레벨 6 heading 아래 outline은 목록', output(leaf, planAddOutline(leaf, 1, [{ text: 'ok' }])), '# R\n\n###### leaf\n\n- ok\n');
refused('레벨 6 부모 삽입 거부', planAddParent(leaf, 1, 'bad'), 'depth');

const numbered = '# R\n\n1. first\n   - nested\n2. second\n';
const n = M(numbered);
eq('번호 앞 형제는 번호 재사용, 기존 번호 유지', output(n, planAddSiblingBefore(n, idx(n, '2. second'), 'before')), numbered.replace('2. second', '2. before\n2. second'));
eq('번호 부모와 3칸 들여쓰기', output(n, planAddParent(n, idx(n, '1. first'), 'parent')), numbered.replace('1. first\n   - nested', '1. parent\n   1. first\n      - nested'));
eq('번호목록 자식 outline', output(n, planAddOutline(n, idx(n, '2. second'), [{ text: 'kid' }])), numbered.replace('2. second', '2. second\n   - kid'));

const virtual = '---\ntags: [x]\nunknown: preserve\n---\n- apple\n  - red\n- pear\n';
const v = M(virtual);
check('virtual 원본', v.virtual);
eq('frontmatter virtual outline', output(v, planAddOutline(v, 0, [{ text: 'banana' }])), virtual.replace('- pear', '- pear\n- banana'));
eq('virtual의 실제 목록 앞 형제', output(v, planAddSiblingBefore(v, idx(v, 'pear'), 'before')), virtual.replace('- pear', '- before\n- pear'));
eq('virtual의 실제 목록 부모', output(v, planAddParent(v, idx(v, 'apple'), 'fruit')), virtual.replace('- apple\n  - red', '- fruit\n  - apple\n    - red'));
refused('virtual 중심 추가 거부', planAddCenter(v, 'new'), 'root');
refused('virtual 부모 거부', planAddParent(v, 0, 'new'), 'root');
refused('virtual 형제 거부', planAddSiblingBefore(v, 0, 'new'), 'root');

const fenced = '---\naliases: [R]\n---\n# R\n\n## A\n\n```alien\n# not heading\n~~~ mixed fence\nopaque: <keep>\n```\n\n### child\n\n> [!NOTE] preserve\n> exactly\n\n## B\n';
const f = M(fenced);
eq('unknown fence와 노트는 그대로, 실제 heading만 증가', output(f, planAddParent(f, idx(f, 'A'), 'parent')), fenced.replace('## A', '## parent\n\n### A').replace('### child', '#### child'));
eq('unknown fence와 노트 보존 outline', output(f, planAddOutline(f, idx(f, 'A'), [{ text: 'new' }])), fenced.replace('### child', '- new\n\n### child'));
const crlf = fenced.replace(/\n/g, '\r\n');
const c = M(crlf);
eq('CRLF 부모 삽입', output(c, planAddParent(c, idx(c, 'A'), 'parent')), crlf.replace('## A', '## parent\r\n\r\n### A').replace('### child', '#### child'));
eq('CRLF nested outline', output(c, planAddOutline(c, idx(c, 'A'), outline)), crlf.replace('### child', nested.replace(/\n/g, '\r\n') + '\r\n\r\n### child'));

const multiple = '# First\n\n## a\n\n# Second\n\n## b\n';
const mm = M(multiple);
eq('다중중심 마지막에 추가', output(mm, planAddCenter(mm, 'Third')), multiple + '\n# Third\n');
eq('다중중심 선택 subtree만 부모 삽입', output(mm, planAddParent(mm, idx(mm, 'a'), 'p')), multiple.replace('## a', '## p\n\n### a'));
refused('실제 중심 부모 거부', planAddParent(mm, 0, 'bad'), 'root');

const styled = M('# R\n\n```emm\nunknown: untouched\nnodes:\n  R > A:\n    color: teal\n    unknown: preserved\n```\n\n## A\n');
refused('스타일 경로 이동이 필요한 부모 거부', planAddParent(styled, idx(styled, 'A'), 'p'), 'kind');
const styledOut = output(styled, planAddOutline(styled, idx(styled, 'A'), [{ text: 'new' }]));
check('emm unknown 속성 원문 유지', styledOut.startsWith(styled.text.slice(0, styled.text.length - 1)));
refused('readonly 거부', planAddOutline({ ...m, editable: false }, 0, [{ text: 'new' }]), 'readonly');
refused('잘못된 index 거부', planAddParent(m, -1, 'new'), 'kind');
refused('빈 outline 거부', planAddOutline(m, 0, []), 'nochange');
refused('제목 줄 주입 거부', planAddCenter(m, 'new\n# injected'), 'kind');
refused('제목 501자 거부', planAddSiblingBefore(m, 1, 'x'.repeat(501)), 'kind');
refused('빈 제목 거부', planAddParent(m, 1, '  '), 'kind');
refused('outline 텍스트 501자 거부', planAddOutline(m, 0, [{ text: 'x'.repeat(501) }]), 'kind');
refused('outline 501노드 거부', planAddOutline(m, 0, Array.from({ length: 501 }, () => ({ text: 'x' }))), 'kind');
refused('outline children 비배열 거부', planAddOutline(m, 0, [{ text: 'x', children: 'bad' as unknown as OutlineItem[] }]), 'kind');
const cycle: OutlineItem = { text: 'cycle' }; cycle.children = [cycle];
refused('순환 outline 거부', planAddOutline(m, 0, [cycle]), 'kind');
let deep: OutlineItem = { text: 'bottom' };
for (let k = 0; k < 12; k++) deep = { text: 'level' + k, children: [deep] };
refused('outline 13단계 거부', planAddOutline(m, 0, [deep]), 'depth');
const unclosed = M('# R\n\n```alien\nopaque\n');
refused('닫히지 않은 fence 뒤 중심은 재검증 거부', planAddCenter(unclosed, 'new'), 'verify');
refused('체크리스트 노트로 해석되는 요청 거부', planAddOutline(m, 0, [{ text: '[ ] task' }]), 'verify');

const independent = planAddOutline(m, idx(m, 'one'), [{ text: 'new', children: [{ text: 'deep' }] }]);
if (!('refuse' in independent)) {
  const expected = signature(m);
  expected.splice(idx(m, 'two'), 0, sigOf(3, { text: 'new' }), sigOf(4, { text: 'deep' }));
  check('expect는 원본 구조 + 요청된 깊이/글자', JSON.stringify(independent.expect) === JSON.stringify(expected));
  const bad = { ...independent, changes: independent.changes.map((change) => ({ ...change, insert: change.insert.replace('new', 'tampered') })) };
  check('candidate 텍스트 변조는 독립 expect로 차단', !verifyPlan(m, bad).ok);
  const wrongDepth = { ...independent, changes: independent.changes.map((change) => ({ ...change, insert: change.insert.replace('    - deep', '  - deep') })) };
  check('candidate 깊이 변조 차단', !verifyPlan(m, wrongDepth).ok);
} else check('독립 expect 시험 계획 생성', false, independent.refuse);

const limits = M('# R\n');
const maxItems = Array.from({ length: 500 }, (_, k) => ({ text: `item ${k}` }));
const maxPlan = planAddOutline(limits, 0, maxItems);
check('500개 outline 허용', !('refuse' in maxPlan) && maxPlan.expect?.length === 501);
const maxTitle = planAddCenter(limits, 'x'.repeat(500));
check('제목 500자 허용', !('refuse' in maxTitle));
let depth12: OutlineItem = { text: 'level12' };
for (let k = 11; k >= 1; k--) depth12 = { text: `level${k}`, children: [depth12] };
const depthPlan = planAddOutline(limits, 0, [depth12]);
check('최종 depth 12 허용', !('refuse' in depthPlan) && depthPlan.expect?.[depthPlan.expect.length - 1] === sigOf(12, { text: 'level12' }));
refused('기존 depth + 신규 depth 초과 거부', planAddOutline(m, idx(m, 'one'), [depth12]), 'depth');
const listNotes = '# R\n\n- item\n  ```alien\n  # literal\n  payload: unchanged\n  ```\n- next\n';
const ln = M(listNotes);
// 현재 파서는 2칸 fence를 4칸으로 들여쓰면 노트 해석이 달라진다. 원문을 고쳐 맞추지 말고 거부.
refused('목록 펜스 재해석이 달라지는 부모 삽입은 안전 거부', planAddParent(ln, idx(ln, 'item'), 'p'), 'verify');
const plain = M('plain note\n');
eq('본문만 있는 virtual outline', output(plain, planAddOutline(plain, 0, [{ text: 'kid' }])), 'plain note\n- kid\n');
const noFinal = M('# R');
eq('마지막 개행 없는 중심 추가', output(noFinal, planAddCenter(noFinal, 'next')), '# R\n\n# next\n');
const immutableBefore = JSON.stringify({ text: m.text, flat: m.flat, items: outline });
planAddOutline(m, idx(m, 'A'), outline);
planAddParent(m, idx(m, 'one'), 'p');
check('입력 모델·outline 불변', immutableBefore === JSON.stringify({ text: m.text, flat: m.flat, items: outline }));
const fencedPlan = planAddParent(f, idx(f, 'A'), 'p');
if (!('refuse' in fencedPlan)) {
  const where = fenced.indexOf('opaque:');
  const tampered = { ...fencedPlan, changes: [...fencedPlan.changes, { from: where, to: where, insert: 'changed ' }] };
  check('노트 글자 변조 차단', !verifyPlan(f, tampered).ok);
}
console.log(`\n${pass} PASS / ${fail} FAIL`);
if (fail) (globalThis as { process?: { exitCode?: number } }).process!.exitCode = 1;

// edits.ts — 2·3단계 핵심 시험: 맵에서 고친 것이 '바뀐 줄만' 원문에 쓰이는가.
import { buildModel, applyChanges, type Model } from '../src/model';
import {
  planRename, planAddChild, planAddSibling, planDelete, planMove, planReorder,
  planStyle, planAttachStyle, planFollowRenames, verifyPlan, type PlanResult,
} from '../src/edits';

let pass = 0, fail = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (ok) pass++; else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? '\n      ' + detail.replace(/\n/g, '\n      ') : ''}`);
}
const M = (t: string, title = 'note'): Model => buildModel(t, title)!;
const idx = (m: Model, text: string) => m.flat.findIndex((f) => f.node.text === text);
function run(m: Model, p: PlanResult): string | null {
  if ('refuse' in p) return `REFUSE:${p.refuse}`;
  const v = verifyPlan(m, p);
  return v.ok ? v.text : 'VERIFY-FAIL';
}
function eq(name: string, got: string | null, want: string): void {
  check(name, got === want, `want:\n${JSON.stringify(want)}\ngot:\n${JSON.stringify(got)}`);
}

const A = `# 프로젝트 계획

## 1단계 기획
- 요구사항 조사
- 경쟁사 분석
  - [[Mappy]] 비교

## 2단계 개발
- 화면 만들기

> [!NOTE] 메모
> 콜아웃은 그대로

## 3단계 공개
`;

const a = M(A);
check('줄 위치: 중심 0줄', a.flat[0].line === 0 && a.flat[0].kind === 'heading');
check('줄 위치: "1단계 기획" 2줄', a.flat[idx(a, '1단계 기획')].line === 2);
check('줄 위치: "경쟁사 분석" 4줄, 목록', a.flat[idx(a, '경쟁사 분석')].line === 4 && a.flat[idx(a, '경쟁사 분석')].kind === 'list');
check('편집 가능', a.editable, String(a.reason));

eq('이름 바꾸기 — 그 글자만', run(a, planRename(a, idx(a, '경쟁사 분석'), '시장 분석')), A.replace('- 경쟁사 분석', '- 시장 분석'));
eq('하위 추가 — 목록 자식 맨 뒤', run(a, planAddChild(a, idx(a, '1단계 기획'), '새 항목')), A.replace('  - [[Mappy]] 비교\n', '  - [[Mappy]] 비교\n- 새 항목\n'));
eq('같은 줄 추가 — 바로 뒤', run(a, planAddSibling(a, idx(a, '요구사항 조사'), '일정 짜기')), A.replace('- 요구사항 조사\n', '- 요구사항 조사\n- 일정 짜기\n'));
eq('목록 항목의 하위 추가 — 들여쓰기', run(a, planAddChild(a, idx(a, '요구사항 조사'), '인터뷰')), A.replace('- 요구사항 조사\n', '- 요구사항 조사\n  - 인터뷰\n'));
eq('중심에 하위 추가 — ## 견출 맨 뒤', run(a, planAddChild(a, 0, '4단계 운영')), A.replace('## 3단계 공개\n', '## 3단계 공개\n\n## 4단계 운영\n'));
eq('삭제 — 그 노드와 하위 줄만', run(a, planDelete(a, idx(a, '경쟁사 분석'))), A.replace('- 경쟁사 분석\n  - [[Mappy]] 비교\n', ''));
eq('견출 삭제 — 노트(콜아웃)까지 그 절 전체', run(a, planDelete(a, idx(a, '2단계 개발'))), A.replace('## 2단계 개발\n- 화면 만들기\n\n> [!NOTE] 메모\n> 콜아웃은 그대로\n\n', ''));
{
  const leaf = '화면 만들기', callout = '[!NOTE] 메모\n콜아웃은 그대로';
  const beforePath = '프로젝트 계획 > 2단계 개발 > ' + leaf;
  const afterPath = '프로젝트 계획 > 1단계 기획 > ' + leaf;
  const got = run(a, planMove(a, idx(a, leaf), idx(a, '1단계 기획')));
  const expected = A.replace('- 화면 만들기\n\n> [!NOTE] 메모\n> 콜아웃은 그대로\n', '')
    .replace('  - [[Mappy]] 비교\n', '  - [[Mappy]] 비교\n- 화면 만들기\n\n  > [!NOTE] 메모\n  > 콜아웃은 그대로\n');
  eq('콜아웃 동반 이동: 이동 범위 밖의 원문은 그대로', got, expected);
  const after = got && buildModel(got, a.title);
  const owners = (m: Model) => m.flat.flatMap(f => (f.node.notes ?? []).map(n => [f.path, n.type, n.text]));
  check('원래 항목이 이동 전후 같은 종류와 본문의 유일한 소유자', !!after &&
    JSON.stringify(owners(a)) === JSON.stringify([[beforePath, 'paragraph', callout]]) &&
    JSON.stringify(owners(after)) === JSON.stringify([[afterPath, 'paragraph', callout]]));
  const otherPaths = (m: Model, movedPath: string) => m.flat.filter(f => f.path !== movedPath).map(f => f.path);
  check('원본 입력과 다른 노드 경로·순서 보존', !!after && a.text === A &&
    JSON.stringify(otherPaths(a, beforePath)) === JSON.stringify(otherPaths(after, afterPath)));
}
eq('순서 바꾸기 — 견출 위로', run(a, planReorder(a, idx(a, '3단계 공개'), -1)),
  A.replace('## 2단계 개발\n', '## 3단계 공개\n\n## 2단계 개발\n').replace('> 콜아웃은 그대로\n\n## 3단계 공개\n', '> 콜아웃은 그대로\n'));
check('중심 삭제는 거부', run(a, planDelete(a, 0)) === 'REFUSE:root');
check('자기 하위로 옮기기는 거부', run(a, planMove(a, idx(a, '1단계 기획'), idx(a, '경쟁사 분석'))) === 'REFUSE:cycle');

// 머리말 · 목록만 있는 노트
const B = `---\ntags: [x]\n---\n- 사과\n  - 빨강\n- 바나나\n`;
const b = M(B, '과일');
check('목록만 노트: 가상 중심', b.virtual && b.flat[0].kind === 'virtual' && b.flat[0].node.text === '과일');
check('목록만 노트: "바나나" 5줄', b.flat[idx(b, '바나나')].line === 5);
eq('목록만 노트: 중심에 하위 추가', run(b, planAddChild(b, 0, '포도')), B.replace('- 바나나\n', '- 바나나\n- 포도\n'));
eq('목록만 노트: 이름 바꾸기', run(b, planRename(b, idx(b, '빨강'), '초록')), B.replace('  - 빨강', '  - 초록'));
check('가상 중심 이름 바꾸기는 거부', run(b, planRename(b, 0, 'x')) === 'REFUSE:root');

// CRLF 파일은 CRLF 로
const C = A.replace(/\n/g, '\r\n');
const c = M(C);
eq('CRLF: 같은 줄 추가도 CRLF', run(c, planAddSibling(c, idx(c, '요구사항 조사'), '일정')), C.replace('- 요구사항 조사\r\n', '- 요구사항 조사\r\n- 일정\r\n'));

// 순번 목록
const D = `# 절차\n\n1. 준비\n2. 실행\n`;
const d = M(D);
eq('순번 목록: 다음 번호로', run(d, planAddSibling(d, idx(d, '2. 실행'), '정리')), D.replace('2. 실행\n', '2. 실행\n3. 정리\n'));

// ── 3단계: 스타일 (emm 블록 nodes:) ──
const s1 = run(a, planStyle(a, idx(a, '1단계 기획'), { color: 'teal' }));
eq('색 — emm 블록을 새로 만들어 첫 견출 아래에', s1,
  A.replace('# 프로젝트 계획\n', '# 프로젝트 계획\n\n```emm\nnodes:\n  프로젝트 계획 > 1단계 기획:\n    color: teal\n```\n'));
const a2 = M(s1!);
check('색 — 다시 읽으면 스타일이 붙어 있다', a2.styles.get('프로젝트 계획 > 1단계 기획')?.color === 'teal');
check('색 — 노드 구조는 그대로', a2.flat.length === a.flat.length);
const s2 = run(a2, planStyle(a2, idx(a2, '2단계 개발'), { collapsed: true }));
check('접힘 — 같은 nodes: 칸에 추가', !!s2 && s2.includes('  프로젝트 계획 > 2단계 개발:\n    collapsed: true') && s2.includes('    color: teal'), s2 ?? '');
const a3 = M(s2!);
const s3 = run(a3, planRename(a3, idx(a3, '1단계 기획'), '1단계 요구 정리'));
check('맵에서 이름 바꾸기 — 스타일 주소도 같이', !!s3 && s3.includes('## 1단계 요구 정리') && s3.includes('  프로젝트 계획 > 1단계 요구 정리:\n    color: teal') && !s3.includes('> 1단계 기획:'), s3 ?? '');
const s4 = run(a3, planDelete(a3, idx(a3, '2단계 개발')));
check('삭제 — 그 노드 스타일 칸도 치움', !!s4 && !s4.includes('2단계 개발'), s4 ?? '');

// 글에서 제목을 고치면 → 따라 고치기
const typed = s2!.replace('## 1단계 기획', '## 1단계 요구 정리');
const t1 = M(typed);
check('글에서 고침 → 스타일이 떨어진 상태', !t1.styles.has('프로젝트 계획 > 1단계 요구 정리') && t1.styles.has('프로젝트 계획 > 1단계 기획'));
const fol = planFollowRenames(a3, t1);
const fixed = fol && !('refuse' in fol) ? verifyPlan(t1, fol) : null;
check('글에서 고침 → 주소를 따라 고침', !!fixed && fixed.ok && fixed.model.styles.get('프로젝트 계획 > 1단계 요구 정리')?.color === 'teal');

// 끊긴 스타일 다시 붙이기
const orphan = planAttachStyle(t1, idx(t1, '1단계 요구 정리'), '프로젝트 계획 > 1단계 기획');
const oo = !('refuse' in orphan) ? verifyPlan(t1, orphan) : null;
check('끊긴 스타일 → 골라서 다시 붙이기', !!oo && oo.ok && oo.model.styles.get('프로젝트 계획 > 1단계 요구 정리')?.color === 'teal' && !oo.model.styles.has('프로젝트 계획 > 1단계 기획'));

// 확인 장치: 들여쓰기가 덜 된 줄이 섞인 목록은 옮기지 않는다
const E = `# r\n\n## A\n- a1\n  - a2\n## B\n- b1\n`;
const e = M(E);
check('옮기기 — 목록을 다른 견출 아래로', run(e, planMove(e, idx(e, 'a1'), idx(e, 'B'))) === E.replace('- a1\n  - a2\n', '').replace('- b1\n', '- b1\n- a1\n  - a2\n'), run(e, planMove(e, idx(e, 'a1'), idx(e, 'B'))) ?? '');

// 바뀌지 않은 줄은 바이트 그대로
const out = run(a, planRename(a, idx(a, '화면 만들기'), 'UI'))!;
const diffLines = out.split('\n').filter((l, k) => l !== A.split('\n')[k]);
check('바뀌지 않은 줄은 그대로 (한 줄만 다름)', diffLines.length === 1 && diffLines[0] === '- UI');

console.log(`\n${pass} PASS / ${fail} FAIL`);
if (fail) (globalThis as { process?: { exitCode?: number } }).process!.exitCode = 1;
void applyChanges;

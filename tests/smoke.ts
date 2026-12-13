// smoke.ts — Obsidian 없이 해석·배치만 시험한다 (node 로 실행되는 번들로 빌드).
// 실행: build.ps1 test

import { buildLayout, displayText } from '../src/render';
import { buildModel } from '../src/model';

let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
}

// ① 견출 + 목록
const A = `# 프로젝트 계획

## 1단계 기획
- 요구사항 조사
- 경쟁사 분석

## 2단계 개발
- 화면 만들기
`;
const a = buildLayout(A, 'note', 'radial-bidirectional');
check('견출+목록 → 노드 6개', a?.nodes.length === 6, `got ${a?.nodes.length}`);
check('중심은 "프로젝트 계획"', a?.nodes[0].text === '프로젝트 계획' && a?.nodes[0].depth === 0);
check('모든 노드에 크기·좌표', !!a && a.nodes.every((n) => n.w > 0 && n.h > 0 && Number.isFinite(n.x) && Number.isFinite(n.y)));

// ② 머리말(front matter)은 노드가 되지 않는다
const B = `---\ntags: [ai]\ntitle: 테스트\n---\n\n# 루트\n\n## 가지\n`;
const b = buildLayout(B, 'note', 'radial-bidirectional');
check('머리말 → 가짜 노드 없음', b?.nodes.length === 2 && b.nodes[0].text === '루트', `got ${b?.nodes.map((n) => n.text).join('|')}`);

// ③ 목록만 있는 노트 (제목 없음)
const C = `- 사과\n  - 빨강\n- 바나나\n`;
const c = buildLayout(C, '과일', 'radial-bidirectional');
check('목록만 → 파일 이름이 중심 하나', !!c && c.nodes.filter((n) => n.depth === 0).length === 1 && c.nodes[0].text === '과일' && c.nodes.length === 4,
  `got ${c ? c.nodes.map((n) => `${n.depth}:${n.text}`).join('|') : 'null'}`);
const c2 = buildLayout(`---\ntags: [x]\n---\n- 사과\n- 배\n`, '과일', 'tree-right');
check('머리말 + 목록만 → 중심 하나', !!c2 && c2.nodes[0].text === '과일' && c2.nodes.length === 3, `got ${c2?.nodes.map((n) => n.text).join('|')}`);
{
  const m = buildModel(C, '과일')!;
  const f = m.flat.find((x) => x.node.text === '바나나')!;
  check('목록만 노트도 원문 줄 (가상 제목 영향 없음)', f.line === 2, `got ${f.line}`);
}

// ④ Obsidian 문법은 글자로 남는다
const D = `# 노트\n\n## [[다른 노트|별칭]] 보기\n- ==중요== 항목 #태그\n`;
const d = buildLayout(D, 'note', 'radial-bidirectional');
check('위키링크 원문 보존', !!d?.nodes.find((n) => n.text.includes('[[다른 노트|별칭]]')));
check('화면 글자는 별칭으로', displayText('[[다른 노트|별칭]] 보기') === '별칭 보기');

// ⑤ 배치 종류 전부 계산된다
for (const L of ['radial-bidirectional', 'radial-right', 'tree-right', 'tree-down', 'hierarchy-right', 'process-tree-right', 'timeline'] as const) {
  const r = buildLayout(A, 'note', L);
  check(`배치 ${L}`, !!r && r.nodes.length === 6);
}

// ⑥ 노드 → 원문 줄
{
  const m = buildModel(A, 'note')!;
  const f = m.flat.find((x) => x.node.text === '경쟁사 분석')!;
  check('노드 → 원문 줄 (파서가 남긴 줄 번호)', f.line === 4, `got ${f.line}`);
}

// ⑦ 큰 노트 성능 (노드 약 2,000개)
let big = '# 큰 노트\n';
for (let i = 0; i < 40; i++) {
  big += `\n## 가지 ${i}\n`;
  for (let j = 0; j < 12; j++) {
    big += `- 항목 ${i}-${j}\n`;
    for (let k = 0; k < 3; k++) big += `  - 하위 ${i}-${j}-${k}\n`;
  }
}
const t0 = Date.now();
const g = buildLayout(big, 'big', 'radial-bidirectional');
const ms = Date.now() - t0;
check(`큰 노트 노드 ${g?.nodes.length}개 해석+배치`, !!g && g.nodes.length > 1900, `${ms}ms`);

console.log(`\n${pass} PASS / ${fail} FAIL`);
if (fail) (globalThis as { process?: { exitCode?: number } }).process!.exitCode = 1;

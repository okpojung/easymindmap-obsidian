// harness.ts — Obsidian 없이 '왼쪽 글 / 오른쪽 맵' 을 흉내 내 시험한다.
// 플러그인과 같은 controller·쓰기 규칙을 쓴다: 쓰기 전에 원문이 기대와 같은지 확인하고,
// 바뀐 범위만 적용한다. 글이 바뀌면 100ms 모았다가 맵을 다시 그린다.

import { MapController, type Host } from '../src/controller';
import { applyChanges } from '../src/model';
import { MapRenderer } from '../src/render';
import { createIn } from '../src/domFactory';

const SAMPLE = `# 프로젝트 계획

## 1단계 기획
- 요구사항 조사
- 경쟁사 분석
  - [[Mappy]] · gogoga 비교

## 2단계 개발
- 화면 만들기
- ==파서 원문 위치== 추가

> [!NOTE] 메모
> 콜아웃은 이 절의 노트

## 3단계 공개
- 공식 목록 등록
`;

declare global {
  interface Window {
    emmHarness: { writes: number; notices: string[]; ctl: MapController; text: () => string; setText: (t: string) => void };
  }
}

const left = document.getElementById('editor') as HTMLTextAreaElement;
const right = document.getElementById('map') as HTMLElement;
left.value = SAMPLE;
const notices: string[] = [];
let writes = 0;

const host: Host = {
  lang: 'ko',
  title: () => '테스트 노트',
  async write(expected, next, changes) {
    if (left.value !== expected) return 'conflict';
    const out = applyChanges(left.value, changes);
    if (out !== next) return 'conflict';
    left.value = out;
    writes++;
    return 'ok';
  },
  jump: (line) => {
    const lines = left.value.split('\n');
    const pos = lines.slice(0, line).reduce((a, l) => a + l.length + 1, 0);
    left.focus();
    left.setSelectionRange(pos, pos + (lines[line]?.length ?? 0));
  },
  renderMarkdown: (el, md) => {
    const pre = createIn(document, 'pre');
    pre.textContent = md;
    el.appendChild(pre);
  },
  notice: (m) => {
    notices.push(m);
    const n = document.getElementById('notice');
    if (n) n.textContent = m;
  },
};

const ctl = new MapController(right, host);
ctl.setText(left.value);
let timer = 0;
left.addEventListener('input', () => {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => ctl.setText(left.value), 100);
});

// 노트 안 맵(코드블록) 미리보기
const embed = document.getElementById('embed');
if (embed) new MapRenderer(embed, { lang: 'ko', compact: true }).renderText('# 작은 맵\n- 하나\n- 둘\n  - 둘의 하위', '작은 맵');

window.emmHarness = {
  get writes() { return writes; },
  notices,
  ctl,
  text: () => left.value,
  setText: (t: string) => { left.value = t; ctl.setText(t); },
} as never;

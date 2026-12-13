import { MapController } from '../src/controller';
import { buildModel } from '../src/model';
import { planRename } from '../src/edits';

const original = '# 시험\n\n- 원래\n';
let passed = 0;
function check(ok: boolean, label: string): void {
  if (!ok) throw new Error(label);
  passed++;
  console.log(`PASS  ${label}`);
}
function fixture(editor = false) {
  let text = original, native = editor, conflict = false, undoCalls = 0, redoCalls = 0;
  // DOM renderer 없이 실제 controller의 기록·검증·쓰기 로직을 시험한다.
  const ctl: any = Object.create(MapController.prototype);
  Object.assign(ctl, {
    model: buildModel(text, '시험'), layout: 'radial-bidirectional',
    selectedPath: null, selectedIdx: null, hist: [], redoStack: [],
    followBase: null, followTimer: 0, busy: false, historyMode: null,
    renderer: { focus() {}, startEdit() {} }, render() {},
    host: {
      lang: 'ko', title: () => '시험',
      hasEditorHistory: () => native,
      undo: () => { undoCalls++; return native; },
      redo: () => { redoCalls++; return native; },
      write: async (expected: string, next: string) => {
        if (conflict || expected !== text) return 'conflict';
        text = next; return 'ok';
      },
      notice() {}, jump() {}, renderMarkdown() {},
    },
  });
  return {
    ctl, text: () => text, calls: () => ({ undoCalls, redoCalls }),
    native: (v: boolean) => { native = v; },
    conflict: () => { conflict = true; },
    external: (v: string) => { text = v; ctl.setText(v); },
    rename: (s: string) => ctl.runPlan(planRename(ctl.model, 1, s)),
  };
}
async function main() {
  const a = fixture();
  await a.rename('수정');
  check(a.text().includes('- 수정'), '맵 단독 쓰기 성공');
  await a.ctl.undo();
  check(a.text() === original && a.calls().undoCalls === 0, 'undo 함수가 있어도 편집창 없으면 로컬 되돌리기');
  await a.ctl.redo();
  check(a.text().includes('- 수정'), '맵 단독 다시 실행');
  await a.rename('두 번째'); await a.ctl.undo(); await a.ctl.undo();
  check(a.text() === original, '맵 단독 연속 두 번 되돌리기');

  const b = fixture(); await b.rename('로컬'); b.native(true); await b.ctl.undo();
  check(b.calls().undoCalls === 1 && b.text().includes('- 로컬'), '편집창 열면 네이티브 기록에만 위임');
  b.native(false); await b.ctl.undo();
  check(b.text().includes('- 로컬'), '편집창 닫은 뒤 오래된 로컬 기록 재사용 금지');

  const d = fixture(true); await d.rename('편집기'); d.native(false); await d.ctl.undo();
  check(d.text().includes('- 편집기'), '편집기 쓰기를 로컬 기록으로 중복 저장하지 않음');
  await d.rename('새 로컬'); await d.ctl.undo();
  check(d.text().includes('- 편집기'), '편집창 닫은 뒤 새 맵 편집은 되돌릴 수 있음');

  const e = fixture(); await e.rename('수정'); e.external(original.replace('원래', '외부')); await e.ctl.undo();
  check(e.text().includes('- 외부'), '외부 변경 후 낡은 기록으로 덮어쓰지 않음');
  const f = fixture(); f.conflict(); await f.rename('거부');
  check(f.text() === original && f.ctl.hist.length === 0, '쓰기 충돌은 기록을 추가하지 않음');

  const g = fixture(); await g.rename('수정'); await g.ctl.undo(); g.native(true); await g.ctl.redo(); g.native(false); await g.ctl.redo();
  check(g.calls().redoCalls === 1 && g.text() === original, '경로 전환 뒤 낡은 redo 기록 재사용 금지');
  console.log(`${passed} history PASS / 0 FAIL`);
}
declare const process: { exitCode?: number };
main().catch(e => { console.error(e); process.exitCode = 1; });

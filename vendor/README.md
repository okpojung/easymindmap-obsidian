# vendor — 공개 코어에서 가져온 코드

출처: https://github.com/okpojung/easymindmap (Apache-2.0), main `4ff4cc1` (2026-10-22)

- `emm-parser/` ← `packages/emm-parser/src/`
- `frontend/` ← `apps/frontend/src/` 중 배치 계산(LayoutEngine)이 쓰는 파일만

`@/i18n` 과 `@/stores/linkedMapStore` 는 `src/stubs/` 의 대체물로 바꿔 끼운다(tsconfig paths).

## 패치 (공개 코어에 올릴 후보)

| 파일 | 무엇 | 왜 |
|---|---|---|
| `emm-parser/parse.ts` | 선택 옵션 `sourceLines: true` 일 때만 노드마다 `_srcLine`(머리말 뒤 본문 기준 0부터 센 원문 줄 번호)을 남긴다. `[obsidian-plugin patch]` 표시 11곳 | 맵에서 고칠 때 **바뀐 범위만** 쓰려면 노드가 원문 몇째 줄인지 알아야 한다 (설계 30번 §6.5). 출력의 다른 값은 바뀌지 않는다 |

## 2026-11-14 재확인

공개 main `4b3090fcccf62c5e0d51daa232fcb9930e669785`와 Git blob SHA를 대조했다.
34개 vendor 소스 중 32개가 동일하다. `packages/emm-parser`와 레이아웃 파일은 기준 main 이후 바뀌지 않았다.

- `emm-parser/parse.ts`: 위 `sourceLines` 패치. 초안 PR #670 head `50db8a1`의 파서와 실행 코드는 같고 패치 표시 주석만 다르다.
- `frontend/editor/node-renderer/nodeContent.ts`: 최신 코어는 파일·미디어 ContentItem에 `id`를 전달한다. 이 vendor에는 아직 반영하지 않았다. 이번 작업은 실제 Obsidian 검증과 앱에서 발견한 두 문제 수정에 한정했다.

## 2026-11-14 UI 확장 시 추가

- `frontend/utils/koreanHolidays.ts`를 코어의 `apps/frontend/src/utils/koreanHolidays.ts`에서 가져왔다. 달력 노드의 공휴일 표시용이다. 최신 UI 작업 폴더의 같은 파일과 SHA-256이 일치함을 확인했다.
- 노드 모양·레벨 글꼴·배치 설정은 기존 vendor의 공개 설정 함수를 연결했다. 기존 parser/layout 소스 전체를 새 코어로 교체한 것은 아니다.
- 메뉴 호환 작업의 최종 UI 기준은 담당 작업에서 전달받은 core `a09c795386db35f18fe16919131f31c66e169910`이다. 앞의 34개 blob 대조는 당시 공개 main에 대한 기록이며, 새 기준의 모든 소스를 대조했다는 뜻이 아니다.

# 캘린더 메뉴 동일화 (Core 0f7f13ca 기준) — 2026-12-14

## 바뀐 것
- `[첨부 추가]`(플러그인에서는 "노트 추가" 단추) 메뉴 **맨 아래**에 `캘린더 추가…` 항목을 넣고, `[+]` 메뉴의 "달력 노드 추가…"는 뺐다(코어와 같은 위치). 노드 우클릭 메뉴의 항목은 그대로 둔다.
- 달력 대화상자를 코어 2026-12-13 설계로 교체: 단위 주(월~일)/월(YYYY/MM)/분기/반기/1년, 날짜·년도·분기·반기 입력, 노드/표 모드, 각 달 아래 주·날짜 노드 선택, 주 시작 요일(월/일), 미리보기·공휴일 안내.
- `vendor/emm-ui/utils/calendarNodes.ts`를 코어 0f7f13ca 판으로 교체(import 경로만 vendor 식), `vendor/emm-ui/i18n/dict/editor.ts`의 `editor.calendar.*`·`editor.toolbar.addCalendar*` 키를 코어와 맞춤(4개 언어).
- 호스트 계약은 그대로: 쓰기는 `onOutline`/`onTable` 한 번(원문 기대값 확인 뒤 범위 쓰기).

## 호스트 제한(가짜 성공 금지)
- 분기·반기·1년의 **표 모드**(달마다 "YYYY/MM + 달력 표" 노드 묶음, 코어 `monthTableOutline`)는 이 플러그인의 원문 쓰기 계획(`planOriginalOutline`)이 표 본문을 가진 노드 묶음을 아직 지원하지 않아 **선택 불가**로 두고 이유를 보여 준다. 월 단위 표와 노드 모드는 된다.

## 변경 파일
- `src/emm-chrome/AttachmentMenu.tsx` (onCalendar · `attachment-add-calendar` · 사유 정책), `src/emm-chrome/Chrome.tsx`, `src/editorChrome.ts`, `src/render.ts`
- `vendor/emm-ui/editor/dialogs/CalendarNodeDialog.tsx`, `vendor/emm-ui/utils/calendarNodes.ts`, `vendor/emm-ui/i18n/dict/editor.ts`
- `tests/attachmentMenuV03.ts` (캘린더 항목·[+] 메뉴 제거 계약 추가), `manifest.json`/`versions.json` 0.1.1
- 변경 전 백업: `obsidian-work/backup-calendar-parity-20261214/`

## 검증
- strict TypeScript 진단 0(obsidian.d.ts 경로 연결), 회귀 스위트 61개 통과(`build.ps1 test`), 빌드 `main.js` 생성.
- 브라우저 하네스(`harness/v03.html`): 노드 선택 → 노트 추가 메뉴 맨 아래 `캘린더 추가…` → 대화상자(단위 선택) → 확인 → 원문에 `[50주] …` 주 노드와 날짜 7개, 토·일 `text-color` emm 블록 기록 확인.
- 시험 보관함 `obsidian-test-vault/.obsidian/plugins/easymindmap`에 main.js·manifest·styles 복사(사용자 실제 보관함은 건드리지 않음). 실제 Obsidian 앱 안 동작은 재실행 뒤 확인 필요.

## 이번 묶음에서 플러그인에 해당 없음
- 맵 바탕(색·무늬): 코어는 `settings.canvas`를 문서 JSON/HTML 뷰어에만 저장하고 `.md`(emm 선언)에는 쓰지 않는다 → 노트 파일 기반 플러그인에 지속 저장 수단이 없어 보류. emm 블록에 `canvas:` 를 넣는 사양이 정해지면 그때 함께.
- 색 창 재구성·AI 패널·기록·노드 편집 붙여넣기 메뉴·되돌리기 카운터: 플러그인은 Obsidian 편집기와 자체 SVG 렌더러를 쓰므로 해당 없음.

# EasyMindMap for Obsidian

View and edit the current Markdown note as an **EasyMindMap** mind map beside the editor.

**The single `.md` note is the only source of truth.** Headings and list items become nodes, edits made on the map are written back to the same note as minimal text changes, and nothing is copied to a separate map file or server. Unknown Markdown syntax is left untouched.

## Highlights

- **Same-file editing** — rename, add child/sibling/parent nodes, multi-add from an indented outline, delete, reorder (Alt+↑/↓), drag to move, collapse/expand. Every change is a normal text edit in your note, so Obsidian's own undo and history keep working.
- **Rich nodes** — paragraph, code and table notes, icons, tags, links, attachments and connectors are shown on the map; styling that Markdown cannot express (colours, shapes, layouts, connectors) is kept in an `emm` code block inside the note.
- **Layouts** — radial, tree, hierarchy, process tree, timeline and more, per branch if you like.
- **Calendar add** — from the attachment (note) menu: a week (Mon–Sun), a month (`YYYY/MM`), a quarter, a half year or a full year, as nodes or as a calendar table. Korean public holidays are highlighted.
- **Search, templates, map settings, node style panel, minimap, zoom, full-screen** — the same side panels as the EasyMindMap web app, hosted inside Obsidian.
- **Privacy** — no account, no network access, no telemetry. The map background is white in light themes and follows your theme in dark mode.

## Usage

1. Open a Markdown note.
2. Run **`Ctrl/Cmd+P` → EasyMindMap: 지금 노트를 옆에 마인드맵으로 열기** (open the current note as a mind map beside it), or click the ribbon icon.
3. Click a node and use the keyboard or the floating toolbar at the top right of the map. Press **F11-like full-screen toggle** at the bottom of the map when the split pane is narrow; `Esc` returns.

| Key (node selected) | Action |
|---|---|
| `Space` / `Tab` | Add child |
| `Enter` / `Shift+Space` | Add next sibling |
| `Ctrl+Shift+Space` | Add previous sibling |
| `Ctrl+←` | Add parent |
| `Ctrl+Space` | Add many nodes from an indented outline (up to 500) |
| `F2` / double-click | Rename |
| `Delete` / `Backspace` | Delete |
| `Alt+↑` / `Alt+↓` | Reorder among siblings |
| `Ctrl+Z` / `Ctrl+Y` | Undo / redo (Obsidian's editor history) |

## How the note is written

- Only the changed range is written. Before writing, the plugin re-parses the note and verifies that node text and depth match what was expected and that no note text would be lost; if the note changed underneath, the edit is refused and your draft is kept.
- `#` headings and list items are nodes. The `emm` code block holds map-only decoration (`nodes:` keyed by title path, connectors, layouts). Orphaned entries are kept, never deleted.
- Downloading an attached resource uses the desktop save dialog and writes only to the file you choose.

## Status

- Version 0.1.3, desktop only (`isDesktopOnly: true`). Listed in the Obsidian community plugin directory (Settings → Community plugins → search "EasyMindMap"). Not yet verified on mobile.
- The plugin bundles React and the vendored EasyMindMap core parser/layout engine, which is why `main.js` is large.
- Source: Apache-2.0. Vendored code comes from the open-source [EasyMindMap](https://github.com/okpojung/easymindmap) core (see `vendor/README.md` for provenance and the few patches applied).

## Build from source

```
npm install
npm run build      # esbuild bundles src/main.ts into main.js
npm test           # regression suites
```

Manual install: copy `main.js`, `manifest.json` and `styles.css` from a release into `<vault>/.obsidian/plugins/easymindmap/` and enable the plugin.

---
## 한국어 안내

같은 Markdown 노트 하나를 Obsidian 글 편집기와 마인드맵으로 보고 고칩니다. **원본은 같은 `.md` 파일 하나**이며, 별도 맵 사본이나 서버 저장소를 만들지 않습니다.

## 상태와 범위

- 버전 0.1.1, 데스크톱 우선입니다. 커뮤니티 플러그인 목록 등록을 신청한 상태이며, 승인 전에는 수동 설치(릴리스의 main.js·manifest.json·styles.css 를 .obsidian/plugins/easymindmap/ 에 복사)로 쓸 수 있습니다.
- 현재 소스는 원본 EMM UI v0.3 통합 후보입니다. 이번 후보의 실제 Obsidian 설치·화면·재열기 검증은 미완료이며 [현재 QA 기록](QA-V03-2026-11-14.md)을 참고하세요.
- [이전 QA 기록](QA-UI-2026-11-14.md)의 실제 앱 53개 검사는 이전 UI 빌드 결과입니다. 현재 후보의 화면 일치 증거가 아닙니다.
- 실제 사용자 보관함, core/pro 작업 및 운영 서버는 이 작업의 변경 대상이 아닙니다.
- 모바일, 최소 지원 버전의 실제 실행, 모든 OS·테마·IME 조합은 검증하지 않았습니다.

## 열기

1. Obsidian에서 Markdown 노트를 엽니다.
2. **Ctrl+P → EasyMindMap → 지금 노트를 옆에 마인드맵으로 열기**를 실행합니다.
3. 노드를 클릭한 뒤 단축키나 오른쪽 위의 떠 있는 도구막대를 사용합니다.
4. 분할창이 좁으면 맵 하단의 **전체화면 전환**을 누릅니다. 다시 누르거나 Esc로 돌아옵니다.

## 메뉴와 조작

- 원본 EMM 아이콘·도구막대·검색·템플릿·맵 설정·노드 스타일·레이아웃 패널을 호스트 어댑터로 연결했습니다.
- 상단 아웃라인/분할·별도 노트/MD 편집기·임의 생성/기타 라벨은 제외합니다. 노트 배지는 Obsidian 원문 줄로 이동합니다.
- 떠 있는 도구막대는 원본 접기·이동·고정 부품과 추가·삭제·스타일 복사·하위 펼치기/접기를 사용합니다. 원본 핀은 이동 잠금입니다.
- 사면 +는 원본 방향 계산을 사용하며 중심은 자식 방향만 표시합니다. 읽기 전용·이름 편집·드래그 중에는 숨깁니다.
- 하단은 화면 이동·선택 보기/해제·맞춤·전체화면·축소/확대이며 **현재 배율 클릭=100%**입니다.
- 해당 연결의 자동 검사와 실제 호스트 검증 상태는 구분합니다.

노드를 선택한 상태에서:

| 조작 | 결과 |
|---|---|
| Space / Tab | 하위 노드 추가 |
| Enter / Shift+Space | 다음 형제 추가 |
| Ctrl+Shift+Space | 이전 형제 추가 |
| Ctrl+← | 부모 노드 추가 |
| Ctrl+Space | 여러 줄·들여쓰기 개요로 여러 노드 추가, 최대 500개 |
| F2 / 더블클릭 | 이름 변경 |
| Delete / Backspace | 삭제 |
| Alt+↑ / Alt+↓ | 형제 순서 변경 |
| Ctrl+Z / Ctrl+Y | 실행 취소 / 다시 실행 |
| Ctrl+S | 노트 저장 요청 |

추가 메뉴에는 하위 노드·여러 노드·달력이 있습니다. 달력에 연도를 넣으면 12개월, 연-월을 넣으면 주별 날짜 노드를 추가합니다. 선택이 없는 상태의 +는 새 중심 주제를 만듭니다. 중심 위치는 자동 배치하며 자유 배치 기능은 제공하지 않습니다.

## 배치·템플릿·맵 설정

- 9개 배치: 방사형 양쪽/오른쪽, 트리 오른쪽/아래, 계층, 진행 트리, 타임라인, 중앙노드 타임라인, 칸반.
- 전체 배치와 선택 가지의 배치를 구분합니다. 가지 배치의 상속을 복원할 수 있습니다. 양쪽 방사형·아래 트리·칸반은 중심/전체용입니다.
- 원본 라이브러리 목록과 개인 템플릿 패널을 사용합니다. **기존 구조·본문·메모를 복사하거나 바꾸지 않고 배치·설정·스타일만 적용**합니다. 깊이별 스타일과 개별 강조색 보존 규칙을 검사했습니다.
- 맵 설정의 레벨별 글꼴·크기·맞춤·20종 도형·배치를 사용합니다. 노트 글꼴도 지원합니다. EMM 서버 자동저장 주기는 사용하지 않습니다.
- 임의 노드 간 연결선은 제공하지 않습니다. 기존 연결선 선언은 해석하거나 자동 수정하지 않고 원문으로 보존합니다. 부모/자식 계층선은 유지합니다.
- 빈 캔버스 왼쪽 드래그는 영역 다중선택이며 Shift는 추가, Ctrl/Meta는 토글입니다. 오른쪽 드래그는 화면 이동, 정지 우클릭은 노드 메뉴입니다. Pan 버튼을 켜면 왼쪽 드래그도 화면 이동입니다.
- 다중선택은 스타일 패널과 단일 CAS 일괄삭제에 연결됩니다. 루트·보호 메타데이터가 포함되면 전체를 거절하며 다중 구조 이동은 제공하지 않습니다.
- 자유 배치는 플러그인 범위에서 제외합니다. 선택 메뉴와 좌표 드래그는 제공하지 않습니다. 기존 노트의 자유 배치 메타데이터는 삭제하지 않지만 화면에는 일반 자동 레이아웃을 사용합니다.
- 개인 템플릿은 이 보관함의 `.obsidian/plugins/easymindmap/data.json`에, 도구막대 위치는 로컬 UI 설정에 저장합니다. 노트 내용은 템플릿으로 복사하지 않습니다.

## 원문을 쓰는 방법

- 노트 전체를 Markdown으로 재직렬화하지 않고 변경 구간만 반영합니다. 해당 구간의 변경하지 않은 미지 속성·주석은 보존합니다.
- 쓰기 전에 결과를 다시 파싱해 노드 구조·글·꾸밈을 확인합니다. 삽입 작업은 기존 노드의 원문 위치를 따라가며 **메모의 연결 대상·순서·종류·본문**도 확인합니다. 대응을 확인할 수 없으면 쓰지 않습니다.
- 글 편집기가 열려 있으면 `Editor.transaction` 한 번으로 씁니다. 없으면 `Vault.process` 안에서 원문을 재확인하고, 제한된 로컬 실행 취소 기록을 사용합니다.
- 글 편집기 유무가 바뀌면 낡은 로컬 기록을 버립니다. 두 기록 체계 사이에서 과거 변경을 재생하지 않습니다.
- Obsidian 자동 저장을 사용하며 저장 버튼도 같은 노트의 저장을 요청합니다. 서버 저장이나 버전 저장을 가장하지 않습니다.

## 노트에 저장되는 설정

색·접힘·배치·맵 설정은 첫 중심 제목 아래의 `emm` 코드블록에 기록합니다.

~~~~markdown
```emm
levels:
  1:
    layout: tree-right
obsidian:
  spacing-x: 1.2
  spacing-y: 1
nodes:
  프로젝트 계획 > 기획:
    fill-color: "#0F9D8A"
    border-style: double
    shape: document
    underline: true
    collapsed: true
```
~~~~

공통 선언으로 표현 가능한 필드는 공통 형식을 사용합니다. 글꼴·간격 등의 추가 정보는 `obsidian:` 확장 구역을 사용합니다. 다른 EMM 클라이언트가 이 확장 구역까지 읽거나 같은 모양으로 표시한다고 보장하지 않습니다. 경로 기반 `nodes:` 키를 사용하며 숨은 제목 ID 방식으로 바꾸지 않았습니다.

## 아직 제공하지 않는 것

서버 버전 저장, 공유·퍼블리싱, 계정·AI, 간트, 미니맵, 첨부파일 추가/관리, 앱의 내보내기 메뉴는 포함하지 않습니다. 따라서 미니맵 단축키를 광고하거나 Alt+M을 가로채지 않습니다. 노트 내 `easymindmap` 코드블록의 작은 맵 보기는 기존대로 지원합니다.

기존 이동·삭제·순서 변경의 노트 귀속 정책은 이번 삽입 전용 보호와 구분합니다. 새로운 삽입 보호를 모든 편집 동작의 소유권 보장으로 확대하지 않습니다.

대형 맵 성능 최적화는 미완료입니다. **UI 확장 이전 빌드**의 실제 입력 반영 측정은 6노드 10회 중앙값 156ms/최대 172ms, 1,961노드 5회 중앙값 1,942ms/최대 2,124ms였습니다. 입력부터 두 번의 화면 갱신까지 포함한 로컬 측정이며 순수 파싱 시간이나 성능 보장이 아닙니다. 이번 UI 빌드에서는 대형 맵 지연을 재측정하지 않았습니다.

## 네트워크·계정

플러그인 자체는 네트워크나 계정을 요구하지 않습니다. Obsidian의 동기화·다른 플러그인 동작은 별개입니다. 향후 선택적 계정 기능을 넣으면 별도로 표시합니다.

## 빌드와 시험

공개 코어의 파서·배치 엔진을 Apache-2.0으로 `vendor/`에 포함합니다.

~~~~powershell
npm install
npm run build
npm test

# 이 시험 환경에서는 동봉 도구 사용
./build.ps1 test
./build.ps1 plugin
./build.ps1 harness
~~~~

## 라이선스

Apache-2.0


## 2026-11-19 수정 후보

AI·Integrations·협업 메뉴 제거. 히스토리는 현재 보기 세션의 메모리 기록이며 Obsidian File recovery/Sync history와 별개입니다. 아이콘 메뉴는 제목 문자열이 아닌 emm 선언의 icon/icon-side에 저장합니다. 일반 Markdown에서도 보이게 하려면 제목/본문에 유니코드 문자 또는 Markdown 이미지로 넣어야 합니다.

후보 D09571747C5E492D39C557212F7C7D568E8A38582606D6DB808D72D5C206C8C8: strict0/56suites, 독립 Obsidian UI검사15개 통과. 시험 보관함에 설치했지만 현재 사용자 창은 재시작 대기입니다. 상세 범위는 MENU_PARITY_CHECKPOINT.md를 참고하세요.


### 추가 메뉴 정리 (2026-11-19)

변수·첨부·MD 문서 메뉴는 제거했습니다. 기존 Markdown 안의 변수·첨부 선언과 실제 파일은 보존합니다. 노트 추가는 문단·코드·표만 제공하며 보관함 파일 참조는 Obsidian 기본 기능을 사용합니다. 왼쪽 레일은 EMM 원본의 21px SVG 아이콘입니다. 태그 메뉴는 유지하지만 `emm` 선언의 `obsidian-resources.tags`에 저장하는 노드 태그이며 Obsidian 기본 `#태그` 인덱스와는 별개입니다.


### MD·맵 위치 따라가기 (2026-11-23)

같은 문서를 나란히 열면 맵에서 노드를 선택하거나 편집한 뒤 MD가 그 원문 줄로 이동합니다. MD의 편집/라이브 미리보기에서 클릭하거나 커서를 옮기면 맵의 해당 노드가 선택되고 화면 밖 노드는 보이도록 이동합니다. 양쪽 입력 포커스는 유지합니다. 중복 제목은 원문 줄로 구분하고 접힌 노드는 저장 설정을 변경하지 않고 임시로 표시합니다. 다른 파일(다른 폴더의 동일 파일명 포함)은 연결하지 않습니다. MD 읽기 모드의 클릭→맵 이동은 아직 지원하지 않습니다.


### 하단 컨트롤·미니맵 (2026-11-24)

하단은 축소·배율·확대·미니맵·이동·선택 보기·전체 맞춤·전체화면 순서입니다. 배율을 누르면 100%로 돌아옵니다. 상단 undo/redo 사이 숫자는 현재 보기에서 관측한 **세션 버전**이며 누르면 히스토리를 엽니다. 첫 관측은 1이고 새로 보기를 열면 초기화됩니다. 파일의 영구 버전 번호는 아닙니다.

미니맵은 검증된 Core `af867ae`에서 포팅했습니다. 상단에 마우스를 올리면 제목줄이 나타납니다. 사용자 위치 모드에서 제목줄을 드래그하거나 방향키로 움직이고, 핀으로 사용자·우측·좌측 위치를 순환합니다. 지도 안을 클릭/드래그하면 맵 화면이 이동합니다. ?는 도움말, Alt+H는 켜기/끄기입니다. 위치는 기기의 Obsidian 로컬 UI 설정에만 저장되며 Markdown에는 쓰지 않습니다.

시험 보관함 설치와 독립 Obsidian 검사 완료. 기존 문서·플러그인 설정은 보존했습니다. 공개 릴리스는 사용자 화면 확인 전 보류합니다. 자세한 검증 범위는 MENU_PARITY_CHECKPOINT.md를 참고하세요.


미니맵의 `?` 도움말은 폭280px의 작은 팝업으로 미니맵 옆에 표시합니다. 배경을 어둡게 가리지 않으며 확인 버튼, Esc, 바깥 클릭으로 닫습니다. 좁거나 낮은 화면에서는 위치와 높이를 조절하여 화면 안에 표시합니다.


### 미니맵 크기 조절·휠 (2026-12-04)

오른쪽 아래 사선 핸들을 드래그하면 미니맵의 너비와 높이를 조절합니다. 핸들에 초점을 두고 방향키로 10px, Shift+방향키로 50px씩 조절할 수도 있습니다. Esc는 조절 취소입니다. 확정한 위치와 크기는 기기의 로컬 UI 설정에만 저장되며, 창을 닫고 다시 열어도 유지됩니다. 작은 화면에서 일시적으로 줄여 표시하더라도 저장한 데스크톱 크기는 보존합니다.

미니맵 내부와 제목줄에서 일반 휠은 실제 맵을 세로로, Shift+휠은 가로로 이동합니다. 전체 맵이 이미 미니맵에 들어가는 경우에도 동작합니다. Ctrl/Cmd+휠은 메인 캔버스 중심으로 확대·축소합니다. Shift+휠은 두 입력 형식(deltaX/deltaY)을 모두 처리합니다. 크기 조절·창 드래그·보기 영역 드래그 중에는 휠을 차단하며, 휠 이동은 문서 내용이나 세션 버전을 변경하지 않습니다. 이 동작은 이전의 '숨은 미니맵 내부 영역만 둘러보기' 방식을 대체합니다.

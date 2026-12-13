# EMM 메뉴 전체 동일화 작업 경계

## 사용자 지시

2026-11-18: 왼쪽 메뉴 및 플로팅 메뉴의 하위 구성까지 EMM 앱과 동일하게 개발. 자유 배치만 제외. 앞서 정한 공개 전 사용자 실제 화면 확인 경계 유지.

## 기준 및 안전 경계

- 개발 앱 Core 기준: `64fe3eb586118f38ed927f4e7e42382877e5f302`.
- 운영 검색만 분리한 후보 `e5d05c145512c08ff5e3f98a223e7b2517ef9628`는 전체 최신 UI 기준으로 사용하지 않음.
- 원본 메뉴/패널/대화상자 18개 및 추가 의존성을 고정 커밋에서 직접 읽어 별도 세션 임시 폴더 `menu-parity-20261118/reference64`에 보관.
- 이전 작업본 소스와 번들 백업: 같은 임시 폴더의 `before`.
- EMM 소스·서버·DB·controller·runner·gate·실제 사용자 보관함 변경 금지.
- 아이콘만 보여 주는 가짜 구현, 데이터 덮어쓰기, 자동 서버 연결로 동일성을 주장하지 않음.
- 사용자 UI 승인 미수신. 정식 게시·공식 목록 등록 미실행.

## 차이 목록과 작업 상태

### 원본 연결/개발 중

- 기존 템플릿·노드 스타일·레이아웃 패널: 원본 재사용, 자유 배치 제외 유지. 최신 기준 전체 항목 재대조 필요.
- 맵 설정: 기존 제외 항목(노트 폰트·자동 저장) 복원/호스트 동작 정의 필요.
- 아이콘: 원본 분류·선택·삭제·좌우 위치 UI와 원문 icon/icon-side 저장 연결. 순수 검사 120개 및 실제 앱 표시·저장·재열기 확인. 전체 메뉴 검증은 별도.
- 여러 노드 추가: 원본 창, 계층 입력·Tab/Shift+Tab·노드 수·확인/취소로 교체. 실제 Obsidian 저장·재열기 확인.
- 달력: 원본 창, 년/월·조상 년도 추론·전체 월/주·공휴일 표시·표 모드로 교체. 실제 Obsidian 저장·재열기 확인.
- 달력 생성/스타일/원문 보존 순수 검사: 145개 통과.
- 본문 표 저장·교체·지우기·재열기·이름 변경·기존 노트 소유권 순수 검사: 76개 통과.
- 본문 표는 기존 EMM `blocks: note` + 인접 인용문 문법을 사용. 기존 인접 인용문 노트는 빈 줄만 추가하여 원문과 소유권 보존. 별도 불투명 데이터 파일로 대체하지 않음.
- sourceLines 사용 시 중심주제의 인접 본문도 보존하도록 플러그인 내 파서 보정. 일반 파서 호출의 기본 동작은 변경하지 않음.
- 위 본문/달력 단계의 기존 19개 회귀 suite 성공. 이후 아이콘 변경은 별도 재검증 필요.

### 아직 미완료

- 히스토리·변수 패널.
- 링크·첨부·MD·노트·태그 패널과 모든 편집 대화상자.
- 플로팅 첨부 메뉴(MD·문단·코드·표 및 격자 선택).
- 연결선 생성/선택/스타일/삭제.
- 중심주제 추가·승격·병합(좌표 자유 배치는 제외).
- 연결 맵 메뉴와 보관함 연결 동작.
- 좁은 폭의 원본 플로팅 더보기 그룹.
- AI·Integrations·협업 서비스 항목. 로컬 메뉴 동일화와 실제 서버 권한·연결은 구분해야 함.
- 본문 표/코드 등의 실제 캔버스 리치 렌더링 동일성.
- 전체 항목의 실제 Obsidian 저장/재열기·충돌·IME·팝아웃·성능 검증 및 최종 화면 확인.

이 문서는 진행 기록이며 전체 메뉴 동일화 완료 증거가 아니다.

## 추가 검증: 표 본문 단계

- 원본 표·코드 파서의 모든 블록을 원문 순서대로 SVG에 표시. 8개 SVG 레이아웃 검사와 표 선택 교체를 합쳐 58개 통과. 칸반 리치 표시는 별도 미완료.
- 원본 표 격자/MD 편집 창 연결. 제목줄 이동은 소유 창 기준이며 종료 시 포인터 리스너 정리. 저장 실패 시 창과 입력 유지.
- TypeScript 진단 0, 23개 회귀 suite 성공.
- 격리 Obsidian 실제 stage2 7개 + stage3 7개 성공. stage3은 셀·격자 표시, 셀 줄바꿈, 노트/아이콘 보존, 실행 취소/다시 실행, 외부 문서 변경 시 덮어쓰기 거절과 초안 보존, 실제 재열기를 확인.
- 처음 다시 실행 검사는 편집기 자동 저장 전 디스크값을 비교할 수 있어 중단되었음. 실제 다시 실행 적용 상태를 확인하고 디스크와 편집 모델 일치를 별도로 기다리도록 검증을 고쳐 통과. 제품의 다시 실행 버그를 수정했다고 주장하지 않음.
- 실제 결과/화면: 세션 tmp/menu-parity-20261118의 native-stage2-result.json, native-stage3-result.json, actual-table-render.png, actual-table-dialog.png, actual-table-conflict.png.
- HTML/Mermaid 원본의 읽기 전용 보안 검토 완료. 원본 HTML은 HTTPS 리소스 허용과 비정제 srcdoc를 포함하므로 그대로 이식하지 않음. 현재 표/아이콘 단계에는 HTML 실행·서버 API 연결이 추가되지 않았음. 안전한 미리보기 이식 및 음성 시험은 아직 미실행.
- 노트/첨부 패널 호스트 계약 읽기 전용 분석 완료. 제안 중 readOnlyInfo=null 고정이나 MD flush 무조건 성공은 적용하지 않음. 실제 읽기 전용과 저장 완료 상태를 따라야 함.

## 추가 진행: 코드·메타데이터 안전성 (2026-11-18)

- 코드 본문 저장·교체·삭제 및 링크/이미지/역슬래시/공백 원문 보존 순수 검사 88개 통과. HTML 순수 AST 정제 검사 53개 통과.
- 27개 전체 회귀 suite 실행 성공. 로그: 세션 tmp/menu-parity-20261118/stage4-tests-latest.log. 최신 전체 TypeScript 검사 DIAGNOSTICS 0.
- 독립 검토로 이름 변경·이동·삭제·메타데이터 재부착의 경로 충돌/소유권 문제를 확인하고 수정. 관련 5개 suite 333개 통과. 기존 단일 콜아웃 이동의 잘못된 기대를, 원래 항목이 노트를 소유한 채 이동하는 검증으로 교정. 모호한 다중 노트 이동은 거절.
- 플러그인 전용 obsidian-resources JSON 계획을 구현: tags 순서 및 localLinks. 기존 Markdown 링크는 별도로 반환하고 로컬 overlay로 숨기거나 지운 것처럼 처리하지 않음. 기존 원문 링크 편집/삭제, UI/모델 연결은 아직 미완료. Core EMM 왕복 형식으로 주장하지 않음.
- 처음의 호스트 HTML 정제 경로는 실제 시험에서 로컬 SVG 이미지 GET 1건이 관측되어 폐기. 실패 증거: code-security-rejected-hostparse.json. 운영 플러그인에는 설치하지 않았음.
- 새 경로는 parse5 8.1.1/entities 9.0.0의 순수 AST 허용 목록 처리 후 Obsidian SDK 정제. 래스터 src는 호스트 DOM에서 제거하고 격리 문서 문자열에만 복원. 원문은 호스트 DOM parser에 넘기지 않음.
- HTML 크기는 CSP/opaque iframe에서 측정하고 사용자 표시 iframe은 스크립트 금지. Mermaid는 오프라인 번들, 자식 문서가 생성한 MessagePort, 순차 실행 큐. 부모 DOM/Node API 노출 시 거절. 숨김 창의 0 크기를 정상 결과로 캐시하지 않도록 가시성 처리 추가.
- 실제 Obsidian 단계별 HTML 정제·측정·표시 canary 요청 0, 스크립트 미실행/opaque origin 확인. 래스터 단독 검사는 통과했지만 연속 시나리오 재검증 중. Mermaid 전체/탐색 시작/큐/종료 및 코드 편집 실제 저장·재열기 검증은 아직 완료 아님.
- 검증 보조 플러그인은 시험 보관함에만 일시 설치하며 종료·등록·파일 정리를 확인. 한 번의 종료 오류는 별도 복구 후 제거를 확인했음. 실행 중인 검사까지 정리 완료로 주장하지 않음.
- HTML 파서 bundle: 175835 bytes, SHA256 C8002D591131FC175ABF60D75418164F1A267718FE8E3222139DC075431226D5. 공식 npm SHA512 무결성을 검증한 배포본을 사용하고 두 라이선스를 번들 및 vendor/runtime에 포함.
- 사용자 보관함/EMM 앱/서버/운영 gate 변경 없음. 새 전체 플러그인 설치·UI 승인·릴리스·공식 목록 등록은 아직 미실행.


## 2026-11-18 사용자 범위 변경: 임의 연결선 제외

사용자 요청에 따라 일반 Markdown으로 표현되지 않는 임의 노드 간 연결선은 Obsidian 기능에서 제외한다. 앞선 연결선 추가·편집·삭제·속성 패널 구현/시험 기록은 현재 제공 기능을 뜻하지 않는다.

- 런타임의 연결선 생성/선택/편집/삭제 명령, 속성 패널, SVG 선/라벨, 관련 경고 및 메뉴를 제거했다.
- Markdown 제목·목록의 부모/자식 계층선은 유지한다.
- 기존 `emm` 연결선 선언은 불투명 원문으로 보존하며 경로를 해석하거나 제목 변경에 맞춰 자동 갱신하지 않는다. 잘못된 연결 대상만으로 문서를 읽기 전용으로 만들지 않는다.
- `opaqueConnectors.ts`로 일반 Plan 쓰기에서 연결선 선언의 추가·변경·삭제를 차단한다. 계층 편집·스타일·노트 저장은 선언을 보존하는 경우 허용한다.
- strict TypeScript 진단 0, 전체 53 suites 통과. 최종 번들 SHA256: `3A74E1A7E0BAB6C972189ABAE4A175941C2BEB14BDF97FAC75B0472E325F4699`.
- 격리 시험 보관함에만 설치. 설치 전 기존 Markdown 17개 바이트 보존 확인.
- 실제 Obsidian 검증 6개 통과: 잘못된 과거 연결 경로에서도 편집, 연결선 SVG/명령 부재, 계층선 3개 유지, 제목 수정 후 선언 바이트 보존, undo 원문 복원, 더보기 연결선 항목 부재.
- 증거: 세션 tmp/menu-parity-20261118/no-connectors-native-result.json 및 no-connectors-native-proof.png. 새 전용 시험 문서 `QA-no-connectors-1795012306852.md`만 생성·수정했으며 undo로 시험 원문 복원.
- 이 검증은 최신 HTML/Mermaid 보안 재시험, 첨부 메뉴 전체 Native 검증, IME/popout/모바일, 정식 릴리스 승인을 대체하지 않는다. 운영 앱/서버/사용자 보관함 및 공식 등록은 변경하지 않았다.


## 2026-11-19 사용자 UI 수정 및 다중 선택/Pan

- AI·Integrations·협업 메뉴, 구분선과 패널 진입점 제거.
- 사용자 지정 QA 템플릿 `user-1794652152059-pa1g3q` / `QA-20261114-UI-설정`만 시험 보관함 data.json에서 제거. 삭제된 템플릿만 별도 보존하며 기존 문서에 적용된 설정은 변경하지 않음.
- 실제 Obsidian에서 기존 버튼 28×28, 좌우 padding 각12px로 인해 SVG가 4×16으로 압축됨을 측정. 고정 Core 원본의 버튼28×28 / SVG16×16 유지, 호스트 여백 및 SVG축소 차단. 원본 접기/드래그/핀 동작 유지. 공통 아이콘 버튼에도 같은 호스트 영향 차단.
- 왼쪽 빈 영역 드래그 다중선택, Shift 추가, Ctrl/Meta 토글. 오른쪽 드래그는 노드 위에서도 Pan. 정지 우클릭은 기존 노드 메뉴. Pan 버튼 켠 경우 왼쪽 드래그도 Pan.
- 다중선택 강조/스타일 패널 연동/단일CAS 일괄삭제 및 undo 연결. 원문·문서·Model 경계와 모호한 경로 거절. 지원하지 않는 다중 단일노드 동작을 첫 노드에 대신 적용하지 않음. 다중 구조 이동은 이번 구현 대상 아님.
- 최종 SHA256 `D09571747C5E492D39C557212F7C7D568E8A38582606D6DB808D72D5C206C8C8`: strict 진단0, 56 suites 통과, 소스188파일 검사 전후 고정.
- 독립 프로필/복제 시험 보관함의 실제 Obsidian에서 11개 기본 UI 검사 + 4개 선택/Pan 변형 검사 통과. 사용자 정상 실행 창을 종료하거나 조작한 증거로 취급하지 않음.
- 사용자 시험 보관함에는 최종3파일 설치 동일성·QA템플릿 삭제 지속성·Markdown19개 바이트 보존 확인. 현재 정상 실행 창은 재시작하지 않았으며 새 런타임 적용 확인은 **재시작 대기**.
- 증거/백업: 세션 tmp/obsidian-user-fixes/{build-user-fixes-result.json,user-fixes-native-result.json,pan-variants-result.json,user-vault-install-result.json,user-fixes-native-proof.png,user-vault-code-backup,removed-QA-template.json}.
- 히스토리는 현재 보기의 메모리 세션 기록이며 Obsidian File recovery/Sync history와 별개. 아이콘·도형·배치 설정은 같은 Markdown의 emm 선언으로 저장하고 일반 Markdown 의미와 구분한다.
- 최신 HTML/Mermaid 보안, 모바일 앱·IME·popout·대형 맵 검증 완료나 정식 릴리스 승인을 뜻하지 않는다.


## 2026-11-19 추가 메뉴 정리 후보

사용자 요청으로 변수·첨부·MD 문서 레일과 직접 패널 진입을 제거했다. 플로팅 메뉴는 파일 첨부/MD 문서 생성 및 파일 입력을 제거하고 '노트 추가'로 바꾸어 문단·코드·표 노트를 유지한다. 기존 변수·첨부 데이터 및 파일은 삭제하지 않는다. 원본 reference64 UnifiedSidebar와 같은 21px SVG 9개/36px 버튼으로 맞추고 노트·태그 문자 아이콘을 원본 I.Note/I.Tag로 교체했다. 레일 전용 CSS로 Obsidian 테마의 크기 덮어쓰기를 막는다.

후보 SHA256 `3085112DF7B28C2F41EA2FE15F9A0867D176995192EC9A31336387D100CA3FE7`: strict 진단0, 56 suites 통과. 독립 Obsidian에서 메뉴 부재, 9개 아이콘 실측, 노트 편집창, 태그의 Markdown 저장·표시·숨김·재열기 및 기본 태그 인덱스와의 구분 등 10개 검사 통과. 태그는 emm/obsidian-resources.tags에 보관하는 맵 노드 태그이며 Obsidian 기본 #태그와 자동 연동하지 않는다.

증거는 세션 tmp/obsidian-menu-trim/{build.json,native-result.json,proof.png,install-result.json}. 사용자 실행 창은 강제 종료/재시작하지 않았다. 실제 사용자 런타임 반영은 재시작 후 별도 확인이며 정식 릴리스·EMM 앱 배포가 아니다.


## 2026-11-23 MD·맵 양방향 위치 동기화

- 같은 파일의 열린 분할창에 한정. 맵 선택/편집 완료 시 원문 snapshot 일치를 확인하고 MD 커서와 스크롤을 맞추되 활성 창/포커스는 옮기지 않음.
- MD 편집·라이브 미리보기의 클릭/키보드 커서를 실제 원문 줄로 맵 노드에 연결. Node title/path가 아닌 source line을 사용해 중복 제목을 구분. 앞머리 설정·emm 선언은 위치 선택 대상에서 제외. 이어지는 본문은 앞선 실제 노드에 연결.
- 접힌 조상은 렌더링에서만 임시로 펼치며 저장된 collapsed 값은 유지. 탐색은 스타일/태그 브러시 적용과 쓰기 콜백을 거치지 않고 MD로 재전파하지 않음.
- 포커스 검사·100ms 병합·문서/탭 변경 재검사·IME composition 중 유예·창 닫기/언로드 정리. 비동기 맵 저장이 활성 MD 입력 포커스를 다시 빼앗지 않게 보호.
- MD 읽기 모드에서 맵→MD 스크롤 경로는 제공하지만 읽기 모드 클릭→맵은 이번 범위가 아님. 실제 IME·팝아웃·모바일 앱 전면 검증을 완료했다는 뜻은 아님.
- 후보 SHA256 `AE6E66B7702C2C13D93264093B6DB45099EB9D5C08ED1073E29EFB44096D7289`, strict 진단0 / 58 suites 통과. 독립 프로필 실제 분할창에서 클릭·본문 커서·양쪽 편집·포커스·접힌 노드·중복 제목·다른 폴더의 동일 파일명·편집 중 다른 창 클릭·왕복루프 등 12개 검사 통과.
- 증거: 세션 tmp/obsidian-source-sync/{build.json,native-result.json,proof.png,install-result.json}. 사용 중인 사용자 창 강제 종료/재시작 없음. 새 런타임 반영은 재시작 필요. 공개 릴리스나 EMM 앱/서버 배포가 아님.


## 2026-11-24 하단 컨트롤·세션 버전·미니맵

- 하단: 축소 → 배율(100% 복원) → 확대 → 미니맵 → 이동 → 선택 보기 → 전체 맞춤 → 전체화면. 원본 +/- SVG, 5% 단위, 32/34px 버튼과 한 줄 배치.
- 상단: undo · 세션 버전 숫자 · redo. 숫자를 누르면 히스토리. 첫 원문 관측은 1, 변경 관측마다 증가하며 문서/보기 세션 종료 시 초기화. 영구 파일 버전/서버 버전/undo 깊이와 구분.
- 사용자 지시대로 변경 중 미니맵은 가져오지 않고, Core 검증·게시 완료 SHA `af867ae3642d66ca279e8df10d96111945076dd3` 수신 후 포팅. 기본 layout/parser Core `64fe3eb586118f38ed927f4e7e42382877e5f302`는 변경하지 않음. EMM 앱 배포 완료를 뜻하지 않음.
- 원본 minimapMath.ts 바이트 동일. viewportStore 대신 호스트 좌표/배율 어댑터, ownerDocument/ownerWindow 포털, 독립 CSS 네임스페이스, 실제 호스트 노드 색상 투영 적용. user→right→left 핀, 제목줄 드래그/방향키, 화면 이동, 도움말 Tab/Esc/초점 복원, Alt+H 지원. 칸반에서는 숨김.
- UI 위치만 이 기기의 Obsidian localStorage `obsidian.easymindmap.minimap.window.v1`에 저장. Markdown 및 data.json에 기록하지 않음.
- 최종 SHA256 `7F1C1726724C6795870FDCB9D9CFF342848A2E0327DB074D69F443A06BDCC21E`: strict 진단0 / 60 suites(미니맵 140 assertions 포함), 독립 Obsidian 컨트롤11+미니맵18+좁은화면4 = 33 checks 통과.
- 시험 보관함 설치 완료, 기존 Markdown19개 및 data.json 바이트 보존. 사용자 창 강제 종료/재시작 없음. 사용자 창의 새 런타임 적용은 재시작 후 별도 확인.
- 증거: 세션 tmp/obsidian-controls/{build.json,regression.json,native-result.json,minimap-native-result.json,narrow-result.json,install-result.json,proof-focused.png,user-vault-backup}.
- 별도 읽기 전용 리뷰 에이전트는 샌드박스 경로 접근 제한으로 미실행. 위 검증은 최신 HTML/Mermaid 보안, 실제 IME/popout/모바일 앱 전면 QA나 공개 릴리스 승인을 대체하지 않음. 정식 게시/공식 목록 등록은 사용자 UI 확인 전 보류.


## 2026-11-24 미니맵 도움말 소형 팝업

사용자 첨부 이미지에 맞춰 520px 중앙 모달을 기본 폭280px의 미니맵 옆 팝업으로 변경. 전체 화면의 어두운 배경 제거, 간결한 사용법6항목과 확인 버튼 제공. 실제 지원하지 않는 크기 조절/Alt+M/자동 표시 해제 기능은 이미지에서 그대로 복제하지 않음. 실제 단축키 Alt+H 유지. 화면 경계를 넘어가면 옆/위 배치 및 내부 스크롤, 확인/Esc/바깥 클릭 닫기, Tab 포커스 가두기와 원래 버튼 초점 복원을 유지함.

후보 SHA256 `EC598883DBD534B6FDC63E161A7BB85347E944BB7B1934602113C462513638E5`: strict 진단0, 회귀60suites, 독립 Obsidian 팝업14checks 통과. 검증 화면 실측280×332.5 CSS px. 320×500/320×240 뷰포트와 전체화면에서도 경계·확인 버튼·가림 순서 확인. 시험 보관함 설치 완료, 기존 Markdown19개 및 data.json 바이트 보존. 사용자 창 재시작/런타임 재확인은 하지 않음. 정식 릴리스·EMM 앱/서버 변경 아님.

근거: 세션 tmp/obsidian-minimap-help-small/{build.json,regression.json,native-result.json,install-result.json,proof.png,user-vault-backup}.


## 2026-11-25 Shift+휠 및 미니맵 크기 조절

- 기존 EC5988 후보에서 오류 재현: 본문 캔버스는 Shift+deltaY 입력을 세로로 적용했고, 미니맵은 Shift+deltaX 입력을 버렸음. fits=0 및 trusted wheel 이벤트로 기록함.
- 검증·게시된 Core `f7aad7ec6d5e0073c056e7e6fb1ffb8717ed4d3b`의 minimapWheel/minimapWindow/Minimap 크기 조절을 포팅. Shift 입력의 우세 축 하나만 가로로 사용하고 line/page 단위를 정규화. Obsidian 본문 캔버스에도 같은 helper 연결. minimapMath는 변경하지 않음.
- 우하단 24px 사선 핸들 드래그 및 방향키 크기 조절. pin/point와 기존 v1 저장 키 호환, 선택적 size 추가. 움직이는 동안 저장하지 않고 pointerup에만 확정. Esc/pointercancel/lostcapture/미완료 상태 닫기 후 재열기는 마지막 확정값으로 복원.
- 창/크기 조절은 실제 맵 pan·Markdown·세션 버전과 분리. 위치·크기만 기기의 Obsidian localStorage에 저장. 작은 도움말 유지 및 크기 조절 안내 추가. 맵 전체가 미니맵 안에 들어가는 경우 내부 휠 이동을 생략하는 원래 계약 유지.
- 최종 SHA256 `4CFA3993AE3EA6F8EE622A141EA21433A5797D45895BC996333523C8F10ECB45`: strict 진단0, 회귀61suites, 격리 Obsidian16개 기본 + 10개 취소/경계 검사 통과. pointercancel은 주입 이벤트로 검사했으며 실제 터치 장치 전면 QA를 의미하지 않음.
- 시험 보관함 설치 완료. 기존 Markdown19개 및 data.json 바이트 보존. 사용자 창 강제 종료·재시작 없음, 새 런타임 적용은 재실행 후 별도 확인. EMM 앱/서버나 정식 릴리스를 이 작업에서 배포한 것은 아님.
- 근거: 세션 tmp/obsidian-wheel-resize/{probe-large.json,build.json,regression.json,native-result.json,edge-native-result.json,install-result.json,proof-minimap.png,user-vault-backup}.


## 2026-12-04 미니맵 휠 재보고 수정

- 이전 4CFA3993 후보는 fits 또는 축 경계에 따라 미니맵 내부 보기만 움직이는 계약이었고 실제 캔버스를 이동하지 않았다. 사용자 재보고에 따라 그 계약을 대체했다.
- 공개 Core `70dd577`의 `minimapForwardWheelInit`를 포팅하여 호스트 SVG의 기존 wheel 처리기로 전달한다. 일반휠=실제 맵 세로 이동, Shift휠=가로 이동, Ctrl/Cmd휠=캔버스 중심 확대. `bubbles:false`로 중복 처리 방지, ownerWindow 이벤트 생성자로 호스트 창에 맞춤. Core 원본의 SVG 전용 리스너와 달리 플러그인은 제목줄·테두리 등 전체 패널에 리스너를 연결했다. 창/크기/보기 영역 드래그 중에는 차단.
- strict0/회귀61suites/격리 Obsidian36checks 통과. fits=0 및 fits=1을 모두 명시적으로 확인하고 각 상태의 실제 pan을 검사했다. 제목줄/내부 SVG의 일반휠·두 Shift 입력 형식, Ctrl/Cmd 확대, 크기 조절 취소·재열기·경계를 확인했다. 브라우저 WheelEvent가 소수 client 좌표를 정수화함을 실측하여 확대 중심 오차를 화면 1px 미만으로 검증했다. 검증 창은 1400×900으로 고정 후 복원했다.
- 최종 후보 SHA256 `D141AFA3A518124205CEFD6A3078FCCE275B31BD0FBC12CA8E9C1C2326AE5690`를 시험 보관함에 설치. Markdown19개·data.json 보존. 사용자 창은 재시작하지 않았으며 새 런타임은 다시 실행 후 적용. 정식 릴리스·공식 등록·EMM 웹/서버 배포 없음.
- 근거: 세션 tmp/obsidian-minimap-pan/{build.json,regression.json,native-result.json,edge-native-result.json,install-result.json,proof-wheel.png,user-vault-backup}. 기존 2026-11-25 휠 관련 설명은 이 기록과 최신 README로 대체한다.

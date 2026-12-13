# Obsidian 플러그인 사용자 확인 경계

- 2026-11-18 사용자 지시: 자유 배치 불필요. 메뉴 및 좌표 이동 제외, 기존 노트 데이터는 보존.
- 메뉴·아이콘 구성을 실제 Obsidian 시험 보관함에서 검증하고 화면을 사용자에게 제시한다.
- 사용자 화면 확인 전에는 정식 릴리스 게시와 공식 목록 등록을 진행하지 않는다.
- 현재 허용: 소스 수정, 시험 보관함 설치·검증, 배포 준비. 실제 사용자 보관함 및 EMM 서버 변경 제외.
- 사용자 UI 확인: 미수신. 공개 게시·목록 등록: 미실행.

## 2026-11-18 검색 위치 반영 후보

- 기준 EMM 검색 UI 소스 `64fe3eb586118f38ed927f4e7e42382877e5f302` 반영.
- 넓은 창: 제목 옆 검색. 좁은 창: 상단 검색, 하단 테마.
- 실제 Obsidian 검색/메뉴 검사 10개, 회귀 19개 suite 성공. TypeScript 진단 0.
- 기존 시험 Markdown 10개 보존 및 설치 번들 지문 일치 확인.
- 자세한 근거: `QA-SEARCH-2026-11-18.md`.
- 사용자 확인용 실제 캡처 생성 완료. 사용자 승인 상태는 여전히 미수신.
- 최신 후보의 나머지 실제 호스트 검증은 별도로 완료해야 하며, 화면 생성/검색 검사 성공은 정식 릴리스 승인이나 전체 QA 완료를 의미하지 않음.


## 2026-11-18: Markdown 범위에 맞춰 임의 연결선 제외

사용자의 최신 요청으로 임의 연결선의 UI·명령·표시는 제외했다. 기존 선언은 보존하되 해석/자동 수정하지 않고, Markdown 계층선은 유지한다. 격리 설치 후보 `3A74E1A7E0BAB6C972189ABAE4A175941C2BEB14BDF97FAC75B0472E325F4699`는 strict 진단 0 / 53 suites 및 실제 Obsidian 해당 범위 6 checks 통과. 실제 메뉴 증거는 세션 tmp/menu-parity-20261118/no-connectors-native-proof.png. 이전 연결선 제공 계획은 철회되었다. 사용자 UI 확인 전 정식 릴리스·공식 등록 보류는 계속 유지한다.


## 2026-11-19 사용자 수정 반영 후보

AI·Integrations·협업 제거, 지정 QA 개인 템플릿 삭제, 원본 크기의 도구막대 아이콘 복원, 영역 다중선택 및 오른쪽 드래그 Pan 구현. 후보 SHA256 `D09571747C5E492D39C557212F7C7D568E8A38582606D6DB808D72D5C206C8C8`, strict0/56suites, 독립 Native 검증15개 통과. 사용자 시험 보관함에 설치했으나 현재 실행 중인 사용자 창은 재시작 대기 상태이다. 검증 화면: 세션 tmp/obsidian-user-fixes/user-fixes-native-proof.png. 공개 릴리스·공식등록 승인 아님.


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


## 2026-11-24 미니맵 도움말 크기 수정

사용자 첨부 이미지는 도움말을 작은 팝업으로 수정하는 요청이며 정식 릴리스 승인이 아님. 폭280px·투명 배경·미니맵 옆 배치·짧은 설명으로 수정했고 strict0/회귀60suites/독립 Obsidian14checks 통과. 시험 보관함 설치 및 기존 Markdown19개/data.json 보존 확인. 후보 SHA256 `EC598883DBD534B6FDC63E161A7BB85347E944BB7B1934602113C462513638E5`. 실제 검증 크기280×332.5 CSS px, 증거 tmp/obsidian-minimap-help-small/proof.png. 사용자 창은 강제 종료·재시작하지 않았으며 새 런타임 적용은 다음 재실행 후 별도 확인. 정식 게시·공식 목록 등록 보류 유지.


## 2026-11-25 휠·미니맵 크기 조절 후보

사용자 요청의 Shift+휠 보정과 우하단 크기 조절을 검증 Core f7aad7e 기반으로 포팅. strict0/회귀61suites/격리 Obsidian26checks 통과. 후보 `4CFA3993AE3EA6F8EE622A141EA21433A5797D45895BC996333523C8F10ECB45`를 시험 보관함에 설치했고 Markdown19개와 data.json을 보존했다. 사용자 창 런타임은 재실행 후 별도 확인이며 정식 릴리스·공식 등록 승인 아님. 작은 도움말 유지. 증거 tmp/obsidian-wheel-resize/proof-minimap.png.


## 2026-12-04 미니맵 내부 휠 후속 수정

fits 여부와 관계없이 미니맵 전체 영역(제목줄 포함)의 휠을 실제 캔버스 이동·확대에 연결. Core70dd577 전달 helper 활용. 후보 `D141AFA3A518124205CEFD6A3078FCCE275B31BD0FBC12CA8E9C1C2326AE5690`: strict0/회귀61suites/격리 Obsidian36checks 통과, 시험 보관함 설치 및 Markdown19개·data.json 보존. 이전의 '전체 맵이 들어가면 휠 무동작' 계약은 폐기. 사용자 창 강제 재시작 없음. 정식 릴리스 승인 아님. 증거 tmp/obsidian-minimap-pan/proof-wheel.png.

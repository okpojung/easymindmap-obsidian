# 원본 출처 (2026-11-14)

- NodeIndicators.tsx: 원본 전체, import 경로만 로컬 shim/type/tag 모듈로 변경. JSX·방향 분기·기존 pointer/click/double-click 처리·터치 크기 계산은 원본 동일.
- types.ts: 원본 LaidOutNode 중 소비 필드만 구조적으로 복사. ThemeTokens는 primary/surface만 복사. 기존 layout LaidOutNode를 그대로 전달할 수 있다.
- tagOverhang.ts: 태그 계산 경로 원본 복사. 사용하지 않는 협업 lockOverhang/nodeOverhang 및 feature flag import 제외.
- measureTextApprox.ts: 원본 CJK_RE와 measureTextApprox 함수 복사. 표 파서 제외.
- projectTags.ts: 원본의 표시용 projectChips 및 날짜/진척도 계산 복사. 저장용 cleanProject 제외.
- projectModel.ts: 원본 ProjectAssignee, MAX_ASSIGNEES, assigneeList, ProjectTags 부분 복사.
- shim.ts: useCoarse/useMedia 알고리즘을 마운트 소유 window에 연결. 원본 한국어 라벨 5개만 복사. viewport store는 React Context selector로 대체.
- 테마: 호스트 ../emm-ui가 제공하는 ORIGINAL_THEMES 사용. 원본 인디케이터는 아이콘 컴포넌트가 아닌 SVG 선으로 +를 그리므로 OriginalIcons를 사용하지 않는다.

## SHA-256 (읽은 원본 파일)

- `ui-work/core2/apps/frontend/src/editor/node-renderer/NodeIndicators.tsx`: `29329fbd4298c26bcab3733266a1151a5a31229844b026eccce714f4dbd5fb93`
- `ui-work/core2/apps/frontend/src/layout/types.ts`: `987ad21f2f7d971fbb5810d2e0b30d6eff5ba6f6192a3d529c82b30d616a5591`
- `ui-work/core2/apps/frontend/src/layout/tagOverhang.ts`: `785e1606c0019876f3eef64e59201f0ac67f28c76e2dc47a6d9bad62eae66834`
- `ui-work/core2/apps/frontend/src/editor/node-renderer/mdTable.ts`: `7eef434b9eae37af19c4b409fef1cb03695b574ccee337d2867dc6585061da63`
- `ui-work/core2/apps/frontend/src/editor/node-renderer/projectTags.ts`: `883d782e3e73a19cb91007c0fb5dd04f00134dece4a396837fd54bb1f5028eb2`
- `ui-work/core2/apps/frontend/src/hooks/useViewport.ts`: `4ae3b97d6d7c77bacaa39c481121e714fdc48921c2d2087fce04349a47c0e141`
- `ui-work/core2/apps/frontend/src/i18n/dict/editor.ts`: `0a6c81bce8ecab352928605108e9301ec14eaff9d70937ea3d98d285c7a47784`
- `ui-work/core2/packages/emm-parser/src/model.ts`: `cd44b0bc917bd1b4c389123bae54f82c69bd42f67df73839c841eeb5b26d67bd`

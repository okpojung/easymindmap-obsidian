# 원본 NodeIndicators 호스트

API

- mountOriginalIndicators(host: SVGGElement, context: OriginalIndicatorsContext): OriginalIndicatorsMount
- 반환값: update(context), destroy(). update는 전체 context 교체이며 destroy 이후 update와 중복 destroy는 무시한다.
- context: node, zoom, theme, rootChildSides?, rootCollapsible?, effLayout?, onAddChild(side?), onAddParent, onAddSiblingBefore, onAddSiblingAfter.
- zoom은 원본 퍼센트 단위: 100=1배, 50=0.5배. 테마는 light/dark.
- rootChildSides는 ('left'|'right'|'down')[], onAddChild side는 'left'|'right'|undefined.
- host는 전용 빈 SVG g이며 드래그 가능한 노드 그룹 밖의 오버레이에 둔다. 지우거나 교체하기 전에 destroy(). React root를 매 프레임 새로 만들지 말고 update()를 사용한다.
- 최초/갱신 렌더는 flushSync로 반영한다. JSX 빌드는 react-jsx 또는 automatic 설정을 사용한다. 기존 빌드 스크립트/설정은 변경하지 않았다.

## 보존된 동작과 경계

- left 분기는 timeline 분기보다 먼저 평가된다. timeline의 axis/stack 및 up/down 분기를 원본 그대로 보존했다.
- 루트 left 버튼은 onAddChild('left'), right 및 **down** 버튼은 원본처럼 onAddChild('right')를 호출한다. 비루트 child는 undefined를 전달한다. 호출 의미를 호스트에서 재해석해 UI 방향 매핑을 바꾸지 않는다.
- bubble-phase native pointerdown 차단을 마운트에 추가했다. 원본 onClick과 onPointerDown/onDoubleClick은 그대로다. preventDefault를 쓰지 않아 터치 click을 차단하지 않는다.
- 상위 SVG의 capture-phase drag listener는 하위에서 중단할 수 없다. 그런 리스너가 있다면 부모 코드에서 [data-add-indicator] 대상 제외가 필요하다.
- 실제 노드 생성과 저장은 부모 callback 소유다. 현재 styles.side 저장 필드는 미지원이므로 이 어댑터가 좌/우 브랜치 방향의 영속 저장을 보장하지 않는다. 사용한 side는 callback으로 정확히 전달한다.
- 전역 저장소, 서비스, 네트워크, Alt+M/global keydown 등록이 없다. 문서별 ownerWindow와 마운트별 React Context를 사용한다.

## 검증

저장소 루트에서:

    node obsidian-plugin/src/emm-indicators/verify.cjs

확인 결과: 원본 import 외 전체 코드 동일, strict TypeScript 0 diagnostics, 밝음/어두움 SSR, 17개 방향 사례, 56개 클릭 callback, 터치 확대율과 4배 상한, 태그 줄 여백, 루트 접기 여백, destroy/update 계약 통과.

생명주기 검증은 fake renderer/host 계약 검사다. 실제 브라우저 이벤트 전파·Obsidian 화면·부모 action의 저장 결과는 이 검사로 확인하지 않으며 부모 통합 검증 대상이다.

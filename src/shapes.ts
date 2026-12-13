/** Vendored DOM adapter: ui-work/core2/apps/frontend/src/editor/node-renderer/NodeRenderer.tsx
 * NodeShape, borderDash and double-border block; inspected 2026-11-14.
 * Geometry expressions are copied unchanged. CYLINDER_CAP=18 from sizeNodeForText.ts.
 * none is an empty group, equivalent to original null; caller owns hit targets/underline.
 */
const NS = 'http://www.w3.org/2000/svg';
const CYLINDER_CAP = 18;
type Attrs = Record<string, string | number>;
export interface ShapeOptions { depth?: number; borderStyle?: 'solid' | 'dashed' | 'dotted' | 'double' }
export interface ShapeGeometry { tag: 'rect' | 'ellipse' | 'polygon' | 'path' | 'g'; attrs: Attrs; children?: ShapeGeometry[] }
export const SHAPE_GEOMETRY_SOURCE = 'ui-work/core2/apps/frontend/src/editor/node-renderer/NodeRenderer.tsx:NodeShape';
export function shapeGeometry(shape: string, x0: number, y0: number, w: number, h: number, depth = 1): ShapeGeometry {
  const n = { x: x0 + w / 2, y: y0 + h / 2, w, h, depth }, x1 = x0 + w, y1 = y0 + h;
  // 도형 없음 — 아무것도 그리지 않는다. 노드 자체는 그대로라 선택
  // 점선·연결선·＋버튼·접기 칩은 모두 따로 그려지므로 영향이 없다.
  if (shape === 'none') return { tag: 'g', attrs: {} };

  if (shape === 'ellipse') {
    return ({ tag: 'ellipse', attrs: { cx: n.x, cy: n.y, rx: n.w / 2, ry: n.h / 2 } });
  }
  if (shape === 'diamond') {
    return (
      ({ tag: 'polygon', attrs: { points: `${n.x},${y0} ${x1},${n.y} ${n.x},${y1} ${x0},${n.y}` } })
    );
  }
  if (shape === 'hexagon') {
    // 가로로 긴 육각형 — 좌우 꼭짓점이 45° 로 빠진다 (2026-10-23 사용자 요청, 첨부 그림)
    const i = Math.min(n.h / 2, n.w * 0.25);
    return (
      ({ tag: 'polygon', attrs: { points: `${x0 + i},${y0} ${x1 - i},${y0} ${x1},${n.y} ${x1 - i},${y1} ${x0 + i},${y1} ${x0},${n.y}` } })
    );
  }
  if (shape === 'parallelogram') {
    const s = Math.min(20, n.w * 0.16);
    return (
      ({ tag: 'polygon', attrs: { points: `${x0 + s},${y0} ${x1},${y0} ${x1 - s},${y1} ${x0},${y1}` } })
    );
  }
  if (shape === 'arrow-left') {
    // ◀ 왼쪽 화살표 — 촉이 왼쪽 중앙, 몸통은 오른쪽
    const a = Math.min(26, n.w * 0.24);
    return (
      ({ tag: 'polygon', attrs: { points: `${x0},${n.y} ${x0 + a},${y0} ${x1},${y0} ${x1},${y1} ${x0 + a},${y1}` } })
    );
  }
  if (shape === 'arrow-right') {
    // ▶ 오른쪽 화살표 — 촉이 오른쪽 중앙
    const a = Math.min(26, n.w * 0.24);
    return (
      ({ tag: 'polygon', attrs: { points: `${x1},${n.y} ${x1 - a},${y1} ${x0},${y1} ${x0},${y0} ${x1 - a},${y0}` } })
    );
  }
  if (shape === 'cylinder') {
    // ⛁ 원통 — 위 뚜껑 타원 + 몸통 + 아래 볼록 바닥
    const ry = Math.min(CYLINDER_CAP / 2, n.h * 0.18);
    return (
      ({ tag: 'g', attrs: {}, children: [
        ({ tag: 'path', attrs: { d: `M ${x0} ${y0 + ry} V ${y1 - ry} A ${n.w / 2} ${ry} 0 0 0 ${x1} ${y1 - ry} V ${y0 + ry}` } }) ,
        ({ tag: 'ellipse', attrs: { cx: n.x, cy: y0 + ry, rx: n.w / 2, ry: ry } })
      ] })
    );
  }
  if (shape === 'offpage') {
    // ⬟ 페이지 연결자 — 위는 사각, 아래는 가운데로 모이는 뾰족한 끝 (순서도, 2026-10-23)
    const d = Math.min(n.h * 0.35, n.w * 0.5);
    return (
      ({ tag: 'polygon', attrs: { points: `${x0},${y0} ${x1},${y0} ${x1},${y1 - d} ${n.x},${y1} ${x0},${y1 - d}` } })
    );
  }
  if (shape === 'document') {
    // 문서 — 아래 변이 물결 (순서도, 2026-10-23)
    const a = Math.min(8, n.h * 0.14);
    return (
      ({ tag: 'path', attrs: { d: `M ${x0} ${y0} H ${x1} V ${y1 - 1.6 * a} C ${x1 - n.w * 0.3} ${y1 - 3.4 * a} ${x0 + n.w * 0.45} ${y1 + 1.6 * a} ${x0} ${y1 - 0.2 * a} Z` } })
    );
  }
  if (shape === 'pentagon') {
    // ⬠ 정오각형을 상자에 맞춰 늘림 — 꼭짓점이 위, 바닥이 평평
    const px = (u: number) => x0 + n.w * u, py = (v: number) => y0 + n.h * v;
    return (
      ({ tag: 'polygon', attrs: { points: `${px(0.5)},${py(0)} ${px(1)},${py(0.382)} ${px(0.809)},${py(1)} ${px(0.191)},${py(1)} ${px(0)},${py(0.382)}` } })
    );
  }
  if (shape === 'house') {
    // 집 모양 — 위로 뾰족한 오각형 (2026-10-23)
    const d = Math.min(n.h * 0.35, n.w * 0.5);
    return ({ tag: 'polygon', attrs: { points: `${n.x},${y0} ${x1},${y0 + d} ${x1},${y1} ${x0},${y1} ${x0},${y0 + d}` } });
  }
  if (shape === 'card') {
    // 카드 — 왼쪽 위 모서리를 비스듬히 자른 사각형
    const k = Math.min(n.h * 0.35, 16);
    return ({ tag: 'polygon', attrs: { points: `${x0 + k},${y0} ${x1},${y0} ${x1},${y1} ${x0},${y1} ${x0},${y0 + k}` } });
  }
  if (shape === 'stored-data') {
    // 저장 데이터 — 왼쪽은 바깥으로 볼록, 오른쪽은 안으로 오목
    const k = Math.min(14, n.w * 0.15);
    return ({ tag: 'path', attrs: { d: `M ${x0 + k} ${y0} L ${x1} ${y0} Q ${x1 - k} ${n.y} ${x1} ${y1} L ${x0 + k} ${y1} Q ${x0 - k} ${n.y} ${x0 + k} ${y0} Z` } });
  }
  if (shape === 'tape') {
    // 종이 테이프 — 위아래 변이 물결
    const a = Math.min(7, n.h * 0.15);
    return (
      ({ tag: 'path', attrs: { d: `M ${x0} ${y0 + a} C ${x0 + n.w / 3} ${y0 - a} ${x0 + (2 * n.w) / 3} ${y0 + 3 * a} ${x1} ${y0 + a} L ${x1} ${y1 - a} C ${x0 + (2 * n.w) / 3} ${y1 + a} ${x0 + n.w / 3} ${y1 - 3 * a} ${x0} ${y1 - a} Z` } })
    );
  }
  if (shape === 'drum') {
    // 가로 원통 — 왼쪽은 둥근 끝, 오른쪽은 마구리 타원이 보인다
    const rx = Math.min(10, n.w * 0.12), ry = n.h / 2;
    return (
      ({ tag: 'g', attrs: {}, children: [
        ({ tag: 'path', attrs: { d: `M ${x0 + rx} ${y0} H ${x1 - rx} A ${rx} ${ry} 0 0 1 ${x1 - rx} ${y1} H ${x0 + rx} A ${rx} ${ry} 0 0 1 ${x0 + rx} ${y0} Z` } }) ,
        ({ tag: 'ellipse', attrs: { cx: x1 - rx, cy: n.y, rx: rx, ry: ry } })
      ] })
    );
  }
  if (shape === 'star') {
    // ★ 5각 별 — 박스에 맞춰 늘린 별 (텍스트는 중앙)
    const pts: string[] = [];
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const k = i % 2 === 0 ? 1 : 0.45;
      pts.push(`${n.x + Math.cos(ang) * (n.w / 2) * k},${n.y + Math.sin(ang) * (n.h / 2) * k}`);
    }
    return ({ tag: 'polygon', attrs: { points: pts.join(' ') } });
  }

  // rect family
  const rx = shape === 'rectangle' ? 2 : shape === 'pill' ? n.h / 2 : n.depth === 0 ? 14 : 10;
  return ({ tag: 'rect', attrs: { x: x0, y: y0, width: n.w, height: n.h, rx: rx } });
}

/** Core NodeRenderer.borderDash. */
export function borderDash(style: string | undefined, width: number): string | undefined {
  if (style === 'dashed') return `${Math.max(4, width * 3)} ${Math.max(3, width * 2)}`;
  if (style === 'dotted') return `${Math.max(1, width)} ${Math.max(3, width * 2)}`;
  return undefined;
}
function appendGeometry(parent: SVGElement, geometry: ShapeGeometry, attrs: Attrs): SVGElement {
  const el = parent.ownerDocument.createElementNS(NS, geometry.tag);
  // Composite primitives each receive common attributes, exactly as core JSX.
  for (const [k, v] of Object.entries(geometry.tag === 'g' ? geometry.attrs : { ...geometry.attrs, ...attrs })) el.setAttribute(k, String(v));
  if (geometry.children) for (const child of geometry.children) appendGeometry(el, child, attrs);
  parent.appendChild(el);
  return el;
}
export function nodeShape(parent: SVGElement, shape: string, x: number, y: number, w: number, h: number, attrs: Attrs, options: ShapeOptions = {}): SVGElement {
  const width = Number(attrs['stroke-width'] ?? 1), paint = { ...attrs };
  const dash = borderDash(options.borderStyle, width);
  if (dash) paint['stroke-dasharray'] = dash;
  else if (options.borderStyle) delete paint['stroke-dasharray'];
  if (options.borderStyle !== 'double' || shape === 'none') return appendGeometry(parent, shapeGeometry(shape, x, y, w, h, options.depth), paint);
  const group = parent.ownerDocument.createElementNS(NS, 'g');
  parent.appendChild(group);
  appendGeometry(group, shapeGeometry(shape, x, y, w, h, options.depth), paint);
  const iw = Math.max(10, w - 9), ih = Math.max(8, h - 9);
  const inner: Attrs = { ...paint, fill: 'none', 'stroke-width': Math.max(1, width * 0.85) };
  // The inner outline must not inherit fill classes or duplicate the outer shadow.
  delete inner.class; delete inner.filter;
  appendGeometry(group, shapeGeometry(shape, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih, options.depth), inner);
  return group;
}

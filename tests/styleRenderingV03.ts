import { nodeShape, shapeGeometry, borderDash, type ShapeGeometry } from '../src/shapes';
import { resolveNodeStyle, readableTextOn, type RenderStyleDefaults } from '../src/styleRendering';
import { STYLE_SHAPES } from '../src/styleContract';
let count = 0;
function eq(actual: unknown, expected: unknown, label: string) {
  count++; if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(`${label}: ${JSON.stringify(actual)} != ${JSON.stringify(expected)}`);
}
class FakeElement {
  attrs: Record<string, string> = {};
  children: FakeElement[] = [];
  ownerDocument = fakeDocument;
  constructor(public tagName: string) {}
  setAttribute(k: string, v: string) { this.attrs[k] = v; }
  appendChild(c: FakeElement) { this.children.push(c); return c; }
}
const fakeDocument = { createElementNS(ns: string, tag: string) { eq(ns, 'http://www.w3.org/2000/svg', 'SVG namespace'); return new FakeElement(tag); } };
const render = (shape: string, options: Parameters<typeof nodeShape>[7] = {}) => {
  const parent = new FakeElement('svg');
  const el = nodeShape(parent as unknown as SVGElement, shape, 10, 20, 120, 60, { fill: '#fed', stroke: '#123', 'stroke-width': 2, class: 'emm-box' }, options);
  eq(parent.children.length, 1, `${shape} attached once`);
  eq(el, parent.children[0], `${shape} returns attached root`);
  return parent.children[0];
};
// Numeric golden fixtures transcribed from core NodeShape for (10,20,120,60).
const fixtures: Record<string, ShapeGeometry> = {
  none: { tag: 'g', attrs: {} },
  rounded: { tag: 'rect', attrs: { x: 10, y: 20, width: 120, height: 60, rx: 10 } },
  rectangle: { tag: 'rect', attrs: { x: 10, y: 20, width: 120, height: 60, rx: 2 } },
  pill: { tag: 'rect', attrs: { x: 10, y: 20, width: 120, height: 60, rx: 30 } },
  ellipse: { tag: 'ellipse', attrs: { cx: 70, cy: 50, rx: 60, ry: 30 } },
  diamond: { tag: 'polygon', attrs: { points: '70,20 130,50 70,80 10,50' } },
  hexagon: { tag: 'polygon', attrs: { points: '40,20 100,20 130,50 100,80 40,80 10,50' } },
  parallelogram: { tag: 'polygon', attrs: { points: '29.2,20 130,20 110.8,80 10,80' } },
  'arrow-left': { tag: 'polygon', attrs: { points: '10,50 36,20 130,20 130,80 36,80' } },
  'arrow-right': { tag: 'polygon', attrs: { points: '130,50 104,80 10,80 10,20 104,20' } },
  cylinder: { tag: 'g', attrs: {}, children: [
    { tag: 'path', attrs: { d: 'M 10 29 V 71 A 60 9 0 0 0 130 71 V 29' } },
    { tag: 'ellipse', attrs: { cx: 70, cy: 29, rx: 60, ry: 9 } },
  ] },
  document: { tag: 'path', attrs: { d: 'M 10 20 H 130 V 67.2 C 94 52.8 64 92.8 10 78.4 Z' } },
  offpage: { tag: 'polygon', attrs: { points: '10,20 130,20 130,59 70,80 10,59' } },
  pentagon: { tag: 'polygon', attrs: { points: '70,20 130,42.92 107.08000000000001,80 32.92,80 10,42.92' } },
  house: { tag: 'polygon', attrs: { points: '70,20 130,41 130,80 10,80 10,41' } },
  card: { tag: 'polygon', attrs: { points: '26,20 130,20 130,80 10,80 10,36' } },
  'stored-data': { tag: 'path', attrs: { d: 'M 24 20 L 130 20 Q 116 50 130 80 L 24 80 Q -4 50 24 20 Z' } },
  tape: { tag: 'path', attrs: { d: 'M 10 27 C 50 13 90 41 130 27 L 130 73 C 90 87 50 59 10 73 Z' } },
  drum: { tag: 'g', attrs: {}, children: [
    { tag: 'path', attrs: { d: 'M 20 20 H 120 A 10 30 0 0 1 120 80 H 20 A 10 30 0 0 1 20 20 Z' } },
    { tag: 'ellipse', attrs: { cx: 120, cy: 50, rx: 10, ry: 30 } },
  ] },
};
// Star's trig coordinates are checked numerically below to avoid platform rounding.
eq(STYLE_SHAPES.length, 20, '20 bounded shapes');
function checkDOM(el: FakeElement, g: ShapeGeometry, label: string) {
  eq(el.tagName, g.tag, `${label} tag`);
  for (const [k,v] of Object.entries(g.attrs)) eq(el.attrs[k], String(v), `${label} ${k}`);
  if (g.tag !== 'g') { eq(el.attrs.fill, '#fed', `${label} fill`); eq(el.attrs.stroke, '#123', `${label} stroke`); }
  eq(el.children.length, g.children?.length ?? 0, `${label} children`);
  (g.children ?? []).forEach((child,i) => checkDOM(el.children[i], child, `${label}/${i}`));
}
for (const shape of STYLE_SHAPES) {
  const geometry = shapeGeometry(shape, 10, 20, 120, 60);
  if (shape !== 'star') eq(geometry, fixtures[shape], `${shape} core geometry`);
  checkDOM(render(shape), geometry, shape);
  const double = render(shape, { borderStyle: 'double' });
  eq(double.children.length, shape === 'none' ? 0 : 2, `${shape} double body count`);
}
const star = String(shapeGeometry('star', 10, 20, 120, 60).attrs.points).split(' ').map(s => s.split(',').map(Number));
eq(star.length, 10, 'star has ten corners');
star.forEach(([x,y],i) => { const r = Math.hypot((x-70)/60,(y-50)/30); eq(Math.abs(r-(i%2 ? .45 : 1)) < 1e-12, true, 'star core inner radius .45'); });
eq(shapeGeometry('rounded', 10,20,120,60,0).attrs.rx, 14, 'root rounded radius');
eq(shapeGeometry('hexagon', 0,0,20,100).attrs.points, '5,0 15,0 20,50 15,100 5,100 0,50', 'hexagon width cap');
eq(shapeGeometry('cylinder', 0,0,20,10).children?.[1].attrs.ry, 1.7999999999999998, 'small cylinder cap');
const doubleRect = render('rectangle', { borderStyle: 'double' });
eq(doubleRect.children[1].attrs.x, '14.5', 'double inset x');
eq(doubleRect.children[1].attrs.width, '111', 'double width');
eq(doubleRect.children[1].attrs.fill, 'none', 'double inner no fill');
eq(doubleRect.children[1].attrs.class, undefined, 'double inner no fill class');
eq(doubleRect.children[1].attrs['stroke-width'], '1.7', 'double inner stroke');
eq(render('ellipse', { borderStyle: 'dashed' }).attrs['stroke-dasharray'], '6 4', 'DOM dashed');
eq(render('ellipse', { borderStyle: 'dotted' }).attrs['stroke-dasharray'], '2 4', 'DOM dotted');
eq(borderDash('dashed',1), '4 3', 'dash minimum');
eq(borderDash('solid',2), undefined, 'solid not dashed');
const d: RenderStyleDefaults = { depth: 1, fill: '#458', borderColor: '#abc', textColor: 'var(--text-normal)', fillOpacity: .16, fontWeight: 600, align: 'left' };
const base = resolveNodeStyle(undefined,d);
eq([base.fill,base.borderColor,base.textColor,base.fillOpacity,base.fontWeight,base.align], ['#458','#abc','var(--text-normal)',.16,600,'left'], 'undefined baseline preserved');
eq([base.strike,base.underline,base.highlight,base.fontStyle,base.textDecoration], [false,false,false,'normal','none'], 'baseline text invariants');
for (const depth of [0,1,3]) {
  const normal = resolveNodeStyle({}, {...d,depth});
  const tight = resolveNodeStyle({paddingPreset:'tight'}, {...d,depth});
  const wide = resolveNodeStyle({paddingPreset:'wide'}, {...d,depth});
  eq([normal.paddingX,normal.paddingY], depth === 0 ? [22,14] : [14,9], 'normal core padding');
  eq([tight.paddingX,tight.paddingY], depth === 0 ? [8,6] : [4,3], 'tight core padding');
  eq([wide.paddingX,wide.paddingY], depth === 0 ? [32,20] : [24,15], 'wide core padding');
}
eq(readableTextOn('#fff'), '#1F1B16', 'light fill text');
eq(readableTextOn('#000'), '#F8F5EF', 'dark fill text');
eq(readableTextOn('#ffff'), '#1F1B16', 'opaque alpha shorthand');
eq(readableTextOn('#0000'), 'var(--text-normal)', 'transparent alpha canvas');
eq(readableTextOn('#ffffff80'), 'var(--text-normal)', 'partial alpha canvas');
const explicit = resolveNodeStyle({fillColor:'#fff',borderColor:'#001',fontWeight:'normal',fontStyle:'italic',strike:true,underline:true,highlight:true,align:'right',borderStyle:'dotted'},d);
eq([explicit.fill,explicit.fillOpacity,explicit.textColor,explicit.borderColor], ['#fff',1,'#1F1B16','#001'], 'explicit fill border contrast');
eq([explicit.fontWeight,explicit.fontStyle,explicit.textDecoration,explicit.highlight,explicit.align], [400,'italic','underline line-through',true,'right'], 'explicit emphasis/align');
eq(resolveNodeStyle({fontWeight:'bold'},d).fontWeight,700,'bold');
for (const style of [{fillColor:'transparent'}, {shape:'none',fillColor:'#000'}]) {
 const s = resolveNodeStyle(style,{...d,depth:0,textColor:'#fff',canvasTextColor:'#222'});
 eq([s.fill,s.textColor,s.fillOpacity],['transparent','#222',1],'none/transparent canvas contrast');
 eq(resolveNodeStyle({...style,textColor:'#f00'},d).textColor,'#f00','explicit text wins');
}
const none = resolveNodeStyle({shape:'none',paddingPreset:'wide'},d);
eq([none.paddingX,none.paddingY],[0,3],'none padding independent of preset');
eq(resolveNodeStyle({strike:false,underline:false,highlight:false},d).textDecoration,'none','explicit false resets');
console.log(`styleRenderingV03: ${count} assertions passed; 20 original geometries + DOM + style calculations`);

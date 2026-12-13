// panels.ts — 편집 도구 패널(레이아웃·템플릿·설정·스타일·노트·도움말·개요)을 순수 DOM 으로 채운다.
// 'obsidian' 을 import 하지 않고 innerHTML 도 쓰지 않는다. 부모(editorChrome.showPanel)가
// body 와 ctx 를 넘기면 이 모듈이 내용을 만든다. 저장은 Obsidian 자동 저장이 맡는다.

import type { LayoutType, MapSettings, ShapeType, TextAlign } from '@emm/model';
import { visibleNoteCount, type Model } from './model';
import type { MapPreferences } from './preferences';
import { COLOR_HEX, COLOR_NAMES, type NodeStyle } from './emmBlock';

export interface PanelContext {
  lang: 'ko' | 'en';
  model: Model;
  preferences: MapPreferences;
  selected: number | null;
  layouts: Array<{ id: LayoutType; ko: string; en: string }>;
  templates: Array<{ id: string; name: string; desc: string; layout: LayoutType; user?: boolean }>;
  actions: {
    preferences(patch: Partial<MapPreferences>): void;
    nodeLayout(layout: LayoutType | null): void;
    style(patch: Partial<NodeStyle> | null): void;
    template(id: string): void;
    saveTemplate(name: string): void;
    deleteTemplate(id: string): void;
    select(i: number): void;
    showNote(i: number): void;
  };
}

export type PanelKey = 'layout' | 'templates' | 'settings' | 'style' | 'note' | 'help' | 'outline';

const ROOT_ONLY: ReadonlySet<string> = new Set(['radial-bidirectional', 'tree-down', 'kanban']);
const SHAPES: Array<[ShapeType | '', string, string]> = [
  ['', '기본', 'Default'], ['none', '없음', 'None'], ['rounded', '둥근 사각', 'Rounded'],
  ['rectangle', '사각', 'Rectangle'], ['pill', '알약', 'Pill'], ['ellipse', '타원', 'Ellipse'],
  ['diamond', '마름모', 'Diamond'], ['hexagon', '육각형', 'Hexagon'], ['parallelogram', '평행사변형', 'Parallelogram'],
  ['arrow-left', '왼쪽 화살표', 'Arrow left'], ['arrow-right', '오른쪽 화살표', 'Arrow right'],
  ['cylinder', '원통', 'Cylinder'], ['star', '별', 'Star'],
];
const FONTS: Array<[string, string, string]> = [
  ['', '시스템 기본', 'System default'],
  ['sans-serif', '고딕(sans-serif)', 'Sans-serif'],
  ['serif', '명조(serif)', 'Serif'],
  ['monospace', '고정폭(monospace)', 'Monospace'],
  ['"Malgun Gothic", sans-serif', '맑은 고딕', 'Malgun Gothic'],
  ['"Noto Sans KR", sans-serif', 'Noto Sans KR', 'Noto Sans KR'],
  ['"Noto Serif KR", serif', 'Noto Serif KR', 'Noto Serif KR'],
  ['Arial, sans-serif', 'Arial', 'Arial'],
  ['Georgia, serif', 'Georgia', 'Georgia'],
  ['"Courier New", monospace', 'Courier New', 'Courier New'],
];
const ALIGNS: Array<[TextAlign | '', string, string]> = [
  ['', '기본', 'Default'], ['left', '왼쪽', 'Left'], ['center', '가운데', 'Center'], ['right', '오른쪽', 'Right'],
];
const COLOR_LABEL: Record<string, [string, string]> = {
  red: ['빨강', 'Red'], orange: ['주황', 'Orange'], yellow: ['노랑', 'Yellow'], green: ['초록', 'Green'],
  teal: ['청록', 'Teal'], blue: ['파랑', 'Blue'], purple: ['보라', 'Purple'], pink: ['분홍', 'Pink'], gray: ['회색', 'Gray'],
};

type El = HTMLElement;

function mk<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** 입력 keydown 은 에디터 단축키로 새지 않게 막는다. ESC 는 상위(닫기)가 받도록 둔다. */
function guardKeys(e: HTMLElement): void {
  e.addEventListener('keydown', (ev) => { if ((ev as KeyboardEvent).key !== 'Escape') ev.stopPropagation(); });
}

function btn(label: string, onClick: () => void, title?: string, cls = 'emm-panel-btn'): HTMLButtonElement {
  const b = mk('button', cls, label);
  b.type = 'button';
  b.title = title ?? label;
  b.setAttribute('aria-label', title ?? label);
  b.addEventListener('click', onClick);
  return b;
}

function section(body: El, title: string, hint?: string): El {
  const s = mk('section', 'emm-panel-section');
  s.appendChild(mk('h4', 'emm-panel-title', title));
  if (hint) s.appendChild(mk('p', 'emm-panel-hint', hint));
  body.appendChild(s);
  return s;
}

function row(label: string, control: El): El {
  const r = mk('label', 'emm-panel-row');
  r.style.display = 'flex';
  r.style.alignItems = 'center';
  r.style.gap = '6px';
  r.style.flexWrap = 'wrap';
  r.appendChild(mk('span', 'emm-panel-label', label));
  r.appendChild(control);
  return r;
}

function select(opts: Array<[string, string]>, value: string, onChange: (v: string) => void, label: string): HTMLSelectElement {
  const s = mk('select', 'emm-panel-select');
  s.title = label;
  s.setAttribute('aria-label', label);
  for (const [v, t] of opts) {
    const o = mk('option', undefined, t);
    o.value = v;
    s.appendChild(o);
  }
  s.value = opts.some(([v]) => v === value) ? value : '';
  guardKeys(s);
  s.addEventListener('change', () => onChange(s.value));
  return s;
}

function clamp(n: number, lo: number, hi: number): number { return Math.min(hi, Math.max(lo, n)); }

/** range + number 한 쌍. 값은 [lo,hi] 로 고정해 onChange 로 보낸다. */
function rangePair(label: string, value: number, lo: number, hi: number, step: number, onChange: (v: number) => void): El {
  const wrap = mk('span', 'emm-panel-range');
  wrap.style.display = 'inline-flex';
  wrap.style.gap = '6px';
  wrap.style.alignItems = 'center';
  const r = mk('input', 'emm-panel-input');
  r.type = 'range';
  const n = mk('input', 'emm-panel-input');
  n.type = 'number';
  for (const i of [r, n]) {
    i.min = String(lo); i.max = String(hi); i.step = String(step);
    i.value = String(value);
    i.title = label; i.setAttribute('aria-label', label);
    guardKeys(i);
  }
  n.style.width = '4.5em';
  const apply = (src: HTMLInputElement) => {
    const v = parseFloat(src.value);
    if (!Number.isFinite(v)) return;
    const c = clamp(Math.round(v / step) * step, lo, hi);
    const f = Number(c.toFixed(2));
    r.value = String(f); n.value = String(f);
    onChange(f);
  };
  r.addEventListener('input', () => apply(r));
  n.addEventListener('change', () => apply(n));
  wrap.appendChild(r); wrap.appendChild(n);
  return wrap;
}

function layoutPreview(id:string): SVGSVGElement {
  const ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg');s.setAttribute('viewBox','0 0 96 56');s.setAttribute('class','emm-layout-preview');s.setAttribute('aria-hidden','true');
  const draw=(tag:string,attrs:Record<string,string|number>)=>{const e=document.createElementNS(ns,tag);for(const[k,v]of Object.entries(attrs))e.setAttribute(k,String(v));s.appendChild(e);return e;};
  if(id==='kanban'){for(let col=0;col<3;col++){draw('rect',{x:3+col*31,y:3,width:27,height:50,rx:3,fill:'none',stroke:'currentColor',opacity:.3});for(let row=0;row<3;row++)draw('rect',{x:7+col*31,y:8+row*13,width:19,height:8,rx:2,fill:'var(--interactive-accent)',opacity:row===0?.8:.3});}return s;}
  let pts:number[][]=[],edges:number[][]=[];
  if(id==='radial-bidirectional'){pts=[[48,28],[13,9],[13,28],[13,47],[82,9],[82,28],[82,47]];edges=[[0,1],[0,2],[0,3],[0,4],[0,5],[0,6]];}
  else if(id==='tree-down'){pts=[[48,7],[18,27],[48,27],[78,27],[8,47],[28,47],[68,47],[88,47]];edges=[[0,1],[0,2],[0,3],[1,4],[1,5],[3,6],[3,7]];}
  else if(id==='timeline'||id==='timeline-center'){pts=[[id==='timeline'?12:48,28],[12,28],[36,28],[60,28],[84,28],[36,8],[60,48],[84,8]];edges=[[1,4],[2,5],[3,6],[4,7]];}
  else if(id==='process-tree-right'){pts=[[12,10],[43,10],[43,29],[43,48],[79,29],[79,48]];edges=[[0,1],[1,2],[2,3],[2,4],[3,5]];}
  else{pts=[[12,28],[47,9],[47,28],[47,47],[81,6],[81,19],[81,40],[81,51]];edges=[[0,1],[0,2],[0,3],[1,4],[1,5],[3,6],[3,7]];}
  for(const[a,b]of edges){const p=pts[a],q=pts[b];draw('path',{d:id==='hierarchy-right'?'M '+p[0]+' '+p[1]+' H '+(p[0]+q[0])/2+' V '+q[1]+' H '+q[0]:'M '+p[0]+' '+p[1]+' L '+q[0]+' '+q[1],fill:'none',stroke:'var(--interactive-accent)','stroke-width':1.3,opacity:.6});}
  pts.forEach(([x,y],i)=>draw('rect',{x:x-(i===0?8:5),y:y-3,width:i===0?16:10,height:6,rx:2,fill:'var(--interactive-accent)',opacity:i===0?1:.55}));return s;
}
function decorateLayout(button:HTMLButtonElement,id:string):void{const label=button.textContent??'';button.textContent='';button.classList.add('emm-layout-card');button.append(layoutPreview(id),mk('span','emm-layout-label',label));}

export function fillPanel(key: PanelKey, body: HTMLElement, ctx: PanelContext): void {
  body.textContent = '';
  const ko = ctx.lang === 'ko';
  const t = (a: string, b: string) => (ko ? a : b);
  // 부모가 저장 뒤 패널을 다시 그리지 않을 수 있어, 바뀐 값은 지역 사본에 먼저 반영한다.
  let prefs: MapPreferences = ctx.preferences;
  const patchPrefs = (p: Partial<MapPreferences>) => {
    prefs = { ...prefs, ...p } as MapPreferences;
    ctx.preferences = prefs;
    ctx.actions.preferences(p);
  };
  const sel = ctx.selected != null && ctx.selected >= 0 && ctx.selected < ctx.model.flat.length ? ctx.selected : null;
  const selNode = sel != null ? ctx.model.flat[sel] : null;
  const L = (id: string) => { const x = ctx.layouts.find((l) => l.id === id); return x ? (ko ? x.ko : x.en) : id; };

  body.classList.add('emm-panel-body');
  const build: Record<PanelKey, () => void> = {
    layout: () => layoutPanel(),
    templates: () => templatesPanel(),
    settings: () => settingsPanel(),
    style: () => stylePanel(),
    note: () => notePanel(),
    help: () => helpPanel(),
    outline: () => outlinePanel(),
  };
  build[key]();

  function layoutPanel(): void {
    const whole = section(body, t('전체 레이아웃', 'Whole-map layout'),
      t('적용 범위: 맵 전체(중심 주제 기준). 선택한 노드와 상관없이 바뀝니다.', 'Scope: the whole map (from the center). Independent of the selected node.'));
    const cur = prefs.layout;
    const grid = mk('div', 'emm-panel-grid');
    for (const l of ctx.layouts) {
      const b = btn(ko ? l.ko : l.en, () => patchPrefs({ layout: l.id } as Partial<MapPreferences>));
      decorateLayout(b,l.id);
      b.setAttribute('aria-pressed', String(cur === l.id));
      if (cur === l.id) b.classList.add('is-active');
      grid.appendChild(b);
    }
    whole.appendChild(grid);

    const sub = section(body, t('선택한 노드 하위 레이아웃', 'Selected-subtree layout'));
    if (!selNode) {
      sub.appendChild(mk('p', 'emm-panel-hint', t('노드를 선택하면 그 노드의 하위에만 레이아웃을 적용할 수 있습니다.', 'Select a node to apply a layout to its subtree only.')));
    } else {
      sub.appendChild(mk('p', 'emm-panel-hint', t(`적용 범위: "${selNode.node.text}" 와 그 하위만.`, `Scope: "${selNode.node.text}" and its descendants only.`)));
      const own = selNode.node.layoutType ?? null;
      const g2 = mk('div', 'emm-panel-grid');
      for (const l of ctx.layouts) {
        const b = btn(ko ? l.ko : l.en, () => ctx.actions.nodeLayout(l.id));
        decorateLayout(b,l.id);
        const blocked = selNode.parent >= 0 && ROOT_ONLY.has(l.id);
        if (blocked) {
          b.disabled = true;
          b.title = t('중심 주제에서만 쓸 수 있는 레이아웃입니다.', 'Only available on the center topic.');
          b.setAttribute('aria-label', b.title + ' ' + (ko ? l.ko : l.en));
        }
        b.setAttribute('aria-pressed', String(own === l.id));
        if (own === l.id) b.classList.add('is-active');
        g2.appendChild(b);
      }
      sub.appendChild(g2);
      const rb = btn(t('상위 레이아웃 따르기(상속 복원)', 'Inherit parent layout (reset)'), () => ctx.actions.nodeLayout(null));
      rb.disabled = own == null;
      sub.appendChild(rb);
    }

    const sp = section(body, t('간격', 'Spacing'), t('1.0 이 기본입니다. 범위 0.9 ~ 3.', 'Default is 1.0. Range 0.9 to 3.'));
    sp.appendChild(row(t('가로 간격', 'Horizontal'), rangePair(t('가로 간격', 'Horizontal spacing'), num(prefs.spacingX, 1), 0.9, 3, 0.05, (v) => patchPrefs({ spacingX: v } as Partial<MapPreferences>))));
    sp.appendChild(row(t('세로 간격', 'Vertical'), rangePair(t('세로 간격', 'Vertical spacing'), num(prefs.spacingY, 1), 0.9, 3, 0.05, (v) => patchPrefs({ spacingY: v } as Partial<MapPreferences>))));
    sp.appendChild(btn(t('간격 초기화', 'Reset spacing'), () => { patchPrefs({ spacingX: 1, spacingY: 1 } as Partial<MapPreferences>); fillPanel(key, body, ctx); }));
    void L;
  }

  function templatesPanel(): void {
    const s = section(body, t('템플릿', 'Templates'),
      t('적용하면 레이아웃·스타일 설정만 바뀌고, 현재 노트의 내용(글·노트)은 그대로 유지됩니다.', 'Applying changes layout and style settings only. The current note content stays as it is.'));
    if (!ctx.templates.length) s.appendChild(mk('p', 'emm-panel-hint', t('템플릿이 없습니다.', 'No templates.')));
    const list = mk('ul', 'emm-panel-list');
    for (const tp of ctx.templates) {
      const li = mk('li', 'emm-panel-item');
      li.style.display = 'flex'; li.style.gap = '6px'; li.style.alignItems = 'center';
      const info = mk('div', 'emm-panel-info');
      info.style.flex = '1';
      info.appendChild(mk('strong', 'emm-panel-name', tp.name));
      if (tp.desc) info.appendChild(mk('div', 'emm-panel-hint', tp.desc));
      info.appendChild(mk('div', 'emm-panel-hint', t('레이아웃: ', 'Layout: ') + L(tp.layout)));
      li.appendChild(info);
      li.appendChild(btn(t('적용', 'Apply'), () => ctx.actions.template(tp.id), t(`"${tp.name}" 적용 (노트 내용 유지)`, `Apply "${tp.name}" (keeps note content)`)));
      if (tp.user) li.appendChild(btn(t('삭제', 'Delete'), () => ctx.actions.deleteTemplate(tp.id), t(`"${tp.name}" 삭제`, `Delete "${tp.name}"`)));
      list.appendChild(li);
    }
    s.appendChild(list);

    const sv = section(body, t('내 템플릿으로 저장', 'Save as my template'),
      t('현재 레이아웃과 설정을 이름을 붙여 저장합니다.', 'Saves the current layout and settings under a name.'));
    const inp = mk('input', 'emm-panel-input');
    inp.type = 'text';
    inp.placeholder = t('템플릿 이름', 'Template name');
    inp.title = inp.placeholder; inp.setAttribute('aria-label', inp.placeholder);
    inp.maxLength = 60;
    const save = () => {
      const name = inp.value.trim();
      if (!name) return;
      ctx.actions.saveTemplate(name);
      inp.value = '';
    };
    guardKeys(inp);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); save(); } });
    sv.appendChild(inp);
    sv.appendChild(btn(t('저장', 'Save'), save));
  }

  function settingsPanel(): void {
    const cur: MapSettings = (prefs.settings ?? {}) as MapSettings;
    const commit = (mutate: (s: MapSettings) => void) => {
      const base = (prefs.settings ?? {}) as MapSettings;
      const next: MapSettings = { ...base };
      if (base.levelFonts) next.levelFonts = base.levelFonts.map((x) => (x ? { ...x } : x));
      if (base.levelLayouts) next.levelLayouts = [...base.levelLayouts];
      if (base.levelShapes) next.levelShapes = [...base.levelShapes];
      if (base.noteFont) next.noteFont = { ...base.noteFont };
      mutate(next);
      patchPrefs({ settings: next } as Partial<MapPreferences>);
    };
    const intro = section(body, t('맵 설정', 'Map settings'),
      t('Obsidian이 노트에 자동 저장합니다. 상단 저장 버튼은 즉시 저장을 요청합니다. 서버 동기화는 하지 않습니다.', 'Obsidian auto-saves the note. The top Save button requests an immediate save. No server sync.'));
    intro.appendChild(btn(t('설정 전체 초기화', 'Reset all settings'), () => { patchPrefs({ settings: { levelFonts: [18,14,13,13,13].map(size=>({size,family:'',align:'center' as const})), levelLayouts:[null,null,null,null,null], levelShapes:[null,null,null,null,null], noteFont:{size:13,family:''} } } as Partial<MapPreferences>); fillPanel(key, body, ctx); }));

    const fontOpts = FONTS.map(([v, k, e]) => [v, ko ? k : e] as [string, string]);
    const alignOpts = ALIGNS.map(([v, k, e]) => [v, ko ? k : e] as [string, string]);
    const layoutOpts: Array<[string, string]> = [['', t('상위 따름', 'Inherit')], ...ctx.layouts.filter((l) => !ROOT_ONLY.has(l.id)).map((l) => [l.id, ko ? l.ko : l.en] as [string, string])];
    const shapeOpts = SHAPES.map(([v, k, e]) => [v, ko ? k : e] as [string, string]);

    for (let depth = 0; depth < 5; depth++) {
      const name = depth === 0 ? t('1레벨 (중심 주제)', 'Level 1 (center)') : depth === 4 ? t('5레벨 이하', 'Level 5 and below') : t(`${depth + 1}레벨`, `Level ${depth + 1}`);
      const s = section(body, name);
      const lf = cur.levelFonts?.[depth] ?? {};
      s.appendChild(row(t('글자 크기', 'Font size'), rangePair(t('글자 크기', 'Font size'), lf.size ?? defaultSize(depth), 10, 28, 1, (v) => commit((n) => {
        const a = [...(n.levelFonts ?? [])]; while (a.length <= depth) a.push({});
        a[depth] = { ...(a[depth] ?? {}), size: v }; n.levelFonts = a;
      }))));
      s.appendChild(row(t('글꼴', 'Font'), select(fontOpts, lf.family ?? '', (v) => commit((n) => {
        const a = [...(n.levelFonts ?? [])]; while (a.length <= depth) a.push({});
        const o = { ...(a[depth] ?? {}) }; o.family = v;
        a[depth] = o; n.levelFonts = a;
      }), t('글꼴', 'Font'))));
      s.appendChild(row(t('맞춤', 'Align'), select(alignOpts, lf.align ?? '', (v) => commit((n) => {
        const a = [...(n.levelFonts ?? [])]; while (a.length <= depth) a.push({});
        const o = { ...(a[depth] ?? {}) }; o.align = (v || 'center') as TextAlign;
        a[depth] = o; n.levelFonts = a;
      }), t('맞춤', 'Align'))));
      if (depth === 0) {
        s.appendChild(row(t('레이아웃', 'Layout'), select(ctx.layouts.map((l) => [l.id, ko ? l.ko : l.en] as [string, string]), String(prefs.layout), (v) => patchPrefs({ layout: v as LayoutType } as Partial<MapPreferences>), t('맵 전체 레이아웃', 'Whole-map layout'))));
      } else {
        s.appendChild(row(t('레이아웃', 'Layout'), select(layoutOpts, cur.levelLayouts?.[depth] ?? '', (v) => commit((n) => {
          const a = [...(n.levelLayouts ?? [])]; while (a.length <= depth) a.push(undefined);
          a[depth] = v ? (v as LayoutType) : null; n.levelLayouts = a;
        }), t('레벨 레이아웃', 'Level layout'))));
      }
      // vendor 의 levelShapes[0] 은 1레벨(중심, depth 0)이다 — 레벨 번호와 같은 index 를 쓴다.
      s.appendChild(row(t('도형', 'Shape'), select(shapeOpts, cur.levelShapes?.[depth] ?? '', (v) => commit((n) => {
        const a = [...(n.levelShapes ?? [])]; while (a.length <= depth) a.push(undefined);
        a[depth] = v ? (v as ShapeType) : null; n.levelShapes = a;
      }), t('도형', 'Shape'))));
    }

    const nf = section(body, t('노트 글꼴', 'Note font'), t('노트 보기 창에 적용됩니다. Obsidian 글 편집기의 글꼴은 바꾸지 않습니다.', 'Applies to the note viewer, not the Obsidian text editor.'));
    nf.appendChild(row(t('크기', 'Size'), rangePair(t('노트 글자 크기', 'Note font size'), cur.noteFont?.size ?? 13, 10, 28, 1, (v) => commit((n) => { n.noteFont = { ...(n.noteFont ?? {}), size: v }; }))));
    nf.appendChild(row(t('글꼴', 'Font'), select(fontOpts, cur.noteFont?.family ?? '', (v) => commit((n) => {
      const o = { ...(n.noteFont ?? {}) }; o.family = v; n.noteFont = o;
    }), t('노트 글꼴', 'Note font'))));
  }

  function stylePanel(): void {
    const s = section(body, t('노드 스타일', 'Node style'));
    if (!selNode) {
      s.appendChild(mk('p', 'emm-panel-hint', t('노드를 선택하면 색을 바꿀 수 있습니다.', 'Select a node to change its color.')));
      return;
    }
    s.appendChild(mk('p', 'emm-panel-hint', t(`대상: "${selNode.node.text}"`, `Target: "${selNode.node.text}"`)));
    const st: NodeStyle = ctx.model.styles.get(selNode.path) ?? {};
    const pal = mk('div', 'emm-panel-palette');
    pal.style.display = 'flex'; pal.style.gap = '6px'; pal.style.flexWrap = 'wrap';
    for (const c of COLOR_NAMES) {
      const lbl = ko ? COLOR_LABEL[c][0] : COLOR_LABEL[c][1];
      const b = mk('button', 'emm-panel-swatch');
      b.type = 'button'; b.title = lbl; b.setAttribute('aria-label', lbl);
      b.setAttribute('aria-pressed', String(st.color === c));
      if (st.color === c) b.classList.add('is-active');
      b.style.background = COLOR_HEX[c];
      b.style.width = '24px'; b.style.height = '24px'; b.style.borderRadius = '50%';
      b.addEventListener('click', () => ctx.actions.style({ color: c }));
      pal.appendChild(b);
    }
    s.appendChild(pal);
    const cb = mk('label', 'emm-panel-row');
    const ck = mk('input'); ck.type = 'checkbox'; ck.checked = !!st.collapsed;
    ck.title = t('접힘', 'Collapsed'); ck.setAttribute('aria-label', ck.title);
    guardKeys(ck);
    ck.addEventListener('change', () => ctx.actions.style({ collapsed: ck.checked }));
    cb.appendChild(ck); cb.appendChild(mk('span', 'emm-panel-label', t(' 하위 접기', ' Collapse children')));
    if (selNode.children.length && selNode.parent >= 0) s.appendChild(cb);
    else if (selNode.children.length) s.appendChild(mk('p', 'emm-panel-hint', t('중심의 접기·펼치기는 도구막대의 전체 버튼을 사용하세요.', 'Use the toolbar to collapse or expand the whole map.')));
    s.appendChild(btn(t('색상 초기화', 'Reset color'), () => ctx.actions.style(null)));
  }

  function notePanel(): void {
    const s = section(body, t('노트', 'Note'));
    if (!selNode || sel == null) {
      s.appendChild(mk('p', 'emm-panel-hint', t('노드를 선택하면 노트를 볼 수 있습니다.', 'Select a node to view its note.')));
      return;
    }
    const n = selNode.node;
    const count = visibleNoteCount(n);
    const has = count > 0;
    s.appendChild(mk('p', 'emm-panel-hint', t(`"${n.text}" — ${has ? `노트 ${count || 1}개` : '노트 없음'}`, `"${n.text}" — ${has ? `${count || 1} note block(s)` : 'no note'}`)));
    s.appendChild(mk('p', 'emm-panel-hint', t('노트 본문은 원문 그대로 보존됩니다.', 'Note text is preserved verbatim.')));
    const b = btn(t('노트 보기', 'View note'), () => ctx.actions.showNote(sel));
    b.disabled = !has;
    s.appendChild(b);
  }

  function helpPanel(): void {
    const s = section(body, t('단축키', 'Shortcuts'), t('노드를 선택한 상태에서 사용합니다.', 'Use with a node selected.'));
    const rows: Array<[string, string, string]> = [
      ['Space / Tab', '하위 노드 추가', 'Add child'],
      ['Enter / Shift+Space', '다음(형제) 노드 추가', 'Add next sibling'],
      ['Ctrl+Shift+Space', '이전(앞) 노드 추가', 'Add sibling before'],
      ['Ctrl+←', '부모 노드 추가', 'Add parent node'],
      ['Ctrl+Space', '여러 노드 추가', 'Add multiple nodes'],
      ['Ctrl+Z', '실행 취소', 'Undo'],
      ['Ctrl+Y', '다시 실행', 'Redo'],
    ];
    const dl = mk('dl', 'emm-panel-keys');
    for (const [k, a, b] of rows) {
      dl.appendChild(mk('dt', 'emm-panel-key', k));
      dl.appendChild(mk('dd', 'emm-panel-keydesc', ko ? a : b));
    }
    s.appendChild(dl);
    const n = section(body, t('저장과 노트', 'Saving and notes'));
    n.appendChild(mk('p', 'emm-panel-hint', t('변경은 Obsidian 이 자동 저장합니다. 노트 원문은 그대로 보존됩니다.', 'Obsidian saves changes automatically. Note text is preserved verbatim.')));
  }

  function outlinePanel(): void {
    const s = section(body, t('개요', 'Outline'), t('노드를 누르면 선택하고, 노트 아이콘을 누르면 노트를 봅니다.', 'Click a node to select it; the note button opens its note.'));
    const flat = ctx.model.flat;
    const roots = flat.filter((f) => f.parent < 0);
    const ul = mk('ul', 'emm-panel-outline');
    ul.style.listStyle = 'none'; ul.style.paddingLeft = '0';
    const walk = (i: number, seen: Set<number>) => {
      if (seen.has(i)) return;
      seen.add(i);
      const f = flat[i];
      const li = mk('li', 'emm-panel-outline-item');
      li.style.paddingLeft = `${f.depth * 14}px`;
      li.style.display = 'flex'; li.style.gap = '4px';
      const label = f.node.text || t('(빈 노드)', '(empty)');
      const b = btn(label, () => ctx.actions.select(i), t(`선택: ${label}`, `Select: ${label}`), 'emm-panel-btn emm-panel-outline-btn');
      if (sel === i) { b.classList.add('is-active'); b.setAttribute('aria-current', 'true'); }
      li.appendChild(b);
      if (f.node.note || (Array.isArray(f.node.notes) && f.node.notes.length)) {
        li.appendChild(btn(t('노트', 'Note'), () => ctx.actions.showNote(i), t(`노트 보기: ${label}`, `View note: ${label}`), 'emm-panel-btn emm-panel-note-btn'));
      }
      ul.appendChild(li);
      for (const c of f.children) walk(c, seen);
    };
    const seen = new Set<number>();
    for (const r of roots) walk(r.idx, seen);
    s.appendChild(ul);
  }
}

function num(v: unknown, d: number): number { return typeof v === 'number' && Number.isFinite(v) ? v : d; }
function defaultSize(depth: number): number { return [18, 14, 13, 13, 13][depth] ?? 13; }

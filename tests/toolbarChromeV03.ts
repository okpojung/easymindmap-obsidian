// Synthetic SSR checks for FloatingToolbarFrame control geometry. No browser, app or vault.
// Reference FloatingToolbarFrame.tsx is absent from reference64; sizes asserted here are the sibling
// ToolbarBtn reference values (28px mouse / 40px coarse, 16px glyph) plus Obsidian-button resets.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FloatingToolbarFrame } from '../vendor/emm-chrome/FloatingToolbarFrame';
import { ChromeHostContext } from '../src/emm-chrome/context';
import { THEMES } from '../vendor/emm-ui/components/design-tokens/theme';
let checks = 0; function ok(v: unknown, name: string) { if (!v) throw Error(name); checks++; }
const t = (THEMES as any).light ?? (THEMES as any)[Object.keys(THEMES)[0]];
function render(coarse: boolean) {
  const win = { localStorage: { getItem: () => null, setItem() {} }, matchMedia: (q: string) => ({ matches: coarse && q.includes('coarse'), addEventListener() {}, removeEventListener() {} }) } as unknown as Window;
  return renderToStaticMarkup(createElement(ChromeHostContext.Provider, { value: { lang: 'ko', ownerDocument: {} as Document, ownerWindow: win } }, createElement(FloatingToolbarFrame, { t, compact: false, children: createElement('i') })));
}
const style = (html: string, id: string) => { const m = html.match(new RegExp('<button[^>]*data-testid="' + id + '"[^>]*>')); if (!m) throw Error('missing ' + id); return (m[0].match(/style="([^"]*)"/) ?? [])[1] ?? ''; };
for (const [coarse, size] of [[false, 28], [true, 40]] as const) {
  const html = render(coarse);
  for (const id of ['toolbar-collapse', 'toolbar-drag', 'toolbar-pin']) {
    const s = style(html, id);
    ok(s.includes(`width:${size}px`) && s.includes(`height:${size}px`), `${id} ${size}px box`);
    ok(/padding:0(px)?(;|$)/.test(s) && s.includes('min-width:0') && s.includes('min-height:0') && s.includes('box-sizing:border-box'), `${id} neutralises host button padding/min sizes`);
    ok(s.includes('flex:0 0 auto') && s.includes('box-shadow:none') && s.includes('margin:0'), `${id} no shrink/shadow/margin`);
  }
  ok(style(html, 'toolbar-drag').includes('touch-action:none'), 'drag keeps touch-action');
  const svgs = [...html.matchAll(/<svg [^>]*>/g)].map((m) => m[0]);
  ok(svgs.length === 3 && svgs.every((s) => s.includes('width="16"') && s.includes('height="16"') && /min-width:16px/.test(s) && /min-height:16px/.test(s) && s.includes('flex:0 0 auto')), '16px glyphs cannot shrink');
}
const h = render(false);
ok(h.includes('data-testid="toolbar-collapse"') && h.includes('data-testid="toolbar-drag"') && h.includes('data-testid="toolbar-pin"') && h.includes('data-testid="canvas-floating-toolbar"'), 'existing controls and test ids kept');
ok(h.includes('aria-expanded="true"') && h.includes('aria-pressed="false"') && h.includes('data-pinned="false"'), 'collapse/pin state attributes kept');
console.log(`toolbarChromeV03: ${checks} passed`);

// Rail uses the same SVG dimensions as reference64 UnifiedSidebar.
import {RailIcon} from "../vendor/emm-chrome/RailIcon";
import {I} from "../vendor/emm-ui/components/icons";
for(const glyph of [I.Note,I.Tag,I.Template,I.Settings,I.History,I.Link,I.Palette,I.Layout,I.Smile]){const html=renderToStaticMarkup(createElement(RailIcon,{t,title:"rail",active:false,expanded:false,onClick(){},children:glyph({size:21})}));ok(html.includes(`width="21"`)&&html.includes(`height="21"`)&&html.includes("width:36px")&&html.includes("padding:0"),"reference21 rail glyph and 36px target");}
console.log(`railChromeV03: 9 passed`);

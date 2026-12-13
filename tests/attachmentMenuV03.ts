// Synthetic checks: SSR markup, pure policy/placement helpers. No browser, app or vault.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AttachmentMenu, attachmentItemReasons, placeAttachmentPopup, sameTarget, type AttachmentTarget } from '../src/emm-chrome/AttachmentMenu';
import { ChromeHostContext } from '../src/emm-chrome/context';
import { THEMES } from '../vendor/emm-ui/components/design-tokens/theme';
let checks = 0; function ok(v: unknown, name: string) { if (!v) throw Error(name); checks++; }
const src = {}, tg: AttachmentTarget = { source: src, nodeId: 'n1', documentKey: 'a.md' };
const all = { target: tg, readOnly: false, canFiles: true, canNewMd: true, hasFiles: true, hasMd: true, hasNote: true };
const r0 = attachmentItemReasons(all);
ok(Object.values(r0).every((v) => v === null), 'all enabled when capable');
ok(Object.values(attachmentItemReasons({ ...all, readOnly: true })).every((v) => !!v), 'readOnly disables all');
ok(Object.values(attachmentItemReasons({ ...all, target: null })).every((v) => !!v), 'no target disables all');
const f = attachmentItemReasons({ ...all, canFiles: false, canNewMd: '볼트 읽기 전용' });
ok(f.file && f.md === '볼트 읽기 전용' && !f.paragraph && !f.table, 'capability false/string reason, notes unaffected');
const miss = attachmentItemReasons({ ...all, hasFiles: false, hasMd: false, hasNote: false });
ok(miss.file && miss.md && miss.paragraph && miss.code && miss.table, 'missing callbacks never enabled');
ok(Object.values(attachmentItemReasons({ ...all, busy: true })).every((v) => !!v), 'busy blocks');
ok(sameTarget(tg, { ...tg }) && !sameTarget(tg, { ...tg, source: {} }) && !sameTarget(tg, { ...tg, nodeId: 'n2' }) && !sameTarget(tg, { ...tg, documentKey: 'b.md' }) && !sameTarget(tg, null), 'target identity: source/node/document');
const win = { width: 360, height: 640 }, vp = { left: 0, top: 0, right: 360, bottom: 640 };
const inside = (p: { left: number; top: number; width: number; maxHeight: number }, h: number, b = vp) => p.left >= b.left + 8 - 0.01 && p.left + p.width <= b.right - 8 + 0.01 && p.top >= b.top + 8 - 0.01 && p.top + Math.min(h, p.maxHeight) <= b.bottom - 8 + 0.01;
let p = placeAttachmentPopup({ left: 330, top: 20, right: 360, bottom: 52 }, { width: 250, height: 200 }, vp, win, 'left');
ok(inside(p, 200), 'right-edge anchor clamped'); p = placeAttachmentPopup({ left: 0, top: 20, right: 20, bottom: 52 }, { width: 250, height: 200 }, vp, win, 'right'); ok(inside(p, 200), 'left-edge right-aligned clamped');
p = placeAttachmentPopup({ left: 100, top: 600, right: 132, bottom: 632 }, { width: 250, height: 200 }, vp, win, 'left'); ok(p.top + 200 <= 632 - 6 + 0.01 && p.top < 600, 'bottom toolbar flips above');
p = placeAttachmentPopup({ left: 10, top: 10, right: 40, bottom: 40 }, { width: 400, height: 900 }, { left: 20, top: 30, right: 300, bottom: 400 }, win, 'left'); ok(p.width <= 264 && p.maxHeight <= 354 && inside(p, 900, { left: 20, top: 30, right: 300, bottom: 400 }), 'narrow/short viewport shrinks and stays inside');
p = placeAttachmentPopup({ left: 0, top: 0, right: 30, bottom: 30 }, { width: 250, height: 100 }, { left: -100, top: -50, right: 1000, bottom: 1000 }, win, 'left'); ok(p.left >= 8 && p.top >= 8 && p.left + p.width <= 352, 'viewport beyond window clipped by window');
// SSR
const t = (THEMES as any).light ?? (THEMES as any)[Object.keys(THEMES)[0]];
const el = { getBoundingClientRect: () => ({ left: 0, top: 0, right: 300, bottom: 600, width: 300, height: 600 }) } as unknown as HTMLElement;
const doc = { defaultView: { innerWidth: 300, innerHeight: 600 } } as unknown as Document;
const noop = async () => true;
const html = (o: Partial<Parameters<typeof AttachmentMenu>[0]> = {}) => renderToStaticMarkup(createElement(ChromeHostContext.Provider, { value: { lang: 'ko', ownerDocument: doc, ownerWindow: doc.defaultView as Window } }, createElement(AttachmentMenu, { t, ownerDocument: doc, viewport: el, target: tg, readOnly: false, canFiles: true, canNewMd: true, onFiles: noop, onNewMd: noop, onNote: noop, ...o })));
let h = html(); ok(h.includes('data-testid="attachment-add"') && !h.includes('data-testid="attachment-file-input"') && h.includes('aria-label="노트 추가"') && !/attachment-add"[^>]*disabled/.test(h), 'note-only trigger without file input');
ok(/data-testid="attachment-add"[^>]*disabled/.test(html({ readOnly: true })) || /disabled=""[^>]*data-testid="attachment-add"/.test(html({ readOnly: true })), 'readOnly trigger disabled');
ok(/disabled/.test(html({ target: null })), 'no target disabled');
ok(!h.includes('attachment-add-menu'), 'menu closed initially');
console.log(`attachmentMenuV03: ${checks} passed`);

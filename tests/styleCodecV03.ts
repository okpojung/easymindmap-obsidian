import { findEmmBlock, readStyles, renderSection, styleSignature, hasNodeStyle, type NodeStyle } from '../src/emmBlock';
import { STYLE_SHAPES, EXTENDED_STYLE_FIELDS, coreStyleToNodeStyle, nodeStyleToCoreStyle } from '../src/styleContract';
import { buildModel } from '../src/model';
import { planStyle, verifyPlan } from '../src/edits';
let pass = 0;
function check(name: string, ok: unknown) { if (!ok) throw new Error(name); pass++; }
function parse(section: string, nl = '\n') { const lines = ['```emm', section, '```'].join(nl).split(nl); return readStyles(lines, findEmmBlock(lines, 0)!).styles; }
const sample: NodeStyle = { fillColor: 'transparent', borderColor: '#A1b2C3', borderStyle: 'double', paddingPreset: 'wide', fontWeight: 'bold', fontStyle: 'italic', strike: false, underline: true, highlight: false, fontSize: 24, fontFamily: 'Example Font', textColor: '#123456', align: 'right' };
for (const shape of STYLE_SHAPES) {
  const original = { ...sample, shape };
  const restored = parse(renderSection(new Map([['R > A', original]]), '\n')).get('R > A')!;
  check('roundtrip shape ' + shape, styleSignature(original) === styleSignature(restored));
  const core = nodeStyleToCoreStyle(original);
  check('core shape ' + shape, core.style.shapeType === shape && core.style.padding === 'wide' && core.textAlign === 'right');
  check('core roundtrip ' + shape, JSON.stringify(coreStyleToNodeStyle(core.style, core.textAlign)) === JSON.stringify(coreStyleToNodeStyle(nodeStyleToCoreStyle(restored).style, restored.align)));
}
check('20 shapes', STYLE_SHAPES.length === 20);
for (const flag of ['strike', 'underline', 'highlight'] as const) {
  check('false has style ' + flag, hasNodeStyle({ [flag]: false }));
  check('false differs from reset ' + flag, styleSignature({ [flag]: false }) !== styleSignature({}));
  check('false serializes ' + flag, renderSection(new Map([['A', { [flag]: false }]]), '\n').includes(flag + ': false'));
}
check('collapsed false remains omitted when newly supplied', renderSection(new Map([['A', { collapsed: false }]]), '\n') === '');
for (const color of ['#abc', '#aBcD', '#123456', '#12345678', 'transparent']) {
  check('fill accepted ' + color, parse('nodes:\n  A:\n    fill-color: ' + color).get('A')!.fillColor === color);
}
for (const [key, field] of Object.entries(EXTENDED_STYLE_FIELDS)) {
  const invalid = key.includes('color') ? ['url(https://evil)', 'red', '#12', '"#fff', '"#fff" trailing', '["#fff"]', '{x: 1}', '0', 'false', 'null'] : ['url(x)', '0', 'null', '[]', '{}', '"false"', 'future'];
  for (const value of invalid) {
    const raw = `nodes:\n  A:\n    ${key}: ${value} # keep\n    unknown: untouched`;
    const parsed = parse(raw);
    check('reject ' + key + '=' + value, parsed.get('A')![field] === undefined);
    check('raw preserved ' + key + '=' + value, renderSection(parsed, '\n') === raw);
    parsed.get('A')!.color = 'teal';
    check('raw preserved during unrelated change ' + key, renderSection(parsed, '\n').includes(`    ${key}: ${value} # keep`));
  }
}
for (const key of ['solid', 'dashed', 'dotted', 'double']) check('border ' + key, parse('nodes:\n  A:\n    border-style: ' + key).get('A')!.borderStyle === key);
for (const key of ['tight', 'wide']) check('padding ' + key, parse('nodes:\n  A:\n    padding-preset: ' + key).get('A')!.paddingPreset === key);
for (const nl of ['\n', '\r\n']) {
  const source = ['# R', '', '```emm', 'map:', '  future: yes # map', 'nodes:', '  # prefix', '  R > A:', '    fill-color: "#abc" # fill', '    strike: false # flag', '    color: teal', '    future: "x # y" # unknown', '    # standalone', '  R > B:', '    fill-color: url(bad) # raw', 'levels:', '  1: blue # levels', 'connectors:', '  untouched: yes', '```', '', '- A', '- B', '', '```emm', 'nodes:', '  other:', '    fill-color: "#000"', '```', ''].join(nl);
  const model = buildModel(source, 'note')!;
  const p = planStyle(model, 1, { fillColor: 'transparent', strike: true });
  const r = 'refuse' in p ? null : verifyPlan(model, p);
  check('isolated full markdown patch ' + JSON.stringify(nl), r?.ok && r.text === source.replace('"#abc" # fill', 'transparent # fill').replace('strike: false', 'strike: true'));
  const clear = planStyle(model, 1, { fillColor: undefined, strike: undefined });
  const cr = 'refuse' in clear ? null : verifyPlan(model, clear);
  check('clear retains inline comments ' + JSON.stringify(nl), cr?.ok && cr.text === source.replace('fill-color: "#abc" # fill', '# fill').replace('strike: false # flag', '# flag'));
  for (const [key, field] of Object.entries(EXTENDED_STYLE_FIELDS)) {
    const value = sample[field];
    const initial = ['# R', '', '```emm', 'nodes:', '  R > A:', `    ${key}: ${value}`, '```', '', '- A', '- B', ''].join(nl);
    const m = buildModel(initial, 'note')!;
    const pp = planStyle(m, 1, { [field]: undefined }); const rr = 'refuse' in pp ? null : verifyPlan(m, pp);
    check('clear lone field ' + key + JSON.stringify(nl), rr?.ok && !rr.text.includes(key + ':'));
  }
}
const resets = coreStyleToNodeStyle({ fillColor: undefined, padding: undefined, strike: false, shapeType: undefined }, undefined);
check('adapter explicit resets', Object.prototype.hasOwnProperty.call(resets, 'fillColor') && Object.prototype.hasOwnProperty.call(resets, 'paddingPreset') && Object.prototype.hasOwnProperty.call(resets, 'shape') && Object.prototype.hasOwnProperty.call(resets, 'align') && resets.strike === false);
check('adapter rejects unsafe colors', !('fillColor' in coreStyleToNodeStyle({ fillColor: 'url(x)' })));
check('adapter leaves legacy mapping alone', !('color' in coreStyleToNodeStyle({ fillColor: '#abc' })));
check('adapter unknown shape omitted', !nodeStyleToCoreStyle({ shape: 'future' }).style.shapeType);
for (const [field, value] of Object.entries({ fontWeight: 'normal', fontStyle: 'normal', strike: false, underline: false, highlight: false })) {
  const before = { ...sample, strike: true, highlight: true };
  const initial = ['# R', '', '```emm', renderSection(new Map([['R > A', before]]), '\n'), '```', '', '- A', ''].join('\n');
  const m = buildModel(initial, 'note')!;
  const p = planStyle(m, 1, { [field]: value }); const r = 'refuse' in p ? null : verifyPlan(m, p);
  check('explicit normal/false patch ' + field, r?.ok && r.model.styles.get('R > A')![field as keyof NodeStyle] === value);
}
for (const key of ['fillColor', 'borderColor', 'borderStyle', 'paddingPreset', 'fontWeight', 'fontStyle', 'strike', 'underline', 'highlight']) {
  const invalid = { color: 'teal', [key]: 'url(https://invalid)' } as NodeStyle;
  check('new invalid programmatic value not serialized ' + key, !renderSection(new Map([['A', invalid]]), '\n').includes('url('));
}
console.log(`styleCodecV03: ${pass} PASS, 0 FAIL`);

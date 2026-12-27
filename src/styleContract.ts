import type { NodeStyle } from './emmBlock';

/** v0.3 core keys are deliberately bounded; unknown Markdown fields stay raw. */
export const STYLE_SHAPES = ['none', 'rounded', 'rectangle', 'pill', 'ellipse', 'hexagon', 'diamond', 'parallelogram', 'arrow-left', 'arrow-right', 'cylinder', 'document', 'offpage', 'pentagon', 'house', 'card', 'stored-data', 'tape', 'drum', 'star'] as const;
export interface ExtendedNodeStyle {
  fillColor?: string;
  borderColor?: string;
  borderStyle?: 'solid' | 'dashed' | 'dotted' | 'double';
  paddingPreset?: 'tight' | 'wide';
  fontWeight?: 'normal' | 'bold';
  fontStyle?: 'normal' | 'italic';
  strike?: boolean;
  underline?: boolean;
  highlight?: boolean;
}
export const EXTENDED_STYLE_FIELDS = {
  'fill-color': 'fillColor', 'border-color': 'borderColor', 'border-style': 'borderStyle',
  'padding-preset': 'paddingPreset', 'font-weight': 'fontWeight', 'font-style': 'fontStyle',
  strike: 'strike', underline: 'underline', highlight: 'highlight',
} as const;
export type ExtendedStyleField = keyof ExtendedNodeStyle;
export function isHexColor(v: unknown): v is string {
  return typeof v === 'string' && /^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test(v);
}
export function isExtendedStyleValue(field: ExtendedStyleField, v: unknown): boolean {
  switch (field) {
    case 'fillColor': return v === 'transparent' || isHexColor(v);
    case 'borderColor': return isHexColor(v);
    case 'borderStyle': return ['solid', 'dashed', 'dotted', 'double'].includes(v as string);
    case 'paddingPreset': return v === 'tight' || v === 'wide';
    case 'fontWeight': return v === 'normal' || v === 'bold';
    case 'fontStyle': return v === 'normal' || v === 'italic';
    default: return typeof v === 'boolean';
  }
}
/** Split only comments outside quotes. A leading #hex is a supported color scalar. */
export function splitStyleScalar(raw: string): { scalar: string; comment: string } {
  let quote = '';
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (quote) {
      if (quote === '"' && c === '\\') { i++; continue; }
      if (c === quote) {
        if (quote === "'" && raw[i + 1] === "'") { i++; continue; }
        quote = '';
      }
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '#' && i > 0 && /\s/.test(raw[i - 1])) {
      let start = i; while (start > 0 && /\s/.test(raw[start - 1])) start--;
      return { scalar: raw.slice(0, start).trim(), comment: raw.slice(start) };
    }
  }
  return { scalar: raw.trim(), comment: '' };
}
export function parseExtendedStyleValue(field: ExtendedStyleField, raw: string): string | boolean | undefined {
  const { scalar } = splitStyleScalar(raw);
  let v: unknown = scalar;
  if (scalar.startsWith('"')) { try { v = JSON.parse(scalar); } catch { return undefined; } }
  else if (scalar.startsWith("'")) {
    if (!/^'(?:[^']|'')*'$/.test(scalar)) return undefined;
    v = scalar.slice(1, -1).replace(/''/g, "'");
  } else if (scalar === 'true' || scalar === 'false') v = scalar === 'true';
  // Quoted booleans are strings, not boolean flags.
  return isExtendedStyleValue(field, v) ? v as string | boolean : undefined;
}

/** Minimal boundary type, independent of the older vendored renderer model. */
export interface CoreStyleV03 extends Omit<ExtendedNodeStyle, 'paddingPreset'> {
  shapeType?: typeof STYLE_SHAPES[number];
  padding?: 'tight' | 'wide';
  textColor?: string;
  fontSize?: number;
  fontFamily?: string;
}
export interface CoreNodeStyleV03 { style: CoreStyleV03; textAlign?: 'left' | 'center' | 'right' }
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
/** Convert a core patch, preserving explicit undefined resets. Invalid inputs are omitted. */
export function coreStyleToNodeStyle(style: CoreStyleV03, textAlign?: NodeStyle['align']): Partial<NodeStyle> {
  const out: Partial<NodeStyle> = {};
  for (const field of Object.values(EXTENDED_STYLE_FIELDS)) {
    const key = field === 'paddingPreset' ? 'padding' : field;
    if (!own(style, key)) continue;
    const value = style[key];
    if (value === undefined || isExtendedStyleValue(field, value)) (out as Record<string, unknown>)[field] = value;
  }
  if (own(style, 'shapeType') && (style.shapeType === undefined || STYLE_SHAPES.includes(style.shapeType))) out.shape = style.shapeType;
  if (own(style, 'textColor') && (style.textColor === undefined || isHexColor(style.textColor))) out.textColor = style.textColor;
  if (own(style, 'fontSize') && (style.fontSize === undefined || (Number.isFinite(style.fontSize) && style.fontSize >= 8 && style.fontSize <= 72))) out.fontSize = style.fontSize;
// eslint-disable-next-line no-control-regex -- rejects control characters and CSS injection in font family names
  if (own(style, 'fontFamily') && (style.fontFamily === undefined || (typeof style.fontFamily === 'string' && style.fontFamily.length <= 200 && !/[\x00-\x1f;{}<>]/.test(style.fontFamily) && !/url\s*\(/i.test(style.fontFamily)))) out.fontFamily = style.fontFamily;
  if (arguments.length > 1 && (textAlign === undefined || ['left', 'center', 'right'].includes(textAlign))) out.align = textAlign;
  return out;
}
/** Legacy color/layout/collapsed are intentionally not overwritten by this adapter. */
export function nodeStyleToCoreStyle(node: NodeStyle): CoreNodeStyleV03 {
  const candidate: CoreStyleV03 = {};
  for (const field of Object.values(EXTENDED_STYLE_FIELDS)) {
    if (node[field] !== undefined) (candidate as Record<string, unknown>)[field === 'paddingPreset' ? 'padding' : field] = node[field];
  }
  candidate.shapeType = node.shape as CoreStyleV03['shapeType'];
  candidate.textColor = node.textColor; candidate.fontSize = node.fontSize; candidate.fontFamily = node.fontFamily;
  const valid = coreStyleToNodeStyle(candidate, node.align);
  const style: CoreStyleV03 = {};
  for (const [field, value] of Object.entries(valid)) {
    if (value === undefined || field === 'align') continue;
    (style as Record<string, unknown>)[field === 'shape' ? 'shapeType' : field === 'paddingPreset' ? 'padding' : field] = value;
  }
  return { style, ...(valid.align === undefined ? {} : { textAlign: valid.align }) };
}

import type { NodeStyle } from './emmBlock';
import { borderDash } from './shapes';

export interface RenderStyleDefaults {
  depth: number;
  fill: string;
  borderColor: string;
  textColor: string;
  shape?: string;
  fillOpacity?: number;
  strokeWidth?: number;
  fontWeight?: number;
  align?: 'left' | 'center' | 'right';
  canvasTextColor?: string;
}
/** Same luminance threshold/colors as core resolveNodeColors.readableTextOn.
 * Alpha colors cannot guarantee contrast against an unknown canvas: retain the
 * theme text color for translucency rather than guessing a background.
 */
export function readableTextOn(fill: string, fallback = 'var(--text-normal)'): string {
  let hex = fill.replace(/^#/, '');
  if (hex.length === 3 || hex.length === 4) hex = hex.split('').map(c => c + c).join('');
  if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(hex)) return fallback;
  if (hex.length === 8 && hex.slice(6).toLowerCase() !== 'ff') return fallback;
  const v = parseInt(hex.slice(0, 6), 16);
  const lum = 0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255);
  return lum > 140 ? '#1F1B16' : '#F8F5EF';
}
/** Pure projection. Supply existing renderer defaults to preserve omitted fields.
 * Explicit fill overrides the legacy tinted opacity. Apply explicit paint as
 * inline CSS when .emm-box / .emm-text rules override SVG attributes.
 */
export function resolveNodeStyle(style: NodeStyle | undefined, defaults: RenderStyleDefaults) {
  const s = style ?? {}, d = defaults, shape = s.shape ?? d.shape ?? 'rounded';
  const noShape = shape === 'none', canvas = d.canvasTextColor ?? 'var(--text-normal)';
  const fill = noShape ? 'transparent' : s.fillColor ?? d.fill;
  const textColor = s.textColor ?? (noShape || s.fillColor === 'transparent' ? canvas : s.fillColor !== undefined ? readableTextOn(s.fillColor, canvas) : d.textColor);
  const borderStyle = s.borderStyle ?? 'solid', strokeWidth = d.strokeWidth ?? 1;
  const root = d.depth === 0, pad = s.paddingPreset;
  // Exact core sizeNodeForText.nodePadX/Y values (2026-11-14).
  const paddingX = noShape ? 0 : pad === 'tight' ? (root ? 8 : 4) : (root ? 22 : 14) + (pad === 'wide' ? 10 : 0);
  const paddingY = noShape ? 3 : pad === 'tight' ? (root ? 6 : 3) : (root ? 14 : 9) + (pad === 'wide' ? 6 : 0);
  return {
    shape, fill, borderColor: s.borderColor ?? d.borderColor, textColor,
    fillOpacity: noShape || s.fillColor !== undefined ? 1 : d.fillOpacity ?? 1,
    borderStyle, strokeWidth, strokeDasharray: borderDash(borderStyle, strokeWidth),
    paddingX, paddingY,
    fontWeight: s.fontWeight === 'bold' ? 700 : s.fontWeight === 'normal' ? 400 : d.fontWeight ?? (d.depth <= 1 ? 600 : 400),
    fontStyle: s.fontStyle ?? 'normal',
    strike: s.strike ?? false, underline: s.underline ?? false, highlight: s.highlight ?? false,
    textDecoration: [s.underline ? 'underline' : '', s.strike ? 'line-through' : ''].filter(Boolean).join(' ') || 'none',
    align: s.align ?? d.align ?? 'center',
  };
}

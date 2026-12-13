/** Bounded port of core2 editor/node-renderer/nodeContent.ts:nodeSizingOpts
 * (2026-11-14). Font size/family forwarding is the Obsidian v0.3 extension.
 * Keep original content/image sizing; add style without modifying that module. */
import { nodeSizingOpts as contentSizingOpts } from '@/editor/node-renderer/nodeContent';
import type { NodeStyle } from '@emm/model';
import type { SizeOpts } from '@/editor/node-renderer/sizeNodeForText';
export function nodeSizingOpts(n: Parameters<typeof contentSizingOpts>[0] & { style?: NodeStyle }): SizeOpts {
  return {
    ...contentSizingOpts(n),
    iconReserve: n.icon ? 26 : 0,
    shape: n.style?.shapeType,
    borderStyle: n.style?.borderStyle,
    textWeight: n.style?.fontWeight === 'bold' ? 700 : n.style?.fontWeight === 'normal' ? 400 : undefined,
    textItalic: n.style?.fontStyle === 'italic' ? true : undefined,
    pad: n.style?.padding,
    fontSize: n.style?.fontSize,
    fontFamily: n.style?.fontFamily,
  };
}

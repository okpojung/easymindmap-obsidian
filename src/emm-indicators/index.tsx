import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { ORIGINAL_THEMES } from '../emm-ui';
import { NodeIndicators } from '../../vendor/emm-indicators/NodeIndicators';
import { IndicatorHostContext } from '../../vendor/emm-indicators/shim';
import type { LaidOutNode } from '../../vendor/emm-indicators/types';
export type { LaidOutNode } from '../../vendor/emm-indicators/types';
export interface OriginalIndicatorsContext {
  node: LaidOutNode;
  /** Percent, matching the original viewport: 100 = 1x, 50 = 0.5x. */
  zoom: number;
  theme: 'light' | 'dark';
  rootChildSides?: ('left' | 'right' | 'down')[];
  rootCollapsible?: boolean;
  effLayout?: string;
  onAddChild: (side?: 'left' | 'right') => void;
  onAddParent: () => void;
  onAddSiblingBefore: () => void;
  onAddSiblingAfter: () => void;
}
export interface OriginalIndicatorsMount {
  update(context: OriginalIndicatorsContext): void;
  destroy(): void;
}
/** Host must be an empty, dedicated SVG g, outside the draggable node group.
 * Destroy before removing/replacing it. No services, global stores or hotkeys.
 */
export function mountOriginalIndicators(host: SVGGElement, context: OriginalIndicatorsContext): OriginalIndicatorsMount {
  const root = createRoot(host);
  let destroyed = false;
  // Bubble-phase only: the original React click handlers must still execute.
  // Do not preventDefault: preserve touch-generated click behavior.
  const stopPointerDown = (event: Event) => event.stopPropagation();
  host.addEventListener('pointerdown', stopPointerDown);
  const update = (next: OriginalIndicatorsContext) => {
    if (destroyed) return;
    const {zoom, theme, ...props} = next;
    flushSync(() => root.render(
      <IndicatorHostContext.Provider value={{zoom, ownerWindow: host.ownerDocument.defaultView}}>
        <NodeIndicators {...props} t={ORIGINAL_THEMES[theme]} />
      </IndicatorHostContext.Provider>
    ));
  };
  update(context);
  return { update, destroy() {
    if (destroyed) return;
    destroyed = true;
    host.removeEventListener('pointerdown', stopPointerDown);
    root.unmount();
  }};
}

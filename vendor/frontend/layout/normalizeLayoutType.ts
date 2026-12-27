// Shared layout-type normalization.
// Maps MVP canonical names (tree / radial / hierarchy / …) to the concrete
// layout keys used by the layout engine and the inspector UI.

import type { LayoutType } from '@/editor/__samples__/types';

export function normalizeLayoutType(layoutType?: LayoutType): LayoutType {
  if (!layoutType) return 'radial-bidirectional';

  if (layoutType === 'radial') return 'radial-right';
  if (layoutType === 'both-radial') return 'radial-bidirectional';
  if (layoutType === 'tree') return 'tree-right';
  if (layoutType === 'hierarchy') return 'hierarchy-right';
  if (layoutType === 'progress-tree') return 'process-tree-right';
  if (layoutType === 'free') return 'freeform';
  if (layoutType === 'process-tree-right-a' || layoutType === 'process-tree-right-b') {
    return 'process-tree-right';
  }

  return layoutType;
}

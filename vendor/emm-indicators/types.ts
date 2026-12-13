// Structural subset of core2/apps/frontend/src/layout/types.ts, 2026-11-14.
// Only fields consumed by NodeIndicators and its tag measurement dependencies.
import type { ProjectTags } from './projectModel';
export interface LaidOutNode {
  id: string; text: string; x: number; y: number; w: number; h: number;
  depth: number; parent: string | null;
  side?: 'left' | 'right' | 'down' | 'up' | 'center';
  _timelineRole?: 'axis' | 'stack';
  tags?: string[]; tag?: string; project?: ProjectTags;
}
// ThemeTokens fields actually consumed by the original NodeIndicators.
export interface ThemeTokens { primary: string; surface: string }

import type { SampleMap, NodeStyle, TextAlign, LayoutType, ShapeType, LevelFontSetting } from '../../vendor/emm-ui/model';
import type { ThemeName, ThemeTokens } from '../../vendor/emm-ui/components/design-tokens/theme';
export type { SampleMap, NodeStyle, TextAlign, LayoutType, ShapeType, LevelFontSetting, ThemeTokens };
export type OriginalPanelKey = 'style' | 'layout' | 'settings' | 'templates' | 'icon';
export interface OriginalPanelPrefs { layoutType: LayoutType; spacingX: number; spacingY: number; theme?: ThemeName }
export interface OriginalTemplate { id: string; name: string; map: SampleMap; editor?: Partial<Pick<OriginalPanelPrefs,'layoutType'|'spacingX'|'spacingY'>>; savedAt?: string; nodeCount?: number; colors?: string[]; desc?: string }
export interface OriginalPanelCallbacks {
  setNodeIcon?(id:string,icon:string|undefined):void;
  setNodeIconSide?(id:string,side:'left'|'right'):void;
  updateNodesStyle(ids: string[], patch: Partial<NodeStyle>): void;
  updateNodesTextAlign(ids: string[], align: TextAlign): void;
  /** root means whole map; second-center root means that center. includeChildren must not be discarded. */
  updateNodesLayoutType(ids: string[], layout: LayoutType, includeChildren: boolean): void;
  setCanvasMode(mode: 'mindmap' | 'freeform'): void;
  setSpacing(patch: Partial<Pick<OriginalPanelPrefs,'spacingX'|'spacingY'>>): void;
  updateLevelFont(level: number, patch: Partial<LevelFontSetting>): void;
  resetLevelFonts(): void;
  setNoteFont?(patch: Partial<LevelFontSetting>): void;
  setLevelLayout(level: number, layout: LayoutType | null): void;
  setLevelShape(level: number, shape: ShapeType | null): void;
  registerTemplate(name: string): void;
  /** MUST preserve current Markdown text, IDs, notes and structure; apply only style/settings/layout. */
  applyTemplate(template: OriginalTemplate): void;
  removeTemplate(id: string): void;
  setHistoryPaused?(paused: boolean): void;
}
export interface OriginalPanelContext {
  /** canonical original EMM shape: shapeType, fillColor, borderColor, textColor, padding, flags; node.textAlign */
  map: SampleMap;
  selectedId: string | null;
  multiSelectedIds?: string[];
  prefs: OriginalPanelPrefs;
  readOnly: boolean;
  templates?: OriginalTemplate[];
  callbacks: OriginalPanelCallbacks;
}
export interface OriginalPanelMount { update(context: OriginalPanelContext): void; destroy(): void }

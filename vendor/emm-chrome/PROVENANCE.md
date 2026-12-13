# EMM chrome provenance

Source: ui-work/core2/apps/frontend/src, read-only working-tree snapshot.
Approved profile: docs/ui-ux/EMM_Obsidian_Redmine_편집화면_구성안_체크리스트_v0.3.md.

## Whole original files
- FloatingToolbarFrame.tsx: editor/canvas/FloatingToolbarFrame.tsx
- floatingToolbarPosition.ts: editor/canvas/floatingToolbarPosition.ts
- IconBtn.tsx: components/top-toolbar/IconBtn.tsx
- Tooltip.tsx: components/top-toolbar/Tooltip.tsx
- useViewport.ts: hooks/useViewport.ts

## Literal original subsets
- ToolbarBtn.tsx: CanvasFloatingToolbar.tsx, ToolbarBtnProps + ToolbarBtn.
- RailIcon.tsx: UnifiedSidebar.tsx, RailIconProps + RailIcon.

## Explicit host adaptations
- Imports isolated to this directory, shared vendor/emm-ui theme and host localization context. No core file modified.
- Floating frame uses ownerWindow storage and ResizeObserver for Obsidian popouts; observer unavailable fallback skips observation. Storage key namespaced emm.obsidian.canvas.floatingToolbar.v1. Original drag/pin/collapse/clamping retained (pin locks drag, unlike previous custom chrome).
- Tooltip portals/events/geometry use owner document/window.
- RailIcon adds disabled prop for host selection capability; SVG/layout/styling unchanged.
- All SVGs from OriginalIcons (src/emm-ui export), not Obsidian/Lucide replacements.
- src/emm-chrome/Chrome.tsx is host action composition, not a copy of entire application/store layer. Original IconBtn, TooltipButton/TooltipIconBtn, RailIcon and ToolbarBtn do the rendering. Save status follows MapActions pill styling, with host save callback, no web save submenu/cloud service.
- Host CSS only supplies section geometry and theme tokens; no replacement SVG or button styling.

No service account, history, share, export, AI, attachment uploader, note/MD editor, outline/split menu is rendered. Unsupported conditional actions are absent. Required search/style painter appear only with host callbacks and remain incomplete unless parent implements persistence/behavior.

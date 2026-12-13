# Original EMM React panels, Obsidian host adapter

Entry: `src/emm-ui/index.tsx`. This directory and `vendor/emm-ui` are isolated from the web app and existing `vendor/frontend`.

```ts
import { mountOriginalPanel, OriginalIcons, ORIGINAL_THEMES } from './emm-ui';
const panel = mountOriginalPanel(element, 'style', context);
panel.update(nextContext); // complete immutable snapshot after any host mutation/selection/prefs change
panel.destroy(); // before DOM removal/view close; idempotent
```

## Contract

- Types: `types.ts`. Keys: `style`, `layout`, `settings`, `templates`.
- Canonical map: original `SampleMap` in `vendor/emm-ui/model.ts`, including `NodeStyle.shapeType/fillColor/borderColor/textColor/borderStyle/padding`, emphasis flags, and `node.textAlign`. Host `paddingPreset` must convert to canonical `padding` (`undefined` = normal). This adapter does not reinterpret host codec fields.
- One React Context and `useSyncExternalStore` external store per mounted panel. No web singleton stores, network, account calls, browser storage or vault writes.
- Host callbacks commit state and call `update` with fresh map/prefs. Root layout callback MUST atomically update document and global `prefs.layoutType`. The original subsequent UI-store `setLayoutType` is intentionally a no-op to prevent duplicate undo transactions.
- Original LayoutTab preserves root/subtree/additional-center/Kanban scoping and include-children selection. `updateNodesLayoutType(ids, layout, includeChildren)` forwards this unmodified. Root-only choices remain disabled for ordinary subtrees.
- `applyTemplate` is an intent carrying the original full template. Host MUST preserve current content, IDs, notes and structure and apply only attributes/settings/layout; never replace current note contents with template skeleton. Register/remove are host-owned. Pass updated `templates` back in context. The panel does not announce asynchronous success itself.
- `readOnly` uses native disabled fieldset controls AND an execution-time callback guard, including delayed picker input. Destroy marks the store inactive before React cleanup. History pause is released on destroy.
- Original icons are React components, e.g. `<OriginalIcons.Diamond size={16}/>`; not Obsidian setIcon. `ORIGINAL_THEMES.light/dark` are the original tokens.
- Parent owns React/ReactDOM dependencies, automatic JSX transform, build/config, and scoped CSS. Original global mobileCss injector is excluded to prevent app-global style side effects.

## Provenance and validation

`vendor/emm-ui/PROVENANCE.json` records original source hashes and narrow host-policy adaptations. No existing source file was edited.

Run from repo root: `node obsidian-plugin/src/emm-ui/verify.cjs` (requires existing source TypeScript package and parent-provisioned React deps; no network).

This verifies original panel SSR, original Korean translations, isolated stores, read-only callback suppression, destroyed-store suppression, include-children forwarding, per-mount recent colors. Parent must still test bundled Obsidian mounting, actual DOM controls, light/dark styling, root/subtree operations and persistence end-to-end. Native color picker behavior in Obsidian popout windows is not verified; original picker uses document/window listeners.

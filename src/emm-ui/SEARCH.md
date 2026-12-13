# Original SearchPanel host integration

```ts
import { mountOriginalSearch } from './emm-ui';
const search = mountOriginalSearch(element, {
  map: canonicalMap, selectedId, theme: 'dark',
  onSelect: id => selectNode(id),
  onJump: id => jumpToOriginalMarkdown(id),
});
search.update({map: nextMap, selectedId: nextSelection, theme: 'dark', onSelect, onJump});
search.destroy();
```

- `search.tsx` exports `mountOriginalSearch`; `index.tsx` re-exports it and `OriginalSearchContext`/`OriginalSearchMount` types.
- Current supplied canonical map only. Original root, branches, children, secondary centers traversal and original case-insensitive node/tag/notes/link matching are preserved. Original 50-result display cap is preserved.
- Query is private per mount and persists through `update`; remount resets it. Pass a fresh map reference after a content change so the original memoized results recompute.
- Clicking a hit calls `onSelect(id)` followed by optional `onJump(id)`. `onJump` must navigate to original Markdown source, including note-only hits. No vault/service search, note editor, ancestor mutation, canvas zoom or model write occurs in this adapter. Host may implement canvas reveal in `onSelect` if desired.
- A click validates its ID against the latest supplied map before invoking callbacks. Once activation starts, both captured callbacks belong to that same context; subsequent `destroy` blocks later activations.
- Keyboard Enter/Space activates the same original result row. Original JSX, inline styles, badge colors, escaping/highlight and icons are reused, not redrawn. Parent supplies scoped `.mm-list-row` hover styles.
- `vendor/emm-ui/SEARCH_PROVENANCE.json` records original source hashes and bounded extraction/adaptation. No original source was edited.
- Run from repo root: `node obsidian-plugin/src/emm-ui/verify-search.cjs`. React dependencies and existing TypeScript package are required; no network install.
- Actual Obsidian DOM mount/unmount, source-jump mapping, renderer persistence and production bundle are parent integration checks, not verified by SSR.

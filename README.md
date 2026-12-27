# EasyMindMap for Obsidian

View and edit the current Markdown note as an **EasyMindMap** mind map beside the editor.

**The single `.md` note is the only source of truth.** Headings and list items become nodes, edits made on the map are written back to the same note as minimal text changes, and nothing is copied to a separate map file or server. Unknown Markdown syntax is left untouched.

## Highlights

- **Same-file editing** — rename, add child/sibling/parent nodes, multi-add from an indented outline, delete, reorder (Alt+↑/↓), drag to move, collapse/expand. Every change is a normal text edit in your note, so Obsidian's own undo and history keep working.
- **Rich nodes** — paragraph, code and table notes, icons, tags, links, attachments and connectors are shown on the map; styling that Markdown cannot express (colours, shapes, layouts, connectors) is kept in an `emm` code block inside the note.
- **Layouts** — radial, tree, hierarchy, process tree, timeline and more, per branch if you like.
- **Calendar add** — from the attachment (note) menu: a week (Mon–Sun), a month (`YYYY/MM`), a quarter, a half year or a full year, as nodes or as a calendar table. Korean public holidays are highlighted.
- **Search, templates, map settings, node style panel, minimap, zoom, full-screen** — the same side panels as the EasyMindMap web app, hosted inside Obsidian.
- **Privacy** — no account, no network access, no telemetry. The map background is white in light themes and follows your theme in dark mode.

## Usage

1. Open a Markdown note.
2. Run **`Ctrl/Cmd+P` → EasyMindMap: 지금 노트를 옆에 마인드맵으로 열기** (open the current note as a mind map beside it), or click the ribbon icon.
3. Click a node and use the keyboard or the floating toolbar at the top right of the map. Press **F11-like full-screen toggle** at the bottom of the map when the split pane is narrow; `Esc` returns.

| Key (node selected) | Action |
|---|---|
| `Space` / `Tab` | Add child |
| `Enter` / `Shift+Space` | Add next sibling |
| `Ctrl+Shift+Space` | Add previous sibling |
| `Ctrl+←` | Add parent |
| `Ctrl+Space` | Add many nodes from an indented outline (up to 500) |
| `F2` / double-click | Rename |
| `Delete` / `Backspace` | Delete |
| `Alt+↑` / `Alt+↓` | Reorder among siblings |
| `Ctrl+Z` / `Ctrl+Y` | Undo / redo (Obsidian's editor history) |

## How the note is written

- Only the changed range is written. Before writing, the plugin re-parses the note and verifies that node text and depth match what was expected and that no note text would be lost; if the note changed underneath, the edit is refused and your draft is kept.
- `#` headings and list items are nodes. The `emm` code block holds map-only decoration (`nodes:` keyed by title path, connectors, layouts). Orphaned entries are kept, never deleted.
- Downloading an attached resource uses the desktop save dialog and writes only to the file you choose.

## Status

- Version 0.1.4, desktop only (`isDesktopOnly: true`). Listed in the Obsidian community plugin directory (Settings → Community plugins → search "EasyMindMap"). Not yet verified on mobile.
- `main.js` is built minified with production React. It is still larger than 5 MB because the sandboxed Mermaid preview renderer (about 5.2 MB) and the vendored EasyMindMap core parser/layout engine are bundled into the single plugin file that Obsidian installs; Obsidian Sync Standard-plan vaults cannot sync files above 5 MB.
- Source: Apache-2.0. Vendored code comes from the open-source [EasyMindMap](https://github.com/okpojung/easymindmap) core (see `vendor/README.md` for provenance and the few patches applied).

## Build from source

```
npm install
npm run build      # esbuild bundles src/main.ts into main.js
npm test           # regression suites
```

Manual install: copy `main.js`, `manifest.json` and `styles.css` from a release into `<vault>/.obsidian/plugins/easymindmap/` and enable the plugin.

## How map styling is stored

Colours, collapse state, layouts and map settings are written into an `emm` code block under the first heading. Fields that the shared EasyMindMap declaration understands use the common format; extra editor-only values live under the `obsidian:` extension section. Orphaned entries are kept, never deleted. Other EMM clients are not guaranteed to render the extension section identically.

## Not included

Server-side saving, sharing/publishing, accounts/AI, Gantt view and the web app's export menu are not part of this plugin. Freeform (manual-coordinate) placement is out of scope; existing freeform metadata in a note is preserved but the view always uses automatic layout. Large-map performance tuning is still in progress.

## Network and accounts

The plugin itself requires no network access and no account. Obsidian Sync and other plugins are independent of it.

## 한국어 안내 (Korean guide)

전체 한국어 안내는 [README.ko.md](README.ko.md)에 있습니다. The full Korean guide, including the change log for recent candidates, lives in [README.ko.md](README.ko.md).

## License

Apache-2.0

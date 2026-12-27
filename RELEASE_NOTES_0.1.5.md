# 0.1.5 — community scan cleanup

No new features and no intended behavior changes.

- Community directory scan findings reduced from 583 to 9 warnings (0 errors): typed `unknown` guards replace `any` flows, unnecessary type assertions removed, popout-safe element factory (`createElementNS`) instead of `document.createElement`, window-scoped timers, promise-returning UI handlers wrapped in `void`, interface callbacks declared with `this: void`, regex escape/quantifier cleanups, unused code removed.
- `main.js` is now built minified with production React: 8.2 MB → 6.7 MB. The remaining size is the sandboxed Mermaid preview renderer (about 5.2 MB), so the 5 MB Obsidian Sync note still applies.
- README is now English-first; the full Korean guide moved to `README.ko.md`.
- Fewer `!important` overrides in `styles.css`; the remaining ones are documented (inline-style overrides for `[hidden]` and fullscreen).
- 62 regression suites and a 36-check live-Obsidian run (minimap, wheel, resize, dialogs) pass against the minified bundle.

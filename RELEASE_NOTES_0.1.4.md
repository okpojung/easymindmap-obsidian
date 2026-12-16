# EasyMindMap for Obsidian 0.1.4

Scope: default node numbering ONLY.

- New nodes created from the map are named "New node", "New node (1)", "New node (2)", ... (Korean UI: "새 노드", "새 노드 (1)", ...). Previously every new node was "New item" / "새 항목".
- The counter is per open note, in memory only. It is not saved, not part of undo/redo, and a failed or conflicting write does not consume a number.
- When the note is changed outside the map, the existing "New node (N)" names are scanned so numbering continues after the highest one.
- Applies to add child, add sibling, add before and add parent. Names you type yourself are never renumbered.

Not in this release: no changes to the web app's direction, branch or table behavior/parity, and no table or layout edits.

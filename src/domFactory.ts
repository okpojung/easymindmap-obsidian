// Hosts render into arbitrary owner documents (popout windows, the browser test
// harness). Obsidian's createEl helpers are bound to the app's main window and do
// not exist in the harness, so one audited factory keeps element creation
// document-correct everywhere.
// eslint-disable-next-line obsidianmd/prefer-create-el -- single audited factory: popout-safe ownerDocument creation; Obsidian's createEl is main-window-bound and unavailable in the standalone test harness
export const createIn = <K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K): HTMLElementTagNameMap[K] => doc.createElement(tag);

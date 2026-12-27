// Hosts render into arbitrary owner documents (popout windows, the browser test
// harness). Obsidian's createEl helpers are bound to the app's main window and do
// not exist in the standalone harness, so one audited factory keeps element
// creation document-correct via the namespaced standard API.
const XHTML = 'http://www.w3.org/1999/xhtml';
export const createIn = <K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K): HTMLElementTagNameMap[K] => doc.createElementNS(XHTML, tag) as HTMLElementTagNameMap[K];

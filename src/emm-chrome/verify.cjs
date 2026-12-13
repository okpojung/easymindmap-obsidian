/* Focused source contract checks; run with Node from any directory. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const chrome=read('src/emm-chrome/Chrome.tsx'),api=read('src/editorChrome.ts');
for(const x of ['FloatingToolbarFrame','IconBtn','TooltipIconBtn','ToolbarBtn','RailIcon','I.BranchExpand','I.BranchCollapse','I.NodeAdd','I.ZoomOut','I.ZoomIn','I.FitMap','I.Expand','I.Shrink','I.FocusOff'])assert(chrome.includes(x),x);
for(const x of ["panel('note')","panel('outline')","actions.view(",'I.Zoom100','I.Download','I.Share','I.Bot','I.History','I.Markdown'])assert(!chrome.includes(x),x);
assert(chrome.includes('actions.zoom(1/status.zoom)'));
assert(api.includes('void|(()=>void)'));
assert(api.includes('this.panelCleanup=undefined;try{cleanup?.();}'));
assert(api.includes('this.reactRoot.unmount()'));
assert.equal((api.match(/createRoot\(/g)||[]).length,1);
for(const dir of ['src/emm-chrome','vendor/emm-chrome'])for(const file of fs.readdirSync(path.join(root,dir)))if(/\.tsx?$/.test(file))assert(!read(dir+'/'+file).includes('innerHTML'),file);
const frame=read('vendor/emm-chrome/FloatingToolbarFrame.tsx');
for(const x of ['ownerWindow.localStorage','ownerWindow as Window','observer.disconnect()','setPointerCapture','releasePointerCapture','pref.pinned','pref.collapsed'])assert(frame.includes(x),x);
assert(read('vendor/emm-chrome/Tooltip.tsx').includes('ownerDocument: document'));
console.log('PASS: original chrome source contracts, exclusions, root/panel cleanup, host boundaries');

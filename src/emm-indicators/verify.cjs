// Run from repository root: node obsidian-plugin/src/emm-indicators/verify.cjs
// No generated bundles, no browser/global services, no writes outside this tree.
const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const repo=path.resolve(__dirname,'../../..');
const ts=require(path.join(repo,'ui-work/core2/apps/frontend/node_modules/typescript'));
const vendor=path.join(repo,'obsidian-plugin/vendor/emm-indicators');
const original=fs.readFileSync(path.join(repo,'ui-work/core2/apps/frontend/src/editor/node-renderer/NodeIndicators.tsx'),'utf8');
const copy=fs.readFileSync(path.join(vendor,'NodeIndicators.tsx'),'utf8');
const withoutImports=s=>s.replace(/^import .*;\r?\n/gm,'');
assert.equal(withoutImports(copy),withoutImports(original),'Original code/JSX changed beyond imports');
const options={target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext,moduleResolution:ts.ModuleResolutionKind.Bundler,jsx:ts.JsxEmit.ReactJSX,strict:true,skipLibCheck:true,noEmit:true,esModuleInterop:true,baseUrl:path.join(repo,'obsidian-plugin'),paths:{'@/i18n':['src/stubs/i18n.ts'],'@/stores/linkedMapStore':['src/stubs/linkedMapStore.ts'],'@/*':['vendor/frontend/*'],'@emm/*':['vendor/emm-parser/*']}};
const diagnostics=ts.getPreEmitDiagnostics(ts.createProgram([path.join(__dirname,'index.tsx')],options));
assert.equal(diagnostics.length,0,ts.formatDiagnosticsWithColorAndContext(diagnostics,{getCanonicalFileName:f=>f,getCurrentDirectory:()=>repo,getNewLine:()=> '\n'}));
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,filename);
const React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const shim=require(path.join(vendor,'shim.ts'));
const {NodeIndicators}=require(path.join(vendor,'NodeIndicators.tsx'));
const {tagOverhang}=require(path.join(vendor,'tagOverhang.ts'));
const {THEMES}=require('../../vendor/emm-ui/components/design-tokens/theme.ts');
const node={id:'n',text:'테스트',x:200,y:200,w:100,h:40,depth:1,parent:'r',side:'right'};
const calls=[];
const base={node,t:THEMES.light,onAddChild:side=>calls.push(['child',side]),onAddParent:()=>calls.push(['parent']),onAddSiblingBefore:()=>calls.push(['before']),onAddSiblingAfter:()=>calls.push(['after'])};
for(const theme of ['light','dark']){
 const markup=renderToStaticMarkup(React.createElement(shim.IndicatorHostContext.Provider,{value:{zoom:100,ownerWindow:null}},React.createElement(NodeIndicators,{...base,t:THEMES[theme]})));
 assert(markup.includes('하위 노드 추가'));assert(markup.includes('형제 노드 앞에 추가'));assert(markup.includes(THEMES[theme].primary));
 assert.equal((markup.match(/data-add-indicator=/g)||[]).length,4);
}
// Call the original component with deterministic hook inputs, inspect its actual
// React elements and invoke its original event props (not a rewritten mapping).
const oldCoarse=shim.useCoarse,oldViewport=shim.useViewportStore;
let coarse=false,zoom=100;
shim.useCoarse=()=>coarse;shim.useViewportStore=select=>select({zoom});
const cases=[
 ['right',{side:'right'}, {},{right:'child',left:'parent',up:'before',down:'after'}],
 ['left',{side:'left'}, {},{left:'child',right:'parent',up:'before',down:'after'}],
 ['down',{side:'down'}, {},{down:'child',up:'parent',left:'before',right:'after'}],
 ['up',{side:'up'}, {},{up:'child',down:'parent',left:'before',right:'after'}],
 ['center',{side:'center'}, {},{right:'child',left:'parent',up:'before',down:'after'}],
 ['unset',{side:undefined}, {},{right:'child',left:'parent',up:'before',down:'after'}],
 ['axis-up',{side:'up',depth:4,_timelineRole:'axis'}, {},{up:'child',down:'parent',left:'before',right:'after'}],
 ['axis-down',{side:'down',depth:4,_timelineRole:'axis'}, {},{down:'child',up:'parent',left:'before',right:'after'}],
 ['stack-up',{side:'up',_timelineRole:'stack'}, {},{right:'child',left:'parent',down:'before',up:'after'}],
 ['stack-down',{side:'down',_timelineRole:'stack'}, {},{right:'child',left:'parent',up:'before',down:'after'}],
 ['timeline-fallback',{side:'up'}, {effLayout:'timeline'},{right:'child',left:'parent',down:'before',up:'after'}],
 ['timeline-center',{side:'down'}, {effLayout:'timeline-center'},{right:'child',left:'parent',up:'before',down:'after'}],
 ['left-precedes-timeline',{side:'left',_timelineRole:'axis'}, {effLayout:'timeline'},{left:'child',right:'parent',up:'before',down:'after'}],
 ['root-default',{depth:0,parent:null}, {},{right:'child'}],
 ['root-both',{depth:0,parent:null}, {rootChildSides:['left','right']},{left:'child-left',right:'child'}],
 ['root-down',{depth:0,parent:null}, {rootChildSides:['down']},{down:'child'}],
 ['root-no-buttons',{depth:0,parent:null}, {rootChildSides:[]},{}],
];
let callbackChecks=0;
for(const [name,nodePatch,props,expected] of cases){
 const children=NodeIndicators({...base,node:{...node,...nodePatch},...props}).props.children;
 const actual={};
 for(const el of children){
  const action=el.props['data-add-indicator'];const circle=el.props.children[2];
  const {cx,cy}=circle.props;const dir=cx<node.x?'left':cx>node.x?'right':cy<node.y?'up':'down';actual[dir]=action;
  let stopped=0;const event={stopPropagation(){stopped++}};const before=calls.length;
  el.props.onPointerDown(event);assert.equal(calls.length,before,name+' pointerdown must not add');
  el.props.onDoubleClick(event);assert.equal(calls.length,before);
  el.props.onClick(event);assert.equal(stopped,3);assert.equal(calls.length,before+1);
  const expectCall=action==='child-left'?['child','left']:action==='child'?['child',nodePatch.depth===0?'right':undefined]:[action];
  assert.deepEqual(calls.at(-1),expectCall,name+' callback');callbackChecks++;
 }
 assert.deepEqual(actual,expected,name);
}
function circles(props={}){return NodeIndicators({...base,...props}).props.children[0].props.children.filter(x=>x.type==='circle').map(x=>x.props)}
coarse=true;zoom=50;assert.equal(circles()[0].r,40);assert.equal(circles()[1].r,22);
zoom=10;assert.equal(circles()[0].r,80);zoom=0;assert.equal(circles()[0].r,20);
coarse=false;zoom=10;assert.equal(circles()[0].r,14);
const root={...node,depth:0,parent:null};assert.equal(circles({node:root,rootCollapsible:true})[0].cx,node.x+node.w/2+52);
const tagged={...node,side:'down',tags:['긴 태그 이름 하나','긴 태그 이름 둘'],project:{progressOn:true,progress:50}};
assert(tagOverhang(tagged,tagged.w)>26);assert.equal(circles({node:tagged})[0].cy,node.y+node.h/2+26+tagOverhang(tagged,node.w));
shim.useCoarse=oldCoarse;shim.useViewportStore=oldViewport;
// Adapter lifecycle contract with a fake renderer/host. This is not a DOM
// integration test; actual browser event bubbling is the parent's UI gate.
const client=require('react-dom/client'),dom=require('react-dom');
const realRoot=client.createRoot,realFlush=dom.flushSync;let rendered=[],unmounted=0;
client.createRoot=()=>({render:el=>rendered.push(el),unmount:()=>unmounted++});dom.flushSync=fn=>fn();
const {mountOriginalIndicators}=require('./index.tsx');
const listeners=new Map();const host={ownerDocument:{defaultView:null},addEventListener:(type,fn)=>listeners.set(type,fn),removeEventListener:(type,fn)=>{assert.equal(listeners.get(type),fn);listeners.delete(type)}};
const ctx={...base,theme:'light',zoom:100};delete ctx.t;
const mount=mountOriginalIndicators(host,ctx);assert.equal(rendered.length,1);assert.equal(listeners.size,1);
let stopped=0;listeners.get('pointerdown')({stopPropagation(){stopped++}});assert.equal(stopped,1);
mount.update({...ctx,theme:'dark',zoom:50});assert.equal(rendered.length,2);assert.equal(rendered[1].props.value.zoom,50);assert.equal(rendered[1].props.children.props.t,THEMES.dark);
mount.destroy();mount.destroy();mount.update(ctx);assert.equal(unmounted,1);assert.equal(rendered.length,2);assert.equal(listeners.size,0);
client.createRoot=realRoot;dom.flushSync=realFlush;
console.log('PASS: imports-only original equality; strict TypeScript (0 diagnostics); 2-theme SSR; '+cases.length+' direction cases; '+callbackChecks+' click callbacks; touch scaling/cap; tags; root collapse gap; adapter lifecycle contract');

const fs=require('fs'),path=require('path'),assert=require('assert');
const ts=require(process.env.EMM_TYPESCRIPT_PATH || path.resolve('ui-work/core2/apps/frontend/node_modules/typescript/lib/typescript.js'));
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,filename);
const React=require('react');const {renderToStaticMarkup}=require('react-dom/server');
const {OriginalPanelStore,HostStoreContext}=require('./store.ts');
const {libraryTemplates}=require('../../vendor/emm-ui/utils/libraryTemplates.ts');
const {THEMES}=require('../../vendor/emm-ui/components/design-tokens/theme.ts');
const templates=libraryTemplates();let aCalls=[],bCalls=[];
const callbacks=(log)=>new Proxy({}, {get:(_,key)=>(...args)=>log.push([key,...args])});
const context={map:templates[0].map,selectedId:'root',readOnly:false,prefs:{layoutType:'radial-right',spacingX:1,spacingY:1},callbacks:callbacks(aCalls)};
const a=new OriginalPanelStore(context),b=new OriginalPanelStore({...context,callbacks:callbacks(bCalls)});
a.invoke('updateNodesStyle',['root'],{shapeType:'hexagon',fillColor:'#abcdef',padding:'wide',underline:true});assert.equal(aCalls.length,1);assert.equal(bCalls.length,0);
a.invoke('updateNodesLayoutType',['root'],'tree-right',true);assert.deepEqual(aCalls[1],['updateNodesLayoutType',['root'],'tree-right',true]);
a.pushRecentColor('#ABCDEF');assert.deepEqual(b.readRecentColors(),[]);
a.update({...context,readOnly:true});a.invoke('updateNodesStyle',['root'],{shapeType:'none'});assert.equal(aCalls.length,2);
a.destroy();a.invoke('resetLevelFonts');assert.equal(aCalls.filter(x=>x[0]==='resetLevelFonts').length,0);
let count=0;
for(const [file,name,props] of [
 ['editor/inspector-panels/StyleTab.tsx','StyleTab',{selectedId:'root'}],
 ['editor/inspector-panels/LayoutTab.tsx','LayoutTab',{}],
 ['components/left-sidebar/MapSettingsPanel.tsx','MapSettingsPanel',{}],
 ['components/left-sidebar/TemplatePanel.tsx','TemplatePanel',{}]]){
 const Component=require('../../vendor/emm-ui/'+file)[name];
 const html=renderToStaticMarkup(React.createElement(HostStoreContext.Provider,{value:b},React.createElement(Component,{t:THEMES.light,...props})));
 assert(html.length>500,name);assert(!html.includes('inspector.style.'),'translation missing');
 if(name==='MapSettingsPanel'){
   assert(html.includes('data-testid="note-font-size"')&&html.includes('data-testid="note-font-family"'));
   assert(html.includes('노트 글꼴')&&html.includes('Obsidian 원문을 확인한 뒤 즉시 저장'));
   assert(!html.includes('autosave-interval')&&!html.includes('value="freeform"'));
 }
 if(name==='TemplatePanel'){assert(html.includes('현재 내용은 유지'));assert(!html.includes('최초 로그인'));}
 count++;
}
b.destroy();console.log('PASS: '+count+' original panels SSR; store isolation; read-only callbacks; destroyed callbacks; includeChildren forwarding; per-mount colors');

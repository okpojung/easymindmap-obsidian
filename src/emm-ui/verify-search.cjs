const fs=require('fs'),path=require('path'),assert=require('assert');
const ts=require(path.resolve('ui-work/core2/apps/frontend/node_modules/typescript/lib/typescript.js'));
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,filename);
const React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const {OriginalSearchStore,OriginalSearchStoreContext}=require('./search-store.ts');
const {OriginalSearchRoot}=require('./search.tsx');
const {searchCurrentMap}=require('../../vendor/emm-ui/components/left-sidebar/SearchPanel.tsx');
const {flattenNodeText}=require('../../vendor/emm-ui/editor/node-renderer/searchText.ts');
const map={title:'현재 문서',root:{id:'root',text:'중심'},branches:[
 {id:'a',text:'Alpha body',notes:[{type:'text',text:'메모 전용 Needle'}],tags:['project-tag'],links:[{url:'https://example.test/link-only'}],children:[{id:'deep',text:'접힌 하위 Needle',collapsed:true}]},
 {id:'escape',text:'<script>alert(1)</script>'}],centers:[{root:{id:'c2',text:'두 번째 Needle'},branches:[{id:'c2child',text:'Needle 가지'}]}]};
const before=JSON.stringify(map);const hits=searchCurrentMap(map,'nEeDlE');assert.deepEqual(hits.map(h=>h.id),['a','deep','c2','c2child']);assert.deepEqual(hits[0].kinds,['노트']);assert.equal(searchCurrentMap(map,'   ').length,0);assert.equal(searchCurrentMap(map,'absent-other-vault-document').length,0);
assert.deepEqual(searchCurrentMap(map,'project-tag')[0].kinds,['태그']);assert.deepEqual(searchCurrentMap(map,'link-only')[0].kinds,['링크']);assert.equal(searchCurrentMap(map,'ALPHA')[0].id,'a');
assert.equal(searchCurrentMap({...map,centers:[],branches:Array.from({length:65},(_,i)=>({id:'n'+i,text:'match'}))},'match').length,50);
assert.equal(flattenNodeText('제목\n```js\nsecret\n```\n- [x] 완료\n| A | B |\n| --- | --- |'),'제목 ⧉코드 ☑ 완료 ⊞표');
const callsA=[],callsB=[];const context=(calls)=>({map,selectedId:null,theme:'light',onSelect:id=>calls.push(['select',id]),onJump:id=>calls.push(['jump',id])});
const a=new OriginalSearchStore(context(callsA)),b=new OriginalSearchStore(context(callsB));a.setQuery('Needle');assert.equal(b.getSnapshot().query,'');
const render=store=>renderToStaticMarkup(React.createElement(OriginalSearchStoreContext.Provider,{value:store},React.createElement(OriginalSearchRoot)));
const html=render(a);assert(html.includes('결과 4건'));assert(html.includes('data-search-kind="노트"'));assert(html.includes('<mark'));assert(html.includes('원문 위치'));assert(!html.includes('노트 편집'));
a.activate('a');assert.deepEqual(callsA,[['select','a'],['jump','a']]);assert.equal(callsB.length,0);
a.update({...context(callsA),selectedId:'a',theme:'dark'});assert.equal(a.getSnapshot().query,'Needle');assert(render(a).includes('aria-selected="true"'));
a.setQuery('script');const safe=render(a);assert(safe.includes('&lt;'));assert(!safe.includes('<script>'));
a.update({...context(callsA),map:{...map,branches:[],centers:[]}});a.activate('a');assert.equal(callsA.length,2);assert.equal(searchCurrentMap(a.getSnapshot().context.map,'Needle').length,0);
a.destroy();a.setQuery('ignored');a.activate('root');assert.equal(callsA.length,2);b.activate('a');assert.equal(callsB.length,2);b.destroy();assert.equal(JSON.stringify(map),before);
console.log('PASS: original search light/dark SSR; node/note/tag/link/secondary-center/descendant search; empty and 50-result cap; safe markup; content preserved; latest-map validation; callback order; per-mount query/store isolation; destroy gating.');

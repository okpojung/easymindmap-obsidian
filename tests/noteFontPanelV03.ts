import { createElement, isValidElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MapSettingsPanel } from '../vendor/emm-ui/components/left-sidebar/MapSettingsPanel';
import { THEMES } from '../vendor/emm-ui/components/design-tokens/theme';
import { HostStoreContext, OriginalPanelStore } from '../src/emm-ui/store';
import type { LevelFontSetting, OriginalPanelCallbacks, OriginalPanelContext } from '../src/emm-ui/types';

let checks=0;
function check(ok:unknown,why:string){if(!ok)throw Error(why);checks++;}
const families=['','"Malgun Gothic", "맑은 고딕", sans-serif','"NanumGothic", "나눔고딕", "Malgun Gothic", sans-serif','"Noto Sans KR", "Malgun Gothic", sans-serif','"Nanum Myeongjo", Batang, "바탕", serif','ui-monospace, Consolas, "Nanum Gothic Coding", monospace'];
const sizes=[10,11,12,13,14,15,16,18,20,22,24];
const patches:Partial<LevelFontSetting>[]=[];
const fail=()=>{throw Error('unrelated callback invoked');};
const callbacks:OriginalPanelCallbacks={setNoteFont:p=>patches.push(p),updateNodesStyle:fail,updateNodesTextAlign:fail,updateNodesLayoutType:fail,setCanvasMode:fail,setSpacing:fail,updateLevelFont:fail,resetLevelFonts:fail,setLevelLayout:fail,setLevelShape:fail,registerTemplate:fail,applyTemplate:fail,removeTemplate:fail};
const base:OriginalPanelContext={map:{title:'test',root:{id:'root',colorKey:'root',text:'Root'},branches:[],settings:{levelFonts:[{size:20,align:'left'}],levelLayouts:[null,'tree-right'],levelShapes:['diamond']}},selectedId:null,prefs:{layoutType:'tree-down',spacingX:1,spacingY:1},readOnly:false,callbacks};
const host=new OriginalPanelStore(base);
type Props={children?:ReactNode;value?:number|string;'data-testid'?:string;disabled?:boolean;onChange?:(e:{target:{value:string}})=>void};
function walk(tree:ReactNode,visit:(p:Props,tag:unknown)=>void){
  if(Array.isArray(tree)){for(const part of tree)walk(part,visit);}
  else if(isValidElement<Props>(tree)){visit(tree.props,tree.type);walk(tree.props.children,visit);}
}
// Collect handlers from the actual native selects under the real host provider;
// render that same tree so options, translations and selected markup are exercised too.
function inspect(){
  const controls=new Map<string,Props>();
  function Probe(){const panel=MapSettingsPanel({t:THEMES.light});walk(panel,(p,tag)=>{if(tag==='select'&&p['data-testid'])controls.set(p['data-testid'],p);});return panel;}
  const html=renderToStaticMarkup(createElement(HostStoreContext.Provider,{value:host},createElement(Probe)));
  function select(key:string){const p=controls.get('note-font-'+key);if(!p)throw Error('missing '+key);return p;}
  return {html,size:select('size'),family:select('family')};
}
function options(p:Props){const values:unknown[]=[];walk(p.children,(o,tag)=>{if(tag==='option')values.push(o.value);});return values;}
const send=(p:Props,value:string)=>p.onChange!({target:{value}});
const view=inspect();
check(view.size.value===13&&view.family.value===''&&!view.size.disabled&&!view.family.disabled,'13pt and system defaults');
check(JSON.stringify(options(view.size))===JSON.stringify(sizes),'original ordered sizes');
check(JSON.stringify(options(view.family))===JSON.stringify(families),'original ordered CSS font families');
check(view.html.includes('13pt ·기본')&&view.html.includes('노트 폰트 (맵 전체 설정)'),'original title and default marker');
check(view.html.includes('Obsidian 원문을 확인한 뒤 즉시 저장')&&view.html.includes('EMM 서버 자동저장 주기는 사용하지 않습니다.'),'explicit local storage boundary');
check(!view.html.includes('autosave-interval')&&!view.html.includes('value="freeform"'),'no remote save or freeform selector');
check(patches.length===0,'no implicit persistence on render');
const custom={...base,map:{...base.map,settings:{...base.map.settings,noteFont:{size:20,family:families[3]}}}};
const original=JSON.stringify(custom);host.update(custom);const controls=inspect();
check(controls.size.value===20&&controls.family.value===families[3],'uses current host settings');
for(const size of sizes){send(controls.size,String(size));check(JSON.stringify(patches[patches.length-1])===JSON.stringify({size}),'only numeric size '+size);}
for(const family of families){send(controls.family,family);check(JSON.stringify(patches[patches.length-1])===JSON.stringify({family}),'only CSS family '+family);}
check(JSON.stringify(custom)===original&&host.getSnapshot().map===custom.map,'read-only projection; no note or level setting overwritten');
const count=patches.length;host.update({...custom,readOnly:true});const ro=inspect();
check(ro.size.disabled&&ro.family.disabled,'readonly selects disabled');send(controls.size,'18');send(ro.family,'');
check(patches.length===count,'readonly live guard rejects captured handler');
host.update({...custom,callbacks:{...callbacks,setNoteFont:undefined}});const unbound=inspect();
check(unbound.size.disabled&&unbound.family.disabled,'missing optional callback disables selects');send(controls.family,'');send(unbound.size,'24');
check(patches.length===count,'disconnected callback cannot write');
host.update(custom);const live=inspect();host.destroy();host.update(custom);send(live.size,'22');send(live.family,families[2]);
check(patches.length===count,'disposed store cannot write or revive');
console.log(`noteFontPanelV03: ${checks} synthetic checks passed`);

import {MapController} from '../src/controller';
import {buildModel,type Model} from '../src/model';
import {planPreferences,readPreferences} from '../src/preferences';
import {planStyle,verifyPlan,type PlanResult} from '../src/edits';
import {builtinTemplates} from '../src/templates';
let pass=0,fail=0;
function apply(m:Model,p:PlanResult):Model{if('refuse'in p){if(p.refuse==='nochange')return m;throw new Error(p.refuse);}const v=verifyPlan(m,p);if(!v.ok)throw new Error('verify');return v.model;}
async function template(m:Model,id:string):Promise<Model>{const c:any=Object.create(MapController.prototype);c.model=m;c.host={lang:'ko',templates:()=>[]};c.runPlan=async(p:PlanResult)=>{c.model=apply(c.model,p)};await c.applyTemplate(id);return c.model;}
async function check(name:string,fn:()=>Promise<boolean>){try{if(!await fn())throw new Error('assert');pass++;console.log('PASS '+name);}catch(e){fail++;console.error('FAIL '+name+': '+String(e));}}
async function main(){
 const base=buildModel('# R\n\n## A\n- child\n\n## B\n- other\n','note')!;
 for(const t of builtinTemplates('ko'))await check('기본 템플릿 '+t.id,async()=>{const m=await template(base,t.id);return readPreferences(m).layout===t.layout&&m.flat.length===base.flat.length&&m.text.includes('- child\n')&&m.text.includes('- other\n');});
 let configured=apply(base,planPreferences(base,{layout:'tree-right'}));
 const withLayout=apply(configured,planStyle(configured,1,{layout:'process-tree-right'}));
 await check('노드 레이아웃만 있는 마지막 nodes 구역 초기화',async()=>{const m=await template(withLayout,'lib-progress-tree');return readPreferences(m).layout==='process-tree-right'&&!m.styles.get('R > A')?.layout;});
 const withColor=apply(configured,planStyle(configured,1,{layout:'process-tree-right',color:'teal'}));
 await check('템플릿은 개별 배치를 지우고 색을 보존',async()=>{const m=await template(withColor,'lib-tree-progress');return !m.styles.get('R > A')?.layout&&m.styles.get('R > A')?.color==='teal';});
 const raw=withLayout.text.replace('    layout: process-tree-right','    layout: process-tree-right\n    future: keep # untouched'),unknown=buildModel(raw,'note')!;
 await check('미지 노드 속성·주석은 템플릿 적용 후 보존',async()=>{const m=await template(unknown,'lib-meeting');return !m.styles.get('R > A')?.layout&&m.text.includes('    future: keep # untouched');});
 console.log(`${pass} templateApplication PASS / ${fail} FAIL`);if(fail)throw new Error('Template regressions');
}
main().catch(e=>{console.error(e);throw e;});

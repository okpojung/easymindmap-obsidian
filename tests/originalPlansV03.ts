import {buildModel, type Model} from '../src/model';
import {verifyPlan, type PlanResult} from '../src/edits';
import {planPreferences,readPreferences} from '../src/preferences';
import {STYLE_SHAPES} from '../src/styleContract';
import {planOriginalStyle,planOriginalAlign,planOriginalLayout,planOriginalTemplate,planOriginalAddChild} from '../src/originalPlans';
import type {OriginalTemplate} from '../src/emm-ui/types';
let count=0;
function check(n:string,v:unknown){if(!v)throw new Error(n);count++;}
function apply(m:Model,p:PlanResult){if('refuse'in p){if(p.refuse==='nochange')return m;throw new Error('refused '+p.refuse);}const v=verifyPlan(m,p);if(!v.ok)throw new Error('verify');return v.model;}
const source='# R\n\nroot note\n\n## A\n- Child\n  - Grandchild\n\n## B\n';
const m=buildModel(source,'note')!, id=(i:number)=>m.flat[i].node.id;
for(const p of [planOriginalStyle({...m,editable:false},[id(1)],{fillColor:'#abc'}),planOriginalAlign({...m,editable:false},[id(1)],'left'),planOriginalLayout({...m,editable:false},[id(0)],'tree-right',true)])check('readonly','refuse'in p&&p.refuse==='readonly');
check('missing id','refuse'in planOriginalStyle(m,['missing'],{fillColor:'#abc'}));
check('missing id atomic','refuse'in planOriginalStyle(m,[id(1),'missing'],{fillColor:'#abc'}));
check('invalid style','refuse'in planOriginalStyle(m,[id(1)],{fillColor:'url(x)'}));
check('invalid align','refuse'in planOriginalAlign(m,[id(1)],'evil' as any));
let mm=apply(m,planOriginalStyle(m,[id(1),id(4),id(1)],{fillColor:'transparent',strike:false},'right'));
check('multi style',mm.styles.get('R > A')?.fillColor==='transparent'&&mm.styles.get('R > B')?.strike===false);
check('style+align atomic',mm.styles.get('R > A')?.align==='right');
check('paths unchanged',JSON.stringify(mm.flat.map(f=>f.path))===JSON.stringify(m.flat.map(f=>f.path)));
let layout=apply(m,planOriginalLayout(m,[id(1)],'tree-right',false,'radial-right'));
check('false freezes child with children',layout.styles.get('R > A > Child')?.layout==='radial-right');
layout=apply(layout,planOriginalLayout(layout,[layout.flat[1].node.id],'process-tree-right',true));
check('true clears child override',layout.styles.get('R > A > Child')?.layout===undefined);
layout=apply(layout,planOriginalLayout(layout,[layout.flat[1].node.id,layout.flat[2].node.id],'tree-right',true));
check('selected descendant restored',layout.styles.get('R > A > Child')?.layout==='tree-right');
check('root-only layout rejected','refuse'in planOriginalLayout(m,[id(1)],'tree-down',false));
layout=apply(m,planOriginalLayout(m,[id(0)],'tree-right',true));
check('root global prefs',readPreferences(layout).layout==='tree-right');
check('one emm insertion',(layout.text.match(/```emm/g)||[]).length===1);
check('notes exact presence',layout.text.includes('root note\n\n## A\n- Child\n  - Grandchild\n\n## B\n'));
for(const shape of STYLE_SHAPES){const next=apply(m,planPreferences(m,{settings:{levelShapes:[shape,shape,shape,shape,shape]}}));check('level shape '+shape,readPreferences(next).settings.levelShapes?.every(s=>s===shape));}
check('freeform canvas mode accepted as bounded setting',!('refuse'in planPreferences(m,{settings:{canvasMode:'freeform'} as any})));check('unknown canvas mode rejected','refuse'in planPreferences(m,{settings:{canvasMode:'diagram'} as any}));
const tpl:OriginalTemplate={id:'tpl-test',name:'Test',editor:{layoutType:'tree-right',spacingX:1.4},map:{title:'DO NOT COPY',root:{id:'template-root',text:'REPLACE ME',style:{shapeType:'star'},textAlign:'left'},branches:[{id:'template-branch',text:'DO NOT COPY',style:{fillColor:'#abc',shapeType:'document'},layoutType:'process-tree-right',children:[{id:'template-child',text:'NEVER COPY',style:{shapeType:'tape'},layoutType:'tree-right'}]}],settings:{levelShapes:['star','document','tape']}} as any};
for(const nl of ['\n','\r\n']){
 const before=buildModel(source.replace(/\n/g,nl),'note')!;const planned=planOriginalTemplate(before,tpl),after=apply(before,planned);
 check('template topology preserved '+nl,after.flat.map(f=>f.node.text).join('|')===before.flat.map(f=>f.node.text).join('|'));
 check('template paths preserved '+nl,after.flat.map(f=>f.path).join('|')===before.flat.map(f=>f.path).join('|'));
 check('template not copied '+nl,!after.text.includes('DO NOT COPY')&&!after.text.includes('REPLACE ME'));
 check('template root style '+nl,after.styles.get('R')?.shape==='star'&&after.styles.get('R')?.align==='left');
 check('template branch depth '+nl,after.styles.get('R > A')?.shape==='document'&&after.styles.get('R > B')?.shape==='document');
 check('template deeper last style '+nl,after.styles.get('R > A > Child > Grandchild')?.shape==='tape');
 check('template layout '+nl,after.styles.get('R > A')?.layout==='process-tree-right'&&readPreferences(after).layout==='tree-right');
 check('template exactly one block '+nl,(after.text.match(/```emm/g)||[]).length===1);
 const again=apply(after,planOriginalTemplate(after,tpl));check('template idempotent '+nl,again.text===after.text);
}
const raw=source.replace('root note','```emm\nnodes:\n  R > A:\n    color: teal\n    future: yes # untouched\n    # comment\n```\n\nroot note');
const orig=buildModel(raw,'note')!,next=apply(orig,planOriginalTemplate(orig,tpl));
check('unknown retained',next.text.includes('    future: yes # untouched\n    # comment'));
check('legacy color retained',next.styles.get('R > A')?.color==='teal');
check('read-only template','refuse'in planOriginalTemplate({...m,editable:false},tpl));
check('freeform template rejected','refuse'in planOriginalTemplate(m,{...tpl,map:{...tpl.map,canvasMode:'freeform'}}));
const add=apply(m,planOriginalAddChild(m,0,'New'));
check('add no side original behavior',add.flat.length===m.flat.length+1);
const sided=planOriginalAddChild(m,0,'Left','left');
if(!('refuse'in sided)){const result=apply(m,sided);check('root child side',result.styles.get('R > Left')?.side==='left');}else throw new Error('side codec not ready or invalid plan');
console.log(`originalPlansV03: ${count} PASS, 0 FAIL`);

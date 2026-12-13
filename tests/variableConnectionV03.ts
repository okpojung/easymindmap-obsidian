import {buildModel,signature,applyChanges,type Change,type Model} from '../src/model';
import {MapController} from '../src/controller';
import {verifyPlan,type PlanResult} from '../src/edits';
import {projectVariables,connectedVariablePlan,variableDisplayModel,variableAction} from '../src/variableConnection';
import {readNodeIdentities} from '../src/nodeIdentity';
import {readVariables,type VariableDefinition as Def} from '../src/variablePlans';
let checks=0,seq=0;const ok=(yes:unknown,why:string)=>{if(!yes)throw Error(why);checks++;};
const snap=(m:Model)=>projectVariables(m,()=>`abcdef01-1234-4123-89ab-${String(++seq).padStart(12,'0')}`);
const M=(s:string)=>{const m=buildModel(s,'Test');if(!m)throw Error('invalid fixture');return m;};
function apply(m:Model,p:PlanResult){if('refuse'in p)throw Error('refused: '+JSON.stringify(p));ok(p.changes.length===1,'one change');const v=verifyPlan(m,p);if(!v.ok)throw Error('verify');return v.model;}
function values(m:Model){const r=readVariables(m);if(!r.ok)throw Error(r.reason);return r.variables;}
function ids(m:Model){const r=readNodeIdentities(m);if(!r.ok)throw Error(r.reason);return r.byIndex;}
const orig='---\r\ntitle: example\r\n---\r\n\r\n# Root\r\n\r\n## Amount [&amount]\r\n\r\n> [!NOTE] [&amount] stays\r\n\r\n## Other\r\n',m=M(orig),s=snap(m);
ok(!s.error&&s.byIndex.size===3&&!s.stored.size&&!m.emm&&m.text===orig,'projection without writes');
const ref:Def={name:'pointer',type:'node',value:s.byIndex.get(1)!};
let a=apply(m,connectedVariablePlan(m,s,[ref]));ok(a.text.startsWith(orig)&&ids(a).size===1&&ids(a).get(1)===ref.value,'only selected target materialized with declaration');
ok('refuse'in connectedVariablePlan(a,s,[ref]),'stale capture rejected');
ok('refuse'in connectedVariablePlan({...a,editable:false},snap(a),[]),'readonly denied');
const amount:Def={name:'amount',type:'number',value:'12'};
a=apply(a,connectedVariablePlan(a,snap(a),[ref,amount]));
const pct:Def={name:'multiplied',type:'formula',value:'amount*2'};
a=apply(a,connectedVariablePlan(a,snap(a),[ref,amount,pct]));
const text=a.text,raw=signature(a).join('\n'),v=variableDisplayModel(a,snap(a));ok(v.flat[1].node.text==='Amount 12'&&v.map.branches[0].text==='Amount 12','derived graph');v.flat[1].node.text='private';ok(signature(a).join('\n')===raw&&a.text===text,'raw graph unchanged');
ok('refuse'in connectedVariablePlan(a,snap(a),[ref,pct]),'delete used variable rejected');
ok('refuse'in connectedVariablePlan(a,snap(a),[amount,{...ref,name:'p2'},pct]),'mixed reorder/edit refused');
const renamed=apply(a,connectedVariablePlan(a,snap(a),{old:'amount',def:{...amount,name:'price'}}));
ok(renamed.text.includes('## Amount [&price]')&&renamed.text.includes('[!NOTE] [&amount] stays')&&values(renamed)[2].value==='price*2'&&ids(renamed).get(1)===ref.value,'rename title/formula, retain note and id owner');
const defs=values(renamed),moved=apply(renamed,connectedVariablePlan(renamed,snap(renamed),[defs[2],defs[0],defs[1]]));ok(values(moved)[0].name==='multiplied','move');
const del=apply(moved,connectedVariablePlan(moved,snap(moved),values(moved).slice(1)));ok(values(del).length===2,'delete');
const count:Def={name:'children',type:'count',value:snap(a).byIndex.get(2)};ok('refuse'in connectedVariablePlan(a,snap(a),[...values(a),count]),'candidate from unrelated snapshot refused');
const cs=snap(a),d={...count,value:cs.byIndex.get(2)+'|shape|rounded'};const withCount=apply(a,connectedVariablePlan(a,cs,[...values(a),d]));ok(ids(withCount).size===2,'count target only');
const body=M('# Root\n\n```emm\nblocks: note\nobsidian-variables: [{"name":"x","type":"number","value":"1"}]\n```\n\n## Child\n> body [&x]\n');const withBody=apply(body,connectedVariablePlan(body,snap(body),{old:'x',def:{name:'y',type:'number',value:'1'}}));ok(withBody.text.includes('> body [&y]'),'exact body ownership');
for(const line of ['[link [&x]](https://example.test)','[[wiki [&x]]]','![&x](http://test)','[&x]: example','plain \\[&x]']){const alt=M(body.text.replace('> body [&x]','> '+line));ok('refuse'in connectedVariablePlan(alt,snap(alt),{old:'x',def:{name:'y',type:'number'}}),'refuse ambiguous '+line);}
ok(variableAction([amount,pct],[{...amount,value:'23'},{...pct,value:'other'}])===null,'no implicit bulk replace');
async function cas(){
  // Real commitDialog -> runPlan -> verifyPlan -> host.write; a memory host lets
  // us hold or refuse that final CAS without touching any vault or application.
  const c=Object.create(MapController.prototype), original='# Root\n- Item\n';let disk=original,writes=0;
  let release!:()=>void;const gate=new Promise<void>(r=>{release=r;});
  Object.assign(c,{model:M(original),destroyed:false,busy:false,hist:[],redoStack:[],layout:'radial-bidirectional',
    renderer:{focus(){},render(){}},host:{lang:'ko',title:()=>'Test',notice(){},write:async(expected:string,next:string,changes:Change[])=>{
      writes++;await gate;if(expected!==disk)return 'conflict';ok(changes.length===1&&applyChanges(expected,changes)===next,'host receives verified single change');disk=next;return 'ok';}}});
  const current=c.model as Model,ss=snap(current),wanted=[{name:'p',type:'node',value:ss.byIndex.get(1)!} as Def];
  let done=false;const commit=()=>c.commitDialog(current.text,(live:Model)=>connectedVariablePlan(live,ss,wanted));
  const opening=commit().then((v:boolean)=>{done=true;return v;});await Promise.resolve();ok(!done&&writes===1&&disk===original,'does not report success before host write');
  ok(await commit()===false&&writes===1,'busy rejects concurrent save');release();ok(await opening===true&&ids(c.model).size===1&&values(c.model)[0].value===wanted[0].value,'one confirmed write includes ID and definition');
  ok(await commit()===false&&writes===1,'old draft cannot commit after reparse');
  const live=c.model,ss2=snap(live);disk+='external';const yes=await c.commitDialog(live.text,(mm:Model)=>connectedVariablePlan(mm,ss2,[]));
  ok(!yes&&disk.endsWith('external')&&values(c.model).length===1,'external CAS conflict produces no changes');
  console.log(`variableConnectionV03: ${checks} checks passed`);
}
void cas().catch(e=>{console.error(e);throw e;});

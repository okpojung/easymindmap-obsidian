import {createElement,isValidElement,type ReactNode} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {ConnectorPanel,type ConnectorPanelProps,type ConnectorApplyResult} from '../src/emm-ui/connector-panel';
import {ConnectorPanelSession} from '../src/emm-ui/connector-panel-state';
import {THEMES} from '../vendor/emm-ui/components/design-tokens/theme';
import {buildModel} from '../src/model';
import {verifyPlan} from '../src/edits';
import {planConnector,readConnectors,type ConnectorAction} from '../src/connectorPlans';

let checks=0;
function ck(ok:unknown,why:string){if(!ok)throw Error(why);checks++;}
const doc=buildModel(['# Root','','```emm','connectors:','  3:','    from: Root > A','    to: Root > B','    future: keep','  7:','    from: Root > B','    to: Root > A','    offset: -8','    label: hello','    labelPlace: above','    labelShape: pill','```','','## A','','## B'].join('\n'),'doc')!;
const list=readConnectors(doc);if(!list.ok)throw Error(list.reason);
let calls=0,selects:(number|null)[]=[],last:ConnectorAction|null=null;
const props:ConnectorPanelProps={t:THEMES.light,snapshot:doc,rows:list.rows,selected:7,readOnly:false,onSelect:n=>selects.push(n),onApply:async(a,expected)=>{calls++;last=a;ck(expected===doc,'exact base identity');return false;}};
const session=(over:Partial<ConnectorPanelProps>={})=>new ConnectorPanelSession({...props,...over},()=>{});
const html=(s:ConnectorPanelSession)=>renderToStaticMarkup(createElement(ConnectorPanel,{session:s}));
// Invoke the actual JSX handlers without a browser, installed DOM emulator or real vault.
type Control={children?:ReactNode;'data-testid'?:string;onClick?:()=>unknown;onChange?:(e:{target:{value:string}})=>unknown;disabled?:boolean};
function find(n:ReactNode,id:string):Control|undefined{
  if(Array.isArray(n)){for(const child of n){const hit=find(child,id);if(hit)return hit;}}
  if(isValidElement<Control>(n)){if(n.props['data-testid']===id)return n.props;return find(n.props.children,id);}
}
function control(s:ConnectorPanelSession,id:string){const c=find(ConnectorPanel({session:s}),id);if(!c)throw Error('missing '+id);return c;}
function later(){let done!:(v:ConnectorApplyResult)=>void;const p=new Promise<ConnectorApplyResult>(r=>done=r);return {p,done};}
function published(action:ConnectorAction){
  const plan=planConnector(doc,action);if('refuse'in plan)throw Error(plan.reason);
  const res=verifyPlan(doc,plan);if(!res.ok)throw Error('invalid fixture');
  const read=readConnectors(res.model);if(!read.ok)throw Error(read.reason);
  return {snapshot:res.model,rows:read.rows};
}
async function receiptChecks(){
  const edit=published({kind:'edit',number:7,patch:{label:'수정됨'}});
  const removed=published({kind:'delete',number:7});
  for(const scenario of ['own','false','bareTrue','otherRevision','wrongModel','revisionABA','selectionABA','fileABA','policyABA','disposed']){
    const wait=later();let notifications=0;
    const p={...props,documentKey:'A',onApply:()=>wait.p};
    const s=new ConnectorPanelSession(p,()=>notifications++);s.change(s.epoch,{label:'수정됨'});
    const work=s.apply(s.epoch,'edit');const draft=s.draft;
    if(scenario==='selectionABA'){s.update({...p,selected:3});s.update(p);}
    if(scenario==='fileABA'){s.update({...p,documentKey:'B'});s.update(p);}
    if(scenario==='policyABA'){s.update({...p,readOnly:true});s.update(p);}
    const echoed={...p,...edit};s.update(echoed);s.update({...echoed,t:THEMES.dark});
    if(scenario==='revisionABA'){s.update({...p,snapshot:{}});s.update(echoed);}
    if(scenario==='otherRevision')s.update({...p,snapshot:{}});
    if(scenario==='disposed')s.destroy();
    const before=s.epoch,notified=notifications;
    wait.done(scenario==='bareTrue'?true:scenario==='false'?false:{ok:true,snapshot:scenario==='wrongModel'?{...edit.snapshot}:edit.snapshot});await work;
    if(scenario==='own'){
      ck(!s.draft&&s.writable&&s.current?.spec.label==='수정됨','exact published receipt closes draft and adopts new model');
      s.change(s.epoch,{label:'다음 편집'});ck(s.draft?.snapshot===edit.snapshot,'next edit captures published model');
    }else{
      ck(before===s.epoch,'late completion cannot clear/reset UI: '+scenario);
      if(['false','bareTrue','otherRevision','wrongModel','revisionABA','policyABA'].includes(scenario))ck(s.draft===draft&&s.stale,'protected draft remains: '+scenario);
      if(scenario==='disposed')ck(notifications===notified,'receipt never notifies unmounted panel');
    }
  }
  for(const scenario of ['ownDelete','ownStillSelected','deselectFirst','rowStillPresent','differentRevision','refusal']){
    const wait=later(),selection:(number|null)[]=[];
    const p={...props,onSelect:(n:number|null)=>selection.push(n),onApply:()=>wait.p};
    const s=session(p);s.change(s.epoch,{label:'삭제 전 초안'});s.confirmDelete(s.epoch,true);
    const work=s.apply(s.epoch,'delete');
    if(scenario==='deselectFirst')s.update({...p,selected:null});
    s.update({...p,...removed,selected:scenario==='ownStillSelected'?7:null,rows:scenario==='rowStillPresent'?p.rows:removed.rows});
    if(scenario==='differentRevision')s.update({...s.props,snapshot:{}});
    const before=s.epoch,draft=s.draft;wait.done(scenario==='refusal'?false:{ok:true,snapshot:removed.snapshot});await work;
    if(scenario==='ownDelete'||scenario==='ownStillSelected'){
      ck(!!draft&&!s.draft&&s.epoch>before,'own verified deletion closes draft '+scenario);
      ck(scenario==='ownDelete'?selection.length===0:selection.length===1&&selection[0]===null,'only deselect if host has not already done so');
    }else ck(before===s.epoch&&s.draft===draft&&!selection.length,'ignore independent deselect, missing proof or refused delete: '+scenario);
  }
}
async function main(){
  const s=session(),view=html(s);
  for(const [family,values] of Object.entries({shape:['elbow','rounded'],dash:['solid','dashed','dotted'],arrows:['none','start','end','both'],'from-side':['auto','top','bottom','left','right'],'to-side':['auto','top','bottom','left','right'],place:['center','above','below','branch'],'label-shape':['none','rectangle','rounded','pill','ellipse']}))
    for(const v of values)ck(view.includes(`data-testid="connector-${family}-${v}"`),family+': '+v);
  ck(view.includes('M2 4 H17 V14 H32')&&view.includes('Q17 4 17 8')&&view.includes('stroke-dasharray="6 4"'),'original SVG paths');
  ck(view.includes('1.6px')&&view.includes('#2563EB')&&(view.match(/data-testid="color-swatch"/g)||[]).length===16,'original defaults and palette');
  ck(html(session({t:THEMES.dark}))!==view,'host theme');
  ck(!calls&&control(s,'connector-save').disabled,'view alone never writes');
  const empty=html(session({rows:[],selected:null}));ck(empty.includes('connector-empty')&&!empty.includes('connector-delete'),'valid empty');
  for(const error of ['duplicate-number','']){const bad=html(session({rows:[],selected:null,error}));ck(bad.includes('role="alert"')&&!bad.includes('connector-empty'),'invalid never empty');}
  ck(html(session({rows:[props.rows[0],props.rows[0]]})).includes('중복'),'duplicate number guard');
  control(s,'connector-select').onChange!({target:{value:'3'}});ck(selects.pop()===3,'select declaration number');
  const oldSave=control(s,'connector-save').onClick!;
  control(s,'connector-shape-elbow').onClick!();control(s,'connector-width').onChange!({target:{value:'2.5'}});
  control(s,'connector-dash-dotted').onClick!();control(s,'connector-arrows-both').onClick!();control(s,'connector-from-side-left').onClick!();control(s,'connector-to-side-bottom').onClick!();
  control(s,'connector-offset-reset').onClick!();control(s,'connector-label-text').onChange!({target:{value:''}});
  ck(!calls&&s.changed&&props.rows[1].spec.label==='hello','draft only, original untouched');
  await s.apply(s.epoch,'edit');ck(!!s.draft&&!!s.message&&calls===1,'host refusal retains draft');
  const expected={shape:'elbow',width:2.5,dash:'dotted',arrows:'both',fromSide:'left',toSide:'bottom',offset:null,label:null,labelPlace:null,labelShape:null};
  ck(JSON.stringify(last)===JSON.stringify({kind:'edit',number:7,patch:expected}),'only changed fields and null resets, no parser IDs');
  const plan=planConnector(doc,last!);if('refuse'in plan)throw Error(plan.reason);
  const after=verifyPlan(doc,plan);ck(after.ok&&after.text.includes('future: keep')&&!after.text.includes('    label:'),'real plan accepts generated action and preserves opaque fields');
  s.cancel(s.epoch);await oldSave();ck(!s.draft&&calls===1,'cancel revokes previous handlers');
  for(const [v,reason] of [['2001','out of range'],['1.5','fraction'],['-','incomplete']]){
    control(s,'connector-offset-input').onChange!({target:{value:v}});await s.apply(s.epoch,'edit');ck(!!s.problem&&calls===1,reason);s.cancel(s.epoch);
  }
  for(const [label,color] of [[' first','#fff'],['two\nlines','#fff'],['#','#oops']]){s.change(s.epoch,{label,color});await s.apply(s.epoch,'edit');ck(!!s.problem&&calls===1,'invalid scalar');s.cancel(s.epoch);}
  s.change(s.epoch,{label:'나의 초안',color:'#abcd'});const before=s.draft;s.update({...props,snapshot:{},rows:[]});
  ck(s.stale&&s.draft===before&&html(s).includes('나의 초안'),'removed row does not rebase draft');await s.apply(s.epoch,'edit');ck(calls===1,'stale apply refused');
  s.update({...s.props,selected:null,error:'parser-error'});ck(s.draft===before,'parse failure may clear selection without dropping stale draft');ck(html(s).includes('parser-error')&&html(s).includes('나의 초안')&&!html(s).includes('connector-empty'),'parse error with retained draft');s.cancel(s.epoch);
  const ro=session({readOnly:true});ro.change(ro.epoch,{label:'x'});ro.confirmDelete(ro.epoch,true);await ro.apply(ro.epoch,'delete');ck(!ro.draft&&!ro.confirming&&calls===1&&html(ro).includes('<fieldset disabled'),'readonly');
  const opaque=session({selected:3});opaque.confirmDelete(opaque.epoch,true);await opaque.apply(opaque.epoch,'delete');ck(!opaque.confirming&&calls===1&&control(opaque,'connector-delete').disabled,'opaque delete refused');
  for(const change of ['none','snapshot','selection','unmount','readonly','error']){
    const wait=later();let notifications=0,attempts=0;
    const p={...props,onApply:async()=>{attempts++;return wait.p;}};
    const a=new ConnectorPanelSession(p,()=>notifications++);a.change(a.epoch,{label:'draft'});
    const work=a.apply(a.epoch,'edit');await a.apply(a.epoch,'edit');a.cancel(a.epoch);a.select(a.epoch,3);
    ck(attempts===1&&a.pending&&a.draft?.fields.label==='draft'&&!selects.length,'pending locks writes, selection and cancel: '+change);
    if(change==='snapshot')a.update({...p,snapshot:{}});
    if(change==='selection')a.update({...p,selected:3});
    if(change==='readonly')a.update({...p,readOnly:true});
    if(change==='error')a.update({...p,error:'bad'});
    if(change==='unmount')a.destroy();
    const notified=notifications;wait.done(true);await work;
    ck(!a.pending&&!selects.length,'no late deselection '+change);
    if(change==='none')ck(!a.draft&&!a.writable,'only confirmed success closes and prevents replay');
    if(change==='snapshot'||change==='readonly'||change==='error')ck(!!a.draft&&a.draft.fields.label==='draft','late completion ignored '+change);
    if(change==='selection')ck(a.current?.number===3&&!a.draft,'late completion cannot touch other row');
    if(change==='unmount')ck(notifications===notified,'no render after destroy');
  }
  const del=session({onApply:async(a,owner)=>{ck(a.kind==='delete'&&a.number===7&&owner===doc,'delete contract');return true;}});
  await del.apply(del.epoch,'delete');ck(!selects.length,'confirmation mandatory');
  control(del,'connector-delete').onClick!();ck(html(del).includes('connector-delete-confirm'),'explicit confirmation shown');
  await del.apply(del.epoch,'delete');ck(selects.pop()===null,'deselect only acknowledged deletion');
  const rejected=session({onApply:async()=>{throw Error('stale CAS');}});rejected.change(rejected.epoch,{arrows:'none'});await rejected.apply(rejected.epoch,'edit');ck(!!rejected.draft&&!!rejected.message,'exception keeps draft');
  await receiptChecks();
  console.log(`connectorPanelV03: ${checks} synthetic UI, planner and async boundary checks passed`);
}
void main().catch(e=>{console.error(e);throw e;});

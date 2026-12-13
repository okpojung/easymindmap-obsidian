import {SessionHistory, SESSION_HISTORY_LIMITS, type RestoreDecision, type RestoreIntent} from '../src/sessionHistory';
import {HistoryActionGate,type HistoryPanelProps} from '../src/emm-ui/history-panel-types';
import {THEMES} from '../vendor/emm-ui/components/design-tokens/theme';
let checks=0;
function check(v:unknown,msg:string){if(!v)throw Error(msg);checks++;}
function intent(d:RestoreDecision):RestoreIntent{if(!d.ok)throw Error(d.reason);return d.intent;}
function rejects(d:RestoreDecision,reason:string){check(!d.ok&&d.reason===reason,reason);}
async function main(){
  const h=new SessionHistory(),key='one/note.md',other='two/note.md',original='![[image.png]]\r\n\r\n[link](https://example.test)\r\n';
  check(h.capture()===null&&!h.retainedCodeUnits,'empty');
  const a=h.observe(key,original)!;const row=h.rows(a)[0];
  check(!!row&&row.documentKey===key&&!row.createdAt&&!( 'version' in row),'no synthetic version/date');
  check(h.observe(key,original,0)?.revision===a.revision&&h.rows(a).length===1&&!h.rows(a)[0].createdAt,'consecutive identical source does not create a row');
  const b=h.observe(key,'edit',0)!;check(h.rows(b)[0].createdAt==='1970-01-01T00:00:00.000Z'&&h.rows(b)[1].id===row.id,'optional real observation time, stable row ID');
  check(!h.rows(a).length&&h.preview(a,row.id)===false,'stale reads refused');check(h.preview(b,row.id)===original,'raw literal snapshot');
  rejects(h.restoreIntent(b,row.id,'edit',true),'readonly');rejects(h.restoreIntent(a,row.id,'edit',false),'stale');
  rejects(h.restoreIntent({...b,documentKey:other},row.id,'edit',false),'stale');rejects(h.restoreIntent(b,row.id,'before external write',false),'source-mismatch');
  rejects(h.restoreIntent(b,'missing','edit',false),'missing-row');rejects(h.restoreIntent(b,h.rows(b)[0].id,'edit',false),'unchanged');
  const wanted=intent(h.restoreIntent(b,row.id,'edit',false));check(wanted.expected==='edit'&&wanted.next===original&&h.rows(b).length===2,'planning does not record or alter source');
  check(!h.recordRestored({...wanted},{documentKey:key,text:original}),'no forged receipt');
  check(h.recordRestored(wanted,{documentKey:key,text:original}),'host observed commit');const c=h.capture()!,restored=h.rows(c)[0];
  check(restored.id!==row.id&&h.rows(c).length===3&&h.preview(c,restored.id)===original,'restore appends observed snapshot, attachment reference untouched');
  check(!h.recordRestored(wanted,{documentKey:key,text:original}),'one acknowledgment');
  const target=h.rows(c)[1].id,echo=intent(h.restoreIntent(c,target,original,false));const d=h.observe(key,'edit')!;
  check(h.recordRestored(echo,{documentKey:key,text:'edit'})&&h.capture()!.revision===d.revision,'source listener first, no duplicate');
  const late=intent(h.restoreIntent(d,row.id,'edit',false));h.observe(other,'different');const reopened=h.observe(key,'edit')!;
  check(h.rows(reopened).length===1&&h.preview(reopened,row.id)===false&&h.rows(d).length===0,'switch: same basename isolated; old rows not rehydrated');
  check(!h.recordRestored(late,{documentKey:key,text:original}),'old write completion cannot rewind reopened file');
  const empty=h.observe(key,'')!;check(h.preview(empty,h.rows(empty)[0].id)==='','empty string distinct from missing row');
  const cap=new SessionHistory({maxRows:2,maxCodeUnits:80});let desc=cap.observe('a','aaa')!;const first=cap.rows(desc)[0].id;
  for(let i=0;i<80;i++){desc=cap.observe('a',String(i)+'0123456789')!;if(cap.rows(desc).length>2||cap.retainedCodeUnits>80)throw Error('cap');}
  check(cap.preview(desc,first)===false&&cap.rows(desc).length===2,'oldest rows evicted by count');
  desc=cap.observe('a','가'.repeat(65))!;check(cap.rows(desc).length===1&&cap.retainedCodeUnits<=80,'combined UTF-16 budget');
  const beforeSize=cap.retainedCodeUnits,oldId=cap.rows(desc)[0].id,big='x'.repeat(SESSION_HISTORY_LIMITS.maxCodeUnits+1);
  const huge=cap.observe('a',big)!;check(huge.revision!==desc.revision&&!cap.isCurrent(desc)&&cap.retainedCodeUnits===beforeSize&&cap.preview(huge,oldId)!==false,'oversized observation invalidates intents without retaining/truncating');
  rejects(cap.restoreIntent(huge,oldId,big,false),'unrecorded');desc=cap.observe('a','가'.repeat(65))!;check(cap.rows(desc)[0].id!==oldId,'oversized intervening source breaks consecutive duplicate suppression');
  cap.clear();check(cap.capture()===null&&!cap.retainedCodeUnits,'close frees all retained source');
  check(cap.observe('x'.repeat(81),'x')===null&&!cap.capture(),'overlarge keys not retained');
  const h2=new SessionHistory({maxRows:3,maxCodeUnits:50});const ac=h2.observe(key,'v1')!;const rowId=h2.rows(ac)[0].id;h2.observe(key,'v2');let disk='v2';
  function props():HistoryPanelProps {const now=h2.capture()!;return {...now,t:THEMES.light,rows:h2.rows(now),loading:false,readOnly:false,isCurrent:capt=>h2.isCurrent(capt),onRestore:async req=>{
    const planned=h2.restoreIntent(req,req.rowId,disk,false);if(!planned.ok||!req.isCurrent()||disk!==planned.intent.expected)return false;
    disk=planned.intent.next;return h2.recordRestored(planned.intent,{documentKey:key,text:disk});
  }};}
  const gate=new HistoryActionGate(props);check((await gate.run(h2.capture()!,'restore',rowId)).kind==='restored'&&disk==='v1'&&h2.rows(h2.capture()!).length===3,'end-to-end gate accepts actual CAS advancing revision before return');
  console.log(`sessionHistoryV03: ${checks} checks passed`);
}
void main().catch(e=>{console.error(e);throw e;});

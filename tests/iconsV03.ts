import {buildModel,signature,notesBag} from '../src/model';
import {planStyle,verifyPlan,planRename} from '../src/edits';
import {layoutModel} from '../src/render';
let count=0;const ok=(v:unknown,label:string)=>{count++;if(!v)throw Error(label);};
for(const nl of ['\n','\r\n']){
 const raw=['# Root','','> Keep note','','## Branch','- Child','  - Deep','',''].join(nl),m=buildModel(raw,'QA')!;
 for(let i=0;i<m.flat.length;i++)for(const side of ['left','right'] as const){
  const p=planStyle(m,i,{icon:'★',iconSide:side});if('refuse'in p)throw Error(p.refuse);const v=verifyPlan(m,p);if(!v.ok)throw Error('icon verification');
  ok(v.model.flat[i].node.icon==='★'&&v.model.flat[i].node.iconSide===side,'icon/side projected to node');
  ok(JSON.stringify(signature(m))===JSON.stringify(signature(v.model)),'node contents unchanged');
  ok(JSON.stringify(notesBag(m))===JSON.stringify(notesBag(v.model)),'notes preserved');
  const reopened=buildModel(v.text,'QA')!;ok(reopened.flat[i].node.icon==='★','reopen');
  const before=layoutModel(buildModel(raw,'QA')!,'tree-right'),after=layoutModel(reopened,'tree-right');
  ok(after[i].w>=before[i].w&&after[i].icon==='★','icon layout at all depths');
  const renamed=planRename(reopened,i,'Changed');ok(!('refuse'in renamed)&&verifyPlan(reopened,renamed).ok,'icon retained on rename');
  const remove=planStyle(reopened,i,{icon:undefined});if('refuse'in remove)throw Error(remove.refuse);const cleared=verifyPlan(reopened,remove);ok(cleared.ok&&!cleared.model.flat[i].node.icon,'remove icon');
  if(nl==='\r\n')ok(!/(?<!\r)\n/.test(v.text),'CRLF');
 }
}
console.log('iconsV03: '+count+' checks passed');

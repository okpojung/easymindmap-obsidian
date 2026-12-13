import {buildModel,notesBag} from '../src/model';
import {verifyPlan,planRename} from '../src/edits';
import {planAppendNodeBody,planReplaceNodeBody} from '../src/nodeBodyPlans';
import {calendarTable} from '../vendor/emm-ui/utils/calendarNodes';
let count=0;const ok=(v:unknown,label:string)=>{count++;if(!v)throw Error(label);};
for(const nl of ['\n','\r\n'])for(const index of [0,1,2]){
 const text=['# Root','> original adjacent root note','','## Topic','> original adjacent topic note','','- Child','  > original child note','','## Other','','> unchanged note',''].join(nl),m=buildModel(text,'QA')!;
 const body=calendarTable(2026,9),p=planAppendNodeBody(m,index,body);if('refuse'in p)throw Error('append '+index+': '+p.refuse);
 const v=verifyPlan(m,p);if(!v.ok)throw Error('body verification');
 ok(v.model.flat.length===m.flat.length,'no extra nodes');
 ok(v.model.flat[index].node.text===m.flat[index].node.text+'\n'+body,'body content exactly');
 ok(JSON.stringify(notesBag(v.model))===JSON.stringify(notesBag(m)),'all existing notes preserved');
 ok(v.text.includes('## Other'+nl+nl+'> unchanged note'),'unrelated raw text unchanged');
 ok(buildModel(v.text,'QA')!.flat[index].node.text===v.model.flat[index].node.text,'reopen');
 if(nl==='\r\n')ok(!/(?<!\r)\n/.test(v.text),'CRLF');
 const replacement=planReplaceNodeBody(v.model,index,m.flat[index].node.text+'\n| A | B |\n|---|---|\n| changed | kept |');
 ok(!('refuse'in replacement),'replace body accepted');if('refuse'in replacement)throw Error(replacement.refuse);const rv=verifyPlan(v.model,replacement);ok(rv.ok,'replace verifies');if(!rv.ok)throw Error('replacement');ok(JSON.stringify(notesBag(rv.model))===JSON.stringify(notesBag(m)),'replacement preserves notes');
 const cleared=planReplaceNodeBody(rv.model,index,m.flat[index].node.text);ok(!('refuse'in cleared)&&verifyPlan(rv.model,cleared).ok,'clear body preserves title and notes');
 ok('refuse'in planReplaceNodeBody(v.model,index,'Changed title\nBody'),'body editor cannot rename node');
 const second=planAppendNodeBody(v.model,index,'Second body line');ok(!('refuse'in second)&&verifyPlan(v.model,second).ok,'append again');
 const rename=planRename(v.model,index,'Renamed');ok(!('refuse'in rename)&&verifyPlan(v.model,rename).ok,'rename preserves appended body');
}
const ro=buildModel('# R\n## A\n','QA')!;ro.editable=false;ok('refuse'in planAppendNodeBody(ro,1,'x'),'read only');
console.log('nodeBodyV03: '+count+' checks passed');

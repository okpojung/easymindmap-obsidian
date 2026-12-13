import {buildModel,notesBag} from '../src/model';
import {verifyPlan} from '../src/edits';
import {planAddOutline} from '../src/extendedEdits';
import {planOriginalOutline} from '../src/originalCreation';
import {monthOutline,weekOutline,calendarTable,parseYearMonth} from '../vendor/emm-ui/utils/calendarNodes';
import {parseOutlineLines} from '../vendor/emm-ui/utils/outlineLines';
let count=0;const ok=(value:unknown,label:string)=>{count++;if(!value)throw Error(label);};
for(const nl of ['\n','\r\n']){
 const text=['# Root','','> Keep this note.','','## Calendar 2026','','## Other','- preserve','',''].join(nl),m=buildModel(text,'QA')!;
 for(let month=1;month<=12;month++){
  const outline=weekOutline(2026,month),p=planOriginalOutline(m,1,outline,true);if('refuse'in p)throw Error('month '+month+': '+p.refuse);
  const v=verifyPlan(m,p);if(!v.ok)throw Error('verify month '+month);
  const expected=outline.reduce((n,w)=>n+1+w.children.length,0);
  ok(v.model.flat.length===m.flat.length+expected,'all calendar nodes');
  ok(JSON.stringify(notesBag(v.model))===JSON.stringify(notesBag(m)),'existing notes preserved');
  ok(v.model.flat.some(f=>v.model.styles.get(f.path)?.textColor==='#DC2626'),'weekend/holiday original color');
  ok(v.model.text.includes('## Other'+nl+'- preserve'),'unrelated raw text preserved');
  ok(buildModel(v.text,'QA')!.flat.length===v.model.flat.length,'reopen');
  if(nl==='\r\n')ok(!/(?<!\r)\n/.test(v.text),'CRLF preserved');
  if(month===9)ok(v.model.flat.some(f=>f.node.text.includes('\n[추석]')),'holiday line break preserved');
 }
 const p=planOriginalOutline(m,1,monthOutline());ok(!('refuse'in p)&&verifyPlan(m,p).ok,'all months');
 ok('refuse'in planAddOutline(m,1,[{text:'bad\n# injected'}]),'normal outline newline rejection unchanged');
 ok('refuse'in planOriginalOutline(m,1,[{text:'bad\n# injected',children:[]}],true),'calendar heading injection rejected');
 const ro={...m,editable:false};ok('refuse'in planOriginalOutline(ro,1,monthOutline()),'readonly');
}
const parsed=parseOutlineLines('• A\n\tB\n  C\n10. Numbered');ok(parsed[0].children.length===2&&parsed[1].text==='10. Numbered','original bullet/tab semantics');
ok(JSON.stringify(parseYearMonth('9월',['2026년']))===JSON.stringify({year:2026,month:9}),'ancestor year inference');
ok(calendarTable(2026,9).includes('|:---:'),'original table alignment');
console.log('originalCreationV03: '+count+' checks passed');

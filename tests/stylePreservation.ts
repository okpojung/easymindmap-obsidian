import { buildModel } from '../src/model';
import { planStyle, planRename, verifyPlan } from '../src/edits';
let pass=0,fail=0;
function check(name:string,ok:boolean){console.log(`${ok?'PASS':'FAIL'} ${name}`);if(ok)pass++;else fail++;}
const source=(body:string,nl='\n')=>['# R','','```emm','nodes:','  R > A:',...body.split('\n'),'```','','- A','- B',''].join(nl);
for(const nl of ['\n','\r\n'])for(const field of ['    font-size: auto # keep','    collapsed: false # keep','    collapsed: future # keep','    align: future # keep','    future: yes # keep','    font-family: "Foo # Bar" # keep','    # standalone comment']){
 const raw=source('    color: teal\n'+field,nl),m=buildModel(raw,'note')!;
 const p=planStyle(m,1,{color:'blue'});const result='refuse'in p?null:verifyPlan(m,p);
 check('색 변경과 무관한 원문 '+JSON.stringify(field)+' '+JSON.stringify(nl),!!result?.ok&&result.text===raw.replace('color: teal','color: blue'));
 const p2=planStyle(m,1,null),r2='refuse'in p2?null:verifyPlan(m,p2);
 check('색 제거 후 미지/false/주석 보존 '+JSON.stringify(field)+' '+JSON.stringify(nl),!!r2?.ok&&r2.text.includes(field));
}
for(const body of ['    font-size: auto # keep','    collapsed: false # keep','    align: unsupported # keep','    malformed ! keep']){
 const raw=source(body),m=buildModel(raw,'note')!,p=planRename(m,1,'Renamed'),r='refuse'in p?null:verifyPlan(m,p);
 check('제목 변경 시 원문 속성 보존 '+body,!!r?.ok&&r.text.includes(body)&&r.text.includes('R > Renamed:'));
}
{
 const raw=source('    color: teal\n    font-size: auto # keep'),m=buildModel(raw,'note')!,p=planStyle(m,1,{fontSize:20}),r='refuse'in p?null:verifyPlan(m,p);
 check('명시한 미지원 크기만 변경',!!r?.ok&&r.text===raw.replace('font-size: auto','font-size: 20'));
}
{
 const raw=source('    color: teal\n    collapsed: false # keep'),m=buildModel(raw,'note')!,p=planStyle(m,1,{collapsed:true}),r='refuse'in p?null:verifyPlan(m,p);
 check('명시한 접힘만 변경하고 주석 보존',!!r?.ok&&r.text===raw.replace('collapsed: false','collapsed: true'));
}
console.log(`stylePreservation: ${pass} PASS, ${fail} FAIL`);if(fail)throw new Error('Style preservation regressions');

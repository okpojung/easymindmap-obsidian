import { MapController } from '../src/controller';
import { buildModel } from '../src/model';
import { verifyPlan, planStyle } from '../src/edits';
import { readPreferences } from '../src/preferences';
let passed=0;
function check(name:string,ok:boolean){if(!ok)throw new Error(name);passed++;console.log('PASS '+name);}
async function main(){
 (globalThis as any).window=globalThis;
 const c:any=Object.create(MapController.prototype);c.model=buildModel('# R\n- A\n','note');c.busy=false;c.pendingPreferences=null;c.preferencesRunning=false;c.host={lang:'ko',notice:(s:string)=>{throw new Error(s)}};
 let writes=0;c.runPlan=async(p:any)=>{if(p.refuse==='nochange')return;if(p.refuse)throw new Error(p.refuse);c.busy=true;await new Promise(r=>setTimeout(r,15));const v=verifyPlan(c.model,p);if(!v.ok)throw new Error('verify');c.model=v.model;writes++;c.busy=false;};
 const saving=c.changePreferences({spacingX:1.1});
 for(let x=12;x<=20;x++)void c.changePreferences({spacingX:x/10});
 void c.changePreferences({spacingY:2.2});void c.changePreferences({settings:{noteFont:{size:14}}});void c.changePreferences({settings:{noteFont:{family:'serif'}}});void c.changePreferences({settings:{levelFonts:[{size:20}]}});
 await saving;const p=readPreferences(c.model);
 check('연속 슬라이더 마지막 값 보존',p.spacingX===2);
 check('연속 다른 축 변경 보존',p.spacingY===2.2);
 check('대기 중 노트 글꼴 속성 합치기',p.settings.noteFont?.size===14&&p.settings.noteFont?.family==='serif');
 check('대기 중 다른 설정 항목 보존',p.settings.levelFonts?.[0]?.size===20);
 check('연속 변경을 마지막 묶음으로 합쳐 쓰기',writes===2);
 check('내용·노드 유지',c.model.flat.length===2&&c.model.flat[1].node.text==='A');
 c.busy=true;const waiting=c.changePreferences({spacingY:1.5});setTimeout(()=>{c.model=buildModel(c.model.text.replace('- A','- A changed'),'note');c.busy=false;},20);await waiting;
 check('다른 쓰기가 끝난 최신 원문에 적용',c.model.flat[1].node.text==='A changed'&&readPreferences(c.model).spacingY===1.5);
 c.model=buildModel('# R\n- A\n','note');c.layout='tree-right';c.render=()=>{};const beforeDefault=c.model.text,oldWrites=writes;
 await c.changePreferences({layout:'radial-bidirectional'});
 check('파일 기본 배치 선택은 예전 작업창 배치를 해제',c.layout==='radial-bidirectional'&&c.model.text===beforeDefault&&writes===oldWrites);
 c.model=buildModel('# R\n- A\n','note');c.layout='tree-right';await c.changePreferences({spacingX:1.4});
 check('간격 변경 시 작업창의 기존 배치를 노트에 유지',readPreferences(c.model).layout==='tree-right'&&readPreferences(c.model).spacingX===1.4);
 const collapsePlan=planStyle(c.model,0,{collapsed:true});if('refuse'in collapsePlan)throw new Error(collapsePlan.refuse);const collapsed=verifyPlan(c.model,collapsePlan);if(!collapsed.ok)throw new Error('collapse fixture');c.model=collapsed.model;c.selectedIdx=0;await c.foldScope(false);
 check('전체 펼치기는 수동으로 접은 중심도 펼침',!c.model.styles.get('R')?.collapsed);
 let renamed=-1;c.renderer={startEdit:(i:number)=>{renamed=i}};c.busy=false;c.selectedIdx=0;c.startRename();const validRename=renamed===0;renamed=-1;c.busy=true;c.startRename();c.busy=false;c.selectedIdx=null;c.startRename();c.selectedIdx=0;c.model.editable=false;c.startRename();
 check('F2 이름 변경은 선택·읽기 전용·쓰기 대기 상태 확인',validRename&&renamed===-1);
 console.log(`${passed} preferenceQueue PASS / 0 FAIL`);
}
main().catch(e=>{console.error(e);throw e;});

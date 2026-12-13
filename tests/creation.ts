import { parseOutlineInput, calendarOutline } from '../src/creation';
import {buildModel,visibleNoteCount,noteSource} from '../src/model';
import {planAddOutline} from '../src/extendedEdits';
let count=0;
function check(name:string,ok:boolean){if(!ok)throw new Error(name);count++;console.log('PASS '+name);}
function rejects(fn:()=>unknown){try{fn();return false;}catch{return true;}}
const a=parseOutlineInput('A\n  child\n\tpeer\nB');
check('여러 줄·공백·탭 개요 구조',a.length===2&&a[0].children?.length===2&&a[0].children[0].text==='child');
check('빈 줄은 제외',parseOutlineInput('\n A\n\n B\n').length===2);
check('목록 표시 제거',parseOutlineInput('- A\n* B\n+ C').map(n=>n.text).join(',')==='A,B,C');
check('501개 입력 거절',rejects(()=>parseOutlineInput(Array(501).fill('A').join('\n'))));
check('500개 입력 허용',parseOutlineInput(Array(500).fill('A').join('\n')).length===500);
check('긴 제목 거절',rejects(()=>parseOutlineInput('A'.repeat(501))));
check('입력 크기 제한',rejects(()=>parseOutlineInput('A'.repeat(100001))));
check('과도한 중첩 거절',rejects(()=>parseOutlineInput(Array.from({length:13},(_,i)=>' '.repeat(i*2)+'A').join('\n'))));
const months=calendarOutline(2026,undefined,'ko');check('연도 달력은 12개월',months.length===12&&months[0].text==='1월'&&months[11].text==='12월');
const days=calendarOutline(2026,2,'ko').flatMap(w=>w.children??[]);check('2026년 2월 주별 28일',days.length===28&&days.every(d=>d.text.startsWith('2026/02/')));
check('한국 공휴일 이름 전달',days.some(d=>d.text.startsWith('2026/02/17')&&d.text.includes('설날')));
check('윤년 2월 29일 포함',calendarOutline(2028,2,'ko').some(w=>w.children?.some(d=>d.text.startsWith('2028/02/29'))));
check('범위 밖 연도 거절',rejects(()=>calendarOutline(1800,2,'ko')));
check('잘못된 월 거절',rejects(()=>calendarOutline(2026,13,'ko')));
const meta=buildModel('# R\n\n```emm\nnodes:\n  R:\n    color: teal\n```\n\n- A\n','note')!;
check('설정 블록은 노트 수에서 제외',visibleNoteCount(meta.flat[0].node)===0);
check('설정 블록은 노트 미리보기에서 제외',noteSource(meta,meta.flat[0])==='');
const outline=planAddOutline(meta,0,[{text:'입력한 이름'}]);
check('다중 입력 뒤 이름 편집기를 다시 열지 않음',!('refuse' in outline)&&outline.editNew===false);
console.log(`${count} creation PASS / 0 FAIL`);

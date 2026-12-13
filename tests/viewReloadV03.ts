import {MindMapView} from '../src/view';
let count=0;function check(ok:unknown,name:string){if(!ok)throw Error(name);count++;console.log('PASS',name);}
function fixture(){const values:string[]=[],pending:Array<{path:string;resolve:(v:string|null)=>void}>=[],ctl={setText:(v:string)=>values.push(v),destroy:()=>{}},v=Object.assign(Object.create(MindMapView.prototype),{filePath:'a/same.md',ctl,loadVersion:0,plugin:{readCurrent:(path:string)=>new Promise<string|null>(resolve=>pending.push({path,resolve}))}}) as MindMapView;return{v,values,pending,ctl};}
async function run(){
 {const f=fixture(),p=f.v.reload();f.pending[0].resolve('latest');await p;check(f.values.join()==='latest','현재 문서 읽기 반영');}
 {const f=fixture(),p=f.v.reload();f.v.filePath='b/same.md';f.pending[0].resolve('old');await p;check(!f.values.length,'동일 basename 다른 파일 늦은 읽기 거절');}
 {const f=fixture(),a=f.v.reload();f.v.filePath='b/same.md';const b=f.v.reload();f.v.filePath='a/same.md';const a2=f.v.reload();f.pending[2].resolve('new-a');await a2;f.pending[0].resolve('old-a');f.pending[1].resolve('b');await Promise.all([a,b]);check(f.values.join()==='new-a','A-B-A 전환도 오래된 A 읽기 거절');}
 {const f=fixture(),a=f.v.reload(),b=f.v.reload();f.pending[1].resolve('second');await b;f.pending[0].resolve('first');await a;check(f.values.join()==='second','같은 파일 병렬 읽기는 마지막 요청만 반영');}
 {const f=fixture(),p=f.v.reload();f.v.update('external');f.pending[0].resolve('stale');await p;check(f.values.join()==='external','읽는 도중 도착한 최신 원문 보존');}
 {const f=fixture(),p=f.v.reload();await f.v.onClose();f.pending[0].resolve('closed');await p;check(!f.values.length,'닫힌 보기의 늦은 읽기 거절');}
 {const f=fixture(),p=f.v.reload();Object.assign(f.v,{ctl:{setText:()=>{throw Error('Wrong controller');}}});f.pending[0].resolve('old');await p;check(!f.values.length,'교체된 컨트롤러에 늦은 결과 전달 안 함');}
 {const f=fixture(),p=f.v.reload();f.pending[0].resolve(null);await p;check(!f.values.length,'파일 없음 결과는 가짜 빈 본문으로 반영하지 않음');}
 console.log('VIEW_RELOAD_PASS',count);
}void run().catch(e=>{console.error(e);throw e;});

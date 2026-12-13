import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {HistoryPanel} from '../src/emm-ui/history-panel';
import {HistoryActionGate,type HistoryPanelProps,type HistoryRowRequest} from '../src/emm-ui/history-panel-types';
import {THEMES} from '../vendor/emm-ui/components/design-tokens/theme';
let count=0;
function check(value:unknown,label:string){if(!value)throw Error(label);count++;}
const expected={documentKey:'one/Note.md',revision:3};
const row={documentKey:expected.documentKey,id:'s17',title:'<chapter>',group:'이전 변경',version:17,bytes:4096,nodeCount:3,layoutType:'tree-down',createdAt:'2026-11-01T09:00:00+09:00'};
const other={...row,documentKey:'two/Note.md',title:'OTHER DOCUMENT SECRET'};
let calls=0;const props:HistoryPanelProps={...expected,t:THEMES.light,rows:[row,other],loading:false,readOnly:false,isCurrent:()=>true,
  onPreview:async()=>{calls++;return 'preview';},onRestore:async()=>{calls++;return true;},onRefresh:async()=>{calls++;return true;}};
const html=(over:Partial<HistoryPanelProps>={})=>renderToStaticMarkup(createElement(HistoryPanel,{...props,...over}));
const button=(s:string,id:string)=>s.match(new RegExp('<button[^>]*data-testid="'+id+'"[^>]*>'))?.[0]??'';
async function main(){const view=html(),dark=html({t:THEMES.dark});
  check(view.includes('현재 보기 세션')&&view.includes('영구 백업 목록이 아닙니다'),'truthful scope');
  check(view.includes('history-list')&&view.includes('이전 변경')&&view.includes('v17')&&view.includes('3노드')&&view.includes('4KB'),'real row metadata');
  check(view.includes('&lt;chapter&gt;')&&!view.includes('OTHER DOCUMENT SECRET'),'escaped title and cross-document isolation');
  check(button(view,'history-preview')&&!button(view,'history-preview').includes('disabled'),'preview enabled');
  check(button(view,'history-restore')&&!view.includes('history-restore-commit')&&!view.includes('history-toast'),'no auto confirmation or fake success');
  check(dark!==view&&dark.includes('history-item'),'theme supplied by host');
  const ro=html({readOnly:true});check(button(ro,'history-restore').includes('disabled')&&!button(ro,'history-preview').includes('disabled'),'read-only preview but no restore');
  const off=html({onPreview:undefined,onRestore:undefined,onRefresh:undefined});check(['history-restore','history-preview','history-refresh'].every(id=>button(off,id).includes('disabled'))&&off.includes('파일 복원이 연결되지'),'disconnected reasons');
  check(button(html({isCurrent:undefined}),'history-restore').includes('disabled'),'live owner mandatory');
  check(html({rows:[other]}).includes('history-empty')&&!html({rows:[other]}).includes('history-item'),'no fabricated rows');
  check(html({loading:true}).includes('불러오는 중')&&!html({loading:true}).includes('history-list'),'loading');
  const err=html({error:'read error'});check(err.includes('다시 시도')&&err.includes('role="alert"')&&!err.includes('history-item'),'error/retry');
  check(html({rows:[row,row]}).includes('중복')&&!html({rows:[row,row]}).includes('history-item'),'ambiguous IDs disabled');
  const minimal=html({rows:[{documentKey:expected.documentKey,id:'k',title:'이전 원문'}]});
  check(minimal.includes('이전 원문')&&!minimal.includes('history-detail')&&!/v\d+ ·|\d{4}\. \d/.test(minimal),'missing date, numbers and size never synthesized');
  check(calls===0,'static render has no callbacks or writes');

  let current:HistoryPanelProps|null=props;const gate=new HistoryActionGate(()=>current);
  const run=(op:'refresh'|'preview'|'restore',id?:string)=>gate.run(expected,op,id);
  check((await run('restore','absent')).kind==='stale'&&!calls,'wrong row');
  current={...props,onPreview:async()=>''};const blank=await run('preview','s17');check(blank.kind==='preview'&&blank.text==='','empty snapshot valid');
  current={...props,onPreview:async()=>false};check((await run('preview','s17')).kind==='refused','refused preview');
  current={...props,readOnly:true};check((await run('restore','s17')).kind==='stale'&&!calls,'readonly never calls host write');check((await run('preview','s17')).kind==='preview'&&calls===1,'readonly preview');
  current={...props,error:'retry'};check((await run('refresh')).kind==='refreshed','retry in error state');
  current={...props,onRefresh:async req=>{current={...props,loading:true};check(req.isCurrent(),'own loading state does not invalidate refresh');return true;}};
  check((await run('refresh')).kind==='refreshed','refresh can publish loading while in flight');
  current={...props,onRestore:async()=>false};check((await run('restore','s17')).kind==='refused','no success on host refusal');
  current={...props,onRestore:async()=>{throw Error('conflict');}};check((await run('restore','s17')).kind==='refused','exception no success');
  let disk='old',diskRevision=3,release!:()=>void,request!:HistoryRowRequest;
  current={...props,isCurrent:c=>c.revision===diskRevision,onRestore:async r=>{request=r;await new Promise<void>(resolve=>{release=resolve;});if(!r.isCurrent()||diskRevision!==r.revision)return false;disk='restored';diskRevision++;current={...props,revision:diskRevision};return true;}};
  const pending=run('restore','s17');check(disk==='old'&&request.isCurrent(),'await host completion');
  check((await run('restore','s17')).kind==='busy','no duplicate restore');diskRevision++;release();check((await pending).kind==='stale'&&disk==='old'&&!request.isCurrent(),'external conflict after await');
  diskRevision=3;const valid=run('restore','s17');release();check((await valid).kind==='restored'&&disk==='restored'&&!request.isCurrent(),'success only after host write');
  current={...props,revision:4};check((await run('restore','s17')).kind==='stale','must match revision before write');
  let deliver!:(text:string)=>void;
  current={...props,onPreview:()=>new Promise<string>(r=>{deliver=r;})};const prior=run('preview','s17');current={...props,revision:4};deliver('old text');check((await prior).kind==='stale','preview still checks revision after await');
  for(const change of ['file','revision','unmount','removed','invalidated','readonly']){
    current={...props,onRestore:async r=>{request=r;await new Promise<void>(resolve=>{release=resolve;});return r.isCurrent();}};const work=run('restore','s17');
    if(change==='file')current={...current,documentKey:'two/Note.md'};
    if(change==='revision')current={...current,revision:4};
    if(change==='unmount')current=null;
    if(change==='removed')current={...props,rows:[]};
    if(change==='invalidated')gate.invalidate();
    if(change==='readonly')current={...props,readOnly:true};
    check(!request.isCurrent(),'guard revoked: '+change);release();check((await work).kind==='stale','no stale success: '+change);
  }
  current={...props,onRestore:async()=>{current={...props,documentKey:'other/file.md'};return true;}};
  check((await run('restore','s17')).kind==='stale','never show a committed result in another file');
  check(HistoryPanel(props).key===HistoryPanel({...props,revision:4}).key && HistoryPanel(props).key!==HistoryPanel({...props,documentKey:'other'}).key,'panel lifetime follows file, not revision');
  console.log(`historyPanelV03: ${count} static render and async contract checks passed`);
}
void main().catch(e=>{console.error(e);throw e;});

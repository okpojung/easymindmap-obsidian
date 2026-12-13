import {MapController} from '../src/controller';
import {MapRenderer} from '../src/render';
import {applyChanges,type Change} from '../src/model';
import {HistoryActionGate,type HistoryPanelProps,type HistoryRowRequest} from '../src/emm-ui/history-panel-types';
import {HistoryPanel} from '../src/emm-ui/history-panel';
import {THEMES} from '../vendor/emm-ui/components/design-tokens/theme';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

let checks=0;function check(v:unknown,label:string){if(!v)throw Error(label);checks++;}
const old='# 원래\r\n\r\n- 옛 가지\r\n\r\n![[unchanged.png]]\r\n',newer='# 다른 구조\n\n## A\n- B\n- C\n';
function fixture(){
  // No Obsidian, DOM rendering or disk: exercise the actual controller and its
  // full source CAS. Fixture's disk is deliberately independent of ctl.model.
  const ctl:any=Object.create(MapController.prototype);let key='a/note.md',disk=old,writes=0,renders=0;
  let write=(expected:string,next:string,changes:Change[]):Promise<'ok'|'conflict'>=>{
    if(disk!==expected||applyChanges(disk,changes)!==next)return Promise.resolve('conflict');
    check(changes.length===1,'single source change');disk=next;return Promise.resolve('ok');
  };
  Object.assign(ctl,{renderer:{resetNoteTags(){},destroy(){}},busy:false,destroyed:false,followTimer:0,hist:[],redoStack:[],originalQueue:[],layout:'tree-down',render(){renders++;},
    host:{title:()=>key.split('/').pop(),documentKey:()=>key,write:(expected:string,next:string,changes:Change[])=>{writes++;return write(expected,next,changes);},notice(){}}});
  function update(s:string){disk=s;ctl.setText(s);}
  update(old);update(newer);
  const props=()=>{const r=ctl.historyContext(ctl.model);return r?{...r,t:THEMES.light} as HistoryPanelProps:null;};
  const initial=props()!,row=initial.rows[1];const req:HistoryRowRequest={documentKey:initial.documentKey,revision:initial.revision,rowId:row.id,isCurrent:()=>true};
  return {ctl,props,initial,req,row,update,gate:new HistoryActionGate(props),disk:()=>disk,writes:()=>writes,renders:()=>renders,
    changeDisk:(s:string)=>{disk=s;},setKey:(s:string)=>{key=s;},writer:(op:typeof write)=>{write=op;}};
}
async function main(){
  (globalThis as any).window=globalThis;
  const f=fixture(),ssr=renderToStaticMarkup(createElement(HistoryPanel,f.initial));
  check(f.initial.rows.length===2&&f.initial.rows.every(r=>r.createdAt&&!r.version),'two observed session rows');
  check(!ssr.includes('history-restore-commit')&&ssr.includes('history-restore')&&f.writes()===0,'opening cannot confirm or write');
  check(await f.initial.onPreview!(f.req)===old&&f.writes()===0,'literal preview; no write');
  check(await f.initial.onRefresh!(f.req)&&f.writes()===0&&f.props()!.rows.length===2,'refresh only re-renders');
  check(!await f.initial.onRestore!({...f.req,isCurrent:()=>false})&&!f.writes(),'cancelled/unmounted action cannot commit');
  check(!await f.initial.onRestore!({...f.req,rowId:'missing'})&&!f.writes(),'missing row');
  const yes=await f.gate.run(f.initial,'restore',f.row.id);check(yes.kind==='restored'&&f.writes()===1&&f.disk()===old&&f.ctl.model.text===old,'successful exact whole document CAS with different tree');
  const after=f.props()!;check(after.revision!==f.initial.revision&&after.rows.length===3&&after.rows[0].id!==f.row.id,'advanced revision acknowledged exactly once');
  check(!await f.initial.onRestore!(f.req)&&f.writes()===1,'stale restore');
  f.ctl.destroy();check(!f.props()&&f.ctl.observedHistory.capture()===null,'destroy clears observations');
  const ro=fixture();ro.ctl.model.editable=false;check(ro.props()!.readOnly&&!await ro.initial.onRestore!(ro.req)&&ro.writes()===0,'readonly rechecked on execution');check(await ro.initial.onPreview!(ro.req)===old,'readonly preview');
  const a=fixture();a.setKey('b/note.md');check(!await a.initial.onRestore!(a.req)&&!a.writes(),'same basename switch before reload');a.update(newer);check(a.props()!.rows.length===1&&a.props()!.rows[0].documentKey==='b/note.md','equal source still isolated by key');
  const no=fixture();no.setKey('');no.update(newer);check(!no.props(),'missing key: never assume basename');
  const ext=fixture();ext.changeDisk('external edit');check(!await ext.initial.onRestore!(ext.req)&&ext.disk()==='external edit'&&ext.props()!.rows.length===2,'unobserved external CAS conflict, no fake receipt');
  const fail=fixture();fail.writer(async()=>{throw Error('write failed');});check(!await fail.initial.onRestore!(fail.req)&&!fail.ctl.busy&&fail.props()!.rows.length===2,'failed write leaves history intact');
  const echo=fixture();echo.writer(async(_,n)=>{echo.update(n);return 'ok';});check(await echo.initial.onRestore!(echo.req)&&echo.props()!.rows.length===3,'editor echo reconciled once');
  for(const mode of ['switch','external','aba','destroy']){
    const x=fixture();let done!:(v:'ok')=>void;x.writer(()=>new Promise(r=>{done=r;}));const pending=x.initial.onRestore!(x.req);
    check(x.writes()===1&&!await x.initial.onRestore!(x.req),'busy prevents duplicate: '+mode);
    if(mode==='switch'){x.setKey('b/note.md');x.update(old);x.setKey('a/note.md');x.update(old);}
    if(mode==='external')x.update('# newer actual file');
    if(mode==='aba'){x.update(old);x.update('# external');x.update(old);}
    if(mode==='destroy')x.ctl.destroy();
    const before=x.ctl.model;done('ok');check(!await pending&&x.ctl.model===before,'late OK cannot replace newer model: '+mode);
  }
  const disconnected:any=Object.create(MapRenderer.prototype);Object.assign(disconnected,{ev:{},input:{model:null},isDark:()=>false});
  const fallback=disconnected.historyProps() as HistoryPanelProps;
  const html=renderToStaticMarkup(createElement(HistoryPanel,fallback));check(!fallback.onRestore&&fallback.readOnly&&html.includes('연결되어 있지 않습니다')&&html.includes('history-error'),'unconnected renderer explicitly unavailable');
  console.log('historyConnectionV03: '+checks+' passed');
}
void main().catch(e=>{console.error(e);throw e;});

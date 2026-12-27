// Static React DOM plus direct dispatch to the rendered event handlers. No vault, clipboard or file I/O.
import { Children, createElement, isValidElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { THEMES } from '../vendor/emm-ui/components/design-tokens/theme';
import { ResourcePanel, type ResourcePanelProps, type ResourceRow } from '../src/emm-ui/resource-panels';
function check(condition:unknown, message:string) { if(!condition) throw new Error(message); }
const local = {kind:'link', source:'local', nodeId:'a',nodeText:'A',id:'same',index:0,label:'local entry',url:'https://example.com'} as const;
const raw = {...local,source:'markdown',label:'raw entry'} as const;
const file = {kind:'attach',nodeId:'a',nodeText:'A',id:'doc',index:0,name:'guide.pdf',size:200} as const;
const rows:ResourceRow[]=[local,raw,{...local,nodeId:'b',nodeText:'B',label:'remote node'},file,{...file,kind:'md',name:'guide.markdown'}];
const yes=async()=>true;
const base:ResourcePanelProps={t:THEMES.light,kind:'link',rows,selectedId:'a',readOnly:false,capabilities:{add:true,edit:true,delete:true,files:true,paste:true,newMd:true,open:true,download:true,select:true,center:true,copy:true},onAdd:yes,onEdit:yes,onDelete:yes,onFiles:yes,onPaste:yes,onNewMd:yes,onOpen:yes,onDownload:yes,onSelect:yes,onCenter:yes,onCopy:yes};
const html=(p:ResourcePanelProps)=>renderToStaticMarkup(createElement(ResourcePanel,p));
// Synchronous test updater, analogous to React's shallow renderer. The component itself and all
// event handlers are real; these contract tests do not claim browser DOM, layout or native picker coverage.
function mount(overrides:Partial<ResourcePanelProps>={}) {
  const props={...base,...overrides}, panel=new ResourcePanel(props);
  panel.setState=(change)=>{const patch=typeof change==='function'?change(panel.state,panel.props):change; Object.assign(panel.state,patch);};
  panel.componentDidMount();
  type Control={children?:ReactNode; 'data-testid'?:string; disabled?:boolean; value?:unknown; onClick?:(e:unknown)=>unknown; onChange?:(e:unknown)=>unknown; onDrop?:(e:unknown)=>unknown};
  function all(id:string) { const found:Control[]=[]; function visit(tree:ReactNode) { Children.forEach(tree,n=>{if(isValidElement<Control>(n)){if(n.props['data-testid']===id)found.push(n.props); visit(n.props.children);}}); } visit(panel.render()); return found; }
  const one=(id:string,n=0)=>{const el=all(id)[n]; if(!el)throw Error('missing '+id);return el;};
  const click=(id:string,n=0,event:unknown={})=>{const el=one(id,n); if(!el.disabled)return el.onClick?.(event);};
  const input=(id:string,value:string)=>one(id).onChange?.({currentTarget:{value}});
  return {panel,props,all,one,click,input};
}
function deferred(){let resolve!:(b:boolean)=>void;const promise=new Promise<boolean>(r=>{resolve=r;});return {promise,resolve};}
async function tests(){
  const ssr=html(base);
  check(ssr.includes('position:sticky')&&ssr.includes('맵 전체 3개 · 선택 노드 2개')&&!ssr.includes('data-testid="res-add"'),'sticky, count, folded form');
  check(ssr.indexOf('local entry')<ssr.indexOf('raw entry')&&ssr.includes('remote node')&&!ssr.includes('guide.pdf'),'ordered map-wide filtered rows');
  check(ssr.includes('원문 Markdown 링크는 원본 노트에서')&&(ssr.match(/data-testid="res-edit"/g)||[]).length===2,'source explanation and selected-only controls');
  check(html({...base,kind:'md',t:THEMES.dark}).includes('md-file-icon'),'MD icon');
  const no=mount({readOnly:true});check(no.one('res-edit').disabled&&no.one('res-remove').disabled&&no.one('res-add-toggle').disabled&&!no.one('res-open').disabled,'read-only writes only');
  const noHost=mount({onOpen:undefined,capabilities:{...base.capabilities,download:'내려받기 정책 제한'},kind:'attach'});check(noHost.one('res-open').disabled&&noHost.one('res-download').disabled&&html(noHost.props).includes('내려받기 정책 제한'),'flags plus callback required');
  const wait=deferred(); let addCalls=0, addOk=false;
  const l=mount({onAdd:async(id,d)=>{check(id==='a'&&d.url==='http://site.test/x'&&d.label==='draft','add payload');return ++addCalls===1?wait.promise:addOk;}});
  check(l.one('res-edit',1).disabled&&l.one('res-remove',1).disabled,'raw cannot mutate with generic permissions');
  l.click('res-add-toggle');l.input('link-add-label','draft');l.input('link-add-url','http://site.test/x');
  l.click('link-add-commit');const pending=l.panel.pending;l.click('link-add-commit');check(addCalls===1&&l.one('link-add-url').value==='site.test/x'&&l.one('link-add-commit').disabled,'no optimistic close or double commit');
  wait.resolve(false);await pending;check(l.one('link-add-label').value==='draft'&&l.all('res-error').length,'failed add retains inputs');
  addOk=true;l.click('link-add-commit');await l.panel.pending;check(!l.all('res-add').length,'only confirmed add closes');l.click('res-add-toggle');check(l.one('link-add-url').value==='','only confirmed add clears');
  let saved=false; const ed=mount({onEdit:async e=>{check(e.kind==='link'&&e.row===local&&e.draft.label==='changed','correct row source/index');if(!saved)throw Error('host refused');return true;}});
  ed.click('res-edit');ed.input('res-edit-label','changed');ed.click('res-save');await ed.panel.pending;check(ed.one('res-edit-label').value==='changed'&&ed.panel.state.error==='host refused','rejected edit retains editor');saved=true;ed.click('res-save');await ed.panel.pending;check(!ed.all('res-editor').length,'edit completion');
  const calls:string[]=[];const navWait=deferred();const nav=mount({onSelect:async id=>{calls.push('select:'+id);return navWait.promise;},onCenter:async id=>{calls.push('center:'+id);return false;}});
  nav.click('res-select',2);const navigating=nav.panel.pending;check(calls.join()==='select:b','center waits for select');navWait.resolve(true);await navigating;check(calls.join()==='select:b,center:b'&&nav.panel.state.error.includes('가운데로'),'center refusal reported');
  const reject=mount({onSelect:async()=>false,onCenter:async()=>{calls.push('bad');return true;}});reject.click('res-select');await reject.panel.pending;check(!calls.includes('bad'),'refused selection never centers');
  let pasted=false;const doc={defaultView:{confirm:()=>true}};const gesture={currentTarget:{ownerDocument:doc}};
  const pa=mount({onPaste:async r=>{check(r.ownerDocument===doc,'owner doc');if(r.kind==='link')r.stageUrl('link https://new.test/');return pasted;}});
  pa.click('res-add-toggle');pa.input('link-add-url','old.test');pa.click('res-paste',0,gesture);await pa.panel.pending;check(pa.one('link-add-url').value==='old.test','false paste retains prior URL');pasted=true;pa.click('res-paste',0,gesture);await pa.panel.pending;check(pa.one('link-add-url').value==='new.test/','successful click paste stages URL');
  const drop=mount({onAdd:async()=>false});drop.click('res-add-toggle');await drop.one('link-drop').onDrop?.({preventDefault(){},dataTransfer:{getData:()=> 'https://drop.test/'}});check(drop.one('link-add-url').value==='drop.test/','dropped link retained on failure');
  let imported=false, filesCalls=0, deleted=0; const f={name:'guide.pdf'} as File;
  const a=mount({kind:'attach',progress:[{kind:'attach',nodeId:'a',name:'guide.pdf',loaded:12,total:20}],onFiles:async(id,k,fs)=>{filesCalls++;check(id==='a'&&k==='attach'&&fs[0]===f,'no read or replacement of File');return imported;},onDelete:async(r,mode)=>{check(r===file&&mode==='reference-only','reference-only deletion');deleted++;return false;},onOpen:async()=>false,onDownload:async()=>false});
  check(html(a.props).includes('<progress')&&!html({...a.props,progress:[]}).includes('<progress'),'host progress only');a.click('res-add-toggle');await a.one('res-file-input').onChange?.({currentTarget:{files:[f]}});check(a.panel.state.files[0]===f,'picker failure retains file for retry');imported=true;a.click('res-retry');await a.panel.pending;check(filesCalls===2&&!a.panel.state.files.length,'retry clears on success only');
  await a.one('res-picker').onDrop?.({preventDefault(){},dataTransfer:{files:[f]}});check(filesCalls===3,'file drop uses same host callback');
  a.click('res-remove',0,{currentTarget:{ownerDocument:{defaultView:{confirm:()=>false}}}});await a.panel.pending;check(deleted===0,'cancel does not dispatch');a.click('res-remove',0,gesture);await a.panel.pending;check(deleted===1&&a.all('res-row').length===1&&a.panel.state.error,'no optimistic removal');
  a.click('res-open');await a.panel.pending;check(a.panel.state.error.includes('열기'),'open refused');a.click('res-download');await a.panel.pending;check(a.panel.state.error.includes('내려받기'),'download refused');
  let made=0, mdFiles=0;const m=mount({kind:'md',onNewMd:async id=>{check(id==='a','MD target');made++;return false;},onFiles:async()=>{mdFiles++;return true;}});
  m.click('md-new-open');await m.panel.pending;check(made===1&&m.panel.state.error&&!m.all('res-add').length,'MD create/open direct, failure visible');m.click('res-add-toggle');await m.one('res-picker').onDrop?.({preventDefault(){},dataTransfer:{files:[f]}});check(!mdFiles&&m.panel.state.error.includes('.md'),'reject non-Markdown imports');
  const stale=deferred();let afterUnmount=0;const u=mount({onSelect:async()=>stale.promise,onCenter:async()=>{afterUnmount++;return true;}});const pendingNav=u.click('res-select');u.panel.componentWillUnmount();stale.resolve(true);await pendingNav;check(afterUnmount===0,'no late navigation after unmount');
  console.log('PASS resourcePanelsV03: SSR + rendered click/change/drop contracts, host-only progress, read-only/raw guards, pending/false/rejection, owner document, reference-only deletion and stale navigation');
}
void tests();

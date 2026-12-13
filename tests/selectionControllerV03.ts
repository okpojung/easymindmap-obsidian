import {MapController} from '../src/controller';
import {applyChanges,buildModel,type Model,type Change} from '../src/model';
import {planDeleteSelection} from '../src/selectionPlans';
import {verifyPlan} from '../src/edits';
let checks=0;function ck(v:unknown,msg:string){if(!v)throw Error(msg);checks++;}
(globalThis as any).window=globalThis;
const raw=['# Root','','## A','','### Kid','','> descendant note','','## Keep','','> surviving note','','## B','','## End',''].join('\r\n');
function fixture(text=raw){
  let path='one/map.md',disk=text,last:any,writes=0,reveals=0;
  const c:any=Object.create(MapController.prototype);
  Object.assign(c,{hist:[],redoStack:[],originalQueue:[],renderer:{render:(v:unknown)=>last=v,focus(){},reveal(){reveals++;}},host:{lang:'ko',title:()=> 'map',documentKey:()=>path,notice(){},write:async(expected:string,next:string,changes:Change[])=>{writes++;if(expected!==disk||applyChanges(disk,changes)!==next)return 'conflict';disk=next;return 'ok';}}});
  c.setText(text);return {c,get m():Model{return c.model;},get last(){return last;},get writes(){return writes;},get reveals(){return reveals;},get disk(){return disk;},file:(p:string)=>{path=p;},external:(s:string)=>{disk=s;c.setText(s);}};
}
async function run(){
  const t=fixture(),c=t.c,src=t.m;
  const selection=[4,1,2,1];ck(c.selectMany(src,selection,1),'select group');selection[0]=99;
  ck(t.last.selected===1&&t.last.selectedIndices.join()==='4,1,2'&&t.reveals===0,'exact snapshot selection, copy and primary, no recenter');
  for(const b of [[-1],[9],[1.2]])ck(!c.selectMany(src,b)&&t.last.selectedIndices.join()==='4,1,2','invalid index atomic');
  ck(!c.selectMany(src,[1,2],4),'invalid primary');
  await c.removeOne(1);await c.removeMany(src,[1,2]);ck(!t.writes,'legacy remove and partial set cannot delete primary only');
  await c.removeMany(src,[2,1,4]);ck(t.writes===1&&c.hist.length===1,'one write and history entry');
  ck(t.m.flat.map(f=>f.node.text).join()==='Root,Keep,End'&&t.m.text.includes('> surviving note')&&!t.m.text.includes('descendant note')&&!/(?<!\r)\n/.test(t.m.text),'descendants deduplicated, CRLF and survivor note');
  ck(t.last.selected===null&&!t.last.selectedIndices.length,'deleted group cleared');
  await c.undo();ck(t.disk===raw&&t.writes===2,'single undo restores exact bytes');
  const d=fixture('# R\n## Same\n## Same\n## Unique');ck(d.c.selectMany(d.m,[2,3],2)&&d.last.selected===2,'duplicate second exact model index');
  d.c.render();ck(d.last.selectedIndices.join()==='2,3','ordinary rerender preserves duplicate index');
  d.external('# R\n## Same\n## Unique');ck(!d.last.selectedIndices.length,'formerly ambiguous owner is not revived');
  const u=fixture();u.c.selectMany(u.m,[4,1],4);u.external(raw.replace('## A','## Insert\r\n\r\n## A'));ck(u.last.selected===5&&u.last.selectedIndices.join()==='5,2','unique paths restored together with moved primary');
  u.external(u.disk+'\r\n## B');ck(!u.last.selectedIndices.length,'new ambiguity clears whole group');
  const k=fixture(),old=k.m;k.c.styleBrush={style:{}};k.c.selectMany(old,[1,4]);ck(!!k.c.styleBrush,'area never applies paintbrush');
  k.c.select(3,false);ck(!!k.c.styleBrush&&k.last.selectedIndices.join()==='3'&&k.reveals===1,'search uses single selection and bypasses brush');
  k.c.queueOriginalIds=()=>{};k.c.select(4);ck(!k.c.styleBrush&&k.last.selected===4,'ordinary click consumes brush');
  k.c.selectMany(old,[1,4]);k.file('two/map.md');ck(!k.c.selectMany(old,[1,3]),'host switched before observation');await k.c.removeMany(old,[1,4]);
  ck(!k.writes,'same basename another file no write');k.external(raw);ck(!k.last.selectedIndices.length,'file change clears');k.file('one/map.md');k.external(raw);k.c.selectMany(k.m,[1,4]);await k.c.removeMany(old,[1,4]);ck(!k.c.selectMany(old,[1,4])&&!k.writes,'A-B-A obsolete source denied');
  const before=k.m;k.external(raw+'\r\n');await k.c.removeMany(before,[1,4]);ck(!k.writes&&!k.c.selectMany(before,[1,4]),'same-file stale model');
  k.m.editable=false;ck(!k.c.selectMany(k.m,[1,4]),'read-only selection refused');await k.c.removeMany(k.m,[1,4]);ck(!k.writes,'read-only deletion refused');
  for(const field of ['obsidian-id: "01234567-89ab-4def-8abc-0123456789ab"','obsidian-resources: {"tags":["keep"]}','future: opaque','color: teal']){
    const q=fixture(raw.replace('## A','```emm\r\nnodes:\r\n  Root > A > Kid:\r\n    '+field+'\r\n```\r\n\r\n## A'));q.c.selectMany(q.m,[4,1]);await q.c.removeMany(q.m,[4,1]);ck(!q.writes&&q.last.selectedIndices.length===2,'protected descendant refuses whole set: '+field);
  }
  const root=fixture();root.c.selectMany(root.m,[0,4]);await root.c.removeMany(root.m,[4,0]);ck(!root.writes,'root prohibits every deletion');
  const opaque='```emm\nconnectors:\n  1:\n    future: opaque\n```';
  for(const inside of [false,true]){const text='# R\n'+(inside?'':opaque+'\n')+'## A\n'+(inside?opaque+'\n':'')+'## B\n## Keep\n',m=buildModel(text,'map')!,p=planDeleteSelection(m,[1,2]);
    if(inside)ck('refuse'in p,'deleting declaration physically refused');else {if('refuse'in p)throw Error('unrelated opaque declaration');const v=verifyPlan(m,p);ck(v.ok&&v.text==='# R\n'+opaque+'\n## Keep\n','opaque bytes untouched');}}
  const styled=fixture();styled.c.selectMany(styled.m,[1,4],4);styled.c.originalCallbacks().updateNodesTextAlign([styled.m.flat[1].node.id,styled.m.flat[4].node.id],'right');
  for(let i=0;styled.c.originalRunning&&i<50;i++)await new Promise(r=>setTimeout(r,1));
  ck(styled.writes===1&&styled.m.styles.get('Root > A')?.align==='right'&&styled.m.styles.get('Root > B')?.align==='right'&&!styled.m.styles.has('Root > Keep')&&styled.last.selectedIndices.join()==='1,4','existing batch style writes once and preserves selection');
  const dup=fixture('# R\n## X\n\n> first\n\n## X\n\n> second\n\n## Spare\n## Keep');dup.c.selectMany(dup.m,[2,3]);await dup.c.removeMany(dup.m,[2,3]);ck(dup.writes===1&&dup.m.text.includes('> first')&&!dup.m.text.includes('> second'),'same-title nodes delete by exact span, not first path');
  const conflict=fixture();conflict.c.selectMany(conflict.m,[1,4]);let attempts=0;conflict.c.host.write=async()=>{attempts++;return 'conflict';};await conflict.c.removeMany(conflict.m,[1,4]);ck(attempts===1&&!conflict.c.hist.length&&conflict.m.text===raw&&conflict.last.selectedIndices.length===2,'CAS conflict retains entire document and selection');
  const race=fixture();race.c.selectMany(race.m,[1,4]);let done!:(s:string)=>void;race.c.host.write=()=>new Promise(r=>done=r);const waiting=race.c.removeMany(race.m,[1,4]);race.file('two/map.md');race.external(raw);race.file('one/map.md');race.external(raw);race.c.selectMany(race.m,[2,3]);done('ok');await waiting;ck(!race.c.hist.length&&race.last.selectedIndices.join()==='2,3'&&race.m.text===raw,'late receipt after ABA cannot alter new selection, history, or model');
  console.log('selectionControllerV03: '+checks+' PASS');
}
void run().catch(e=>{console.error(e);throw e;});

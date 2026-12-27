// Self-contained assert helpers keep this test free of Node type dependencies.
const assert = {
  ok(cond: unknown, message?: string): void { if (!cond) throw new Error(message ?? 'assert.ok failed'); },
  equal(actual: unknown, expected: unknown, message?: string): void { if (actual !== expected) throw new Error(message ?? `assert.equal failed: ${String(actual)} !== ${String(expected)}`); },
};
import {DefaultNodeNames} from '../src/defaultNodeNames';
import {MapController} from '../src/controller';
import {planAddChild,planAddSibling,planRename} from '../src/edits';
import {planAddParent} from '../src/extendedEdits';
(globalThis as any).window=globalThis;
async function run(){
 let key='a.md',disk='# Root\n',fail=false;
 const c:any=Object.create(MapController.prototype);
 Object.assign(c,{model:null,host:{lang:'ko',documentKey:()=>key,title:()=>key,notice(){},write:async(expected:string,next:string)=>{if(fail||disk!==expected)return 'conflict';disk=next;c.setText(next);return 'ok';}},renderer:{focus(){},render(){},startEdit(){}},layout:'radial-bidirectional',busy:false,hist:[],redoStack:[],historyMode:null});
 c.setText(disk);
 const add=()=>c.addDefault((m:any,name:string)=>planAddChild(m,0,name));
 await add();assert.equal(c.model.flat[1].node.text,'새 노드');
 await c.addDefault((m:any,name:string)=>planAddSibling(m,1,name));assert.equal(c.model.flat[2].node.text,'새 노드 (1)');
 await c.addDefault((m:any,name:string)=>planAddParent(m,2,name));assert.ok(c.model.flat.some((n:any)=>n.node.text==='새 노드 (2)'));
 await c.undo();await add();assert.ok(c.model.flat.some((n:any)=>n.node.text==='새 노드 (3)'));
 fail=true;await add();fail=false;await add();assert.ok(c.model.flat.some((n:any)=>n.node.text==='새 노드 (4)'));
 await c.runNamedPlan(planRename(c.model,1,'새 노드 (8)'),[{text:'새 노드 (8)'}]);await add();assert.ok(c.model.flat.some((n:any)=>n.node.text==='새 노드 (9)'));
 c.model.editable=false;await add();c.model.editable=true;await add();assert.ok(c.model.flat.some((n:any)=>n.node.text==='새 노드 (10)'));
 key='b.md';disk='# B\n- 새 노드 (17)\n';c.setText(disk);await add();assert.ok(c.model.flat.some((n:any)=>n.node.text==='새 노드 (18)'));
 key='c.md';disk='# C\n';c.setText(disk);await add();assert.equal(c.model.flat[1].node.text,'새 노드');
 const names=new DefaultNodeNames();let reads=0;const items=Array.from({length:2001},()=>({get text(){reads++;return '기존';}}));names.observeItems(items);assert.equal(reads,2001);
 for(let i=0;i<10001;i++){const name=names.peek('새 노드');names.observe(name);}assert.equal(names.peek('새 노드'),'새 노드 (10001)');assert.equal(reads,2001);
 names.observeItems([{text:'custom'},{text:'New node (3)'}]);assert.equal(names.peek('New node'),'New node (4)');
 console.log('defaultNodeNames: creation, sibling, parent, undo, write conflict, readonly, note switch, external names, O(1) allocation PASS');
}
void run();

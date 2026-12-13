import {MapController} from '../src/controller';
import {planRename} from '../src/edits';
const a='one/shared.md',b='two/shared.md',original='# Root\n\n- A\n';
let checks=0;function check(ok:unknown,msg:string){if(!ok)throw Error(msg);checks++;}
function deferred(){let resolve!:()=>void;const wait=new Promise<void>(yes=>resolve=yes);return {wait,resolve};}
function fixture(){
 const c:any=Object.create(MapController.prototype);
 let key=a,disk=original,gate:ReturnType<typeof deferred>|undefined,echo=false,result:'ok'|'conflict'='ok',writes=0,native=false,natives=0,acks=0;
 Object.assign(c,{model:null,host:{lang:'ko',documentKey:()=>key,title:()=>'shared',notice(){},hasEditorHistory:()=>native,undo:async()=>{natives++;await gate?.wait;return true;},redo:async()=>{natives++;await gate?.wait;return true;},write:async(expected:string,next:string)=>{writes++;if(expected!==disk)return 'conflict';if(result==='ok'){disk=next;if(echo)c.setText(next);}await gate?.wait;return result;}},renderer:{focus(){},render(){},startEdit(){}},layout:'radial-bidirectional',busy:false,hist:[],redoStack:[],historyMode:null});
 c.setText(disk);return {c,setKey:(k:string)=>{key=k;},open:(k:string,text=original)=>{key=k;disk=text;c.setText(text);},change:(text:string)=>{disk=text;c.setText(text);},get disk(){return disk;},get writes(){return writes;},get acks(){return acks;},get natives(){return natives;},pause:()=>gate=deferred(),echo:()=>{echo=true;},native:()=>{native=true;},conflict:()=>{result='conflict';},rename:(to:string)=>c.runPlan(planRename(c.model,1,to),{confirmed:()=>acks++})};
}
async function run(){
 (globalThis as any).window=globalThis;
 {const h=fixture();h.setKey(b);await h.rename('old');await h.c.undo();await h.c.redo();check(!h.writes&&!h.acks&&h.disk===original,'same basename/body load: ordinary runPlan blocked, no explicit key option');}
 {const h=fixture();h.echo();const g=h.pause(),p=h.rename('B'),echo=h.c.model;await h.c.undo();await h.c.redo();check(h.writes===1&&!h.acks,'while CAS pending serializes all history');g.resolve();await p;check(h.c.model===echo&&h.acks===1&&h.c.hist.length===1,'accepts exact own echo without rebuilding');}
 for(const change of ['newer','ABA','file','file ABA']){const h=fixture();const g=h.pause(),p=h.rename('B'),wanted=h.disk;
  if(change==='newer')h.change(original+'other');if(change==='ABA'){h.change(wanted);h.change(original+'intermediate');h.change(wanted);}if(change==='file')h.open(b,wanted);if(change==='file ABA'){h.open(b,wanted);h.open(a,wanted);}const current=h.c.model;
  g.resolve();await p;check(h.c.model===current&&!h.acks&&!h.c.hist.length,'stale CAS ignored '+change);}
 for(const redo of [false,true]){const h=fixture();h.echo();await h.rename('B');await h.rename('C');if(redo)await h.c.undo();const g=h.pause(),direction=redo?'redo':'undo',w=h.writes,p=h.c[direction]();await h.c[direction]();await h.rename('late');check(h.writes===w+1,'history operation locks other mutations '+direction);g.resolve();await p;check(h.c.model.text===h.disk&&h.c.hist.length===(redo?2:1)&&h.c.redoStack.length===(redo?0:1),'stack transfers once despite synchronous host echo '+direction);}
 for(const mode of ['undo','redo']) for(const event of ['loading','file','latest','conflict']){const h=fixture();await h.rename('B');if(mode==='redo')await h.c.undo();const w=h.writes;
  if(event==='loading'){h.setKey(b);await h.c[mode]();check(h.writes===w,'loading guard '+mode);continue;}
  if(event==='conflict')h.conflict();const g=h.pause(),p=h.c[mode]();if(event==='file')h.open(b,h.disk);if(event==='latest')h.change(original+'latest');const current=h.c.model,undo=h.c.hist.slice(),redo=h.c.redoStack.slice();g.resolve();await p;check(current===h.c.model&&JSON.stringify(undo)===JSON.stringify(h.c.hist)&&JSON.stringify(redo)===JSON.stringify(h.c.redoStack),'no stale stack/model publication '+mode+' '+event);}
 {const h=fixture();h.native();h.setKey(b);await h.c.undo();await h.c.redo();check(!h.natives,'native calls during file loading suppressed');h.open(b);const g=h.pause(),p=h.c.undo();await h.c.redo();await h.rename('wrong');check(h.natives===1&&!h.writes,'native history keeps controller busy');h.open(a);h.change(original+'new');const current=h.c.model;g.resolve();await p;check(h.c.model===current&&!h.c.hist.length&&!h.c.redoStack.length&&!h.c.busy,'stale native completion publishes no local history');}
 console.log(`controllerDocumentBoundaryV03: ${checks} PASS`);
}
void run();

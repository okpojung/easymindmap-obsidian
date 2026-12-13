import {MapController} from '../src/controller';
import {buildModel} from '../src/model';
import {verifyPlan} from '../src/edits';
import {readPreferences} from '../src/preferences';
let passed=0;const check=(name:string,ok:boolean)=>{if(!ok)throw new Error(name);passed++;};
async function main(){
 (globalThis as any).window=globalThis;
 const c:any=Object.create(MapController.prototype);Object.assign(c,{model:buildModel('# R\n- A\n- B\n','note'),layout:'radial-bidirectional',busy:false,destroyed:false,originalQueue:[],originalRunning:false,pendingPreferences:null,preferencesRunning:false});
 let writes=0,refusals=0;const notices:string[]=[];
 c.host={lang:'ko',notice:(s:string)=>notices.push(s)};
 c.runPlan=async(p:any)=>{if(p.refuse){if(p.refuse!=='nochange')refusals++;return;}c.busy=true;await new Promise(r=>setTimeout(r,12));const v=verifyPlan(c.model,p);if(!v.ok)throw new Error('verification');c.model=v.model;writes++;c.busy=false;};
 const wait=async()=>{for(let i=0;i<1000&&(c.originalRunning||c.preferencesRunning||c.busy);i++)await new Promise(r=>setTimeout(r,3));if(c.originalRunning||c.busy)throw new Error('queue stuck');};
 const cb=c.originalCallbacks(),id=c.model.flat[1].node.id;
 cb.updateNodesStyle([id],{fillColor:'#123456'});cb.updateNodesStyle([id],{borderStyle:'double'});cb.updateNodesStyle([id],{underline:true});cb.updateNodesTextAlign([id],'right');
 await wait();let st=c.model.styles.get('R > A');
 check('queued styles survive generated runtime IDs',st.fillColor==='#123456'&&st.borderStyle==='double'&&st.underline===true&&st.align==='right');
 check('all queued writes committed',writes===4&&refusals===0);
 check('source sibling preserved',c.model.flat[2].node.text==='B'&&!c.model.styles.get('R > B'));
 cb.updateLevelFont(0,{size:30});cb.updateLevelFont(0,{family:'serif'});cb.setLevelShape(1,'document');cb.setSpacing({spacingX:1.5});await wait();
 const pref=readPreferences(c.model);check('font fields merge using latest model',pref.settings.levelFonts?.[0]?.size===30&&pref.settings.levelFonts?.[0]?.family==='serif');check('new shape saved at level',pref.settings.levelShapes?.[1]==='document');check('spacing survives concurrent style queue',pref.spacingX===1.5);
 cb.updateNodesStyle([c.model.flat[1].node.id],{underline:false,padding:'wide'});await wait();st=c.model.styles.get('R > A');check('explicit false preserved',st.underline===false);check('padding persisted',st.paddingPreset==='wide');
 const before=c.model.text;c.model.editable=false;cb.updateNodesStyle([c.model.flat[1].node.id],{fillColor:'#ffffff'});await wait();check('readonly cannot write',c.model.text===before&&refusals===1);c.model.editable=true;
 c.busy=true;cb.updateNodesStyle([c.model.flat[1].node.id],{fillColor:'#ffffff'});c.model=buildModel(c.model.text.replace('- A','- A renamed'),'note');c.busy=false;await wait();check('renamed pending target refuses rather than retargets',refusals===2&&!c.model.styles.get('R > A renamed')?.fillColor);
 const beforeFree=c.model.text,beforeFreeWrites=writes;cb.setCanvasMode('freeform');cb.setCanvasMode('mindmap');await wait();check('canvas mode callbacks cannot write',c.model.text===beforeFree&&writes===beforeFreeWrites);check('center coordinate writer is absent',typeof c.moveCenter==='undefined');
 const oldWrites=writes;c.destroyed=true;cb.updateNodesStyle([c.model.flat[2].node.id],{fillColor:'#ffffff'});await wait();check('destroyed queue ignores callbacks',writes===oldWrites);
 c.destroyed=false;c.busy=true;c.renderer={destroy:()=>{}};c.followTimer=0;cb.updateNodesStyle([c.model.flat[2].node.id],{fillColor:'#aabbcc'});const waiting=c.changePreferences({spacingY:2});c.destroy();c.busy=false;await waiting;await wait();check('destroy while waiting cancels both queues',writes===oldWrites&&c.pendingPreferences===null&&c.originalQueue.length===0);check('destroy wait has no spurious apply error',!notices.some(s=>s.includes('적용하지 못')));
 console.log(`controllerOriginalV03: ${passed} PASS, 0 FAIL`);
}
main().catch(e=>{console.error(e);throw e;});
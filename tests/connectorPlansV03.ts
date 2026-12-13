import {layoutModel} from '../src/render';
import {readNodeIdentities} from '../src/nodeIdentity';
import {readNodeResources} from '../src/nodeResourcePlans';
import {buildModel,type Model} from '../src/model';
import {verifyPlan,planRename,planAddSibling,planMove,planDelete,planStyle,type PlanResult} from '../src/edits';
import {planNodeNote,verifyNodeNotePlan,readNodeNotes} from '../src/nodeNotePlans';
import {planPromoteToCenter,planMergeCentersInto} from '../src/centerPlans';
import {planAppendNodeBody} from '../src/nodeBodyPlans';
import {readConnectors,connectorNodePaths,planConnector,preserveConnectorEndpoints,type ConnectorSpec} from '../src/connectorPlans';
let checks=0;function ck(v:unknown,msg:string){if(!v)throw Error(msg);checks++;}
const M=(s:string)=>buildModel(s,'doc')!;
function apply(m:Model,p:PlanResult){if('refuse'in p)throw Error(JSON.stringify(p));const v=verifyPlan(m,p);if(!v.ok)throw Error('failed verification');return v.model;}
const rejected=(p:PlanResult)=>'refuse'in p;
const source=['---','x: untouched','---','# Root','','```emm','blocks: note','nodes:','  Root > A:','    color: teal','    future: retain','connectors:','  3:','    from:  "Root > A"  ','    to: Root > B','    label: 표시 / 둘째','    unknownProp: "opaque: 값"','    # keep line','  7:','    from: Root > A > Child','    to: Root > B','    offset: -15','other: unchanged','```','','## A','> body','', '> note','', '```js','connectors:','  99:','    from: example','```','','- Child','','## B','','## Spare',''].join('\r\n');
const base=M(source),A=1,B=3,read=(m:Model)=>{const r=readConnectors(m);if(!r.ok)throw Error(r.reason);return r.rows;};
const spec:ConnectorSpec={from:'Root > A',to:'Root > B',shape:'elbow',width:1.6,color:'#abc',dash:'dashed',arrows:'both',fromSide:'right',toSide:'left',offset:-101,label:'라벨 / 다음',labelPlace:'branch',labelShape:'pill'};
ck(JSON.stringify(read(base).map(x=>[x.number,x.fromIndex,x.toIndex]))==='[[3,1,3],[7,2,3]]','canonical numbers and owners');ck(read(base)[0].unknown.unknownProp==='opaque: 값','opaque scalar projection');
const created=apply(base,planConnector(base,{kind:'add',spec}));ck(read(created)[2].number===8&&read(created)[2].spec.offset===-101,'all fields add');
const removed=apply(created,planConnector(created,{kind:'delete',number:8}));ck(removed.text===base.text,'add/delete restores exact CRLF source');
const edit=apply(base,planConnector(base,{kind:'edit',number:3,patch:{from:'Root > B',to:'Root > A',label:'new'}}));ck(edit.text===source.replace('"Root > A"','"Root > B"').replace('to: Root > B','to: Root > A').replace('표시 / 둘째','new'),'only updated scalar bytes');
ck(rejected(planConnector(base,{kind:'delete',number:3})),'refuse deletion of opaque properties');
const amended=apply(base,planConnector(base,{kind:'edit',number:7,patch:{offset:null,color:'#aabbcc'}}));ck(!amended.text.includes('offset: -15')&&amended.text.includes('    color: #aabbcc')&&amended.text.includes('    # keep line'),'remove and insert fields');
const withEmpty=M('# C\n\n## A\n## B');const pnew=apply(withEmpty,planConnector(withEmpty,{kind:'add',spec:{from:'C > A',to:'C > B'}}));ck(read(pnew).length===1&&pnew.text.startsWith(withEmpty.text),'no-declaration insertion');
const inBlock=M('# Root\n\n```emm\nmap: one\n```\n## A\n## B');ck(read(apply(inBlock,planConnector(inBlock,{kind:'add',spec}))).length===1,'existing declaration no connectors');
for(const [key,val] of Object.entries({shape:'spline',width:9,color:'#12345',dash:'dash',arrows:'left',fromSide:'north',toSide:'edge',offset:2001,label:'x\ny',labelPlace:'north',labelShape:'box',typo:'new',from:'A',to:'Root > A'}))ck(rejected(planConnector(base,{kind:'add',spec:{...spec,[key]:val}})),`invalid input ${key}`);
for(const [label,bad] of Object.entries({duplicate:source.replace('  7:','  3:'),missing:source.replace('    to: Root > B','    to2: B'),nested:source.replace('    offset: -15','      offset: -15'),duplicateField:source.replace('    offset: -15','    width: 1\r\n    width: 2'),doubleSection:source.replace('other: unchanged','connectors:'),quotedKey:source.replace('connectors:', '"connectors":'),badNumber:source.replace('  7:', '  07:'),wrongWidth:source.replace('offset: -15','width: 9'),wrongSide:source.replace('offset: -15','fromSide: ne'),ambiguous:source.replace('## Spare','## B'),lineTarget:source.replace('"Root > A"','"@line:2"'),unclosed:source.replace('other: unchanged\r\n```','other: unchanged'),duplicateEmm:source+'\r\n```emm\r\nblocks: note\r\n```'})){
 const r=readConnectors(M(bad));ck(!r.ok&&!!r.reason,`read refuses ${label}`);ck(rejected(planConnector(M(bad),{kind:'add',spec})),`write refuses ${label}`);
}
const canonical=M('# First\n\n```emm\nblocks: note\n```\n\n## Foo   Bar\n\n# Second\n> extra\n\n## Foo   Bar');ck(connectorNodePaths(canonical).join('|')==='First|First > Foo Bar|Second extra|Second extra > Foo Bar','multi-center and root text normalization');
const renamed=apply(base,preserveConnectorEndpoints(base,planRename(base,A,'Renamed')));
ck(read(renamed)[0].spec.from==='Root > Renamed'&&read(renamed)[1].spec.from==='Root > Renamed > Child','rename repairs node and descendant by surviving original headers');ck(renamed.text.includes('    unknownProp: "opaque: 값"')&&renamed.text.includes('    from:  "Root > Renamed"  '),'unknown prop/quote preserved on rekey');
const ins=apply(base,preserveConnectorEndpoints(base,planAddSibling(base,A,'Inserted')));ck(read(ins)[0].toIndex===B+1&&read(ins)[0].spec.to==='Root > B','insertion changes index not owner');
const style=apply(base,preserveConnectorEndpoints(base,planStyle(base,B,{icon:'star'})));ck(read(style)[0].spec.from==='Root > A','style-only');
const body=apply(base,preserveConnectorEndpoints(base,planAppendNodeBody(base,B,'body')));ck(read(body)[0].spec.to==='Root > B','body edit');
ck(rejected(preserveConnectorEndpoints(base,planMove(base,2,3))),'moving endpoint rejected');ck(rejected(preserveConnectorEndpoints(base,planDelete(base,B))),'deleting endpoint rejected');
ck(rejected(preserveConnectorEndpoints(base,{changes:[{from:0,to:source.length,insert:source}],expect:null})),'identical whole-document replacement cannot prove identity');
ck(rejected(preserveConnectorEndpoints(base,planRename(base,4,'B'))),'new duplicate owner rejected');
const noBase=preserveConnectorEndpoints(base,{changes:[],expect:null,checkAfter:()=>false});ck(rejected(noBase),'never bypass base verification');
ck(rejected(preserveConnectorEndpoints(base,{changes:[{from:source.indexOf('    offset: -15'),to:source.indexOf('    offset: -15')+15,insert:'    offset: -14'}],expect:null})),'base cannot also edit connector declaration');
const wrong=planConnector(base,{kind:'edit',number:7,patch:{width:2}});if('refuse'in wrong)throw Error(wrong.reason);ck(!wrong.checkAfter?.(M(apply(base,wrong).text.replace('other: unchanged','other: lost'))),'checkAfter detects unrelated metadata tamper');ck(rejected(planConnector({...base,editable:false},{kind:'delete',number:7})),'readonly');
let noteModel=base;
for(const action of [{kind:'add',note:{type:'paragraph',text:'new note'}},{kind:'replace',index:0,note:{type:'paragraph',text:'changed note'}}] as const){
 const note=planNodeNote(noteModel,B,action);if('refuse'in note)throw Error('note fixture refused');
 ck(!verifyPlan(noteModel,note).ok,'generic verifier intentionally refuses visible note '+action.kind);
 ck(rejected(preserveConnectorEndpoints(noteModel,note)),'default verifier cannot bypass note policy');
 let calls=0;const approved=preserveConnectorEndpoints(noteModel,note,(source,p)=>{calls++;return verifyNodeNotePlan(source,p);});
 ck(approved===note&&calls===1,'specialized verifier and plan identity preserved');
 const receipt=verifyNodeNotePlan(noteModel,note);if(!receipt.ok)throw Error('note verification');noteModel=receipt.model;
 ck(readNodeNotes(noteModel,B)?.[0].text===action.note.text&&JSON.stringify(read(noteModel))===JSON.stringify(read(base)),'actual note change and canonical owners preserved');
 ck(rejected(preserveConnectorEndpoints(noteModel,note,verifyNodeNotePlan)),'stale note fails specialized verifier');
}
for(const raw of ['# Root\n\n## A\n','\n# Root\n\n~~~emm\nmap: opaque\n~~~\n\n## A\n']){
 const no=M(raw),plan=planRename(no,1,'New');if('refuse'in plan)throw Error('fixture refused');let calls=0;
 ck(preserveConnectorEndpoints(no,plan,(s,p)=>{calls++;return verifyPlan(s,p);})===plan&&calls===1,'verified original unchanged when no connector declaration');
 ck(rejected(preserveConnectorEndpoints(no,plan,()=>({ok:false}))),'failed verifier cannot pass even without connectors');
}
const empty=M('# R\n\n```emm\nconnectors:\n  # only comment\n```\n\n## A');ck(!readConnectors(empty).ok&&rejected(preserveConnectorEndpoints(empty,planRename(empty,1,'New'))),'empty connector declaration not ignored');
const last=apply(pnew,planConnector(pnew,{kind:'delete',number:1}));ck(!last.text.includes('connectors:')&&read(last).length===0,'delete last entry does not emit invalid empty section');
// All owner proofs below use the real CenterPlan and original CRLF Markdown,
// including duplicate leaf titles, Unicode and an opaque connector property.
const centerText=['# Main','','```emm','blocks: note','connectors:','  4:', '    from: "Main > Last"  ','    to: Main > Last > Leaf','    future: untouched','  8:','    from: Main > Other > Leaf','    to: Main > Last','other: keep','```','','## Other','','### Leaf','','## Last','','> 보존할 노트','','### Leaf','','```js','// keep title bytes: ## Last','```',''].join('\r\n');
const cm=M(centerText),idx=cm.flat.find(f=>f.path==='Main > Last')!.idx,cp=planPromoteToCenter(cm,idx);
if('refuse' in cp)throw Error('invalid promote fixture: '+cp.reason);
const promoted=apply(cm,preserveConnectorEndpoints(cm,cp)),target=centerText.replace('"Main > Last"','"Last"').replace('to: Main > Last > Leaf','to: Last > Leaf').replace('to: Main > Last\r','to: Last\r').replace('\r\n## Last\r','\r\n# Last\r').replace('### Leaf\r\n\r\n```js','## Leaf\r\n\r\n```js');
ck(promoted.text===target,'real last-branch promotion changes exactly markers and original endpoint scalars');
ck(read(promoted)[0].fromIndex===idx&&read(promoted)[0].toIndex===idx+1&&read(promoted)[1].fromIndex===2,'surviving title spans distinguish both identically named leaves');
const restored=apply(promoted,preserveConnectorEndpoints(promoted,planMergeCentersInto(promoted,0)));ck(restored.text===centerText,'real first-center merge exactly restores original bytes, notes and opaque declaration');
ck(signatureOf(restored)===signatureOf(cm),'merge restores both endpoint identities');
function signatureOf(m:Model){return JSON.stringify(read(m).map(r=>[r.number,r.fromIndex,r.toIndex,r.spec.from,r.spec.to]));}
const h=cm.flat[idx],start=cm.lineStart[h.line],title=cm.text.slice(h.titleFrom,h.titleTo);
// Same final source as a legitimate promotion, but the edit removes and reinserts
// the title too. The independent base verifier must pass before testing the guard.
const forged={...cp,changes:cp.changes.map(c=>c.from===start?{from:start,to:h.titleTo,insert:'# '+title}:c)};
ck(verifyPlan(cm,forged).ok&&rejected(preserveConnectorEndpoints(cm,forged)),'replaced whole header cannot be proved even if final bytes equal genuine promotion');
const prefixAndTitle={...cp,changes:[...cp.changes,{from:h.titleFrom,to:h.titleTo,insert:title}]};
ck(verifyPlan(cm,prefixAndTitle).ok&&rejected(preserveConnectorEndpoints(cm,prefixAndTitle)),'separate prefix and title replacements also refused');
const movedCenter=planMergeCentersInto(promoted,3);ck(!('refuse'in movedCenter)&&rejected(preserveConnectorEndpoints(promoted,movedCenter)),'real second-center move with identical title content loses byte anchor');
ck(rejected(preserveConnectorEndpoints(cm,cp,()=>({ok:false}))),'custom base verifier cannot be bypassed for ATX-only promotion');
// Stage 8: render the same live Model the Controller passes to its first connector write.
const uid='d2047b30-da0b-413f-8c43-0f4b37f615a2',resource='    obsidian-resources: {"tags":["검토"],"links":[{"id":"test","url":"https://example.invalid/test"}]}';
const raw=['# Map','','> root note','','## Source','','> source note','','## Target','','```emm','blocks: note','nodes:','  "Map > Source":','    color: teal','    align: right','    side: left','    future: keep  ',resource,'    obsidian-id: "'+uid+'"','```',''].join('\r\n');
const renderModel=(m:Model)=>{layoutModel(m,'radial-bidirectional');return m;},live=renderModel(M(raw));
const add={kind:'add',spec:{from:'Map > Source',to:'Map > Target'}} as const,addPlan=planConnector(live,add);
if('refuse' in addPlan)throw Error('rendered first connector: '+addPlan.reason);
const connected=renderModel(apply(live,addPlan)),addedRaw=raw.replace('\r\n```\r\n','\r\nconnectors:\r\n  1:\r\n    from: Map > Source\r\n    to: Map > Target\r\n```\r\n');
ck(connected.text===addedRaw&&read(connected)[0].fromIndex===1&&addPlan.checkAfter?.(connected),'real layout then first connector preserves all non-connector bytes');
const updated=renderModel(apply(connected,planConnector(connected,{kind:'edit',number:1,patch:{label:'표시'}})));
ck(updated.text===addedRaw.replace('  1:\r\n','  1:\r\n    label: 표시\r\n'),'rendered edit inserts only the intended field');
ck(apply(updated,planConnector(updated,{kind:'delete',number:1})).text===raw,'rendered delete restores all Markdown bytes');
const rekey=apply(updated,preserveConnectorEndpoints(updated,planRename(updated,2,'Renamed')));
ck(rekey.text===updated.text.replace('## Target','## Renamed').replace('to: Map > Target','to: Map > Renamed')&&read(rekey)[0].toIndex===2,'rendered guard rename changes only title and endpoint');
for(const m of [connected,updated,rekey]){
  const ids=readNodeIdentities(m),res=readNodeResources(m,1);
  ck(ids.ok&&ids.byIndex.get(1)===uid&&res.ok&&res.tags[0]==='검토'&&res.localLinks[0].url==='https://example.invalid/test'&&m.styles.get('Map > Source')?.color==='teal'&&readNodeNotes(m,1)?.some(n=>n.text==='source note'),'UUID/resources/style/note keep the same source owner');
}
for(const mutate of [(m:Model)=>{m.flat[1].parent=2;},(m:Model)=>{m.flat[1].path='Map > Target';},(m:Model)=>{m.flat[1].line++;},(m:Model)=>{m.flat[1].titleFrom++;},(m:Model)=>{m.flat[1].titleTo--;},(m:Model)=>{m.styles.get('Map > Source')!.color='red';},(m:Model)=>{m.flat[1].node.notes=[];}]){
  const stale=renderModel(M(raw));mutate(stale);ck(rejected(planConnector(stale,add)),'same-text live source mismatch is not a display projection');
  const receipt=renderModel(M(addedRaw));mutate(receipt);ck(!addPlan.checkAfter?.(receipt),'same-text result with forged anchors/metadata rejected');
}
for(const token of ['source note','color: teal',resource,uid])ck(!addPlan.checkAfter?.(M(addedRaw.replace(token,'corrupt'))),'changed source bytes rejected: '+token);
console.log(`connectorPlansV03: ${checks} PASS`);

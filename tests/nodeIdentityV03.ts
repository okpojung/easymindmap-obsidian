import {buildModel,type Model} from '../src/model';
import {planMove,planRename,planDelete,planStyle,verifyPlan,type PlanResult} from '../src/edits';
import {readNodeIdentities,planEnsureNodeIds,type NodeIdentityRequest} from '../src/nodeIdentity';

let passed=0;
function chk(name:string,yes:boolean) { if (!yes) throw Error(name); console.log('PASS '+name); passed++; }
function M(s:string) { const m=buildModel(s,'doc'); if(!m) throw Error('bad fixture'); return m; }
function idx(m:Model,path:string) { const f=m.flat.find(n=>n.path===path); if(!f) throw Error(path); return f.idx; }
function read(m:Model) { const r=readNodeIdentities(m); if(!r.ok) throw Error(r.reason); return r; }
function apply(m:Model,p:PlanResult) { if('refuse' in p) throw Error('refused: '+JSON.stringify(p)); const v=verifyPlan(m,p); if(!v.ok) throw Error('verify'); return v.model; }
const denied=(p:PlanResult) => 'refuse' in p;
const A='abcdef01-1234-4123-89ab-0123456789ab', B='abcdef02-2345-4234-9abc-023456789abc', C='abcdef03-3456-7345-abcd-03456789abcd', D='abcdef04-4567-8456-bcde-0456789abcde';
const prop=(id:string) => '    obsidian-id: '+JSON.stringify(id);
const block=(path:string,id:string) => '  '+path+':\n'+prop(id);
const note=(rows:string,tree='## [Alpha](https://example.test/a)\n- Leaf\n\n## Bravo\n\n> [!NOTE] keep note\n\n## Untouched') => '# Root\n\n```emm\nmap: abc\n'+rows+'\n```\n\n'+tree+'\n';
const txt=note('future: {"keep":1}\nnodes:\n  # prefix\n  "Root > Alpha"  :  \n    color: teal  \n    future-field: arbitrary # yep\n  Root > Bravo:\n'+prop(B.toUpperCase())+'  # existing\n  Missing:\n    untouched: orphan style only  \nother: keep').replaceAll('\n','\r\n');
const m=M(txt), a=idx(m,'Root > Alpha'), leaf=idx(m,'Root > Alpha > Leaf'), b=idx(m,'Root > Bravo');
chk('UUID separate from transient IDs; no document modification on read', read(m).byIndex.size===1 && read(m).byId.get(B)===b && !read(m).byId.has(m.flat[b].node.id) && m.text===txt);
const requests=[{index:a,id:A},{index:b,id:D},{index:leaf,id:C}];
const p=planEnsureNodeIds(m,requests), after=apply(m,p);
const expected=txt.replace('    color:',prop(A)+'\r\n    color:').replace('other: keep','  "Root > Alpha > Leaf":\r\n'+prop(C)+'\r\nother: keep');
chk('batch touches only exact requested lines; CRLF, comments, orphan styles and old ID spelling preserved',after.text===expected && m.text===txt);
const assigned=read(after);
chk('one-to-one relationship in both directions including parsed Markdown link display name',assigned.byIndex.size===3 && assigned.byId.size===3 && [A,B,C].every(id=>assigned.byIndex.get(assigned.byId.get(id)!)===id) && assigned.byId.get(A)===a && assigned.byId.get(C)===leaf);
chk('nodes outside batch never receive identity',!assigned.byIndex.has(0) && !assigned.byIndex.has(idx(after,'Root > Untouched')));
chk('read independent of transient parser IDs',read({...after,flat:after.flat.map(f=>({...f,node:{...f.node,id:'same-ephemeral'}}))}).byId.get(A)===a);
chk('all already assigned yields nochange, no ID generation',JSON.stringify(planEnsureNodeIds(after,[{index:a},{index:leaf}]))==='{"refuse":"nochange"}');
const styled=apply(after,planStyle(after,a,{color:'red'}));
chk('existing style writer keeps opaque UUID',read(styled).byId.get(A)===a && styled.text.includes(prop(B.toUpperCase())));
const renamed=apply(after,planRename(after,a,'[New](https://example.test/b)'));
chk('linked-title rename carries parent and descendant UUIDs to normalized owner; same raw bytes elsewhere',renamed.text===expected.replaceAll('Root > Alpha','Root > New').replace('## [Alpha](https://example.test/a)','## [New](https://example.test/b)') && read(renamed).byId.get(A)===idx(renamed,'Root > New') && read(renamed).byId.get(C)===idx(renamed,'Root > New > Leaf'));
const moved=apply(renamed,planMove(renamed,idx(renamed,'Root > New > Leaf'),idx(renamed,'Root > Bravo')));
chk('move changes path, not UUID; unrelated parent UUIDs remain',read(moved).byId.get(C)===idx(moved,'Root > Bravo > Leaf') && read(moved).byId.get(B)===idx(moved,'Root > Bravo') && read(moved).byId.get(A)===idx(moved,'Root > New'));
chk('existing delete refuses to reassign a leading source comment to a different owner',denied(planDelete(moved,idx(moved,'Root > New'))));
const removed=apply(moved,planDelete(moved,idx(moved,'Root > Bravo > Leaf')));
chk('delete removes only deleted owner; other IDs, orphan metadata and note survive',!read(removed).byId.has(C) && read(removed).byId.get(B)===idx(removed,'Root > Bravo') && read(removed).byId.get(A)===idx(removed,'Root > New') && removed.text.includes('untouched: orphan style only  ') && removed.text.includes('> [!NOTE] keep note'));
chk('rename onto assigned sibling refused by existing rekeyer',denied(planRename(after,a,'Bravo')));
const rootAssigned=apply(m,planEnsureNodeIds(m,[{index:0,id:D}]));
chk('root UUID explicitly assignable, no new UUID for untouched children',read(rootAssigned).byId.get(D)===0 && read(rootAssigned).byIndex.size===2);
const newSec=M(note('future: keep','## Child'));
const fresh=apply(newSec,planEnsureNodeIds(newSec,[{index:1,id:C},{index:0,id:D}]));
chk('missing nodes section created once inside existing declaration',fresh.text===newSec.text.replace('future: keep\n','future: keep\nnodes:\n'+block('"Root > Child"',C)+'\n'+block('"Root"',D)+'\n'));
const adjacent=M(note('nodes:\n  Root:','## Child'));
const collision=apply(adjacent,planEnsureNodeIds(adjacent,[{index:1,id:C},{index:0,id:D}]));
chk('overlapping insertion boundary merged without swapping owners',read(collision).byIndex.get(0)===D && read(collision).byIndex.get(1)===C && collision.text.includes(block('Root',D)+'\n'+block('"Root > Child"',C)));
const mix=M(note('nodes:\n  Root:\n    future: yes','## Child').replace('  Root:\n','  Root:\r\n'));
chk('mixed line endings use the local insertion line ending',apply(mix,planEnsureNodeIds(mix,[{index:0,id:C}])).text===mix.text.replace('  Root:\r\n','  Root:\r\n'+prop(C)+'\r\n'));
const withExamples=M(note('unknown: '+JSON.stringify('obsidian-id: xxx')+'\nnodes:\n  # comment-only section','## `example`'));
chk('comments and field names in scalar values are not parsed as an ID',read(withExamples).byId.size===0 && apply(withExamples,planEnsureNodeIds(withExamples,[{index:0,id:D}])).text.includes('  # comment-only section\n  "Root":'));
for(const [name,rows] of Object.entries({
  duplicateUUID:'nodes:\n'+block('Root',B)+'\n'+block('Root > Bravo',B.toUpperCase()),
  duplicateField:'nodes:\n'+block('Root',B)+'\n'+prop(C),
  duplicateRawPath:'nodes:\n'+block('Root',B)+'\n  "R\\u006fot":\n    future: keep',
  duplicateSection:'nodes:\n'+block('Root',B)+'\nnodes:',
  quotedSection:'nodes:\n'+block('Root',B)+'\n"nodes":',
  inlineSection:'nodes: {}',prefixGarbage:'nodes:\n    broken',orphanID:'nodes:\n'+block('Missing',B),
  malformedHeader:'nodes:\n  "Root\\q":\n    color: teal',
  shallow:'nodes:\n  Root:\n   obsidian-id: "'+B+'"',deep:'nodes:\n  Root:\n      obsidian-id: "'+B+'"',
  badKey:'nodes:\n  Root:\n    "obsidian-\\u0069d": "'+B+'"',
  misplaced:prop(B)+'\nnodes:',
  unquoted:'nodes:\n  Root:\n    obsidian-id: '+B,
  badJSON:'nodes:\n  Root:\n    obsidian-id: "invalid\\q"',badValue:'nodes:\n  Root:\n    obsidian-id: {"uuid":"'+B+'"}',
  badUUID:'nodes:\n'+block('Root','not-a-uuid'), trailing:'nodes:\n'+block('Root',B)+' junk',
  invalidVariant:'nodes:\n'+block('Root','abcdef01-1234-4123-19ab-0123456789ab'),
  multiline:'nodes:\n  Root:\n    obsidian-id: |\n      '+B,
  nestedUnderId:'nodes:\n'+block('Root',B)+'\n      ambiguous-child: keep',
})) {
  const bad=M(note(rows)); chk('read and atomic write reject '+name,!readNodeIdentities(bad).ok && denied(planEnsureNodeIds(bad,[{index:0,id:A}])));
}
for(const [name,bad] of Object.entries({duplicateVisible:M(note('nodes:', '## [Same](https://example.test)\n\n## Same')),missing:M('# Root'),unclosed:M('# Root\n\n```emm\nnodes:'),two:M(txt+'\r\n```emm\r\nmap: two\r\n```')})) chk('unsafe document '+name,!readNodeIdentities(bad).ok && denied(planEnsureNodeIds(bad,[{index:0,id:C}])));
for(const [name,batch] of Object.entries({empty:[],repeatTarget:[{index:a,id:A},{index:a,id:C}],reuse:[{index:a,id:A},{index:leaf,id:A.toUpperCase()}],existingId:[{index:a,id:B}],invalidLater:[{index:a,id:A},{index:leaf,id:'bad'}],missingCandidate:[{index:a,id:A},{index:leaf}],invalidIndex:[{index:a,id:A},{index:-1,id:C}],fraction:[{index:0.5,id:C}]})) chk('whole batch refused: '+name,denied(planEnsureNodeIds(m,batch as NodeIdentityRequest[])) && m.text===txt && read(m).byId.size===1);
chk('read-only source and host refuse',denied(planEnsureNodeIds({...m,editable:false},requests)) && denied(planEnsureNodeIds(m,requests,true)));
if ('refuse' in p || !p.checkAfter) throw Error('missing checkAfter');
for (const [name,s] of Object.entries({rebound:expected.replace(A,D).replace(C,A).replace(D,C),unrelated:expected.replace('future-field: arbitrary','future-field: lost'),title:expected.replace('## Untouched','## Changed'),note:expected.replace('keep note','lost note'),eol:expected.replace('\r\n','\n'),stale:txt,extra:expected.replace('other: keep',block('Root',D)+'\r\nother: keep')})) chk('checkAfter rejects '+name,!p.checkAfter(M(s)));
chk('checkAfter rejects shifted owner anchor even if supplied text identical',!p.checkAfter({...after,flat:after.flat.map(f=>f.idx===a?{...f,line:f.line+1}:f)}));
chk('stale plan cannot overwrite a concurrent note edit',!verifyPlan(M(txt.replace('keep note','latest')),p).ok);
console.log(`nodeIdentityV03: ${passed} passed`);

import {planAddCenter,planPromoteToCenter,planMergeCentersInto,type CenterPlanResult} from '../src/centerPlans';
import {buildModel,noteSource,type Model} from '../src/model';
import {verifyPlan} from '../src/edits';
import {readNodeIdentities} from '../src/nodeIdentity';
import {readVariables} from '../src/variablePlans';
import {readNodeResources} from '../src/nodeResourcePlans';
let count=0;const check=(v:unknown,name:string)=>{if(!v)throw Error(name);count++;};
const M=(text:string)=>{const m=buildModel(text,'sample');if(!m)throw Error('fixture');return m;};
const idx=(m:Model,path:string)=>m.flat.find(f=>f.path===path)!.idx;
function apply(m:Model,p:CenterPlanResult){if('refuse'in p)throw Error('refused '+p.reason);const v=verifyPlan(m,p);if(!v.ok)throw Error('verify');check(!p.removed,'no note removal exception');return v.model;}
function denied(p:CenterPlanResult){check('refuse'in p&&!!p.reason,'must refuse '+JSON.stringify(p));}
const uid='8abb9c3b-f3fa-4998-bcf8-479913be2fa6',uid2='bd483d8a-0f8d-4bb6-becd-146251642ed8';
const defs=JSON.stringify([{name:'nd',type:'node',value:uid},{name:'cnt',type:'count',value:uid+'|shape|rounded'}]);
const resources=JSON.stringify({tags:['tag'],links:[{id:'real',url:'https://local.test'}]});
const base=['---','subject: keep','---','','# Main','','```emm','blocks: note','obsidian-variables: '+defs,'nodes:','  # prefix','  "Main > Alpha":  ','    obsidian-id: "'+uid+'" # A','    color: teal','    future: keep # raw','    obsidian-resources: '+resources,'  "Main > Alpha > Leaf":','    border-style: dashed','  Beta:','    obsidian-id: "'+uid2+'"','fixed: keep','```','','## Alpha','> body `# ignored`','','### [Leaf](https://alpha.test/example)','','```js','// ## not a heading','const name = "# Main";','```','','## Sibling','','> [!NOTE] note S','','# Beta','','## B1',''];
for(const nl of ['\n','\r\n']){
 const text=base.join(nl),m=M(text),r=apply(m,planPromoteToCenter(m,idx(m,'Main > Alpha')));
 check(r.flat.map(f=>f.path).join('|')==='Main|Main > Sibling|Beta|Beta > B1|Alpha|Alpha > Leaf','append as last center with descendants');
 check(r.text.includes('# Alpha'+nl+'> body `# ignored`')&&r.text.includes('## [Leaf](https://alpha.test/example)'+nl+nl+'```js'+nl+'// ## not a heading'),'title link, rich body, code bytes');
 check(r.text.includes('  "Alpha":  '+nl+'    obsidian-id: "'+uid+'" # A')&&r.styles.get('Alpha')?.color==='teal'&&r.text.includes('    future: keep # raw'),'style and opaque fields follow owner');
 const merged=apply(r,planMergeCentersInto(r,idx(r,'Beta')));
 check(merged.flat.map(f=>f.path).join('|')==='Beta|Beta > B1|Beta > Main|Beta > Main > Sibling|Beta > Alpha|Beta > Alpha > Leaf','other centers appended after selected branches, not flattened');
 const ids=readNodeIdentities(merged),vr=readVariables(merged),res=readNodeResources(merged,'Beta > Alpha');
 check(ids.ok&&ids.byIndex.size===2&&ids.byIndex.get(idx(merged,'Beta > Alpha'))===uid&&ids.byIndex.get(0)===uid2,'persistent UUID owners, no reuse/new UUID');
 check(vr.ok&&JSON.stringify(vr.variables)===defs&&merged.text.includes('obsidian-variables: '+defs),'variable reference bytes preserved');
 check(res.ok&&res.localLinks[0].id==='real'&&res.tags[0]==='tag'&&readNodeResources(merged,'Beta > Alpha > Leaf').markdownLinks[0].url==='https://alpha.test/example','local and raw resources on actual owner');
 check(noteSource(merged,merged.flat[idx(merged,'Beta > Main > Sibling')]).includes('note S'),'unchanged note owner');
 check(merged.text.startsWith(['---','subject: keep','---',''].join(nl))&&(nl==='\n'||!/(?<!\r)\n/.test(merged.text)),'frontmatter and CRLF');
 const p=planAddCenter(merged,'Fresh');const added=apply(merged,p);check(added.text===merged.text+(merged.text.endsWith(nl+nl)?'':merged.text.endsWith(nl)?nl:nl+nl)+'# Fresh'+nl,'append only');
 check(!('refuse'in p)&&!p.checkAfter?.(M(added.text.replace('future: keep','future: corrupt'))),'tampered result rejected');
 const first=apply(m,planMergeCentersInto(m,0));check(first.flat.some(f=>f.path==='Main > Beta > B1'),'merge into first');
}
const simple=M('# Root\n## A\n### L\n## B');check(apply(simple,planPromoteToCenter(simple,1)).flat.map(f=>f.path).join('|')==='Root|Root > B|A|A > L','no terminal newline');
const single=M('# Only\n## [Base](https://test)\n');denied(planPromoteToCenter(single,1));denied(planMergeCentersInto(single,0));denied(planPromoteToCenter(single,0));denied(planPromoteToCenter(simple,2));denied(planAddCenter(single,'Only'));
denied(planPromoteToCenter(M('# Root\n## A\n- item\n'),1));denied(planAddCenter(M('- alpha\n- bravo'),'N'));denied(planAddCenter(simple,'two\n# bad'));denied(planAddCenter(simple,'new',true));
denied(planPromoteToCenter(M('# Root\n## Same\n# Same\n'),1));denied(planMergeCentersInto(M('# Dest\n## Other\n# Other\n'),0));
denied(planAddCenter(M('# Main\n## [X](https://a)\n## [X](https://b)'),'N'));
denied(planMergeCentersInto(M('# Main\n# Other\n## A\n### B\n#### C\n##### D\n###### E'),0));
denied(planPromoteToCenter(M(base.join('\n').replace(uid2,uid)),1));denied(planPromoteToCenter(M(base.join('\n').replace('fixed: keep','  Alpha:\n    color: teal\nfixed: keep')),1));
console.log(`centerPlansV03: ${count} checks passed`);

import {buildModel,type Model} from '../src/model';
import {verifyPlan,planRename,planMove,type PlanResult} from '../src/edits';
import {readNodeResources,planNodeResource,RESOURCE_LIMITS,type ResourceAction} from '../src/nodeResourcePlans';
let pass=0,fail=0;
function check(name:string,ok:boolean) { console.log(`${ok?'PASS':'FAIL'} ${name}`); if(ok)pass++;else fail++; }
const M=(s:string)=>buildModel(s,'doc')!;
const apply=(m:Model,p:PlanResult)=>{if('refuse'in p)throw Error('unexpected refusal '+p.refuse);const v=verifyPlan(m,p);if(!v.ok)throw Error('unexpected verification failure');return v.model;};
const read=(m:Model,i:number|string)=>{const v=readNodeResources(m,i);if(!v.ok)throw Error('unexpected unreadable metadata');return v;};
const edit=(m:Model,i:number,a:ResourceAction)=>apply(m,planNodeResource(m,i,a));
const idx=(m:Model,path:string)=>m.flat.find(f=>f.path===path)!.idx;
const add=(m:Model,i:number,value:string)=>planNodeResource(m,i,{kind:'tag-add',value});
const refused=(p:PlanResult)=>'refuse' in p && p.refuse!=='nochange';
const field='    obsidian-resources: ';
const orig='{"tags":["before"],"links":[]}';
const template=['---','tags: [vault-only]','---','# Root','','```emm','blocks: note','nodes:','  # prefix','  Root > A:','    icon: star','    future: retain # comment',field+'  '+orig+'  ','  Root > B:','    color: teal','extra: untouched','```','','## [A](https://native.test/title)','> body [Ref](https://native.test/body)','','🔗 [Row](https://native.test/row)','','> [!NOTE] unrelated note','','## B','- Leaf',''];
const src=template.join('\r\n'), base=M(src), i=idx(base,'Root > A');
const system=read(base,i).markdownLinks;
check('existing Markdown title/body/standalone link not hidden by local overlay',system.length===3 && read(base,i).localLinks.length===0 && read(base,'Root > A').tags[0]==='before');
for(const kind of ['link-delete','link-edit'] as const){const p=planNodeResource(base,i,{kind,source:'markdown',index:0,link:{id:'L',url:'https://replacement.test/'}});check(`unsupported Markdown ${kind} explicit`, 'refuse'in p && 'reason'in p && p.reason==='markdown-link');}
check('no source-link mirroring via local normalized URL',refused(planNodeResource(base,i,{kind:'link-add',link:{id:'L',url:'https://NATIVE.TEST:443/title'}})));
const a=edit(base,i,{kind:'tag-add',value:'second'}), b=edit(a,i,{kind:'tag-move',index:1,to:0}), c=edit(b,i,{kind:'tag-edit',index:0,value:'changed'}), d=edit(c,i,{kind:'tag-delete',index:1});
for(const [k,m,tags] of [['add',a,['before','second']],['reorder',b,['second','before']],['edit',c,['changed','before']],['delete',d,['changed']]] as const){
  check(`tags ${k}: exact raw bytes and CRLF`,m.text===src.replace(orig,JSON.stringify({tags,links:[]})));
  check(`tags ${k}: native links still separately readable`,read(m,i).markdownLinks.map(l=>l.url).join()===system.map(l=>l.url).join());
}
const l={id:'local-1',url:'https://local.test/path?q=x',label:'Page #1'}, newer={...l,url:'http://local.test/new',label:'Changed'};
const withLink=edit(d,i,{kind:'link-add',link:l});
check('mixed-origin read lists preserve provenance, local ID and label',JSON.stringify(read(withLink,i).localLinks)==='['+JSON.stringify(l)+']' && read(withLink,i).markdownLinks.length===3);
check('local edit may not change identity',refused(planNodeResource(withLink,i,{kind:'link-edit',source:'local',index:0,link:{...newer,id:'different'}})));
const changed=edit(withLink,i,{kind:'link-edit',source:'local',index:0,link:newer});
check('local link update changes JSON only',changed.text===src.replace(orig,JSON.stringify({tags:['changed'],links:[newer]})));
check('local delete leaves original links and notes',edit(changed,i,{kind:'link-delete',source:'local',index:0}).text===d.text);
const pure=M('# Only');const p1=edit(pure,0,{kind:'link-add',link:l}),p2=edit(p1,0,{kind:'link-edit',source:'local',index:0,link:newer}),p3=edit(p2,0,{kind:'link-delete',source:'local',index:0});
check('local-only add edit delete; no Core link row or front matter tag emitted',read(p1,0).localLinks.length===1 && read(p2,0).localLinks[0].url===newer.url && !read(p3,0).localLinks.length && !p1.text.includes('🔗') && !p1.map.root.links?.length && p1.text.includes('obsidian-resources: {"tags":[],"links":['));
const x=edit(changed,idx(changed,'Root > B > Leaf'),{kind:'link-add',link:l});
const renamed=apply(x,planRename(x,idx(x,'Root > B > Leaf'),'[New](https://other.test/)'));
const moved=apply(renamed,planMove(renamed,idx(renamed,'Root > B > New'),idx(renamed,'Root > A')));
check('existing rename and move remap local-only JSON',read(moved,'Root > A > New').localLinks[0].id==='local-1' && !moved.styles.has('Root > B > New') && moved.text.includes(JSON.stringify({tags:[],links:[l]})));
for(const [name,json] of Object.entries({broken:'{',dup:'{"tags":[],"t\\u0061gs":[],"links":[]}',nestedDup:'{"tags":[],"links":[{"id":"a","url":"https://a.test","id":"b"}]}',proto:'{"tags":[],"links":[],"__pr\\u006fto__":{}}',constructor:'{"tags":[],"links":[{"id":"a","url":"https://a.test","constructor":0}]}',future:'{"tags":[],"links":[],"v2":1}',wrongType:'{"tags":"abc","links":[]}',badURL:'{"tags":[],"links":[{"id":"a","url":"javascript:alert(1)"}]}',duplicateTags:'{"tags":["a","a"],"links":[]}',duplicateId:JSON.stringify({tags:[],links:[l,newer]}),duplicateUrl:JSON.stringify({tags:[],links:[l,{...l,id:'L2'}]}),long:' '.repeat(2)+'{"tags":["'+'x'.repeat(RESOURCE_LIMITS.bytes)+'"],"links":[]}'})){
  const bad=M(src.replace(orig,json)), view=readNodeResources(bad,i);
  check(`reject ${name}, retain native links on overlay failure`,!view.ok && view.markdownLinks.length===3 && refused(add(bad,i,'test')));
}
for(const [name,bad] of Object.entries({duplicateProp:src.replace(orig,orig+'\r\n'+field+orig),quotedDuplicate:src.replace(orig,orig+'\r\n    "obsidian-resources": '+orig),duplicateNode:src.replace('  Root > B:', '  "Root > A":'),duplicateNodes:src.replace('extra: untouched','nodes:\r\nextra: untouched'),duplicateEmm:src+'\r\n```emm\r\nmap: again\r\n```',ambiguous:src.replace('## B','## A')}))check(`ambiguous ${name} refused`,refused(add(M(bad),i,'test')));
for(const [name,action] of Object.entries({longTag:{kind:'tag-add',value:'x'.repeat(RESOURCE_LIMITS.tag+1)},emptyTag:{kind:'tag-add',value:' '},dupTag:{kind:'tag-add',value:'before'},badIndex:{kind:'tag-delete',index:-1},floatIndex:{kind:'tag-edit',index:0.5,value:'x'},badTo:{kind:'tag-move',index:0,to:99},noLocal:{kind:'link-delete',source:'local',index:0},noOrigin:{kind:'link-delete',index:0},scheme:{kind:'link-add',link:{id:'id',url:'file:///etc'}},longURL:{kind:'link-add',link:{id:'id',url:'https://test/'+ 'x'.repeat(RESOURCE_LIMITS.url)}},longLabel:{kind:'link-add',link:{...l,label:'x'.repeat(RESOURCE_LIMITS.label+1)}},runtimeProto:{kind:'link-add',link:Object.assign(Object.create({shadow:true}),l)}}))check(`refuse invalid action ${name}`,refused(planNodeResource(base,i,action as ResourceAction)));
const full=M(src.replace(orig,JSON.stringify({tags:Array.from({length:RESOURCE_LIMITS.items},(_,k)=>String(k)),links:[]})));
check('item count limit',refused(add(full,i,'overflow')));
check('readonly model refuses write',refused(add({...base,editable:false},i,'x')));
check('invalid target index refuses',refused(add(base,0.1,'x')));
const mutation=add(base,i,'new');check('checkAfter refuses unrelated metadata or notes altered',!('refuse'in mutation) && mutation.checkAfter?.(M(verifyText(base,mutation).replace('extra: untouched','extra: altered')))===false);
function verifyText(m:Model,p:PlanResult){return apply(m,p).text;}
for(const [name,text] of Object.entries({noFence:'# Root\n\n> root note\n\n## A\n',noSection:'# Root\n\n```emm\nmap: kept\n```\n\n## A\n',virtual:'- First\n- Second\n'})){const m=M(text), put=edit(m,1,{kind:'tag-add',value:'local'});check(`new metadata insertion ${name}`,read(put,1).tags[0]==='local' && put.flat.length===m.flat.length);}
const dupPaths=M('# R\n\n## [A](https://one.test/)\n\n## [A](https://two.test/)');
const ambiguousRead=readNodeResources(dupPaths,'R > A');
check('ambiguous string lookup never assigns first native link',!ambiguousRead.ok && ambiguousRead.markdownLinks.length===0);
check('index lookup can report correct native links for ambiguous path',readNodeResources(dupPaths,2).markdownLinks[0]?.url==='https://two.test/');
const collision=M(src.replace(orig,JSON.stringify({tags:[],links:[{...l,url:'https://NATIVE.test:443/title'}]})));
const conflict=readNodeResources(collision,i);
check('preexisting normalized URL collision refused on read and tag edit',!conflict.ok && conflict.markdownLinks.length===3 && refused(add(collision,i,'blocked')));
const late=M(withLink.text.replace('https://native.test/row',l.url));
check('native link added later invalidates existing overlay and tag changes',!readNodeResources(late,i).ok && refused(add(late,i,'blocked')));
const comment=M(src.replace('  # prefix','#prefix unchanged'));
check('column zero raw comment preserves following JSON and changes only its payload',read(comment,i).tags[0]==='before' && edit(comment,i,{kind:'tag-add',value:'extra'}).text===comment.text.replace(orig,JSON.stringify({tags:['before','extra'],links:[]})));
const spaceComment=M('# R\n\n```emm\nnodes:\n# raw comment\n  R:\n'+field+orig+'\n```\n');
check('spaced raw comment does not hide JSON; conflicting parser must refuse write',read(spaceComment,0).tags[0]==='before' && refused(add(spaceComment,0,'unsafe')));
const previousLabel=Object.getOwnPropertyDescriptor(Object.prototype,'label');
try {
  Object.defineProperty(Object.prototype,'label',{value:'inherited',configurable:true,writable:true});
  const nolabel=M(src.replace(orig,JSON.stringify({tags:[],links:[{id:'only',url:'https://local.test/'}]})));
  const v=read(nolabel,i).localLinks[0];
  const update=edit(nolabel,i,{kind:'tag-add',value:'test'});
  check('prototype label neither becomes own property nor leaks into JSON',!Object.prototype.hasOwnProperty.call(v,'label') && !update.text.includes('inherited'));
} finally {if(previousLabel)Object.defineProperty(Object.prototype,'label',previousLabel);else Reflect.deleteProperty(Object.prototype,'label');}
const attachment={id:'ATT',path:'자료/순서표.pdf',name:'표시 이름',kind:'file' as const,size:0};
const another={id:'A2',path:'Media/voice.mp3',name:'녹음',kind:'audio' as const};
const oddJson='{ "links" : [ ], "t\\u0061gs" : ["b\\u0065fore"] }';
const odd=M(src.replace(orig,oddJson));
const attached=edit(odd,i,{kind:'attachment-add',attachment});
const rowJson=JSON.stringify(attachment);
check('attachment insertion preserves original JSON keys/escapes and surrounding raw source',attached.text===odd.text.replace(oddJson,oddJson.slice(0,-1)+',"localAttachments":['+rowJson+']}'));
check('old documents read with no localAttachments and original source links',read(odd,i).localAttachments.length===0&&read(attached,i).markdownLinks.length===3);
const oddItem=' { "kind":"file", "name":"표시 이름", "size":0, "path":"자료/순서표.pdf", "id":"A\\u0054T" } ';
const spaced=M(attached.text.replace(rowJson,oddItem)),pair=edit(spaced,i,{kind:'attachment-add',attachment:another});
const reordered=edit(pair,i,{kind:'attachment-move',id:'A2',index:1,to:0});
check('move changes order without rewriting untouched reference',reordered.text===pair.text.replace(oddItem+','+JSON.stringify(another),JSON.stringify(another)+','+oddItem));
const metadata=edit(reordered,i,{kind:'attachment-edit',index:0,attachment:{...another,name:'다른 이름',size:12}});
const deleted=edit(metadata,i,{kind:'attachment-delete',id:'A2',index:0});
check('edit metadata only and delete reference only, exact remaining source',metadata.text.includes(oddItem)&&read(metadata,i).localAttachments[0].path===another.path&&deleted.text===spaced.text);
const tagged=edit(pair,i,{kind:'tag-add',value:'x'});check('legacy tag write preserves attachment array bytes',tagged.text===pair.text.replace('["b\\u0065fore"]','["before","x"]'));
const linked=edit(pair,i,{kind:'link-add',link:l});check('legacy link write does not rewrite attachment or tag bytes',linked.text===pair.text.replace('"links" : [ ]','"links" : ['+JSON.stringify(l)+']'));
for(const path of ['/a','//share/a','c:/x','C:\\dir\\x','../outside','a/../x','folder/./x','a//x','a/','https://example.com/a','file:a','a/.GiT/config','.OBSIDIAN/plugins/a','x/.TRASH/y','%2e%2e/x','a/CON.txt','.obsidian./x','file.md#heading','file?x','a/ test '])check(`refuse unsafe path ${path}`,refused(planNodeResource(base,i,{kind:'attachment-add',attachment:{...attachment,path}})));
for(const invalid of [{...another,id:'ATT'},{...another,path:attachment.path.toUpperCase()},{...another,size:-1},{...another,size:1.5},{...another,size:Number.MAX_SAFE_INTEGER+1},{...another,name:''}])check('reject invalid or duplicate attachment '+invalid.path,refused(planNodeResource(pair,i,{kind:'attachment-add',attachment:invalid})));
check('stale id/index never removes wrong reference',refused(planNodeResource(pair,i,{kind:'attachment-delete',index:1,id:'ATT'})));
check('malformed attachment prevents legacy update, never hides original Markdown links',!readNodeResources(M(spaced.text.replace('자료/순서표.pdf','../x')),i).ok&&refused(add(M(spaced.text.replace('자료/순서표.pdf','../x')),i,'x')));
console.log(`nodeResourcePlansV03: ${pass} PASS, ${fail} FAIL`);if(fail)throw Error('resource tests failed');

import {buildModel,type Model} from '../src/model';
import {planRawLink,type RawLinkAction,type RawLinkTarget} from '../src/rawLinkPlans';
import {verifyPlan} from '../src/edits';
let count=0;
function ck(v:unknown,msg:string){if(!v)throw Error(msg);count++;}
const M=(s:string)=>buildModel(s,'doc')!;
const field='    obsidian-resources: { "tags":["🔗"], "links":[{"id":"L","url":"https://local.test"}], "localAttachments":[{"path":"files/A.md","kind":"md","name":"영수증","id":"att"}] }';
const title='[한글](https://a.test)', body='[본문](https://b.test)', row='[별도](https://c.test)';
const lines=['---','keep: raw','---','# Root','','```emm','blocks: note','nodes:','  Root > 한글:','    icon: star',field,'    unknown: 그대로','```','','## '+title,'> 첫 줄','> 둘째 '+body,'','🔗 '+row,'','📎 [참조](files/A.md)','','> 노트 속 '+title,'','```js',body,'```','','## 다른 노드 '+title,''];
const source=lines.join('\r\n'),m=M(source);
function target(m:Model,i:number,k:number):RawLinkTarget {const f=m.flat[i],l=f.node.links?.[k];return {path:f.path,index:k,url:l?.url??'https://a.test',label:l?.label??'한글'};}
const replace:RawLinkAction={kind:'replace-url',url:'https://new.test/page?a=1&b=2'},unlink:RawLinkAction={kind:'unlink'};
for(const [idx,action] of [[0,replace],[1,replace],[2,replace],[0,unlink],[1,unlink]] as const){
 const t=target(m,1,idx),p=planRawLink(m,1,t,action); if('refuse' in p)throw Error(`unexpected ${p.refuse} ${idx} ${action.kind}`);
 const v=verifyPlan(m,p);if(!v.ok)throw Error('verification'); const needle=action.kind==='unlink'?[title,body,row][idx]:t.url;
 // Exact source owner must change, not the identical text inside notes/code/another heading.
 const at=source.indexOf(needle,source.indexOf('## '+title)); const result=source.slice(0,at)+(action.kind==='unlink'?t.label:action.url)+source.slice(at+needle.length);
 ck(v.text===result&&p.changes.length===1&&p.changes[0].from===at&&p.changes[0].to===at+needle.length,'exact bounded change');
 ck(v.model.flat[1].node.text===m.flat[1].node.text&&v.text.includes(field),'unchanged body, style and local refs');
 ck(!p.checkAfter?.(M(result.replace('unknown: 그대로','unknown: 다름'))),'reject metadata tamper');
 ck(!p.checkAfter?.(M(result.replace('노트 속','다른 노트'))),'reject note tamper');
}
function denied(model:Model,i:number,k=0,action:RawLinkAction=replace){return 'refuse' in planRawLink(model,i,target(model,i,k),action);}
ck(denied(m,1,2,unlink),'cannot unlink a standalone attachment-like row preserving visible text');
const noLabel=planRawLink(m,1,target(m,1,0),{kind:'edit-label',label:'새 이름'});ck('reason' in noLabel&&noLabel.reason==='unsupported-label','explicit refusal to rename source');
for(const t of [{...target(m,1,1),path:'Wrong'},{...target(m,1,1),index:0},{...target(m,1,1),label:'stale'},{...target(m,1,1),url:'https://stale.test'}])ck('refuse' in planRawLink(m,1,t,unlink),'stale source pins');
for(const url of ['https://B.test','https://LOCAL.test/','ftp://example.com','https://x.test/a(b)','https://x.test/ x','javascript:x','https://user:password@x.test'])ck(denied(m,1,0,{kind:'replace-url',url}),'collision or ambiguous URL');
for(const s of [title+' '+title,title+' [다른](https://A.test/)', '`'+title+'`','\\'+title,'[['+title+']]','[![배지](https://img.test)](https://a.test)','[한글](https://a.test "설명")','[한글](https://a.test/with(parens))','[[wiki]] '+title,'!'+title,'[*강조*](https://a.test)','[](https://a.test)','broken [ '+title,'<code>'+title+'</code>'])ck(denied(M('# R\n\n## '+s),1),'refuse complex inline '+s);
for(const s of ['## A\n\n> '+title,'## A\n\n```\n'+title+'\n```','## A\n\n- [x] '+title,'## A\n\n📎 '+title,'## A\n> '+title])ck(denied(M('# R\n\n'+s),1),'non-source note/code/attachment or undeclared body');
ck(denied(M(source.replace('> 첫 줄','> ```js').replace('> 둘째 '+body,'> '+body+'\r\n> ```')),1,1),'quoted fence is not editable');
ck(denied(M('# R\n\n~~~txt\n## '+title+'\n~~~'),1),'tilde fenced fake heading');
ck(denied(M('# '+title),0),'H1 title link not extracted by parser');
ck(denied(M('# R\n\n## '+title+'\n\n## '+title),1),'ambiguous path');
const list=M('# R\n\n- '+title+'\n- other');ck(!denied(list,1,0,unlink),'simple list inline source');
ck(denied({...m,editable:false},1),'readonly');
console.log(`rawLinkPlansV03: ${count} PASS`);

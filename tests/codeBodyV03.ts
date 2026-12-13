import {buildModel,notesBag} from '../src/model';
import {verifyPlan} from '../src/edits';
import {planAppendNodeBody,planReplaceNodeBody} from '../src/nodeBodyPlans';
import {visibleCodeBlocks,codeBlockMarkdown,replaceVisibleCodeBlock} from '../src/codeBlocks';
import {splitNodeParts} from '@/editor/node-renderer/nodeBlocks';
import {codeRenderKey,renderLangOf} from '../src/emm-ui/code-render';
let count=0;const ok=(v:unknown,label:string)=>{count++;if(!v)throw Error(label);};
const body='Topic\n```\n\n```\ntext\n```js\nconst one = 1;  \n```\n|A|B|\n|---|---|\n|x|y|\n```html\n<b>한글</b>\n```\ntail';
const blocks=visibleCodeBlocks(body);ok(blocks.length===2,'empty fences excluded');ok(blocks[0].lang==='js','first visible language');ok(blocks[0].code.endsWith('  '),'spaces retained');ok(blocks[1].code==='<b>한글</b>','second visible code');
ok(JSON.stringify(blocks.map(b=>b.code))===JSON.stringify(splitNodeParts(body).filter(p=>p.kind==='code').map(p=>p.kind==='code'?p.code.join('\n'):'')),'same order as rendering');
const changed=replaceVisibleCodeBlock(body,1,'html','<b>수정</b>\n');ok(changed.startsWith(body.slice(0,body.indexOf('```html'))),'prefix byte preservation');ok(changed.endsWith('\n```\ntail'),'suffix retained');ok(changed.includes('<b>수정</b>\n\n```'),'trailing empty line retained');ok(visibleCodeBlocks(changed)[0].code===blocks[0].code,'other code unchanged');
for(const [lang,code]of [['js','```\nbad'],['a\nb','x'],['bad`lang','x'],['js',' '],['x'.repeat(101),'x'],['js','x'.repeat(100001)]]){let threw=false;try{codeBlockMarkdown(lang,code);}catch{threw=true;}ok(threw,'unsupported input refused');}
let absent=false;try{replaceVisibleCodeBlock(body,9,'js','x');}catch{absent=true;}ok(absent,'missing block refused');
for(const nl of ['\n','\r\n'])for(const index of [0,1,2]){
 const text=['# Root','> existing root note','','## Topic','> existing topic note','','- Child','  > existing child note','','## Untouched','','> kept',''].join(nl),m=buildModel(text,'QA')!,code=codeBlockMarkdown('javascript','// 한글\nconst value = 1;  '),plan=planAppendNodeBody(m,index,code);if('refuse'in plan)throw Error(plan.refuse);const v=verifyPlan(m,plan);if(!v.ok)throw Error('append verification');
 ok(plan.changes.every(c=>c.from===c.to),'append retains every original byte');ok(v.model.flat[index].node.text===m.flat[index].node.text+'\n'+code,'exact code insertion');ok(v.model.flat.length===m.flat.length,'node count stable');ok(JSON.stringify(notesBag(v.model))===JSON.stringify(notesBag(m)),'notes unchanged');ok(v.text.includes('## Untouched'+nl+nl+'> kept'),'unrelated text intact');ok(buildModel(v.text,'QA')!.flat[index].node.text===v.model.flat[index].node.text,'reopen');if(nl==='\r\n')ok(!/(?<!\r)\n/.test(v.text),'CRLF preserved');
 const next=replaceVisibleCodeBlock(v.model.flat[index].node.text,0,'mermaid','graph TD\n A[시작] --> B[끝]'),p2=planReplaceNodeBody(v.model,index,next);if('refuse'in p2)throw Error(p2.refuse);const r=verifyPlan(v.model,p2);ok(r.ok,'replacement verified');if(!r.ok)throw Error('replace');ok(JSON.stringify(notesBag(r.model))===JSON.stringify(notesBag(m)),'replacement preserves notes');ok(visibleCodeBlocks(r.model.flat[index].node.text)[0].lang==='mermaid','language changed');
}
ok(codeRenderKey('html','a')!==codeRenderKey('html','b'),'exact cache keys');ok(codeRenderKey('html','a')!==codeRenderKey('mermaid','a'),'language-specific cache');ok(renderLangOf('mmd')==='mermaid'&&renderLangOf('HTM')==='html'&&renderLangOf('javascript')===null,'preview language allowlist');
for(const literal of ['[literal](https://example.invalid/a)','![literal](https://example.invalid/a.png)','https://example.invalid/raw.png','C:\\work\\file  ','\\*literal\\*','\uE000EMM-CODE-0\uE001']){
 const m=buildModel('# Root\n## Topic\n','QA')!,block=codeBlockMarkdown('text',literal),p=planAppendNodeBody(m,1,block);if('refuse'in p)throw Error('literal refused');const v=verifyPlan(m,p);if(!v.ok)throw Error('literal verification');ok(v.model.flat[1].node.text==='Topic\n'+block,'literal code unchanged');ok(!(v.model.flat[1].node.links?.length||v.model.flat[1].node.images?.length),'code creates no links/images');
}
console.log('codeBodyV03: '+count+' checks passed');

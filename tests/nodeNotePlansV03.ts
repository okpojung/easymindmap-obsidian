import {buildModel,type Model} from '../src/model';
import {verifyPlan} from '../src/edits';
import {planNodeNote,verifyNodeNotePlan,readNodeNotes,type NodeNote,type NodeNoteAction} from '../src/nodeNotePlans';
let count=0;
function check(label:string,ok:boolean){if(!ok)throw Error(label); console.log('PASS '+label);count++;}
function M(s:string){const m=buildModel(s,'doc');if(!m)throw Error('bad fixture');return m;}
function plan(m:Model,i:number,a:NodeNoteAction){const p=planNodeNote(m,i,a);if('refuse' in p)throw Error(JSON.stringify(a)+' refused: '+p.refuse);return p;}
function edit(m:Model,i:number,a:NodeNoteAction){const r=verifyNodeNotePlan(m,plan(m,i,a));if(!r.ok)throw Error('verification');return r.model;}
const add=(note:NodeNote):NodeNoteAction=>({kind:'add',note});
const para=(text:string):NodeNote=>({type:'paragraph',text});
const deny=(m:Model,i:number,a:NodeNoteAction)=>'refuse' in planNodeNote(m,i,a);
const meta='```emm\nblocks: note\nfuture: abc  \nnodes:\n  Root > A:\n    color: teal\n    opaque: {"keep":1}  \n```';
const lines=['---','unknown: retain','---','# Root','',meta,'','## A','> body **bold**','> ```js','> bodyCode()','> ```','','> [!NOTE] memo  ','> continued','','*   [X]  task  ','','````md','```inner','# not a node','```','````','','| H1 | H2 |','|---|---|','| A | B |','','## A','','> sibling note',''];
const src=lines.join('\n').replaceAll('\n','\r\n'),m=M(src), i=1;
check('four official notes, semantic order, hidden declaration excluded',readNodeNotes(m,i)?.map(n=>n.type).join()==='paragraph,checklist,code_block,table' && readNodeNotes(m,0)?.length===0);
check('adjacent body fence not exposed as code note',m.flat[i].node.text.includes('bodyCode()') && readNodeNotes(m,i)?.[2].text.includes('# not a node')===true);
const c=edit(m,i,{kind:'check',index:1,checked:false});
check('only the marker byte changed; preserve case/spacing/trailing spaces elsewhere',c.text===src.replace('[X]','[ ]') && readNodeNotes(c,i)?.[1].checked===false);
const s=edit(c,i,{kind:'replace',index:0,note:para('[!WARNING] next\nsecond')});
check('callout replacement touches only the original callout',s.text===c.text.replace('> [!NOTE] memo  \r\n> continued','> [!WARNING] next\r\n> second'));
for(const n of [para('plain\nnext'),{type:'code_block',lang:'md',text:'```\n# nested\n```\n  keep spaces  '},{type:'table',text:'X | Y\none | two'},{type:'table',text:'X | Y\n:--- | ---:\none | two'},{type:'checklist',text:'new',checked:true}] as NodeNote[]){
 const a=edit(m,i,add(n)), ns=readNodeNotes(a,i)!;check('append '+n.type+' '+n.text.slice(0,4), ns.length===5 && ns[4].type===n.type && ns[4].text===n.text && ns[4].lang===n.lang && ns[4].checked===n.checked && a.text.includes(meta.replaceAll('\n','\r\n')) && !/(?<!\r)\n/.test(a.text));
}
const table:NodeNote={type:'table',text:'X | Y\na | b'};
const r=edit(m,i,{kind:'replace',index:1,note:table});
check('cross-type replace targets the same owner and ordinal',r.text===src.replace('*   [X]  task  ','| X | Y |\r\n|---|---|\r\n| a | b |') && readNodeNotes(r,i)?.[1].type==='table');
const moved=edit(m,i,{kind:'move',index:2,to:0});
const originalRaw=['> [!NOTE] memo  \r\n> continued','*   [X]  task  ','````md\r\n```inner\r\n# not a node\r\n```\r\n````'];
check('move preserves raw block bytes, nested fences, inter-note separators',moved.text===src.replace(originalRaw.join('\r\n\r\n'),[originalRaw[2],originalRaw[0],originalRaw[1]].join('\r\n\r\n')));
check('inverse move exactly restores original',edit(moved,i,{kind:'move',index:0,to:2}).text===src);
for(let k=0;k<4;k++){const d=edit(m,i,{kind:'delete',index:k});check('delete exact ordinal '+k,readNodeNotes(d,i)?.length===3 && JSON.stringify(readNodeNotes(d,i))===JSON.stringify(readNodeNotes(m,i)!.filter((_,j)=>j!==k)) && readNodeNotes(d,2)?.[0].text==='sibling note');}
const duplicate=M('# R\n\n## X\n\n> same\n\n## X\n\n> same');
check('same titles and equal notes use physical owner, not path or generated ID',edit(duplicate,2,{kind:'replace',index:0,note:para('second')}).text===duplicate.text.slice(0,-4)+'second');
const list=M('# R\n\n## List\n- Leaf\n\n  > [!NOTE] local\n\n  + [ ] item\n\n- Other\n');
check('canonically indented list note checkbox',edit(list,2,{kind:'check',index:1,checked:true}).text===list.text.replace('[ ]','[x]'));
check('append indented list paragraph',edit(list,2,add(para('added'))).text.includes('  + [ ] item\n\n  > added\n\n- Other'));
check('outdented callout readable but refusal to edit',(()=>{const o=M(list.text.replace('  >','>'));return readNodeNotes(o,2)?.[0].text.includes('local')===true && deny(o,2,{kind:'delete',index:0});})());
const virtual=M('---\nmeta: yes\n---\n\nroot paragraph\n\n- A\n');
check('virtual root notes readable; no invented title insertion',virtual.virtual && readNodeNotes(virtual,0)?.[0].text==='root paragraph' && deny(virtual,0,add(para('new'))));
const vrChild=M('- A\n\n  > list note\n');check('list child may not take a note owned by the virtual root',readNodeNotes(vrChild,0)?.[0].text==='list note' && deny(vrChild,1,{kind:'replace',index:0,note:para('changed')}));
const withBody=M('# R\n\n'+meta+'\n\n## X\n> body\n\n## Y');
check('add first note after adjacent body; never append to body',edit(withBody,1,add(para('new note'))).text===withBody.text.replace('> body','> body\n\n> new note'));
check('add root note after declaration, no front matter or plugin metadata invented',edit(withBody,0,add(para('at root'))).text===withBody.text.replace('```\n\n## X','```\n\n> at root\n\n## X'));
check('EOF without final newline preserved',edit(M('# R'),0,add(para('tail'))).text==='# R\n\n> tail');
const plain=M('# R\n\nregular root paragraph\n');check('plain paragraph semantics readable but unsafe rewrite refused',readNodeNotes(plain,0)?.[0].text==='regular root paragraph' && deny(plain,0,add(para('new'))));
for(const [name,n] of Object.entries({empty:para(''),blank:para('  '),trimmed:para(' leading'),multiCheck:{type:'checklist',checked:true,text:'a\n- [ ] b'},missingChecked:{type:'checklist',text:'x'},metaCode:{type:'code_block',lang:'EMM',text:'map: y'},rich:{type:'paragraph',text:'x',html:'<b>x</b>'},badLang:{type:'code_block',lang:'js\n```',text:'bad'},singleColumn:{type:'table',text:'a\nb'},ragged:{type:'table',text:'a | b\nc'},oversize:para('a'.repeat(100001))})) check('refuse non-representable '+name,deny(m,i,add(n as NodeNote)));
for(const [name,raw] of Object.entries({emptyFence:'```js\n```',unclosed:'```js\nexample',emptyQuote:'>',unsupportedTilde:'~~~js\nexample\n~~~',ambiguous:'> para\n\n<!-- unknown -->',badMode:meta.replace('blocks: note','blocks: node'),duplicateMode:meta.replace('blocks: note','blocks: note\nblocks: note')}))check('refuse ambiguous source '+name,deny(M('# R\n\n'+raw),0,add(para('new'))));
const across=M('# R\n\n> before\n\n'+meta+'\n\n> after');check('no moving notes across metadata',deny(across,0,{kind:'move',index:0,to:1}));
const merging=M('# R\n\n> first\n- [ ] separate\n> last');check('refuse replace when two neighboring quote notes would silently merge',deny(merging,0,{kind:'replace',index:1,note:para('mid')}));
check('refuse list code insertion (indentation would alter parser content)',deny(list,2,add({type:'code_block',text:'A'})));
for(const [name,a] of Object.entries({negative:{kind:'delete',index:-1},fraction:{kind:'move',index:1,to:1.5},wrongType:{kind:'check',index:0,checked:true},same:{kind:'move',index:2,to:2}}))check('refuse action '+name,deny(m,i,a as NodeNoteAction));
check('invalid owner is not a successful empty read',readNodeNotes(m,0.5)===null && deny(m,-1,add(para('bad'))));
check('host and source read-only refuse planning','refuse' in planNodeNote(m,i,add(para('x')),true) && deny({...m,editable:false},i,add(para('x'))));
const p=plan(m,i,add(para('needle'))), ok=verifyNodeNotePlan(m,p);
if(!ok.ok || !p.checkAfter)throw Error('fixture');
check('generic structural verifier not bypassed; add requires explicit content verification',!verifyPlan(m,p).ok && ok.ok);
check('verification enforces latest readonly and exact source snapshot',!verifyNodeNotePlan(m,p,true).ok && !verifyNodeNotePlan({...m,editable:false},p).ok && !verifyNodeNotePlan(M(src.replace('future: abc','future: latest')),p).ok);
for(const [name,s] of Object.entries({owner:'sibling note',body:'bodyCode()',style:'color: teal',metadata:'future: abc',title:'## A',eol:'\r\n',wrong:'needle'}))check('checkAfter rejects changed '+name,!p.checkAfter(M(ok.text.replace(s,'changed'))));
const swapped=M(ok.text);const left=swapped.flat[1].node.notes!,right=swapped.flat[2].node.notes!;[left[0],right[0]]=[right[0],left[0]];
check('equal global bag cannot hide ownership swap with identical title',!p.checkAfter(swapped));
const reordered=M(ok.text);reordered.flat[1].node.notes!.reverse();check('matching text cannot hide reordered parsed notes',!p.checkAfter(reordered));
const mutated=M(ok.text);mutated.flat[2].line--;check('missing physical anchor rejects',!p.checkAfter(mutated));
p.changes[0].to++;check('mutated or overlapping patch cannot verify',!verifyNodeNotePlan(m,p).ok);
console.log(`nodeNotePlansV03: ${count} passed`);

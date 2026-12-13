import {buildModel, type Model} from '../src/model';
import {verifyPlan} from '../src/edits';
import {readDeclaration} from '@emm/declaration';
import {planVariable, readVariables, VARIABLE_LIMITS as L, VARIABLE_TYPES, type VariableAction, type VariableDefinition} from '../src/variablePlans';

let count = 0;
function check(name: string, value: boolean) { if (!value) throw Error(name); console.log('PASS ' + name); count++; }
function model(s: string) { const m = buildModel(s, 'doc'); if (!m) throw Error('fixture'); return m; }
function read(m: Model) { const view = readVariables(m); if (!view.ok) throw Error(view.reason); return view; }
function plan(m: Model, a: VariableAction) { const p = planVariable(m, a); if ('refuse' in p) throw Error(`${a.kind}: ${p.refuse}/${p.reason}`); return p; }
function edit(m: Model, a: VariableAction) { const p = plan(m, a); const v = verifyPlan(m, p); if (!v.ok) throw Error('verify'); return v.model; }
function refused(m: Model, action: VariableAction, reason?: string) { const p = planVariable(m, action); return 'refuse' in p && (reason === undefined || p.reason === reason || p.refuse === reason); }
const v = (name: string, value = ''): VariableDefinition => ({name, type: 'text', value});
const add = (variable: VariableDefinition): VariableAction => ({kind: 'add', variable});
const del = (name: string): VariableAction => ({kind: 'delete', name});
const withRows = (s: string) => model('# R\n\n```emm\n' + s + '\n```\n\n## Child');
const field = 'obsidian-variables: ';
const raw = ['---','tags: [note]','---','# Root','','````emm','map: retained','blocks: note','future:','  obsidian-variables: opaque','nodes:','  Root > Branch:','    color: teal','    unknown: keep trailing  ','````','','## Branch','> [&등록] [&등록] `example [&code]`','','> [!NOTE] [&noteOnly]','','- Leaf `[&code]`','# Second [&미등록]',''].join('\r\n');
const root = model(raw), first: VariableDefinition = {name:'등록',type:'number',format:'#,##0',value:'12'};
const one = edit(root, add(first));
check('new field only, all other CRLF bytes and nested names untouched',one.text === raw.replace('\r\n````\r\n', '\r\n'+field+JSON.stringify([first])+'\r\n````\r\n'));
check('core does not claim the plugin field', JSON.stringify(readDeclaration(raw)) === JSON.stringify(readDeclaration(one.text)));
check('model, styles and original text unchanged',root.text === raw && root.styles.get('Root > Branch')?.color === 'teal' && one.styles.get('Root > Branch')?.color === 'teal');
const form: VariableDefinition = {name:'계산',type:'formula',value:'=SUM(등록, 등록, 2e3, "등록", "a""b", 1)'};
const two = edit(one, add(form));
const use = read(two).usage;
check('across all centers, once per node and once per referring formula',use.get('등록')?.nodes === 1 && use.get('등록')?.formulas.join() === '계산' && use.get('미등록')?.nodes === 1);
check('notes, inline code, quoted strings and exponent not references',!['noteOnly','code','e3','SUM','a','b'].some(k => use.has(k)));
check('ordinary delete of used variable refused',refused(two, del('등록'),'in-use'));
check('ordinary rename of used variable refused',refused(two,{kind:'edit',name:'등록',variable:v('새이름')},'in-use'));
const changed = edit(two, {kind:'edit',name:'등록',variable:v('등록','quotes " # []\r\n```\n\u2028\u2029\\')});
check('used value and type can change; multiline content stays one physical JSON line',read(changed).variables[0].value?.includes('\r\n```\n') === true && changed.lines.length === two.lines.length && !changed.text.includes('\u2028'));
const moved = edit(changed,{kind:'move',name:'계산',to:0});
check('move uses final index and preserves definitions',read(moved).variables.map(x=>x.name).join() === '계산,등록' && read(moved).variables[1].value === read(changed).variables[0].value);
const renamed = edit(moved,{kind:'edit',name:'계산',variable:{...form,name:'합계'}});
check('rename of unused name keeps its position',read(renamed).variables.map(x=>x.name).join() === '합계,등록');
check('delete of unused definition',read(edit(renamed,del('합계'))).variables.length === 1);
const onlyFormula = edit(edit(withRows('template: TR'),add(v('원가'))),add({...form,value:'=원가 + "원가"'}));
check('formula dependency alone blocks delete', refused(onlyFormula,del('원가'),'in-use'));
check('string literal alone is not a dependency',!refused(edit(onlyFormula,{kind:'edit',name:'계산',variable:{...form,value:'="원가"'}}),del('원가')));
const comment = withRows('map: test\n'+field+'\t'+JSON.stringify([v('a',' ] # [ ')])+'  # keep [ ] extra\t');
check('editing last definition preserves inline comment, key whitespace and empty list',edit(comment,del('a')).text === comment.text.replace(JSON.stringify([v('a',' ] # [ ')]),'[]'));
for (const type of VARIABLE_TYPES) check('type '+type,read(edit(root,add({name:'v',type}))).variables[0].type === type);
for (const [label,json] of Object.entries({malformed:'[',object:'{}',duplicate:'[{"name":"a","n\\u0061me":"b","type":"text"}]',proto:'[{"name":"a","type":"text","__pr\\u006fto__":0}]',constructor:'[{"constructor":7}]',future:'[{"name":"a","type":"text","future":1}]',nested:'[{"name":"a","type":"text","value":{}}]',wrongType:'[{"name":"a","type":"future"}]',duplicates:JSON.stringify([v('Alpha'),v('ALPHA')]),overflow:JSON.stringify(Array.from({length:L.items+1},(_,i)=>v('v'+i))),oversizeUtf8:JSON.stringify(Array.from({length:4},(_,i)=>v('v'+i,'한'.repeat(L.value)))),multiline:'[\n  ]',junk:'[] junk',child:'[]\n  extra: 1'})) {
  const m = withRows(field+json); check('reject stored '+label,!readVariables(m).ok && refused(m,add(v('newVar'))));
}
for (const [label,s] of Object.entries({duplicate:field+'[]\n'+field+'[]',quoted:field+'[]\n"obsidian-variables": []',escapedQuoted:'"obsidian-vari\\u0061bles": []',indented:'  '+field+'[]'})) check('reject ambiguous '+label,refused(withRows(s),add(v('x'))));
for (const [label,m] of Object.entries({none:model('# No declaration'),unterminated:model('# Root\n\n```emm\nmap: x'),multiple:model(raw+'\r\n```emm\r\n```')})) check('refuse '+label,refused(m,add(v('a'))));
for (const key of ['__proto__','constructor','prototype','Sum','FALSE','9x',' x','a/b','a'.repeat(L.name+1)]) check('reject name '+key.slice(0,12),refused(root,add(v(key))));
for (const [label,a] of Object.entries({duplicate:add(v('등록')),badFormat:add({...v('v'),format:'a'.repeat(L.format+1)}),badValue:add(v('v','a'.repeat(L.value+1))),proto:add(Object.assign(Object.create({bad:1}),v('x'))),accessor:add(Object.defineProperty(v('x'),'value',{get:()=>{throw Error('getter should not run');}})),missing:del('missing'),moveFraction:{kind:'move',name:'등록',to:0.5},movePast:{kind:'move',name:'등록',to:1},sameMove:{kind:'move',name:'등록',to:0}})) check('refuse action '+label,refused(one,a as VariableAction));
check('host readonly rejects', 'refuse' in planVariable(root,add(v('x')),true));
check('uneditable source rejects',refused({...root,editable:false},add(v('x')),'readonly'));
const p = plan(root,add(first));
check('checkAfter rejects changed note, style, declaration, line ending, or payload', ['[!NOTE]','teal','map: retained','\r\n','"12"'].every(s=>!p.checkAfter!(model(one.text.replace(s,s==='\r\n'?'\n':'changed')))));
check('stale plan rejected on freshly read input',!verifyPlan(model(raw.replace('retained','modified')),p).ok);
const example = model('# Root\n\n````md\n```emm\n'+field+'[]\n```\n````\n\n```emm\nmap: ok\n```');
check('example fence remains untouched', edit(example,add(v('a'))).text.startsWith(example.text.slice(0,example.text.lastIndexOf('```emm'))));
const unsafeTilde = model('# Root\n\n~~~emm\nmap: ok\n~~~');
check('refuse edits when body parser sees declaration content as regular notes', refused(unsafeTilde,add(v('a'))));
console.log(`variablePlansV03: ${count} passed`);

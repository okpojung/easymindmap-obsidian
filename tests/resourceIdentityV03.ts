import {buildModel, type Model} from '../src/model';
import {planDelete, planAttachStyle, planRename, planMove, planFollowRenames, renameKeys, verifyPlan, type PlanResult} from '../src/edits';

let pass = 0, fail = 0;
function check(name: string, ok: boolean) {
  if (ok) pass++; else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`);
}
const M = (text: string) => buildModel(text, 'doc')!;
const idx = (m: Model, path: string) => m.flat.find(f => f.path === path)!.idx;
const apply = (m: Model, p: PlanResult) => {
  if ('refuse' in p) throw Error('unexpected refusal: ' + p.refuse);
  const v = verifyPlan(m, p); if (!v.ok) throw Error('unexpected verification failure');
  return v.model;
};
const deny = (p: PlanResult | null) => !!p && 'refuse' in p && p.refuse === 'verify';
const key = (p: string, v: string) => `  ${p}:\n    future-property: ${v}`;
const make = (nodes: string, blocks: string[], nl = '\r\n') =>
  ('# R\n\n```emm\nmap: abc\nnodes:\n' + blocks.join('\n') + '\nother: untouched\n```\n\n' + nodes + '\n').replace(/\n/g, nl);
const raw = '  "R > A"  :  \n    color: teal\n    icon: star\n    # comment  \n    obsidian-resources: {"tags":["A","B"],"links":[]}\n\n    future: keep  ';
const renameSource = make('## A\n- K\n\n## B\n\n> note', [raw, key('R > A > K','child'),key('R > B','other')]);
for (const [title, resolved] of [['Renamed','Renamed'], ['[New](https://example.test/)','New']]) {
  const m = M(renameSource), p = planRename(m, idx(m,'R > A'), title), after = apply(m,p);
  const expected = renameSource.replace('"R > A"',`"R > ${resolved}"`).replace('R > A > K:',`R > ${resolved} > K:`).replace('## A\r\n',`## ${title}\r\n`);
  check(`rename ${title}: exact bytes including comments, unknown JSON and CRLF`, after.text === expected);
  check(`rename ${title}: reparsed owner + descendant`, after.styles.get(`R > ${resolved}`)?.icon === 'star' && after.styles.get(`R > ${resolved}`)?.color === 'teal' && after.styles.has(`R > ${resolved} > K`) && !after.styles.has('R > A'));
  if (!('refuse' in p)) {
    check(`rename ${title}: rebound raw block rejected`, p.checkAfter?.(M(expected.replace(`R > ${resolved} > K:`, 'R > B > K:'))) === false);
    check(`rename ${title}: changed payload rejected`, p.checkAfter?.(M(expected.replace('future: keep','future: lost'))) === false);
  }
}
const tree = '## A\n- K\n  - Leaf\n\n## B\n- K\n\n## C';
for (const [from,to] of [['A','C'],['B','A']] as const) {
  const nodes = from === 'B' ? tree.replace('## A\n- K\n  - Leaf','## A\n- Unrelated') : tree;
  const blocks = [key(`R > ${from} > K`,'src'),key('R > C','unrelated')];
  if (from === 'A') blocks.push(key('R > A > K > Leaf','descendant'));
  const text = make(nodes,blocks), m = M(text);
  const after = apply(m,planMove(m,idx(m,`R > ${from} > K`),idx(m,`R > ${to}`)));
  check(`move ${from}->${to}: only metadata addresses changed inside fence`, after.text.split('```\r\n')[0] === text.split('```\r\n')[0].replaceAll(`R > ${from} > K`,`R > ${to} > K`));
  check(`move ${from}->${to}: unique owner`, after.flat.filter(f=>f.path === `R > ${to} > K`).length === 1 && !after.styles.has(`R > ${from} > K`));
}
// A duplicate visible title alone is legal Markdown; it is not a unique metadata address.
for (const action of ['rename','move']) for (const source of [false,true]) for (const target of [false,true]) {
  const r = action === 'rename', src = r?'R > A':'R > A > K', dest = r?'R > B':'R > B > K';
  const blocks = [key('R','unrelated')];
  if(source) blocks.push(key(src,'alpha')); if(target) blocks.push(key(dest,'bravo'));
  const m = M(make(r?'## A\n\n## B':tree,blocks));
  const p = r?planRename(m,idx(m,src),'B'):planMove(m,idx(m,src),idx(m,'R > B'));
  check(`${action} duplicate, source=${source} target=${target}`, source || target ? deny(p) : apply(m,p).flat.filter(f=>f.path===dest).length === 2);
}
const dup = M(make('## A\n\n## A',[key('R > A','ambiguous')]));
check('already ambiguous source refused', deny(planRename(dup,1,'Unique')));
const orphan = M(make('## A',[key('R > New','orphan')]));
check('orphan cannot become owned even if source has no style', deny(planRename(orphan,1,'New')));
const dupeKeys = M(make('## A',[key('R > A','one'),key('"R > A"','two')]));
check('duplicate raw keys of same decoded name refused', deny(planRename(dupeKeys,1,'New')));
const inherited = M(make('## A\n- Leaf\n\n## B\n- Leaf',[key('R > A > Leaf','child')]));
check('descendant-only metadata cannot gain another owner',deny(planRename(inherited,1,'B')));
for (const reverse of [false,true]) {
  const keys = ['R > A','R > New']; if(reverse) keys.reverse();
  check('renameKeys explicitly refuses collision, order '+keys[0],renameKeys(new Map(keys.map(k=>[k,{}])), 'R > A','R > New')===false);
}
const base = M(renameSource);
const now = M(renameSource.replace('## A\r\n','## [Display](https://example.test/)\r\n'));
const followed = planFollowRenames(base,now);
check('editor rename follows normalized source and descendant',!!followed && apply(now,followed).styles.has('R > Display > K'));
check('editor rename to occupied address refused',deny(planFollowRenames(base,M(renameSource.replace('## A\r\n','## B\r\n')))));
check('invalid rename index refused','refuse' in planRename(base,-1,'Bad'));
check('invalid move index refused','refuse' in planMove(base,1,0.5));
const mixed = M(renameSource.replace('## A\r\n','## A\n'));
check('mixed EOL move must not normalize untouched bytes', deny(planMove(mixed,idx(mixed,'R > A > K'),idx(mixed,'R > B'))));
check('mixed EOL rename preserves exact bytes',apply(mixed,planRename(mixed,1,'Fresh')).text === mixed.text.replace('## A\n','## Fresh\n').replace('"R > A"','"R > Fresh"').replace('R > A > K:', 'R > Fresh > K:'));
const occupied=M(make('## A',[key('lost','orphan-value'),key('R > A','dest-value')]));
check('attach never merges two raw blocks',deny(planAttachStyle(occupied,1,'lost')));
const free=M(make('## A',[key('lost','source')+'\n    # keep\n    future: untouched']));
check('attach to empty target changes only key',apply(free,planAttachStyle(free,1,'lost')).text===free.text.replace('  lost:', '  R > A:'));
const dd=M(make('## A\n- X\n\n## A\n- X',[key('R > A > X','shared')]));
for(const n of dd.flat.filter(f=>f.path==='R > A')) check('ambiguous child block prevents deletion '+n.idx,deny(planDelete(dd,n.idx)));
const distinct=M(make('## A\n- X\n\n## A\n- Y',[key('R > A > Y','survivor'),key('R > A > Orphan','orphan')]));
const del=planDelete(distinct,1), survived=apply(distinct,del);
check('same-name deletion preserves proven surviving child and orphan',survived.styles.size===2 && survived.styles.has('R > A > Y') && survived.styles.has('R > A > Orphan'));
check('delete checkAfter rejects changed survivor', !('refuse' in del) && del.checkAfter?.(M(survived.text.replace('survivor','altered')))===false);
const dmeta=M(make('## A\n\n## B',[key('R > A','remove'),key('R > B','keep')])), okdel=apply(dmeta,planDelete(dmeta,1));
check('delete removes only uniquely owned metadata',okdel.styles.size===1 && okdel.styles.has('R > B') && !okdel.text.includes('remove'));
const unsafe=M('# R\n\n## Dest\n- One\n\n## Source\n- Moved\n\n> [!NOTE] belongs to Moved\n\n## End\n');
{
  const original=unsafe.text, src='R > Source > Moved', dst='R > Dest > Moved';
  const result=apply(unsafe,planMove(unsafe,idx(unsafe,src),idx(unsafe,'R > Dest')));
  const expected=original.replace('- Moved\n\n> [!NOTE] belongs to Moved\n','')
    .replace('- One\n','- One\n- Moved\n\n  > [!NOTE] belongs to Moved\n');
  check('move preserves raw bytes outside the item and its callout',unsafe.text===original && result.text===expected);
  const noteData=(m:Model,path:string)=>(m.flat[idx(m,path)].node.notes??[]).map(n=>[n.type,n.text]);
  const content=[['paragraph','[!NOTE] belongs to Moved']];
  check('same item owns the same note before and after moving',JSON.stringify(noteData(unsafe,src))===JSON.stringify(content) && JSON.stringify(noteData(result,dst))===JSON.stringify(content));
  check('old parent has no residual callout',noteData(result,'R > Source').length===0);
  const others=(m:Model,path:string)=>m.flat.filter(f=>f.path!==path).map(f=>[f.path,noteData(m,f.path)]);
  check('other nodes retain order, paths and notes',JSON.stringify(others(unsafe,src))===JSON.stringify(others(result,dst)));
}
const commented=M(make('## A',[key('R','first'),'#keep this raw',key('R > A','after comment')]));
check('readStyles reaches following entry past column zero comment',commented.styles.get('R > A')?._source?.lines.includes('    future-property: after comment')===true);
check('raw section comment survives path rekey',apply(commented,planRename(commented,1,'Z')).text===commented.text.replace('R > A:','R > Z:').replace('## A','## Z'));
const exactMoveFixture="# 프로젝트 계획\n\n## 1단계 기획\n- 요구사항 조사\n- 경쟁사 분석\n  - [[Mappy]] 비교\n\n## 2단계 개발\n- 화면 만들기\n\n> [!NOTE] 메모\n> 콜아웃은 그대로\n\n## 3단계 공개\n";
for (const nl of ['\n','\r\n']) {
  const text=exactMoveFixture.replaceAll('\n',nl), m=M(text), before='프로젝트 계획 > 2단계 개발 > 화면 만들기', dest='프로젝트 계획 > 1단계 기획';
  const p=planMove(m,idx(m,before),idx(m,dest)), after=apply(m,p);
  const body=['> [!NOTE] 메모','> 콜아웃은 그대로'].join(nl);
  const actual=after.flat[idx(after,dest+' > 화면 만들기')];
  check('whole callout moves with leaf '+JSON.stringify(nl),after.text===text.replace('- 화면 만들기'+nl+nl+body+nl,'').replace('  - [[Mappy]] 비교'+nl,'  - [[Mappy]] 비교'+nl+'- 화면 만들기'+nl+nl+'  '+body.replace(nl,nl+'  ')+nl));
  check('type text and owner preserved '+JSON.stringify(nl), actual.node.notes?.length===1 && actual.node.notes[0].type==='paragraph' && actual.node.notes[0].text==='[!NOTE] 메모\n콜아웃은 그대로' && !(after.flat[idx(after,'프로젝트 계획 > 2단계 개발')].node.notes?.length));
  const torn=text.replace('  - [[Mappy]] 비교'+nl,'  - [[Mappy]] 비교'+nl+'- 화면 만들기'+nl).replace('## 2단계 개발'+nl+'- 화면 만들기'+nl,'## 2단계 개발'+nl);
  check('old detached-callout candidate rejected '+JSON.stringify(nl),!('refuse' in p) && !verifyPlan(m,{...p,changes:[{from:0,to:m.text.length,insert:torn}]}).ok);
}
const many=M(unsafe.text.replace('belongs to Moved','belongs to Moved\n\n> [!TIP] another'));
check('ambiguous multiple trailing notes still refused',deny(planMove(many,idx(many,'R > Source > Moved'),idx(many,'R > Dest'))));
console.log(`resourceIdentityV03: ${pass} PASS, ${fail} FAIL`); if (fail) throw Error('Resource identity regressions');

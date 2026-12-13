import {buildModel} from '../src/model';
import {planAppendNodeBody} from '../src/nodeBodyPlans';
import {verifyPlan} from '../src/edits';
import {layoutModel} from '../src/render';
import {PREFERENCE_LAYOUTS} from '../src/preferences';
import {layoutRichBlocks} from '../src/richBlocks';
import {parseMdTables} from '../vendor/emm-ui/editor/node-renderer/mdTable';
import {buildMdTable,replaceMdTable} from '../vendor/emm-ui/editor/node-renderer/TableDialog';
let count=0;const ok=(v:unknown,msg:string)=>{count++;if(!v)throw Error(msg);};
const body='Before\n| A | B |\n|---|---|\n| x | y |\nAfter table\n```js\nconst x = 1;\n```\nBetween\n| C | D |\n|---|---|\n| z | q |\n```text\nlast code\n```\nLast';
for(const layout of PREFERENCE_LAYOUTS.filter(x=>x!=='kanban')){
 const before=buildModel('# Root\n## Topic\n- Child\n','QA')!,p=planAppendNodeBody(before,1,body);if('refuse'in p)throw Error(p.refuse);const v=verifyPlan(before,p);if(!v.ok)throw Error('body');const node=layoutModel(v.model,layout)[1];const rich=layoutRichBlocks(node,node._lines!.length,node._fontSize!,node._lineHeight!)!;
 ok(rich.blocks.length===4,'all blocks');ok(rich.blocks.map(b=>b.kind).join(',')==='table,code,table,code','original order');ok(rich.blocks.map(b=>b.ordinal).join(',')==='0,0,1,1','type indices');
 ok(rich.height<=node.h,'blocks fit measured height');ok(rich.blocks.every((b,i)=>!i||b.top>=rich.blocks[i-1].top+rich.blocks[i-1].blockH),'blocks never overlap');ok(rich.lineTops.every((y,i)=>!i||y>rich.lineTops[i-1]),'text positions ordered');
 ok(rich.blocks[0].top>rich.lineTops[1]&&rich.blocks[0].top<rich.lineTops[2],'first table between original text lines');
}
const replacement=buildMdTable(['E','F'],[['changed','safe']]);const changed=replaceMdTable(body,replacement,1),tables=parseMdTables(changed);ok(tables.length===2&&tables[0].headers[0]==='A'&&tables[1].headers[0]==='E','only selected table replaced');ok(changed.includes('const x = 1;')&&changed.includes('last code'),'code remains untouched');
console.log('richBlocksV03: '+count+' checks passed');

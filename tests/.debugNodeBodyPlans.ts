// Preserve ordinary Markdown. Rich node body uses EMM's existing blocks: note
// declaration + adjacent quote syntax, not an opaque sidecar or regenerated file.
import {buildModel,applyChanges,lineEnd,signature,sigOf,type Model,type Change} from '../src/model';
import {verifyPlan,type PlanResult} from '../src/edits';
const noteIdentity=(m:Model)=>JSON.stringify(m.flat.map(f=>(f.node.notes??[]).filter(n=>!(n.type==='code_block'&&n.lang?.toLowerCase()==='emm')).map(n=>[n.type,n.text,n.lang??null,n.checked??null,(n as {html?:string}).html??null])));
export function planAppendNodeBody(m:Model,index:number,markdown:string):PlanResult {
 if(!m.editable)return {refuse:'readonly'};
 const node=m.flat[index],root=m.flat.find(f=>f.parent<0&&f.kind==='heading');
 if(!node||!root||node.line<0||!['heading','list'].includes(node.kind))return {refuse:'kind'};
 if(typeof markdown!=='string'||!markdown.trim()||markdown.length>100000||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u2028\u2029]/.test(markdown))return {refuse:'kind'};
 const body=markdown.replace(/\r\n?/g,'\n').trimEnd();
 const declaration=m.emm;
 if(declaration&&declaration.close<0)return {refuse:'verify'};
 const blockRows=declaration?m.lines.slice(declaration.open+1,declaration.close):[];
 const modes=blockRows.filter(line=>/^blocks:/.test(line));
 if(modes.length>1||modes.some(line=>!/^blocks:\s*['"]?note['"]?\s*(?:#.*)?$/.test(line)))return {refuse:'kind'};
 const enabled=modes.length===1;
 const changes:Change[]=[];
 const insert=(at:number,value:string)=>{const prior=changes.find(c=>c.from===at&&c.to===at);if(prior)prior.insert+=value;else changes.push({from:at,to:at,insert:value});};
 let last=node.line;
 if(enabled)while(last+1<m.lines.length&&/^\s*>/.test(m.lines[last+1]))last++;
 const pad=node.kind==='list'?node.indent+' '.repeat(node.marker.length+1):'';
 insert(lineEnd(m,last),m.nl+body.split('\n').map(line=>pad+'> '+line).join(m.nl));
 if(!enabled){
  // Existing adjacent quotations remain notes, even after enabling the standard
  // declaration. Add a separator only; never rewrite their text or ownership.
  for(const f of m.flat)if(f.line>=0&&/^\s*>/.test(m.lines[f.line+1]??''))insert(m.lineStart[f.line+1],m.nl);
  if(declaration)insert(m.lineStart[declaration.open+1],'blocks: note'+m.nl);
  else insert(lineEnd(m,root.line),m.nl+m.nl+'```emm'+m.nl+'blocks: note'+m.nl+'```'+m.nl);
 }
 const expect=signature(m);expect[index]=sigOf(node.depth,{text:node.node.text+'\n'+body});
 const notes=noteIdentity(m);
 const p={changes,expect,expectStyles:m.styles,focus:{kind:'path' as const,path:node.path},checkAfter:(after:Model)=>noteIdentity(after)===notes};
 const actual=buildModel(applyChanges(m.text,p.changes),m.title)!;console.log(JSON.stringify({expected:p.expect,actual:signature(actual),beforeNotes:notes,afterNotes:noteIdentity(actual),text:actual.text}));return p;
}

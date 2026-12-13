import {applyChanges,signature,type Model,type Change,type FlatNode} from './model';
import {verifyPlan,type Plan,type PlanResult} from './edits';
import {preservesOpaqueConnectors} from './opaqueConnectors';

// These are source-owned payloads, not renderer projections. Parser IDs are local
// to a parse. Compare each survivor in order, not a document-wide bag of notes.
function payload(f:FlatNode){
  const strip=<T extends {id:string}>({id,...v}:T)=>v;
  return JSON.stringify([f.path,f.kind,f.level,f.node.text,f.node.notes?.map(strip),f.node.links?.map(strip),f.node.attachments?.map(strip)]);
}
/** Delete only disjoint Markdown subtrees. Never construct intermediate documents or
 * rewrite a metadata record on the assumption that it belongs to a deleted node. */
export function planDeleteSelection(m:Model,indices:readonly number[]):PlanResult {
  if(!m.editable)return {refuse:'readonly'};
  const selected=new Set(indices);
  if(!selected.size||[...selected].some(i=>!Number.isInteger(i)||!m.flat[i]))return {refuse:'kind'};
  if([...selected].some(i=>m.flat[i].parent<0))return {refuse:'root'};
  const gone=new Set<number>(),changes:Change[]=[],keep:number[]=[];
  for(const f of m.flat){
    if(!selected.has(f.idx)&&!gone.has(f.parent)){keep.push(f.idx);continue;}
    gone.add(f.idx);
    if(m.styles.has(f.path))return {refuse:'verify'}; // includes UUID, resources and opaque fields
    if(gone.has(f.parent))continue;
    if(f.line<0||!['heading','list'].includes(f.kind)||f.end<f.line)return {refuse:'kind'};
    const from=m.lineStart[f.line],to=m.lineStart[f.end+1]??m.text.length;
    if(from>=to||(changes.length&&from<changes[changes.length-1].to))return {refuse:'verify'};
    const block=m.text.slice(from,to);
    if(/^\s*(?:`{3,}|~{3,})emm\b/im.test(block)||m.emm&&f.line<=m.emm.close&&f.end>=m.emm.open)return {refuse:'verify'};
    changes.push({from,to,insert:''});
  }
  const text=applyChanges(m.text,changes);
  if(!preservesOpaqueConnectors(m.text,text))return {refuse:'verify'};
  const before=signature(m),owners=keep.map(i=>payload(m.flat[i])),styles=JSON.stringify([...m.styles]);
  const plan:Plan={changes,expect:keep.map(i=>before[i]),expectStyles:m.styles,removed:changes.map(c=>m.text.slice(c.from,c.to)).join('\n'),
    checkAfter:a=>a.editable&&a.text===text&&a.flat.length===owners.length&&a.flat.every((f,i)=>payload(f)===owners[i])&&JSON.stringify([...a.styles])===styles};
  return verifyPlan(m,plan).ok?plan:{refuse:'verify'};
}

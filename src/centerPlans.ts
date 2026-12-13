// Center operations on a single buildModel snapshot. No renderer IDs, layout
// coordinates, serialization, store calls or filesystem writes. All offsets in a
// returned Plan refer to m.text; the host must still CAS that exact source.
import {applyChanges, buildModel, noteSource, pathSegment, sigOf, type Model, type FlatNode, type Change} from './model';
import {verifyPlan, type Plan, type Refusal} from './edits';
import {readStyles,type NodeStyle} from './emmBlock';
import {readNodeIdentities} from './nodeIdentity';
import {planAddCenter as appendCenter} from './extendedEdits';

export type CenterAction={kind:'add';title:string}|{kind:'promote'|'merge';index:number};
export type CenterPlanResult=Plan|{refuse:Refusal;reason:string};
class Unsupported extends Error {constructor(readonly refuse:Refusal,reason:string){super(reason);}}
function deny(reason:string,refuse:Refusal='verify'):never{throw new Unsupported(refuse,reason);}
function payload(f:FlatNode){const n=f.node;return JSON.stringify([n.text,n.tag,n.tags,n.links?.map(({id,...x})=>x),n.attachments?.map(({id,...x})=>x),n.image,n.images,
  (n.notes??[]).filter(x=>!(x.type==='code_block'&&x.lang?.toLowerCase()==='emm')).map(({id,...x})=>x)]);}
function identity(m:Model){if(!m.emm)return new Map<number,string>();const r=readNodeIdentities(m);if(!r.ok)deny(r.reason);return r.byIndex;}
function run(m:Model,action:CenterAction,readOnly:boolean):CenterPlanResult {
  if(readOnly||!m.editable)deny('not-editable','readonly');if(m.virtual||!m.flat.length)deny('virtual-root','root');
  if(!['add','promote','merge'].includes(action.kind))deny('unknown-action','kind');
  const nodes=m.flat,n=nodes.length,paths=new Set<string>();
  for(const f of nodes){if(f.kind!=='heading'||f.line<0||f.level!==f.depth+1||!/^#{1,6}(?:\s|$)/.test(m.lines[f.line]))deny('requires-contiguous-atx-headings','kind');
    if(!f.path||paths.has(f.path))deny('ambiguous-source-path');paths.add(f.path);}
  const oldIds=identity(m);
  const parents=nodes.map(f=>f.parent),order=nodes.map(f=>f.idx),depths=nodes.map(f=>f.depth),newPaths:string[]=[];
  const patches:Change[]=[],styles=new Map<string,NodeStyle>();
  let move:{from:number;to:number;at:number}|undefined, focus:number, newText:string|undefined;
  if(action.kind==='add'){
    const add=appendCenter(m,action.title);if('refuse' in add)deny('cannot-append-heading',add.refuse);
    patches.push(...add.changes);const probe=buildModel(applyChanges(m.text,patches),m.title);if(!probe||probe.flat.length!==n+1)deny('new-center-not-recognized');
    focus=n;newText=probe.flat[n].node.text;order.push(n);parents.push(-1);depths.push(0);
  }else{
    const i=action.index,f=nodes[i];if(!Number.isInteger(i)||!f)deny('invalid-selection','kind');focus=i;
    if(action.kind==='promote'&&f.depth!==1)deny('not-a-level-one-branch','kind');
    if(action.kind==='merge'&&(f.parent!==-1||nodes.filter(x=>x.parent<0).length<2))deny('select-one-of-multiple-centers','kind');
    let j=i+1;while(j<n&&nodes[j].depth>f.depth)j++;
    const from=m.lineStart[f.line],to=j===n?m.text.length:m.lineStart[nodes[j].line];
    const at=action.kind==='promote'?m.text.length:m.lineStart[nodes[0].line];
    if(at!==from && at!==to)move={from,to,at};
    const block=order.splice(i,j-i);
    if(action.kind==='promote'){order.push(...block);parents[i]=-1;for(const k of block)depths[k]--;}
    else {order.unshift(...block);for(let k=0;k<n;k++)if(k<i||k>=j){if(parents[k]===-1)parents[k]=i;depths[k]++;}}
    for(const k of order){const g=nodes[k],level=depths[k]+1;if(level>6)deny('would-exceed-heading-level-six','depth');if(level!==g.level){const at=m.lineStart[g.line];patches.push({from:at,to:at+g.level,insert:'#'.repeat(level)});}}
  }
  const destinations=new Map<string,string>(),newOwners=new Set<string>();
  for(const k of order){const seg=pathSegment(k===n?newText!:nodes[k].node.text);if(!seg)deny('empty-path-segment');const path=parents[k]<0?seg:newPaths[parents[k]]+' > '+seg;
    if(newOwners.has(path))deny('colliding-destination-path');newOwners.add(path);newPaths[k]=path;if(k<n)destinations.set(nodes[k].path,path);}
  // readNodeIdentities has already validated each physical nodes: header and
  // its boundaries (including unknown properties). Patch only its key token.
  if(m.emm){const section=readStyles(m.lines,m.emm).section;let line=(section?.[0]??-1)+1;
    for(const [path,st] of m.styles){const s=st._source,next=destinations.get(path)??path;if(!s||!section||styles.has(next)||(!destinations.has(path)&&newOwners.has(path)))deny('ambiguous-metadata-owner');
      line+=s.prefix?.length??0;const header=/^ {2}(\S.*?)([ \t]*:[ \t]*)$/.exec(s.keyLine);
      if(!header||m.lines[line]!==s.keyLine)deny('ambiguous-path-header');
      if(next!==path){const from=m.lineStart[line]+2;patches.push({from,to:from+header[1].length,insert:JSON.stringify(next)});}
      line+=1+s.lines.length;styles.set(next,st);
    }
  }
  // A declaration may itself be inside a moved source range. Its fence,
  // global settings/variables, comments and opaque data must survive verbatim;
  // the only permitted differences here are the validated path-key edits.
  const declaration=(model:Model)=>{const b=model.emm;if(!b)return null;const from=model.lineStart[b.open],to=model.lineStart[b.close]+model.lines[b.close].length;return {from,to,text:model.text.slice(from,to)};};
  const decl=declaration(m);
  const expectedDeclaration=decl?applyChanges(decl.text,patches.filter(p=>p.from>=decl.from&&p.to<=decl.to).map(p=>({...p,from:p.from-decl.from,to:p.to-decl.from}))):undefined;
  let changes=patches;
  if(move){const {from,to,at}=move,local:Change[]=[],other:Change[]=[];
    for(const c of patches){if(c.from>=from&&c.to<=to)local.push({...c,from:c.from-from,to:c.to-from});else other.push(c);}
    let chunk=applyChanges(m.text.slice(from,to),local);
    if(at===m.text.length&&!m.text.endsWith('\n'))chunk=m.nl+chunk;
    if(at<m.text.length&&!chunk.endsWith('\n'))chunk+=m.nl;
    const together=other.find(p=>p.from===at);
    if(together)together.insert=chunk+together.insert;else other.push({from:at,to:at,insert:chunk});
    other.push({from,to,insert:''});changes=other;
  }
  changes.sort((a,b)=>a.from-b.from);const finalText=applyChanges(m.text,changes);
  const expect=order.map(k=>sigOf(depths[k],k===n?{text:newText!}:nodes[k].node));
  const checkAfter=(a:Model)=>{
    if(a.text!==finalText||!a.editable||a.virtual||a.flat.length!==order.length||a.styles.size!==styles.size||!!a.emm!==!!m.emm)return false;
    if(declaration(a)?.text!==expectedDeclaration)return false;
    const ids=identity(a);if(ids.size!==oldIds.size)return false;
    for(let i=0;i<order.length;i++){const k=order[i],g=a.flat[i];if(g.kind!=='heading'||g.depth!==depths[k]||g.path!==newPaths[k]||(g.parent<0?-1:order[g.parent])!==parents[k])return false;
      if(k<n){const f=nodes[k];if(payload(g)!==payload(f)||ids.get(i)!==oldIds.get(k)||noteSource(m,f)!==noteSource(a,g))return false;
        if(m.lines[f.line].slice(f.level)!==a.lines[g.line].slice(g.level))return false;}
    }
    for(const [path,s] of styles){const actual=a.styles.get(path)?._source,old=s._source!;if(!actual||JSON.stringify([actual.prefix,actual.lines])!==JSON.stringify([old.prefix,old.lines]))return false;}
    return true;
  };
  const p:Plan={changes,expect,expectStyles:styles,focus:{kind:'path',path:newPaths[focus]},...(action.kind==='add'?{editNew:true}:{}),checkAfter};
  return verifyPlan(m,p).ok?p:{refuse:'verify',reason:'reparse-or-owner-mismatch'};
}
export function planCenter(m:Model,action:CenterAction,readOnly=false):CenterPlanResult {
  try{return run(m,action,readOnly);}catch(e){return e instanceof Unsupported?{refuse:e.refuse,reason:e.message}:{refuse:'verify',reason:'invalid-source'};}
}
export const planAddCenter=(m:Model,title:string,readOnly=false)=>planCenter(m,{kind:'add',title},readOnly);
export const planPromoteToCenter=(m:Model,index:number,readOnly=false)=>planCenter(m,{kind:'promote',index},readOnly);
export const planMergeCentersInto=(m:Model,index:number,readOnly=false)=>planCenter(m,{kind:'merge',index},readOnly);

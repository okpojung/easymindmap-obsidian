import { noteSource, signature, type Model } from './model';
import { planRename, verifyPlan, type Plan, type PlanResult } from './edits';
import { planReplaceNodeBody } from './nodeBodyPlans';
import { planVariable, readVariables, type VariableAction, type VariableDefinition as Def } from './variablePlans';
import { planEnsureNodeIds, readNodeIdentities } from './nodeIdentity';
import { readPreferences } from './preferences';
import { nodeStyleToCoreStyle } from './styleContract';
import { applyVariableView, variableResults, parseCountSpec } from '../vendor/emm-ui/utils/variables/mapVariables';
import { renameInText } from '../vendor/emm-ui/utils/variables/varSyntax';
import { renameInFormula } from '../vendor/emm-ui/utils/variables/formula';
import type { VariablePanelMap, VariablePanelNode } from './emm-ui/variable-types';

const refuse = {refuse:'verify'} as const;
const uuid = /^[a-f\d]{8}-[a-f\d]{4}-[1-8][a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;
const eq = (a:unknown,b:unknown) => JSON.stringify(a)===JSON.stringify(b);
function owners(a:Model,b:Model) {
  return a.virtual===b.virtual && a.flat.length===b.flat.length && a.flat.every((f,i)=>{
    const g=b.flat[i];return g.parent===f.parent && g.kind===f.kind && g.path===f.path && g.line===f.line && noteSource(a,f)===noteSource(b,g);
  });
}
function emptyDeclaration(m:Model):PlanResult {
  if(!m.editable || m.emm || !m.flat.length) return refuse;
  const nl=m.nl,insert=(m.text.endsWith('\n')?'':nl)+nl+'```emm'+nl+'```'+nl;
  return {changes:[{from:m.text.length,to:m.text.length,insert}],expect:null,expectStyles:m.styles,checkAfter:a=>a.editable&&a.text===m.text+insert&&!!a.emm&&a.emm.close>a.emm.open&&owners(m,a)};
}
function initial(m:Model):Model|null {
  if(m.emm)return m;
  const p=emptyDeclaration(m);if('refuse' in p)return null;
  const v=verifyPlan(m,p);return v.ok?v.model:null;
}
export interface VariableSnapshot {
  source:Model; map:VariablePanelMap; byIndex:Map<number,string>; byId:Map<string,number>; stored:ReadonlyMap<number,string>;
  error?:string;
}
export function projectVariables(m:Model, fresh:()=>string):VariableSnapshot {
  const base=initial(m), defs=base&&readVariables(base), ids=base&&readNodeIdentities(base);
  const stored=ids?.ok?ids.byIndex:new Map<number,string>();
  const byIndex=new Map(stored),byId=new Map(Array.from(stored,([i,id])=>[id,i]));
  const variables=defs?.ok?defs.variables:[], reserved=new Set(variables.map(targetOf).filter(Boolean));
  const error=!base?'원문 구조를 보존하는 변수 선언을 만들 수 없습니다.':!defs?.ok?'변수 선언을 확인할 수 없습니다.':!ids?.ok?'노드 ID 소유권을 확인할 수 없습니다.':undefined;
  if(!error&&m.editable) for(const f of m.flat){if(byIndex.has(f.idx))continue; const id=fresh(); if(!uuid.test(id)||byId.has(id)||reserved.has(id))continue;byIndex.set(f.idx,id);byId.set(id,f.idx);}
  const prefs=readPreferences(m);
  const nodes:VariablePanelNode[]=m.flat.map(f=>{const st=nodeStyleToCoreStyle(m.styles.get(f.path)??{}).style;return {id:byIndex.get(f.idx),text:f.node.text,style:{fillColor:st.fillColor,shapeType:st.shapeType??prefs.settings.levelShapes?.[Math.min(f.depth,4)]??'rounded'}};});
  for(const f of m.flat)if(f.parent>=0)nodes[f.idx].children=f.children.map(i=>nodes[i]);
  const centers=m.flat.filter(f=>f.parent<0).map(f=>({root:nodes[f.idx],branches:f.children.map(i=>nodes[i])}));
  return {source:m,byIndex,byId,stored,error,map:{...centers[0],centers:centers.slice(1),settings:{variables}}};
}
function targetOf(d:Def){return d.type==='node'?d.value??'':d.type==='count'?parseCountSpec(d.value).target:'';}
export function variableAction(old:Def[],next:Def[]):VariableAction|null {
  if(next.length===old.length+1 && eq(old,next.slice(0,-1)))return {kind:'add',variable:next[next.length-1]};
  if(next.length===old.length-1){const i=old.findIndex(x=>!next.some(y=>y.name===x.name));if(i>=0&&eq(old.filter((_,k)=>k!==i),next))return {kind:'delete',name:old[i].name};}
  if(old.length!==next.length)return null;
  const changed=old.map((x,i)=>eq(x,next[i])?-1:i).filter(i=>i>=0);
  if(changed.length===1){const i=changed[0];return {kind:'edit',name:old[i].name,variable:next[i]};}
  for(const i of changed){const j=next.findIndex(v=>eq(v,old[i]));if(j<0)continue;const a=old.slice();a.splice(j,0,a.splice(i,1)[0]);if(eq(a,next))return {kind:'move',name:old[i].name,to:j};}return null;
}
/** A verified plan chain has no external effects. Only the final single diff is exposed to Host.write. */
class Chain {
  constructor(public m:Model){}
  step(p:PlanResult){if('refuse' in p)throw Error(p.refuse);const v=verifyPlan(this.m,p);if(!v.ok)throw Error('verify');this.m=v.model;}
}
function plainRename(text:string,old:string,name:string):string|null {
  const next=renameInText(text,old,name);if(next===text)return text;
  // Prove plain token ownership. Do not rewrite a Markdown label, URL, wiki link,
  // block ID, escaped token, code/HTML element or note syntax masquerading as text.
  const plain=text.replace(/\[&[A-Za-z_가-힣][A-Za-z0-9_.가-힣]{0,39}\]/g,'');
  return /[\[\]<>`\\|^]|!|%%|:\/\/|~~~|^\s*>/m.test(plain)||/\]\s*[:(]/.test(text)?null:next;
}
function renameUses(ch:Chain,old:string,def:Def){
  for(let i=0;i<ch.m.flat.length;i++){
    const f=ch.m.flat[i],text=f.node.text;
    // The parser may remove image/link markup from the visible text. Reject an
    // ambiguous physical title or adjacent body quote rather than overlooking it.
    const sourceTitle=f.titleFrom<0?'':ch.m.text.slice(f.titleFrom,f.titleTo);
    if(plainRename(sourceTitle,old,def.name)===null)throw Error('opaque title');
    if(ch.m.emm && ch.m.lines.slice(ch.m.emm.open+1,ch.m.emm.close).some(l=>/^blocks:\s*['"]?note['"]?\s*(?:#.*)?$/.test(l))){
      for(let row=f.line+1;row<ch.m.lines.length&&/^\s*>/.test(ch.m.lines[row]);row++){
        const raw=ch.m.lines[row].replace(/^\s*> ?/,'');if(plainRename(raw,old,def.name)===null)throw Error('opaque body');
      }
    }
    const changed=plainRename(text,old,def.name);if(changed===text)continue;if(changed===null)throw Error('ambiguous text');
    const lines=text.split('\n'),next=changed.split('\n');
    if(lines[0]!==next[0]){if(f.titleFrom<0||ch.m.text.slice(f.titleFrom,f.titleTo)!==lines[0])throw Error('title span');ch.step(planRename(ch.m,i,next[0]));}
    if(lines.slice(1).join('\n')!==next.slice(1).join('\n')){
      const g=ch.m.flat[i],pad=g.kind==='list'?g.indent+' '.repeat(g.marker.length+1):'';
      if(!lines.slice(1).every((s,k)=>ch.m.lines[g.line+1+k]===pad+'> '+s)||/^\s*>/.test(ch.m.lines[g.line+lines.length]??''))throw Error('body span');
      ch.step(planReplaceNodeBody(ch.m,i,next.join('\n')));
    }
  }
  const r=readVariables(ch.m);if(!r.ok)throw Error('definitions');
  for(const d of r.variables)if(d.name!==old&&d.type==='formula'&&d.value){const value=renameInFormula(d.value,old,def.name);if(value!==d.value)ch.step(planVariable(ch.m,{kind:'edit',name:d.name,variable:{...d,value}}));}
}
export function connectedVariablePlan(m:Model,s:VariableSnapshot,next:Def[]|{old:string;def:Def}):PlanResult {
  if(!m.editable)return {refuse:'readonly'};
  if(m!==s.source||s.error)return refuse;
  try{
    const ch=new Chain(m);if(!m.emm)ch.step(emptyDeclaration(m));
    const r=readVariables(ch.m);if(!r.ok||!eq(r.variables,s.map.settings?.variables))return refuse;
    let action:VariableAction|null;
    if(Array.isArray(next))action=variableAction(r.variables,next);
    else{if(next.old===next.def.name||!r.variables.some(d=>d.name===next.old)||r.variables.some(d=>d.name===next.def.name))return refuse;
      renameUses(ch,next.old,next.def);const def={...next.def};if(def.type==='formula'&&def.value)def.value=renameInFormula(def.value,next.old,def.name);action={kind:'edit',name:next.old,variable:def};}
    if(!action)return refuse;
    if(action.kind==='add'||action.kind==='edit'){
      const id=targetOf(action.variable);if(id){const idx=s.byId.get(id);if(idx===undefined)return refuse;
        if(!s.stored.has(idx))ch.step(planEnsureNodeIds(ch.m,[{index:idx,id}]));}
    }
    ch.step(planVariable(ch.m,action));const final=ch.m,ids=readNodeIdentities(final);if(!ids.ok)return refuse;
    for(const [i,id] of s.stored)if(ids.byIndex.get(i)!==id)return refuse;
    if(Array.isArray(next)){const rr=readVariables(final);if(!rr.ok||!eq(rr.variables,next))return refuse;}
    let l=0,a=m.text.length,b=final.text.length;while(l<a&&l<b&&m.text[l]===final.text[l])l++;while(a>l&&b>l&&m.text[a-1]===final.text[b-1]){a--;b--;}
    const p:Plan={changes:[{from:l,to:a,insert:final.text.slice(l,b)}],expect:signature(final),expectStyles:final.styles,checkAfter:after=>after.editable&&after.text===final.text};
    return verifyPlan(m,p).ok?p:refuse;
  }catch{return refuse;}
}
/** Private layout graph: renderer may annotate layout/style but never raw or projected text. */
export function variableDisplayModel(m:Model,s:VariableSnapshot):Model {
  const view=applyVariableView(s.map,variableResults(s.map));
  const centers=[view,...view.centers??[]],texts:string[]=[];
  function walk(n:VariablePanelNode){texts.push(n.text);n.children?.forEach(walk);}
  for(const c of centers){walk(c.root);c.branches.forEach(walk);}
  const flat=m.flat.map((f,i)=>({...f,node:{...f.node,text:texts[i]}}));
  for(const f of flat)if(f.node.children)f.node.children=f.children.map(i=>flat[i].node);
  // Each flat clone carries every field of its original, including the more
  // specific SampleRoot/SampleBranch fields. Keep layout and flat owners identical.
  const clone=<T extends Model['flat'][number]['node']>(n:T)=>flat[m.byId.get(n.id)!].node as T;
  const copy=(c:Pick<Model['map'],'root'|'branches'>)=>({root:clone(c.root),branches:c.branches.map(clone)});
  return {...m,flat,map:{...m.map,...copy(m.map),centers:m.map.centers?.map(c=>({...c,...copy(c)}))}};
}

// Canonical declaration.ts connectors. The app's utils/nodePath.ts requires a center first.
// Unlike its permissive first-match importer, a writer must never pick between ambiguous owners.
import {readDeclaration} from '@emm/declaration';
import type {Connector,ConnectorLabel} from '@emm/model';
import {applyChanges,buildModel,lineEnd,type Model,type Change,type FlatNode} from './model';
import {findEmmBlock} from './emmBlock';
import {verifyPlan,type Plan,type PlanResult} from './edits';

export interface ConnectorSpec extends Pick<Connector,'shape'|'width'|'color'|'dash'|'arrows'|'fromSide'|'toSide'|'offset'> {
  from:string;to:string;label?:string;labelPlace?:ConnectorLabel['place'];labelShape?:ConnectorLabel['shape'];
}
export interface ConnectorRow {number:number;spec:ConnectorSpec;fromIndex:number;toIndex:number;unknown:Readonly<Record<string,string>>}
export type ConnectorRead={ok:true;rows:ConnectorRow[]}|{ok:false;reason:string};
export type ConnectorAction={kind:'add';spec:ConnectorSpec}|{kind:'edit';number:number;patch:{[K in keyof ConnectorSpec]?:ConnectorSpec[K]|null}}|{kind:'delete';number:number};
export type ConnectorResult=Plan|{refuse:'kind'|'verify'|'readonly'|'nochange';reason:string};
const fail=(s:string):never=>{throw Error(s);};
const message=(e:unknown)=>e instanceof Error?e.message:'invalid-connector';
const fields=['from','to','shape','width','color','dash','arrows','fromSide','toSide','offset','label','labelPlace','labelShape'] as const;
const side=['auto','top','bottom','left','right'];
const enums:Record<string,readonly string[]>={shape:['elbow','rounded'],dash:['solid','dashed','dotted'],arrows:['none','end','start','both'],fromSide:side,toSide:side,labelPlace:['center','above','below','branch'],labelShape:['none','rounded','rectangle','pill','ellipse']};
const known=(k:string)=>fields.some(f=>f===k);
// eslint-disable-next-line no-control-regex -- rejects control characters in connector field values
const clean=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=2048&&v===v.trim()&&!/[\x00-\x1f\x7f\u2028\u2029]/.test(v);
function validate(data:Record<string,unknown>):ConnectorSpec {
  for(const [k,v] of Object.entries(data)){
    if(!known(k))fail('unknown-input-field:'+k);
    if(k==='width'){if(typeof v!=='number'||!Number.isFinite(v)||v<=0||v>8)fail('invalid-width');}
    else if(k==='offset'){if(typeof v!=='number'||!Number.isInteger(v)||Math.abs(v)>2000)fail('invalid-offset');}
    else if(!clean(v)|| (enums[k]&&!enums[k].includes(v)) || (k==='color'&&!/^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test(v)))fail('invalid-'+k);
  }
  if(!clean(data.from)||!clean(data.to))fail('missing-endpoint');
  if((data.labelPlace||data.labelShape)&&!data.label)fail('missing-label');
  return data as unknown as ConnectorSpec;
}
function segment(f:FlatNode){const leading:string[]=[];for(const l of f.node.text.split('\n')){const t=l.trim();if(/^```|^\||^- \[[ xX]\]/.test(t))break;if(t)leading.push(t);}
  return (f.parent<0?leading.join(' '):leading[0]??'').replace(/\s+/g,' ').replace(/>/g,'＞');}
function paths(m:Model){const names:string[]=[],owners=new Map<string,number[]>();for(const f of m.flat){const s=segment(f);const p=s && (f.parent<0?s:names[f.parent]?names[f.parent]+' > '+s:'');names.push(p);if(p){const hits=owners.get(p)??[];hits.push(f.idx);owners.set(p,hits);}}return {names,owners};}
/** Snapshot-local canonical endpoint strings. null denotes ambiguous or unsupported owners. */
export function connectorNodePaths(m:Model):(string|null)[]{const p=paths(m);return p.names.map((n,i)=>clean(n)&&!n.startsWith('@line:')&&p.owners.get(n)?.length===1&&['heading','list'].includes(m.flat[i].kind)?n:null);}
function resolve(m:Model,p:ReturnType<typeof paths>,s:string){if(s.startsWith('@line:'))fail('line-endpoint-unsupported');const parts=s.split('>').map(v=>v.trim().replace(/\s+/g,' '));if(parts.some(v=>!v))fail('empty-path-segment');const hits=p.owners.get(parts.join(' > '));if(!hits?.length)return fail('unresolved-path:'+s);if(hits.length!==1)fail('ambiguous-path:'+s);const f=m.flat[hits[0]];if(f.line<0||!(f.kind==='heading'||f.kind==='list'))fail('unanchored-endpoint:'+s);return f.idx;}
interface Field {line:number;from:number;to:number;value:string;quote:string}
interface Entry {number:number;line:number;props:Map<string,Field>}
interface Section {start:number;end:number;entries:Entry[]}
function section(m:Model):Section {
  const b=m.emm;const empty={start:-1,end:-1,entries:[]};
  if(!b)return empty;
  if(b.close<0||findEmmBlock(m.lines,b.close+1)||m.flat.some(f=>f.line>=b.open&&f.line<=b.close))fail('ambiguous-declaration');
  if(!/^`{3,}emm\s*$/i.test(m.lines[b.open]))fail('unsupported-declaration-fence');
  let start=-1;
  for(let j=b.open+1;j<b.close;j++){const l=m.lines[j];if(/^\s*["']?connectors["']?\s*:/i.test(l)){if(start!==-1||!/^connectors:[ \t]*$/.test(l))fail('ambiguous-connectors-section');start=j;}}
  if(start<0)return empty;
  let end=start+1,entry:Entry|undefined;const entries:Entry[]=[],ids=new Set<number>();
  for(;end<b.close;end++){
    const l=m.lines[end];if(!l.trim()||l.trimStart().startsWith('#'))continue;
    if(/^[A-Za-z][\w-]*\s*:/.test(l))break;
    const n=/^ {2}([1-9]\d*):[ \t]*$/.exec(l);
    if(n){const id=Number(n[1]);if(!Number.isSafeInteger(id)||ids.has(id))fail('duplicate-or-invalid-number');ids.add(id);entry={number:id,line:end,props:new Map()};entries.push(entry);continue;}
    const hit=/^ {4}([a-zA-Z0-9][\w-]*):([ \t]*)(\S(?:.*?\S)?)[ \t]*$/.exec(l);
    if(!hit||!entry)return fail('unsupported-entry-syntax');const [,k,,raw]=hit;
    if(entry.props.has(k)||['constructor','prototype','__proto__'].includes(k))fail('duplicate-or-unsafe-field:'+k);
    const quote=raw[0]==='"'||raw[0]==="'"?raw[0]:'';
    if(quote&&(raw.length<2||raw[raw.length-1]!==quote))fail('unbalanced-scalar');
    const value=quote?raw.slice(1,-1):raw;if(!clean(value))fail('unsupported-scalar:'+k);
    const at=m.lineStart[end]+4+k.length+1+hit[2].length+quote.length;
    entry.props.set(k,{line:end,from:at,to:at+value.length,value,quote});
  }
  if(!entries.length)fail('empty-connectors-section');
  return {start,end,entries:entries.sort((a,b)=>a.number-b.number)};
}
function sorted(o:Record<string,unknown>){return JSON.stringify(Object.entries(o).sort(([a],[b])=>a<b?-1:a>b?1:0));}
function projection(m:Model,sec:Section){const p=paths(m);const canon=readDeclaration(m.text).connectors??[];
  if(canon.length!==sec.entries.length)fail('parser-section-disagreement');
  return sec.entries.map((e,i)=>{const raw=Object.fromEntries([...e.props].map(([k,v])=>[k,v.value]));if(sorted(canon[i])!==sorted(raw))fail('parser-entry-disagreement');
    const data:Record<string,unknown>={},unknown=Object.create(null) as Record<string,string>;
    for(const [k,v] of Object.entries(raw)){if(!known(k)){unknown[k]=v;continue;}if(k==='width'||k==='offset'){if(!/^-?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/i.test(v))fail('invalid-'+k);data[k]=Number(v);}else data[k]=v;}
    const spec=validate(data),fromIndex=resolve(m,p,spec.from),toIndex=resolve(m,p,spec.to);if(fromIndex===toIndex)fail('self-connector');return {number:e.number,spec,fromIndex,toIndex,unknown};});
}
export function readConnectors(m:Model):ConnectorRead {try{return {ok:true,rows:projection(m,section(m))};}catch(e){return {ok:false,reason:message(e)};}}
function lineRemoval(m:Model,j:number):Change{return {from:m.lineStart[j],to:m.lineStart[j+1]??m.text.length,insert:''};}
const insert=(at:number,s:string):Change=>({from:at,to:at,insert:s});
const rowRaw=(n:number,props:Record<string,unknown>,nl:string)=>['  '+n+':',...Object.entries(props).map(([k,v])=>'    '+k+': '+scalarText(String(v)))].join(nl);
function scalarText(v:string){return /^["']/.test(v)?'"'+v+'"':v;}
function editEntry(m:Model,e:Entry,patch:Record<string,unknown>){const changes:Change[]=[],append:string[]=[];
  for(const [k,v] of Object.entries(patch)){const f=e.props.get(k);if(v===null){if(f)changes.push(lineRemoval(m,f.line));continue;}
    const s=String(v);if(f){if(s!==f.value)changes.push({from:f.from,to:f.to,insert:f.quote?s:scalarText(s)});}else append.push('    '+k+': '+scalarText(s));}
  if(append.length)changes.push(insert(m.lineStart[e.line+1],append.join(m.nl)+m.nl));return changes;}
// On the same text all source anchors and notes must match; only layoutModel's
// node projections and parser-generated IDs may differ. Across edits absolute
// positions and the EMM code note can change, but canonical styles must survive.
function nodePayload(f:FlatNode,sameSource:boolean){
  const {id,children,notes,links,attachments,...n}=f.node;
  const strip=<T extends {id:string}>({id,...v}:T)=>v;
  if(sameSource){delete n.style;delete n.textAlign;delete n.layoutType;delete n.side;delete n.collapsed;}
  else delete (n as {_srcLine?:number})._srcLine;
  return [n,notes?.filter(x=>sameSource||!(x.type==='code_block'&&x.lang?.toLowerCase()==='emm')).map(strip)??[],links?.map(strip)??[],attachments?.map(strip)??[]];
}
function sourceBinding(m:Model){return JSON.stringify([m.editable,m.nl,m.virtual,m.bodyLine,m.emm,m.lines,m.lineStart,[...m.styles],m.flat.map(f=>{const {node,...anchor}=f;return [anchor,nodePayload(f,true)];})]);}
function canonicalSource(m:Model){const src=buildModel(m.text,m.title);return src&&sourceBinding(m)===sourceBinding(src)?src:null;}
function content(src:Model){return JSON.stringify([src.flat.map(f=>[f.parent,f.path,nodePayload(f,false)]),[...src.styles]]);}
function preservesContent(after:Model,sig:string){const src=canonicalSource(after);return !!src&&content(src)===sig;}
function signature(rows:ConnectorRow[]){return JSON.stringify(rows.map(r=>[r.number,r.fromIndex,r.toIndex,sorted({...r.spec}),sorted({...r.unknown})]));}
export function planConnector(m:Model,a:ConnectorAction):ConnectorResult {
  if(!m.editable)return {refuse:'readonly',reason:'readonly'};
  try {const src=canonicalSource(m);if(!src)return {refuse:'verify',reason:'source-model-disagreement'};
    const sec=section(m),rows=projection(m,sec),p=paths(m);let changes:Change[]=[];
    if(a.kind==='add'){
      const spec=validate({...a.spec}),id=(rows[rows.length-1]?.number??0)+1;if(!Number.isSafeInteger(id))fail('number-overflow');
      rows.push({number:id,spec,fromIndex:resolve(m,p,spec.from),toIndex:resolve(m,p,spec.to),unknown:{}});
      const row=rowRaw(id,{...spec},m.nl);
      if(sec.start>=0)changes=[insert(m.lineStart[sec.end],row+m.nl)];
      else if(m.emm)changes=[insert(m.lineStart[m.emm.close],'connectors:'+m.nl+row+m.nl)];
      else {const block=['```emm','connectors:',row,'```'].join(m.nl);changes=[insert(m.text.length,m.nl+m.nl+block+m.nl)];}
    }else {const index=rows.findIndex(r=>r.number===a.number);if(index<0)fail('missing-number');const r=rows[index],e=sec.entries[index];
      if(a.kind==='delete'){
        // Unknown semantics cannot be silently deleted. Comments and blank lines remain in place.
        if(Object.keys(r.unknown).length)fail('unknown-fields-on-delete');changes=[...(rows.length===1?[sec.start]:[]),e.line,...[...e.props.values()].map(v=>v.line)].map(j=>lineRemoval(m,j));rows.splice(index,1);
      }else if(a.kind==='edit'){
        const data:Record<string,unknown>={...r.spec},patch={...a.patch};for(const [k,v] of Object.entries(patch)){if(!known(k)||v===undefined)fail('unknown-input-field:'+k);if(v===null)delete data[k];else data[k]=v;}
        const spec=validate(data);rows[index]={...r,spec,fromIndex:resolve(m,p,spec.from),toIndex:resolve(m,p,spec.to)};changes=editEntry(m,e,patch);
      }else fail('unknown-action');
    }
    if(rows.some(r=>r.fromIndex===r.toIndex))fail('self-connector');if(!changes.length)return {refuse:'nochange',reason:'nochange'};
    const text=applyChanges(m.text,changes),sig=content(src),want=signature(rows);
    const plan:Plan={changes,expect:null,expectStyles:m.styles,checkAfter:after=>after.editable&&after.text===text&&preservesContent(after,sig)&&signature(projection(after,section(after)))===want};
    return verifyPlan(m,plan).ok?plan:{refuse:'verify',reason:'round-trip-disagreement'};
  }catch(e){return {refuse:'kind',reason:message(e)};}
}

// Map only unchanged ORIGINAL bytes; insertions at the left boundary shift them right.
function followRange(changes:readonly Change[],start:number,end:number){let shift=0;for(const c of changes){if(c.to<=start){shift+=c.insert.length-(c.to-c.from);continue;}if(c.from<end)fail('source-anchor-replaced');}return start+shift;}
function followNode(m:Model,after:Model,changes:Change[],i:number){
  const f=m.flat[i],start=m.lineStart[f.line],prefix=m.text.slice(start,f.titleFrom);
  if(f.titleFrom<=start)fail('unproven-header');
  // Prefer the surviving original prefix: this also proves title-only renames.
  if(!changes.some(c=>c.to>start&&c.from<f.titleFrom)){
    const at=followRange(changes,start,f.titleFrom),hits=after.flat.filter(x=>x.line>=0&&after.lineStart[x.line]===at&&x.kind===f.kind&&x.titleFrom-at===prefix.length);
    if(hits.length===1&&after.text.slice(at,hits[0].titleFrom)===prefix)return hits[0].idx;
  }
  // An in-place ATX level change can instead retain the complete original title.
  // No substring search: followRange rejects even a replacement with identical text.
  const atx=/^#{1,6}[ \t]+$/;
  if(f.kind!=='heading'||!atx.test(prefix)||f.titleTo<=f.titleFrom)return fail('owner-header-lost');
  const title=m.text.slice(f.titleFrom,f.titleTo),at=followRange(changes,f.titleFrom,f.titleTo);
  const hits=after.flat.filter(x=>x.kind===f.kind&&x.line>=0&&x.level!==f.level&&x.titleFrom===at&&x.titleTo===at+title.length&&atx.test(after.text.slice(after.lineStart[x.line],at)));
  if(hits.length!==1||after.text.slice(at,hits[0].titleTo)!==title)return fail('owner-title-lost');
  return hits[0].idx;
}
// A connector-free EMM block can use unrelated syntax that this module need not parse.
// Check every real EMM block (not examples inside another fence), including malformed
// connector headers so the declaration parser's tolerant omission cannot authorize edits.
function hasConnectorDeclaration(m:Model){for(let b=m.emm;b;){const end=b.close<0?m.lines.length:b.close;
  for(let j=b.open+1;j<end;j++)if(/^\s*["']?connectors\b/i.test(m.lines[j])&&!/^\s*connectors[\w-]+\s*:/i.test(m.lines[j]))return true;
  if(b.close<0)break;b=findEmmBlock(m.lines,b.close+1);
}return false;}
/** Feed verified structural edits here BEFORE CAS. Rewriting deletes/moves of a protected header,
 * even if the same text/temporary ID reappears, is intentionally refused. A base checkAfter can
 * require exact base-only text: check that model separately, then verify exact composed text + owners. */
export function preserveConnectorEndpoints<P extends Plan=Plan>(m:Model,base:P|Extract<PlanResult,{refuse:unknown}>,verifyBase:(source:Model,plan:P)=>ReturnType<typeof verifyPlan>=verifyPlan):PlanResult|ConnectorResult {
  if('refuse'in base)return base;
  if(!m.editable)return {refuse:'readonly',reason:'readonly'};
  try {
    // Never bypass the original verifier, even on the connector-free fast path. The
    // specialized note verifier binds its own plan identity, exact changes and note owners.
    const v=verifyBase(m,base);if(!v.ok||!v.model.editable||v.text!==v.model.text||v.model.title!==m.title||v.text!==applyChanges(m.text,base.changes))return {refuse:'verify',reason:'base-plan-not-verified'};
    const mid=v.model;
    if(!hasConnectorDeclaration(m) && !hasConnectorDeclaration(mid))return base;
    const verifiedMid=canonicalSource(mid);if(!canonicalSource(m)||!verifiedMid)return {refuse:'verify',reason:'source-model-disagreement'};
    const sec=section(m),before=projection(m,sec);
    const baseChanges=[...base.changes].sort((a,b)=>a.from-b.from||a.to-b.to);let last=-1;
    for(const c of baseChanges){if(!Number.isSafeInteger(c.from)||!Number.isSafeInteger(c.to)||c.from<0||c.from<last||c.to<c.from||c.to>m.text.length)fail('overlapping-edit');last=c.to;}
    const ms=section(mid);if(!before.length)fail('base-changed-connectors');
    const srcStart=m.lineStart[sec.start],srcEnd=lineEnd(m,Math.max(sec.start,...sec.entries.flatMap(e=>[e.line,...[...e.props.values()].map(x=>x.line)])));
    const midStart=followRange(baseChanges,srcStart,srcEnd);if(ms.start<0||mid.lineStart[ms.start]!==midStart||mid.text.slice(midStart,midStart+srcEnd-srcStart)!==m.text.slice(srcStart,srcEnd)||ms.entries.length!==before.length)fail('base-changed-connectors');
    const p=paths(mid),extras:Change[]=[],expected:ConnectorRow[]=[];
    for(const [k,r] of before.entries()){
      const e=sec.entries[k],fromIndex=followNode(m,mid,baseChanges,r.fromIndex),toIndex=followNode(m,mid,baseChanges,r.toIndex),spec={...r.spec};
      for(const [key,idx] of [['from',fromIndex],['to',toIndex]] as const){const path=p.names[idx];if(resolve(mid,p,path)!==idx)fail('ambiguous-new-owner');
        if(r.spec[key].split('>').map(x=>x.trim().replace(/\s+/g,' ')).join(' > ')!==path){if(!clean(path))fail('unrepresentable-new-path');spec[key]=path;extras.push(...editEntry(m,e,{[key]:path}));}}
      expected.push({...r,spec,fromIndex,toIndex});
    }
    const want=signature(expected);
    // No rekey: keep the original object and its specialized verification contract.
    if(!extras.length){if(signature(projection(mid,ms))!==want)fail('endpoint-disagreement');return base;}
    const changes=[...base.changes,...extras],text=applyChanges(m.text,changes),sig=content(verifiedMid);
    const plan:Plan={...base,changes,checkAfter:after=>after.editable&&after.text===text&&preservesContent(after,sig)&&signature(projection(after,section(after)))===want};
    return verifyPlan(m,plan).ok?plan:{refuse:'verify',reason:'composed-plan-not-verified'};
  }catch(e){return {refuse:'verify',reason:message(e)};}
}

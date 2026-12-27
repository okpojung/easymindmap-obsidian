// Plugin-local node identity, not an MMD feature. All indices are local to ONE
// buildModel snapshot. Only the UUID may be stored as a cross-snapshot reference.
import {findEmmBlock, readStyles} from './emmBlock';
import {verifyPlan, type Plan, type Refusal} from './edits';
import {applyChanges, type Model, type Change} from './model';

export interface NodeIdentityRequest { index: number; id?: string }
export interface NodeIdentities { byIndex: ReadonlyMap<number,string>; byId: ReadonlyMap<string,number> }
type Reason = 'missing-declaration'|'ambiguous-source'|'duplicate-path'|'duplicate-id'|'orphan-id'|'invalid-id'|'invalid-request';
export type IdentityRead = ({ok:true} & NodeIdentities) | {ok:false; reason:Reason};
export type IdentityPlanResult = Plan | {refuse:Refusal; reason?:Reason};
class Invalid extends Error { constructor(readonly reason:Reason) { super(reason); } }
function fail(r:Reason = 'ambiguous-source'):never { throw new Invalid(r); }
function reason(e:unknown):Reason { return e instanceof Invalid ? e.reason : 'ambiguous-source'; }
// Non-nil RFC 9562 UUIDs, versions 1..8 with RFC variant; compare case-insensitively.
function uuid(x:unknown):string {
  if (typeof x !== 'string' || x.length !== 36 || !/^[a-f\d]{8}-[a-f\d]{4}-[1-8][a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(x)) fail('invalid-id');
  return x.toLowerCase();
}
function decodeKey(k:string):string {
  if (k.startsWith('"')) { const v:unknown = JSON.parse(k); if (typeof v !== 'string') fail(); return v; }
  if (k.startsWith("'")) { if (!/^'(?:[^']|'')*'$/.test(k)) fail(); return k.slice(1,-1).replace(/''/g,"'"); }
  return k;
}
const trivia = (s:string) => !s.trim() || s.trimStart().startsWith('#');
const field = 'obsidian-id';
// Read the first mapping key, never search within values or comments.
function mappingKey(s:string):string|undefined {
  const hit = /^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[\w-]+)[ \t]*:/.exec(s.trimStart());
  return hit ? decodeKey(hit[1]) : undefined;
}
function inspect(m:Model) {
  const owners = new Map<string,number>(), byIndex = new Map<number,string>(), byId = new Map<string,number>();
  const headers = new Map<string,number>();
  for (const [i,f] of m.flat.entries()) {
    if (f.idx !== i || !f.path) fail();
    if (owners.has(f.path)) fail('duplicate-path');
    owners.set(f.path,i);
  }
  const b = m.emm;
  if (!b) fail('missing-declaration');
  if (b.close < 0 || /^\s/.test(m.lines[b.open]) || findEmmBlock(m.lines,b.close+1) ||
      m.flat.some(f=>f.line>=b.open && f.line<=b.close)) fail();
  const {styles,section} = readStyles(m.lines,b);
  // Reject alternate top-level spellings rather than inserting a competing section.
  let seen = false;
  for (let n=b.open+1;n<b.close;n++) {
    const s=m.lines[n]; if (trivia(s)) continue;
    if (!/^\s/.test(s) && mappingKey(s)==='nodes') {
      if (seen || !/^nodes:[ \t]*$/.test(s) || section?.[0]!==n) fail();
      seen=true;
    }
    if ((!section || n<section[0] || n>=section[1]) && mappingKey(s)===field) fail();
  }
  if (section) {
    let row=section[0]+1;
    for (const [path,style] of styles) {
      const raw=style._source;
      if (!raw || raw.path!==path) fail();
      for (const s of raw.prefix??[]) if (m.lines[row++]!==s || !trivia(s)) fail();
      const header=/^ {2}(\S.*?)[ \t]*:[ \t]*$/.exec(raw.keyLine);
      if (m.lines[row]!==raw.keyLine || !header || !path || decodeKey(header[1])!==path) fail();
      headers.set(path,row++);
      let id:string|undefined, followsId=false;
      for (const s of raw.lines) {
        if (m.lines[row++]!==s) fail();
        if (trivia(s)) continue;
        // readStyles folds duplicate decoded path headers into the first raw block.
        if (!/^ {4,}\S/.test(s) || (followsId && !/^ {4}\S/.test(s))) fail();
        followsId=false;
        const key=mappingKey(s);
        if (key!==field) {
          // A malformed attempt to write this field must never be shadowed.
          if (/^["']?obsidian-id(?:["'\s:]|$)/.test(s.trimStart())) fail('invalid-id');
          continue;
        }
        const prop=/^ {4}obsidian-id[ \t]*:[ \t]*("(?:[^"\\]|\\.)*")(?:[ \t]+#[^\r\n]*)?[ \t]*$/.exec(s);
        if (!prop || id!==undefined) fail('invalid-id');
        id=uuid(JSON.parse(prop[1])); followsId=true;
      }
      if (id!==undefined) {
        const owner=owners.get(path);
        if (owner===undefined) fail('orphan-id');
        if (byId.has(id)) fail('duplicate-id');
        byId.set(id,owner); byIndex.set(owner,id);
      }
    }
    // With no parsed paths, readStyles cannot carry prefix garbage in _source.
    if (row<section[1] && !m.lines.slice(row,section[1]).every(trivia)) fail();
  }
  return {byIndex,byId,headers,section,close:b.close};
}
/** Never falls back to f.node.id. Unassigned nodes have no entry in either map. */
export function readNodeIdentities(m:Model):IdentityRead {
  try { const {byIndex,byId}=inspect(m); return {ok:true,byIndex,byId}; }
  catch(e) { return {ok:false,reason:reason(e)}; }
}
/** Caller supplies candidates, never random/global IDs. An assigned owner keeps
 * its old ID; the optional fresh candidate is unused. A bad request aborts ALL
 * changes. Re-read the index after verifying/applying the Plan to the same text. */
export function planEnsureNodeIds(m:Model, requests:readonly NodeIdentityRequest[], readOnly=false):IdentityPlanResult {
  if (readOnly || !m.editable) return {refuse:'readonly'};
  try {
    const s=inspect(m), wanted=new Map(s.byIndex), used=new Map(s.byId), targets=new Set<number>();
    if (!Array.isArray(requests) || !requests.length || requests.length>m.flat.length) fail('invalid-request');
    const rows=new Map<number,string[]>(), extra:string[]=[];
    for (const raw of requests as readonly unknown[]) {
      const req = raw as { index?: unknown; id?: unknown } | null | undefined;
      const index = req?.index;
      if (!req || typeof index !== 'number' || !Number.isInteger(index) || !m.flat[index] || targets.has(index)) fail('invalid-request');
      const i=index, path=m.flat[i].path;
      targets.add(i);
      const proposed=req.id===undefined ? undefined : uuid(req.id);
      if (proposed!==undefined) {
        const user=used.get(proposed);
        if (user!==undefined && user!==i) fail('duplicate-id');
        used.set(proposed,i);
      }
      if (wanted.has(i)) continue;
      if (proposed===undefined) fail('invalid-request');
      wanted.set(i,proposed);
      const prop=`    ${field}: ${JSON.stringify(proposed)}`, header=s.headers.get(path);
      if (header===undefined) extra.push(`  ${JSON.stringify(path)}:`,prop);
      else rows.set(header+1,[prop]);
    }
    if (extra.length) {
      const row=s.section?.[1]??s.close;
      // A new field on the last empty header and new path blocks may share an offset.
      rows.set(row,[...(rows.get(row)??[]),...(s.section?[]:['nodes:']),...extra]);
    }
    if (!rows.size) return {refuse:'nochange'};
    const changes:Change[]=Array.from(rows,([row,lines])=>{
      const at=m.lineStart[row], nl=m.text.slice(at-2,at)==='\r\n'?'\r\n':'\n';
      return {from:at,to:at,insert:lines.join(nl)+nl};
    }).sort((a,b)=>a.from-b.from);
    const text=applyChanges(m.text,changes);
    // Preserve the unique physical source anchor of every existing owner, even
    // when insertions shift its heading/list line. Virtual root has no line.
    const anchors:number[]=[]; let offset=0, j=0;
    for (const f of m.flat) {
      if (f.line<0) { anchors.push(-1); continue; }
      const at=m.lineStart[f.line];
      while (j<changes.length && changes[j].from<=at) offset+=changes[j++].insert.length;
      anchors.push(at+offset);
    }
    const plan:Plan={changes,expect:null,checkAfter:after=>{
      if (!after.editable || after.text!==text || after.flat.length!==m.flat.length || after.virtual!==m.virtual) return false;
      if (!after.flat.every((f,i)=>f.path===m.flat[i].path && f.kind===m.flat[i].kind && f.parent===m.flat[i].parent &&
        (f.line<0?-1:after.lineStart[f.line])===anchors[i])) return false;
      const ids=readNodeIdentities(after);
      if (!ids.ok || ids.byIndex.size!==wanted.size || ids.byId.size!==wanted.size) return false;
      for (const [i,id] of wanted) if (ids.byIndex.get(i)!==id || ids.byId.get(id)!==i) return false;
      return true;
    }};
    return verifyPlan(m,plan).ok ? plan : {refuse:'verify'};
  } catch(e) { return {refuse:'kind',reason:reason(e)}; }
}

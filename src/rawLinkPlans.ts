// Source-preserving, intentionally smaller than CommonMark. Parser IDs are per-parse,
// so the caller pins the owner path and the current link's URL, label and source-array index.
import {applyChanges,type Model,type Change} from './model';
import {verifyPlan,type Plan,type PlanResult} from './edits';
import {readNodeResources} from './nodeResourcePlans';

export interface RawLinkTarget { path:string; index:number; url:string; label:string }
export type RawLinkAction = {kind:'replace-url';url:string} | {kind:'unlink'} | {kind:'edit-label';label:string};
export type RawLinkPlanResult = PlanResult | {refuse:'kind';reason:'unproven-span'|'unsupported-label'|'invalid-url'|'standalone-unlink'};
interface Span { start:number; end:number; urlAt:number; url:string; label:string; standalone:boolean }
const ambiguous=():RawLinkPlanResult=>({refuse:'kind',reason:'unproven-span'});
function urlKey(s:string) {
  // eslint-disable-next-line no-control-regex -- rejects control characters and risky punctuation in raw link URLs
  if(typeof s!=='string'||s.length>2048||!/^https?:\/\/[^/?#\s]+/i.test(s)||/[\s\x00-\x1f\x7f\\<>"'`()[\]{}]/.test(s))return null;
  try {const u=new URL(s);return u.username||u.password?null:u.href;}catch{return null;}
}
/** stripLinks extracts/deduplicates inline HTTP(S) links, processes nested images
 * first and unescapes text. We deliberately reject that broader grammar rather
 * than trying to reverse it. Every token, including siblings, must be provable. */
function scan(s:string, offset:number, out:Span[], standalone=false):boolean {
  if(/[\\`<>]|%%|!\[|\[\[|^\s*(?:~~~|\[!|>|\t)|^ {4}/.test(s))return false;
  const token=/\[([^[\]()]+)\]\((https?:\/\/[^\s()[\]]+)\)/gi;
  let end=0;
  for(const m of s.matchAll(token)) {
    const at=m.index, label=m[1], url=m[2];
    if(/[[\]()]/.test(s.slice(end,at))||!label.trim()||label!==label.trim()||/[!*_~|]/.test(label)||!urlKey(url))return false;
    out.push({start:offset+at,end:offset+at+m[0].length,urlAt:offset+at+label.length+3,url,label,standalone});
    end=at+m[0].length;
  }
  return !/[[\]()]/.test(s.slice(end));
}
/** Markdown fences include tilde fences too, although this parser only consumes backticks.
 * Do not trust a parser-emitted fake heading inside a literal fence or ambiguous HTML block. */
function outsideLiteral(m:Model,line:number):boolean {
  let fence='', n=0;
  for(let j=m.bodyLine;j<=line;j++) {
    const s=m.lines[j], hit=/^\s*(`{3,}|~{3,})(.*)$/.exec(s);
    if(fence){if(hit&&hit[1][0]===fence&&hit[1].length>=n&&!hit[2].trim()) fence='';continue;}
    if(hit){fence=hit[1][0];n=hit[1].length;continue;}
    // Without a Markdown HTML/comment source map, do not cross a possible multiline literal.
    if(/<!--|%%|^\s*<[a-z!/]/i.test(s))return false;
  }
  return !fence;
}
function spans(m:Model,i:number):Span[]|null {
  const f=m.flat[i];if(!f || !['heading','list'].includes(f.kind)|| f.line<m.bodyLine || f.titleFrom<0 || !outsideLiteral(m,f.line))return null;
  if(f.kind==='list' && (f.indent.includes('\t')||f.indent.length>=4))return null;
  const out:Span[]=[],title=m.text.slice(f.titleFrom,f.titleTo);
  if(!scan(title,f.titleFrom,out))return null;
  // First and subsequent H1s call stripLinks(...).text without mergeLinks.
  if(f.level===1 && out.length)return null;
  let j=f.line+1;
  const modes=m.emm?m.lines.slice(m.emm.open+1,m.emm.close).filter(s=>/^blocks:/.test(s)):[];
  if(modes.length===1&&/^blocks:\s*['"]?note['"]?\s*(?:#.*)?$/.test(modes[0])) {
    while(j<m.lines.length){ const match=/^(\s*> ?)(.*)$/.exec(m.lines[j]); if(!match)break;
      if(!scan(match[2],m.lineStart[j]+match[1].length,out))return null;j++;
    }
  }
  // Simple exported link paragraphs only, no notes, list continuations, code or rich blocks.
  // A standalone row may be retargeted; unlinking it could create/delete a visible map node.
  for(;j<m.lines.length;j++) {const s=m.lines[j];if(!s.trim())continue;
    const m1=/^(🔗[ \t]+)(\[[^\]]+\]\([^\s()]+\))[ \t]*$/.exec(s);if(!m1)break;
    if(!scan(m1[2],m.lineStart[j]+m1[1].length,out,true))return null;
  }
  const parsed=f.node.links??[];
  if(out.length!==parsed.length||new Set(out.map(l=>urlKey(l.url))).size!==out.length||out.some((l,k)=>l.url!==parsed[k].url||l.label!==parsed[k].label))return null;
  return out;
}
export function rawLinkPermissions(m:Model,i:number) { return spans(m,i)?.map(s=>({edit:true as const,delete:s.standalone?'독립 링크 행은 표시 라벨을 보존하며 해제할 수 없습니다.':true as const}))??[]; }
const noId=<T extends {id:string}>({id,...rest}:T)=>rest;
/** Generated note/link/attachment IDs differ after a fresh parse. Keep all other fields,
 * source line, parent, body and order (not merely a bag of note text). */
function owners(m:Model) {
  return m.flat.map(f=>{const {id,children,links,notes,attachments,...node}=f.node;return {
    path:f.path,parent:f.parent,line:f.line,children:f.children,node,
    notes:notes?.map(noId)??[],attachments:attachments?.map(noId)??[],links:links?.map(noId)??[]
  };});
}
export function planRawLink(m:Model,i:number,target:RawLinkTarget,action:RawLinkAction):RawLinkPlanResult {
  if(!m.editable)return {refuse:'readonly'};
  if(action.kind==='edit-label')return {refuse:'kind',reason:'unsupported-label'};
  if(action.kind!=='replace-url'&&action.kind!=='unlink')return ambiguous();
  const f=m.flat[i];if(!Number.isInteger(i)||!f||target.path!==f.path||!Number.isInteger(target.index)||target.index<0)return ambiguous();
  // Also rejects duplicate paths, malformed metadata, multiple declarations and URL collisions.
  const overlay=readNodeResources(m,i);if(!overlay.ok)return ambiguous();
  const candidates=spans(m,i), span=candidates?.[target.index];
  if(!candidates||!span||span.url!==target.url||span.label!==target.label)return ambiguous();
  const projected=owners(m), links=projected[i].links;
  let c:Change;
  if(action.kind==='replace-url') {
    const key=urlKey(action.url);if(!key)return {refuse:'kind',reason:'invalid-url'};
    if(action.url===span.url)return {refuse:'nochange'};
    if(candidates.some((s,k)=>k!==target.index&&urlKey(s.url)===key)||overlay.localLinks.some(l=>new URL(l.url).href===key))return ambiguous();
    c={from:span.urlAt,to:span.urlAt+span.url.length,insert:action.url};links[target.index]={...links[target.index],url:action.url};
  } else {
    if(span.standalone)return {refuse:'kind',reason:'standalone-unlink'};
    c={from:span.start,to:span.end,insert:span.label};links.splice(target.index,1);
  }
  const expected=applyChanges(m.text,[c]), ownersExpected=JSON.stringify(projected), styles=JSON.stringify([...m.styles]);
  const p:Plan={changes:[c],expect:null,expectStyles:m.styles,focus:{kind:'path',path:f.path},checkAfter:after=>
    after.editable && after.text===expected && JSON.stringify(owners(after))===ownersExpected && JSON.stringify([...after.styles])===styles && readNodeResources(after,i).ok};
  return verifyPlan(m,p).ok?p:{refuse:'verify'};
}

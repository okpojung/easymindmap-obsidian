// Obsidian plugin only. This JSON scalar is NOT Core EMM Markdown and is not a
// Core export/round-trip contract. The existing nodes: path rekeyer carries the
// opaque line on rename/move. Native Markdown links are never overlay entries.
import {findEmmBlock, readStyles} from './emmBlock';
import {verifyPlan, type Plan, type PlanResult} from './edits';
import {applyChanges, lineEnd, type Change, type Model} from './model';

export interface ResourceLink { id: string; url: string; label?: string }
export interface ResourceAttachment { id: string; path: string; name: string; kind: 'file'|'audio'|'video'|'image'|'md'; size?: number }
interface Local { tags: string[]; links: ResourceLink[]; localAttachments?: ResourceAttachment[] }
export type AttachmentAction =
  | {kind:'attachment-add'; attachment: ResourceAttachment}
  | {kind:'attachment-add-many'; attachments: readonly ResourceAttachment[]}
  | {kind:'attachment-edit'; index:number; attachment: ResourceAttachment}
  | {kind:'attachment-delete'; index:number; id:string}
  | {kind:'attachment-move'; index:number; id:string; to:number};
export type NodeResourceRead = {ok: true; tags: string[]; localLinks: ResourceLink[]; localAttachments: ResourceAttachment[]; markdownLinks: ResourceLink[]} |
  {ok: false; markdownLinks: ResourceLink[]};
export type ResourceAction = AttachmentAction
  | {kind: 'tag-add'; value: string} | {kind: 'tag-edit'; index: number; value: string}
  | {kind: 'tag-delete'; index: number} | {kind: 'tag-move'; index: number; to: number}
  | {kind: 'link-add'; link: ResourceLink} | {kind:'link-move'; index:number; to:number; id:string}
  | {kind: 'link-edit'; source: 'local'|'markdown'; index: number; link: ResourceLink}
  | {kind: 'link-delete'; source: 'local'|'markdown'; index: number};
export const RESOURCE_LIMITS = {items: 64, tag: 128, id: 128, url: 2048, label: 512, bytes: 32768} as const;
const prop = 'obsidian-resources';
const invalid = () => { throw Error('invalid plugin resource metadata'); };
function plain(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && Object.getPrototypeOf(v) === Object.prototype;
}
function text(v: unknown, limit: number): v is string {
// eslint-disable-next-line no-control-regex -- rejects control characters in resource names and paths
  return typeof v === 'string' && v.length > 0 && v.length <= limit && v.trim() === v && !/[\u0000-\u001f\u007f\u2028\u2029]/.test(v);
}
function urlKey(v: string): string {
  if (!text(v, RESOURCE_LIMITS.url) || !/^https?:\/\/[^/\\?#\s]+/i.test(v) || /[\s\\]/.test(v)) invalid();
  return new URL(v).href;
}
function validLink(v: unknown): ResourceLink {
  if (!plain(v) || !Object.keys(v).every(k=>['id','url','label'].includes(k)) || !Object.prototype.hasOwnProperty.call(v,'id') || !Object.prototype.hasOwnProperty.call(v,'url')) throw Error('link');
  const {id,url} = v;
  const label = Object.prototype.hasOwnProperty.call(v,'label') ? v.label : undefined;
  if (!text(id, RESOURCE_LIMITS.id) || !text(url, RESOURCE_LIMITS.url) || (Object.prototype.hasOwnProperty.call(v,'label') && !text(label,RESOURCE_LIMITS.label))) throw Error('link');
  urlKey(url);
  return typeof label === 'string' ? {id,url,label} : {id,url};
}
const own = (v:object,k:string)=>Object.prototype.hasOwnProperty.call(v,k);
/** A literal vault-relative path, not a URL, OS path, or filename to resolve/normalize. */
export function isVaultResourcePath(v:unknown): v is string {
  return text(v,2048) && !/[\\:%?#<>"|*]/.test(v) && !v.startsWith('~') && v.split('/').every(s=>
    text(s,255) && !/[. ]$/.test(s) && !/^(?:\.obsidian|\.trash|\.git)$/i.test(s) && !/^(?:con|nul|aux|prn|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s));
}
function validAttachment(v: unknown):ResourceAttachment {
  if(!plain(v) || !['id','path','name','kind'].every(k=>own(v,k)) || !Object.keys(v).every(k=>['id','path','name','kind','size'].includes(k))) throw Error('attachment');
  const {id,path,name,kind}=v;
  if(!text(id,RESOURCE_LIMITS.id)||!isVaultResourcePath(path)||!text(name,255)||/[\\/]/.test(name)||!(kind==='file'||kind==='image'||kind==='audio'||kind==='video'||kind==='md')) throw Error('attachment');
  const a:ResourceAttachment={id,path,name,kind};
  if(own(v,'size')) { if(typeof v.size!=='number'||!Number.isSafeInteger(v.size)||v.size<0) throw Error('size'); a.size=v.size; }
  return a;
}
function local(v: unknown): Local {
  if (!plain(v) || !Object.keys(v).every(k=>k==='tags'||k==='links'||k==='localAttachments') || !Object.prototype.hasOwnProperty.call(v,'tags') || !Object.prototype.hasOwnProperty.call(v,'links')) throw Error('resources');
  const {tags,links} = v;
  if (!Array.isArray(tags) || !Array.isArray(links) || tags.length > RESOURCE_LIMITS.items || links.length > RESOURCE_LIMITS.items || !tags.every(t=>text(t, RESOURCE_LIMITS.tag)) || new Set(tags).size !== tags.length) throw Error('items');
  const out = links.map(validLink);
  if (new Set(out.map(l=>l.id)).size !== out.length || new Set(out.map(l=>urlKey(l.url))).size !== out.length) invalid();
  const result:Local={tags:[...tags],links:out};
  if(own(v,'localAttachments')) {
    if(!Array.isArray(v.localAttachments)||v.localAttachments.length>RESOURCE_LIMITS.items) throw Error('attachments');
    const a=v.localAttachments.map(validAttachment);
    if(new Set(a.map(x=>x.id)).size!==a.length||new Set(a.map(x=>x.path.normalize('NFC').toLowerCase())).size!==a.length) invalid();
    result.localAttachments=a;
  }
  return result;
}
function bounded(s: string): string {
  if(s.length > RESOURCE_LIMITS.bytes || new TextEncoder().encode(s).length > RESOURCE_LIMITS.bytes) invalid();
  return s;
}
function decode(s: string): Local {
  const v: unknown = JSON.parse(bounded(s));
  // JSON.parse discards duplicate keys. Scan valid JSON tokens before accepting
  // the resulting object; compare decoded keys (including Unicode escapes).
  const scopes: Set<string>[] = [];
  for (const token of s.matchAll(/"(?:\\.|[^"\\])*"|[{}]/g)) {
    const t=token[0];
    if(t==='{') scopes.push(new Set()); else if(t==='}') scopes.pop();
    else if(/^\s*:/.test(s.slice(token.index+t.length))) {
      const parsedRaw: unknown=JSON.parse(t); const k=typeof parsedRaw==='string'?parsedRaw:invalid(), keys=scopes[scopes.length-1];
      if(!keys || keys.has(k) || ['__proto__','prototype','constructor'].includes(k)) invalid();
      keys.add(k);
    }
  }
  return local(v);
}
function sharesMarkdownUrl(link: ResourceLink, native: readonly ResourceLink[]): boolean {
  const key=urlKey(link.url);
  return native.some(l=>{try{return new URL(l.url).href===key;} catch {return l.url===link.url;}});
}
interface Slot { value: Local; raw?:string; row?: number; header?: number; section?: number }
function slot(m: Model, path: string): Slot {
  const result: Slot = {value:{tags:[],links:[]}}, b=m.emm;
  const owners=m.flat.filter(f=>f.path===path);
  if (!path || owners.length!==1) invalid();
  if (!b) return result;
  if(b.close<0 || findEmmBlock(m.lines,b.close+1)) invalid();
  const sections = m.lines.slice(b.open+1,b.close).filter(l=>/^nodes\s*:/.test(l));
  if(sections.length>1 || sections.some(l=>!/^nodes:\s*$/.test(l))) invalid();
  const {section,styles} = readStyles(m.lines,b);
  if(!section) return result;
  // Append after existing entries, so a first node's leading comments keep their owner.
  result.section = section[1]-1;
  let line=section[0]+1;
  for (const [k,style] of styles) {
    const raw=style._source; if(!raw) throw Error('no source');
    for(const l of raw.prefix??[]) {if(m.lines[line++]!==l || (l.trim() && !l.trimStart().startsWith('#'))) invalid();}
    if(m.lines[line]!==raw.keyLine || !/^ {2}\S.*:\s*$/.test(raw.keyLine)) invalid();
    if(k===path) result.header=line;
    line++;
    let seen=false;
    for(const l of raw.lines) {
      if(m.lines[line]!==l || (l.trim() && !l.trimStart().startsWith('#') && !/^ {3,}/.test(l))) invalid(); // duplicate/ambiguous path header
      if(/^\s*["']?obsidian-resources["']?\s*:/.test(l)) {
        const hit=/^ {4}obsidian-resources:[ \t]*(.+?)\s*$/.exec(l);
        if(seen || !hit) throw Error('ambiguous property');
        seen=true;
        const value=decode(hit[1]);
        if(k===path) {
          if (value.links.some(link=>sharesMarkdownUrl(link,owners[0].node.links??[]))) invalid();
          result.row=line; result.value=value; result.raw=hit[1];
        }
      }
      line++;
    }
  }
  if(line<section[1] && !m.lines.slice(line,section[1]).every(l=>!l.trim() || l.trimStart().startsWith('#'))) invalid();
  return result;
}
/** Pass the unmodified buildModel model, not a UI object with merged links. A
 * malformed overlay never substitutes [] for the original Markdown links. */
export function readNodeResources(m: Model, target: number|string): NodeResourceRead {
  const candidates=typeof target==='string'?m.flat.filter(n=>n.path===target):[];
  const f=typeof target==='string'?(candidates.length===1?candidates[0]:undefined):Number.isInteger(target)?m.flat[target]:undefined;
  const markdownLinks=(f?.node.links??[]).map(l=>({...l}));
  if(!f) return {ok:false,markdownLinks};
  try { const {value}=slot(m,f.path); return {ok:true,tags:value.tags,localLinks:value.links,localAttachments:value.localAttachments??[],markdownLinks}; }
  catch {return {ok:false,markdownLinks};}
}
/** Given an already validated object of arrays, replace only the active member's
 * array. Preserve even escaped strings, whitespace and key order of all sibling members. */
function memberPatch(raw:string,key:keyof Local,array:string,action:ResourceAction):string {
  let depth=0,start=-1,active=false;
  for(const tok of raw.matchAll(/"(?:\\.|[^"\\])*"|[{}[\]]/g)) {
    const at=tok.index, s=tok[0];
    if(s[0]==='"') { if(depth===1) active=JSON.parse(s)===key; continue; }
    if(s==='['||s==='{') {if(depth===1&&active&&s==='[')start=at; depth++;}
    else {depth--; if(depth===1&&s===']'&&start!==-1){
      let replacement=array;
      if(key==='localAttachments') {
        // Retain the exact spelling, member order and spacing of every untouched reference.
        const old=raw.slice(start+1,at), items:string[]=[]; let level=0,pos=0;
        for(const x of old.matchAll(/"(?:\\.|[^"\\])*"|[{}[\],]/g)) {
          const v=x[0]; if(v==='['||v==='{')level++; else if(v===']'||v==='}')level--;
          else if(v===','&&!level){items.push(old.slice(pos,x.index));pos=x.index+1;}
        }
        if(old.trim())items.push(old.slice(pos));
        if(action.kind==='attachment-add')items.push(JSON.stringify(validAttachment(action.attachment)));
        else if(action.kind==='attachment-add-many')items.push(...action.attachments.map(x=>JSON.stringify(validAttachment(x))));
        else if(action.kind==='attachment-edit')items[action.index]=JSON.stringify(validAttachment(action.attachment));
        else if(action.kind==='attachment-delete')items.splice(action.index,1);
        else if(action.kind==='attachment-move')items.splice(action.to,0,items.splice(action.index,1)[0]);
        replacement='['+items.join(',')+']';
      }
      return raw.slice(0,start)+replacement+raw.slice(at+1);
    }}
  }
  return raw.slice(0,-1)+','+JSON.stringify(key)+':'+array+'}';
}
function patch(m: Model, path: string, s: Slot, json: string): Change {
  const field=`    ${prop}: ${json}`, at=(pos:number,insert:string)=>({from:pos,to:pos,insert});
  if(s.row!==undefined) {
    const l=m.lines[s.row], lead=/^ {4}obsidian-resources:[ \t]*/.exec(l)![0];
    return {from:m.lineStart[s.row]+lead.length,to:m.lineStart[s.row]+l.trimEnd().length,insert:json};
  }
  if(s.header!==undefined) return at(lineEnd(m,s.header),m.nl+field);
  const node=`  ${JSON.stringify(path)}:${m.nl}${field}`;
  if(s.section!==undefined) return at(lineEnd(m,s.section),m.nl+node);
  const section='nodes:'+m.nl+node;
  if(m.emm) return at(m.lineStart[m.emm.close],section+m.nl);
  // Insert before the first child rather than splitting a root's adjacent body.
  const block='```emm'+m.nl+section+m.nl+'```';
  const next=m.flat[1];
  return next && next.line>=0 ? at(m.lineStart[next.line],block+m.nl+m.nl) : at(m.text.length,m.nl+m.nl+block);
}
function contentSignature(m: Model): string {
  return JSON.stringify(m.flat.map(f=>[f.path,f.parent,f.node.text,
    Object.entries(m.styles.get(f.path)??{}).filter(([key])=>key!=='_source'),
    (f.node.links??[]).map(l=>[l.url,l.label]),
    (f.node.notes??[]).filter(n=>!(n.type==='code_block' && n.lang?.toLowerCase()==='emm')).map(n=>[n.type,n.text,n.lang,n.checked,n.html]),
    f.node.image,f.node.images,(f.node.attachments??[]).map(({id,...rest})=>rest)]));
}
export type ResourcePlanResult = PlanResult | {refuse:'kind'; reason:'markdown-link'};
/** IDs for new local links are supplied by the caller; editing preserves identity. */
export function planNodeResource(m: Model, i: number, a: ResourceAction): ResourcePlanResult {
  if(!m.editable) return {refuse:'readonly'};
  const f=m.flat[i]; if(!Number.isInteger(i)||!f) return {refuse:'kind'};
  try {
    if((a.kind==='link-edit'||a.kind==='link-delete') && a.source==='markdown') return {refuse:'kind',reason:'markdown-link'};
    // A different body parser may have treated a declaration comment as a heading.
    if(m.emm && m.flat.some(n=>n.line>=m.emm!.open && n.line<=m.emm!.close)) return {refuse:'verify'};
    const s=slot(m,f.path), before=JSON.stringify(s.value), {tags,links}=s.value;
    const attachments=s.value.localAttachments??[];
    const index=(x:number,n:number)=>{if(!Number.isInteger(x)||x<0||x>=n) invalid(); return x;};
    switch(a.kind) {
      case 'attachment-add-many': if(!Array.isArray(a.attachments)||!a.attachments.length||a.attachments.length+attachments.length>RESOURCE_LIMITS.items)invalid();attachments.push(...a.attachments.map(validAttachment));s.value.localAttachments=attachments;break;
      case 'attachment-add': attachments.push(validAttachment(a.attachment)); s.value.localAttachments=attachments; break;
      case 'attachment-edit': {const item=validAttachment(a.attachment); if(attachments[index(a.index,attachments.length)].id!==item.id)invalid(); attachments[a.index]=item; break;}
      case 'attachment-delete': case 'attachment-move': {
        const at=index(a.index,attachments.length); if(attachments[at].id!==a.id)invalid();
        const to=a.kind==='attachment-move'?index(a.to,attachments.length):-1;
        const [item]=attachments.splice(at,1); if(to>=0)attachments.splice(to,0,item); break;
      }
      case 'tag-add': tags.push(a.value); break;
      case 'tag-edit': tags[index(a.index,tags.length)]=a.value; break;
      case 'tag-delete': tags.splice(index(a.index,tags.length),1); break;
      case 'tag-move': {const from=index(a.index,tags.length), to=index(a.to,tags.length); tags.splice(to,0,tags.splice(from,1)[0]); break;}
      case 'link-add': case 'link-edit': {
        const link=validLink(a.link);
        if(sharesMarkdownUrl(link,f.node.links??[])) invalid();
        if(a.kind==='link-add') links.push(link);
        else {if(a.source!=='local' || links[index(a.index,links.length)].id!==link.id) invalid(); links[a.index]=link;}
        break;
      }
      case 'link-move': {const n=index(a.index,links.length),to=index(a.to,links.length);if(links[n].id!==a.id)invalid();links.splice(to,0,links.splice(n,1)[0]);break;}
      case 'link-delete': if(a.source!=='local') invalid(); links.splice(index(a.index,links.length),1); break;
      default: return {refuse:'kind'};
    }
    const validated=local(s.value), json=bounded(JSON.stringify(validated)); if(json===before) return {refuse:'nochange'};
    const key=a.kind.startsWith('tag-')?'tags':a.kind.startsWith('link-')?'links':'localAttachments';
    const field=s.raw ? bounded(memberPatch(s.raw,key,JSON.stringify(validated[key]),a)) : json;
    const change=patch(m,f.path,s,field), wanted=applyChanges(m.text,[change]), signature=contentSignature(m);
    const plan: Plan={changes:[change],expect:null,focus:{kind:'path',path:f.path},checkAfter:after=>{
      if(!after.editable || after.text!==wanted || contentSignature(after)!==signature) return false;
      const actual=readNodeResources(after,i);
      return actual.ok && JSON.stringify(slot(after,f.path).value)===json;
    }};
    return verifyPlan(m,plan).ok?plan:{refuse:'verify'};
  } catch {return {refuse:'verify'};}
}

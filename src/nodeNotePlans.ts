// Native MMD notes only. Parser-generated note IDs are never addresses: use an
// owner + visible ordinal from the same, unmodified buildModel snapshot.
import type {NoteBlock} from '@emm/model';
import {parseMarkdownToMap} from '@emm/parse';
import {fencedBlock, openFence, isClosingFence} from '@emm/fence';
import {findEmmBlock} from './emmBlock';
import {applyChanges, buildModel, lineEnd, type Change, type Model} from './model';
import {verifyPlan, type Plan, type Refusal} from './edits';

export type NodeNote = Omit<NoteBlock,'id'>;
export type NodeNoteAction = {kind:'add'; note:NodeNote} | {kind:'replace'; index:number; note:NodeNote} |
  {kind:'delete'; index:number} | {kind:'move'; index:number; to:number} | {kind:'check'; index:number; checked:boolean};
type Verification = ReturnType<typeof verifyPlan>;
export interface NodeNotePlan extends Plan {verify:(current:Model,readOnly?:boolean)=>Verification}
export type NodeNoteResult = NodeNotePlan | {refuse:Refusal};
const hidden=(n:NodeNote)=>n.type==='code_block' && n.lang?.toLowerCase()==='emm';
const content=(n:NoteBlock):NodeNote=>{const {id,...rest}=n; return rest;};
const key=(n:NodeNote)=>JSON.stringify([n.type,n.text,n.lang??null,n.checked??null,n.html??null]);
const invalid=():never=>{throw Error('unproven note source');};
const validIndex=(i:number,n:number)=>Number.isInteger(i)&&i>=0&&i<n;
/** Reading is semantic even when the physical source cannot safely be edited. */
export function readNodeNotes(m:Model,owner:number):readonly NodeNote[]|null {
  if (!validIndex(owner,m.flat.length)) return null;
  return (m.flat[owner].node.notes??[]).filter(n=>!hidden(n)).map(content);
}
interface Span {start:number; end:number; from:number; to:number; raw:string}
// Require the official parser to produce exactly one inert root note, not nodes,
// resources, or multiple notes. Never use a whole-document serializer for edits.
function probe(raw:string):NoteBlock {
  const p=parseMarkdownToMap('# Probe\n\n'+raw,'Probe',{sourceLines:true});
  if (!p || p.branches.length || p.centers?.length || p.root.text!=='Probe' || p.root.notes?.length!==1 || p.root.links?.length || p.root.images?.length || p.root.attachments?.length) invalid();
  return p!.root.notes![0];
}
function inspect(m:Model,i:number) {
  const f=m.flat[i];
  if (f.line<0 || (f.kind!=='heading' && f.kind!=='list')) invalid();
  const b=m.emm;
  if (b && (b.close<0 || findEmmBlock(m.lines,b.close+1) || m.flat.some(n=>n.line>=b.open && n.line<=b.close))) invalid();
  const modes=b?m.lines.slice(b.open+1,b.close).filter(l=>/^blocks\s*:/.test(l)):[];
  if (modes.length>1 || modes.some(l=>!/^blocks:\s*['"]?note['"]?\s*(?:#.*)?$/.test(l))) invalid();
  const stop=m.flat[i+1]?.line??m.lines.length, pad=f.kind==='list'?f.indent+' '.repeat(f.marker.length+1):'';
  if (stop<=f.line || pad.includes('\t')) invalid();
  const spans:Span[]=[], notes=f.node.notes??[];
  if (notes.length>256) invalid();
  let row=f.line+1, last=f.line;
  // Adjacent quote runs under blocks: note are node body (including body code).
  if (modes.length) while(row<stop && /^\s*>/.test(m.lines[row])) last=row++;
  let matched=0, declarationAt=-1;
  while (row<stop) {
    const l=m.lines[row]; if (!l.trim()) { row++; continue; }
    if (b && row===b.open) {
      if (b.close>=stop || matched>=notes.length || !hidden(notes[matched])) invalid();
      declarationAt=spans.length; matched++; row=b.close+1; last=b.close; continue;
    }
    // Keep outdented list notes readable, but don't claim them on writes.
    if (!l.startsWith(pad)) invalid();
    const start=row, s=l.slice(pad.length), fence=openFence(s);
    if (/^>/.test(s)) {
      while (++row<stop && m.lines[row].startsWith(pad+'>')) { /* one quote run */ }
    } else if (fence && /^`/.test(s)) {
      if (fence.info.toLowerCase()==='emm') invalid();
      while (++row<stop && !isClosingFence(m.lines[row],fence.ticks)) { /* nested shorter fences are content */ }
      if (row>=stop || !m.lines[row].startsWith(pad)) invalid(); row++;
    } else if (/^\|.*\|[ \t]*$/.test(s)) {
      while (++row<stop && m.lines[row].startsWith(pad+'|') && /\|[ \t]*$/.test(m.lines[row])) { /* one table */ }
    } else if (/^[-*+][ \t]+\[[ xX]\][ \t]+\S/.test(s)) row++;
    else invalid(); // no ownership guess for plain paragraphs, embeds, unknown syntax
    const from=m.lineStart[start], to=lineEnd(m,row-1), raw=m.text.slice(from,to);
    if (to-from>100000 || matched>=notes.length || hidden(notes[matched]) || key(probe(raw))!==key(notes[matched])) invalid();
    spans.push({start,end:row-1,from,to,raw}); matched++; last=row-1;
  }
  if (matched!==notes.length) invalid();
  return {spans,pad,last,declarationAt};
}
function render(n:NodeNote,pad:string,nl:string):string {
  // eslint-disable-next-line no-control-regex -- rejects control characters in note text
  if (!n || typeof n.text!=='string' || !n.text.trim() || n.text.length>100000 || /[\r\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u2028\u2029]/.test(n.text)) invalid();
  const allowed=['type','text',...(n.type==='code_block'?['lang']:n.type==='checklist'?['checked']:[])];
  if (!Object.keys(n).every(k=>allowed.includes(k)) || !Object.prototype.hasOwnProperty.call(n,'type') || !Object.prototype.hasOwnProperty.call(n,'text')) invalid();
  let lines:string[];
  switch (n.type) {
    case 'paragraph': lines=n.text.split('\n').map(l=>pad+'> '+l); break;
    case 'code_block':
      if (pad || (n.lang!==undefined && (typeof n.lang!=='string' || !/^[a-zA-Z0-9_+.-]{1,40}$/.test(n.lang) || hidden(n)))) invalid();
      lines=fencedBlock(n.text,n.lang).split('\n'); break;
    case 'checklist':
      if (typeof n.checked!=='boolean' || n.text.includes('\n')) invalid();
      lines=[pad+`- [${n.checked?'x':' '}] ${n.text}`]; break;
    case 'table': {
      const rows=n.text.split('\n'), cells=(row:string)=>row.split(/(?<!\\) \| /);
      const width=cells(rows[0]).length;
      if (width<2 || rows.some(r=>cells(r).length!==width || !r.trim())) invalid();
      lines=rows.map(r=>pad+'| '+r+' |');
      if (!rows[1] || !/^[ :|-]+$/.test(rows[1])) lines.splice(1,0,pad+'|'+Array(width).fill('---').join('|')+'|');
      break;
    }
    default:return invalid();
  }
  const raw=lines.join(nl);
  if (key(probe(raw))!==key(n)) invalid(); // reject silent normalization/truncation
  return raw;
}
function ownerState(m:Model):string {
  return JSON.stringify(m.flat.map(f=>[f.idx,f.kind,f.depth,f.parent,f.children,f.path,f.node.text,(f.node.links??[]).map(l=>[l.url,l.label]),f.node.images,f.node.image,
    (f.node.attachments??[]).map(({id,...v})=>v)]));
}
/** The standard structural verifier intentionally prohibits new notes. For add
 * and replace, use an explicit content-edit verifier; never substitute a mock
 * baseline. For the other three actions also run verifyPlan on the real input. */
export function verifyNodeNotePlan(current:Model,p:NodeNotePlan,readOnly=false):Verification { return p.verify(current,readOnly); }
export function planNodeNote(m:Model,owner:number,action:NodeNoteAction,readOnly=false):NodeNoteResult {
  if (readOnly || !m.editable) return {refuse:'readonly'};
  if (!validIndex(owner,m.flat.length)) return {refuse:'kind'};
  try {
    const {spans,pad,last,declarationAt}=inspect(m,owner), f=m.flat[owner];
    const desired=(f.node.notes??[]).slice(), visible=desired.map((n,index)=>hidden(n)?-1:index).filter(i=>i>=0);
    const changes:Change[]=[];
    const patch=(s:Span,insert:string)=>changes.push({from:s.from,to:s.to,insert});
    const eol=(row:number)=>m.lineStart[row+1]===undefined?m.nl:m.text.startsWith('\r\n',lineEnd(m,row))?'\r\n':'\n';
    if (action.kind==='add') {
      const nl=eol(last), raw=render(action.note,pad,nl), at=lineEnd(m,last);
      desired.push(probe(raw)); changes.push({from:at,to:at,insert:nl+nl+raw});
    } else {
      if (!validIndex(action.index,spans.length)) invalid();
      const k=visible[action.index], s=spans[action.index];
      if (action.kind==='replace') {
        const raw=render(action.note,pad,eol(s.start));
        if (key(desired[k])===key(action.note)) return {refuse:'nochange'};
        desired[k]=probe(raw); patch(s,raw);
      } else if (action.kind==='delete') { desired.splice(k,1); patch(s,''); }
      else if (action.kind==='check') {
        if (desired[k].type!=='checklist' || typeof action.checked!=='boolean') invalid();
        if (desired[k].checked===action.checked) return {refuse:'nochange'};
        const hit=/^[ \t]*[-*+][ \t]+\[([ xX])\]/.exec(s.raw); if (!hit) return invalid();
        const at=s.from+hit[0].length-2;
        changes.push({from:at,to:at+1,insert:action.checked?'x':' '}); desired[k]={...desired[k],checked:action.checked};
      } else if (action.kind==='move') {
        if (!validIndex(action.to,spans.length)) invalid();
        if (action.to===action.index) return {refuse:'nochange'};
        const lo=Math.min(action.index,action.to),hi=Math.max(action.index,action.to);
        if (lo<declarationAt && declarationAt<=hi) invalid();
        const order=spans.map((_,j)=>j); order.splice(action.to,0,order.splice(action.index,1)[0]);
        const old=desired.slice();
        for(let j=lo;j<=hi;j++) { desired[visible[j]]=old[visible[order[j]]]; patch(spans[j],spans[order[j]].raw); }
      } else invalid();
    }
    const expected=applyChanges(m.text,changes);
    if (expected===m.text) return {refuse:'nochange'};
    const original=m.text,title=m.title, state=ownerState(m), wanted=m.flat.map((n,i)=>(i===owner?desired:n.node.notes??[]).map(key));
    const anchors=m.flat.map(n=>n.line<0?-1:m.lineStart[n.line]+changes.reduce((d,c)=>d+(c.to<=m.lineStart[n.line]?c.insert.length-c.to+c.from:0),0));
    const styles=JSON.stringify([...m.styles]), expectedChanges=JSON.stringify(changes);
    const checkAfter=(after:Model)=>after.editable && after.text===expected && after.title===title && ownerState(after)===state && JSON.stringify([...after.styles])===styles &&
      after.flat.every((n,i)=>(n.line<0?-1:after.lineStart[n.line])===anchors[i] && JSON.stringify((n.node.notes??[]).map(key))===JSON.stringify(wanted[i]));
    const contentEdit=action.kind==='add' || action.kind==='replace';
    const p:NodeNotePlan={changes,expect:null,expectStyles:m.styles,focus:{kind:'path',path:f.path},checkAfter,
      ...(action.kind==='delete'?{removed:f.node.notes![visible[action.index]].text}:{}),verify:(current,hostReadOnly=false)=>{
        if (hostReadOnly || !current.editable || current.text!==original || current.title!==title || JSON.stringify(p.changes)!==expectedChanges) return {ok:false};
        const sorted=[...p.changes].sort((a,b)=>a.from-b.from); let end=0;
        for (const c of sorted) { if (!Number.isSafeInteger(c.from) || !Number.isSafeInteger(c.to) || c.from<end || c.to<c.from || c.to>original.length) return {ok:false}; end=c.to; }
        if (!contentEdit) {const v=verifyPlan(current,p); return v.ok && checkAfter(v.model)?v:{ok:false};}
        const text=applyChanges(current.text,p.changes); if(text!==expected) return {ok:false};
        const after=buildModel(text,title); return after && checkAfter(after)?{ok:true,text,model:after}:{ok:false};
      }};
    return verifyNodeNotePlan(m,p).ok?p:{refuse:'verify'};
  } catch { return {refuse:'kind'}; }
}

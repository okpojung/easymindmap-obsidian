// SVG host port of Core 64fe3eb NodeRenderer table/code blocks.
// Share EMM parsing/measurement. User code is never executed; HTML is sanitized and sandboxed.
import type {LaidOutNode} from '@/layout/types';
import {layoutNodeBlocks,blockGaps,type NodeBlockLayout} from '@/editor/node-renderer/nodeBlocks';
import {cellLines,cellLineY,rowTop,MD_TABLE_CELL_PAD_X,MD_TABLE_COPY_STRIP} from '@/editor/node-renderer/mdTable';
import {MD_CODE_PAD_X,MD_CODE_PAD_Y} from '@/editor/node-renderer/mdCode';
import {parseInlineMarks} from '@/editor/node-renderer/inlineMarks';
import {measureTextPx} from '@/layout/textMeasure';
import {htmlBlockDoc} from './emm-ui/code-render';
import {buildMdTable} from '../vendor/emm-ui/editor/node-renderer/TableDialog';
const NS='http://www.w3.org/2000/svg';
function s(tag:string,attrs:Record<string,string|number>,parent:SVGElement):SVGElement {const e=parent.ownerDocument.createElementNS(NS,tag);for(const [k,v]of Object.entries(attrs))e.setAttribute(k,String(v));parent.appendChild(e);return e;}
export type RichBlock=NodeBlockLayout & {at:number;top:number;ordinal:number};
export interface RichLayout {blocks:RichBlock[];lineTops:number[];height:number}
export function layoutRichBlocks(node:LaidOutNode,lineCount:number,fontSize:number,lineHeight:number):RichLayout|null {
 const source=layoutNodeBlocks(node.text,fontSize);if(!source)return null;
 const blocks=source.blocks.map(b=>({...b,at:node._manualStarts?.[b.beforeLines]??lineCount,top:0,ordinal:0}));
 const ord={table:0,code:0},lineTops:number[]=[];let y=0,bi=0;
 for(let i=0;i<=lineCount;i++){
  while(bi<blocks.length&&blocks[bi].at===i){const b=blocks[bi],g=blockGaps(blocks,bi,lineCount);b.top=y+g.above;b.ordinal=ord[b.kind]++;y+=g.above+b.blockH+g.below;bi++;}
  if(i<lineCount){lineTops.push(y);y+=lineHeight;}
 }
 return {blocks,lineTops,height:y};
}
export interface RichPaint {x:number;y:number;color:string;border:string;fontFamily:string;readOnly:boolean;onCopyText?:(text:string)=>Promise<void>;onEdit?:(kind:'table'|'code',index:number)=>void}
export function paintRichBlocks(parent:SVGGElement,layout:RichLayout,opts:RichPaint):void {
 for(const b of layout.blocks){
  const g=s('g',{[b.kind==='table'?'data-node-table':'data-node-code']:b.ordinal},parent),x=opts.x,y=opts.y+b.top;
  g.addEventListener('dblclick',e=>{e.stopPropagation();if(!opts.readOnly)opts.onEdit?.(b.kind,b.ordinal);});
  const copy=s('text',{'data-copy-block':b.kind,x:x+b.w-6,y:y+(b.kind==='table'?MD_TABLE_COPY_STRIP*.7:b.headH*.7),'text-anchor':'end','font-size':10,fill:opts.color,role:'button',tabindex:0,'aria-label':b.kind==='table'?'표 복사':'코드 복사'},g);copy.textContent='⧉';copy.classList.add('emm-copy-block');
  const doCopy=async()=>{try{const text=b.kind==='table'?buildMdTable(b.headers,b.rows,b.aligns):b.code.join('\n');if(opts.onCopyText)await opts.onCopyText(text);else{const clipboard=parent.ownerDocument.defaultView?.navigator.clipboard;if(!clipboard)throw Error('Clipboard unavailable');await clipboard.writeText(text);}copy.textContent='복사됨';}catch{copy.textContent='복사 실패';}parent.ownerDocument.defaultView?.setTimeout(()=>{copy.textContent='⧉';},1500);};
  for(const type of ['pointerdown','pointerup','dblclick'])copy.addEventListener(type,e=>e.stopPropagation());copy.addEventListener('click',e=>{e.stopPropagation();void doCopy();});copy.addEventListener('keydown',e=>{const key=e as KeyboardEvent;if(key.key==='Enter'||key.key===' '){key.preventDefault();key.stopPropagation();void doCopy();}});
  if(b.kind==='table'){
   const top=y+MD_TABLE_COPY_STRIP,all=[b.headers,...b.rows],xs:number[]=[];let offset=x;
   for(const w of b.colWs){xs.push(offset);offset+=w;}
   s('rect',{x,y:top,width:b.w,height:b.h,fill:'transparent'},g);
   s('rect',{x,y:top,width:b.w,height:b.rowHs[0],fill:opts.border,opacity:.16},g);
   s('rect',{x,y:top,width:b.w,height:b.h,fill:'none',stroke:opts.border,'stroke-width':1,opacity:.75},g);
   for(let r=1;r<all.length;r++)s('line',{x1:x,y1:top+rowTop(b,r),x2:x+b.w,y2:top+rowTop(b,r),stroke:opts.border,'stroke-width':.7,opacity:.55},g);
   for(const xx of xs.slice(1))s('line',{x1:xx,y1:top,x2:xx,y2:top+b.h,stroke:opts.border,'stroke-width':.7,opacity:.55},g);
   all.forEach((cells,r)=>cells.forEach((cell,c)=>cellLines(cell).forEach((line,k,ls)=>{
    const segments=parseInlineMarks(line),widths=segments.map(sg=>measureTextPx(sg.text,b.cellFs,{weight:r===0||sg.b?700:400,italic:sg.i,family:opts.fontFamily})),tw=widths.reduce((a,v)=>a+v,0);
    let xx=b.aligns[c]==='center'?xs[c]+b.colWs[c]/2-tw/2:b.aligns[c]==='right'?xs[c]+b.colWs[c]-MD_TABLE_CELL_PAD_X-tw:xs[c]+MD_TABLE_CELL_PAD_X;
    const text=s('text',{y:top+rowTop(b,r)+cellLineY(b,b.rowHs[r],ls.length,k),'font-size':b.cellFs,fill:opts.color,'font-family':opts.fontFamily},g);
    segments.forEach((sg,j)=>{const span=s('tspan',{x:xx,'font-weight':r===0||sg.b?700:400,'font-style':sg.i?'italic':'normal','text-decoration':[sg.s?'line-through':'',sg.u?'underline':''].filter(Boolean).join(' ')||'none'},text);span.textContent=sg.text;xx+=widths[j];});
   })));
  }else{
   s('rect',{x,y,width:b.w,height:b.h,rx:5,fill:'#F1F5F9',stroke:'#CBD5E1','stroke-width':.8},g);
   const label=s('text',{x:x+MD_CODE_PAD_X,y:y+b.headH*.7,'font-size':Math.max(9,b.codeFs-2),fill:'#64748B','font-family':'monospace'},g);label.textContent=b.lang||'Code';
   const r=b.render,rx=x+MD_CODE_PAD_X,ry=y+b.headH+MD_CODE_PAD_Y;
   if(r?.kind==='mermaid'&&r.src?.startsWith('data:image/svg+xml;base64,'))s('image',{x:rx,y:ry,width:r.w,height:r.h,href:r.src,'data-node-mermaid':b.ordinal},g);
   else if(r?.kind==='html'){const box=s('foreignObject',{x:rx,y:ry,width:r.w,height:r.h,'data-node-html':b.ordinal},g),frame=parent.ownerDocument.createElement('iframe');frame.title='HTML 미리보기';frame.setAttribute('sandbox','');frame.setAttribute('referrerpolicy','no-referrer');frame.tabIndex=-1;frame.style.cssText='display:block;border:0;pointer-events:none;width:'+r.nw+'px;height:'+r.nh+'px;transform-origin:0 0;transform:scale('+(r.w/r.nw)+')';frame.srcdoc=r.html??htmlBlockDoc(b.code.join('\n'),parent.ownerDocument);box.appendChild(frame);}
   else b.code.forEach((line,j)=>{const text=s('text',{x:x+MD_CODE_PAD_X,y:y+b.headH+MD_CODE_PAD_Y+b.lineH*(j+.78),'font-size':b.codeFs,fill:'#334155','font-family':"ui-monospace, 'Cascadia Mono', Consolas, monospace",'xml:space':'preserve'},g);text.textContent=line;});
   g.appendChild(copy);
  }
 }
}

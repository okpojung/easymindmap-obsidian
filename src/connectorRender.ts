import type {ConnectorRow} from './connectorPlans';
import {arrowHead, connectorJumps, connectorMid, connectorPath, connectorPoints, jumpRadius, labelBox, type CBox, type CPoint} from '../vendor/emm-ui/editor/canvas/connectorGeometry';
import { createIn } from './domFactory';
export type {CBox} from '../vendor/emm-ui/editor/canvas/connectorGeometry';

export interface ConnectorDrawOptions {
  selected: number | null;
  /** Inspection only, including in read-only mode; no document mutation API. */
  onSelect(number: number): void;
  /** Optional fallback for declarations without a color. Only literal hex colors. */
  color?: string;
  readOnly?: boolean;
  /** Dedicated group above nodes, if the host separates lines from labels. */
  labelHost?: SVGGElement;
}
export interface ConnectorBounds {minX:number; minY:number; maxX:number; maxY:number}
export interface ConnectorDrawResult {count:number; bounds?:ConnectorBounds}
const NS='http://www.w3.org/2000/svg';
// Core64 ConnectorLayer defaults, label metrics, device hit widths and selection styles.
const BLUE='#2563EB', FONT=13, LINE_H=17;
const FAMILY="'Pretendard Variable','Pretendard','Inter',-apple-system,BlinkMacSystemFont,system-ui,sans-serif";
const PRIMARY='var(--interactive-accent, #2563EB)', SURFACE='var(--background-primary, white)', TEXT='var(--text-normal, currentColor)';
const safeColor=(s?:string)=>s&&/^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test(s)?s:undefined;
const round=(n:number)=>Math.round(n*100)/100;
// Prevent nonfinite intermediate SVG geometry too (Core's fmt multiplies by 10).
const coord=(n:number)=>Number.isFinite(n)&&Math.abs(n)<=Number.MAX_SAFE_INTEGER;
const validBox=(b:CBox)=>[b.x,b.y,b.w,b.h].every(coord)&&b.w>0&&b.h>0;
const safeD=(d:string)=>!!d&&!/NaN|Infinity/.test(d);

/** Replaces the contents of the dedicated connector host(s). All indices/boxes are
 * from ONE visible layout and ONE readConnectors snapshot. Bounds are conservative
 * world-space ink extents, excluding the invisible interaction stroke. */
export function drawConnectors(host:SVGGElement, rows:readonly ConnectorRow[], boxes:ReadonlyMap<number,CBox>, opts:ConnectorDrawOptions):ConnectorDrawResult {
  const doc=host.ownerDocument, labelsHost=opts.labelHost??host;
  if(labelsHost.ownerDocument!==doc)throw new TypeError('connector-host-document-mismatch');
  function svg<K extends keyof SVGElementTagNameMap>(tag:K,attrs:Record<string,number|string|undefined>,parent?:SVGElement){
    const el=doc.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))if(v!==undefined)el.setAttribute(k,String(v));
    parent?.appendChild(el);return el;
  }
  const lines=svg('g',{'data-connector-layer':'lines'}),labels=svg('g',{'data-connector-layer':'labels'});
  const hitSize=doc.defaultView?.matchMedia?.('(pointer: coarse)').matches?24:14;
  let ctx:CanvasRenderingContext2D|null|undefined;
  function textWidth(s:string){
    if(ctx===undefined){try{ctx=createIn(doc,'canvas').getContext('2d');}catch{ctx=null;}if(ctx)ctx.font=`500 ${FONT}px ${FAMILY}`;}
    const w=ctx?.measureText(s).width;return w!==undefined&&coord(w)&&w>=0?w:s.length*FONT*0.6;
  }
  function interactive(el:SVGElement, number:number,owner:SVGGElement){
    el.setAttribute('cursor','pointer');
    const stop=(e:Event)=>e.stopPropagation();
    el.addEventListener('pointerdown',stop);el.addEventListener('mousedown',stop);el.addEventListener('dblclick',stop);
    el.addEventListener('click',e=>{stop(e);if(owner.contains(el))opts.onSelect(number);});
    el.addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;e.preventDefault();stop(e);if(!e.repeat&&owner.contains(el))opts.onSelect(number);});
  }
  const obstacles=[...boxes.values()].filter(validBox), used=new Set<number>(),dupes=new Set<number>();
  for(const r of rows){if(used.has(r.number))dupes.add(r.number);used.add(r.number);}
  const list:{row:ConnectorRow;pts:CPoint[];r:number;width:number}[]=[];
  for(const row of rows){
    if(!Number.isSafeInteger(row.number)||row.number<=0||dupes.has(row.number)||row.fromIndex===row.toIndex)continue;
    const a=boxes.get(row.fromIndex),b=boxes.get(row.toIndex),s=row.spec;
    if(!a||!b||a===b||!validBox(a)||!validBox(b)||!coord(s.offset??0))continue;
    const pts=connectorPoints(a,b,obstacles,s.fromSide,s.toSide,s.offset);
    if(pts.length<2||!pts.every(p=>coord(p.x)&&coord(p.y)))continue;
    const width=s.width!==undefined&&Number.isFinite(s.width)&&s.width>0?Math.min(8,s.width):1.6;
    list.push({row,pts,width,r:jumpRadius(width)});
  }
  const jumps=connectorJumps(list);let bounds:ConnectorBounds|undefined,count=0;
  function cover(x:number,y:number,w:number,h:number){const x0=x-w,y0=y-h,x1=x+w,y1=y+h;
    if(!bounds)bounds={minX:x0,minY:y0,maxX:x1,maxY:y1};else {bounds.minX=Math.min(bounds.minX,x0);bounds.minY=Math.min(bounds.minY,y0);bounds.maxX=Math.max(bounds.maxX,x1);bounds.maxY=Math.max(bounds.maxY,y1);}}
  list.forEach(({row,pts,r,width},i)=>{
    const s=row.spec,n=row.number,selected=!opts.readOnly&&opts.selected===n, color=safeColor(s.color)??safeColor(opts.color)??BLUE;
    const d=connectorPath(pts,s.shape??'rounded',undefined,{xs:jumps[i],r});if(!safeD(d))return;
    const size=7+width*2.2,arrows=s.arrows??'end',end=pts.length-1;
    const heads:{end:string;d:string}[]=[];
    if(arrows==='end'||arrows==='both')heads.push({end:'end',d:arrowHead(pts[end],pts[end-1],size)});
    if(arrows==='start'||arrows==='both')heads.push({end:'start',d:arrowHead(pts[0],pts[1],size)});
    if(heads.some(h=>!safeD(h.d)))return;
    const group=svg('g',{'data-connector-number':n,'data-selected':selected?'1':undefined},lines);
    const path={d,fill:'none','stroke-linecap':'round','stroke-linejoin':'round'};
    const dash=s.dash==='dashed'?`${round(width*4)} ${round(width*3)}`:s.dash==='dotted'?`${round(Math.max(0.1,width*0.1))} ${round(width*2.4)}`:undefined;
    if(selected)svg('path',{...path,stroke:PRIMARY,'stroke-width':width+7,'stroke-opacity':0.22,'data-connector-highlight':'1'},group);
    svg('path',{...path,stroke:color,'stroke-width':width,'stroke-dasharray':dash,'data-connector-path':'1'},group);
    for(const h of heads)svg('path',{d:h.d,fill:color,stroke:'none','data-connector-arrow':h.end},group);
    svg('path',{...path,stroke:'transparent','stroke-width':Math.max(hitSize,width+8),'pointer-events':'stroke','data-connector-hit':'1',role:'button',tabindex:0,'aria-label':`연결선 ${n}: ${s.from} → ${s.to}`,'aria-pressed':opts.selected===n?'true':'false'},group);
    interactive(group,n,host);
    const pad=Math.max(width/2+(selected?3.5:0),r+width/2,heads.length?size*1.2:0)+0.1;
    for(const p of pts)cover(p.x,p.y,pad,pad);
    count++;
    if(!s.label?.trim())return;
    const text=s.label.split('\n'),shape=s.labelShape??'rounded';let w=12;
    for(const ln of text)w=Math.max(w,textWidth(ln));w+=16;let h=text.length*LINE_H+10;
    if(shape==='ellipse'){w=w*1.25+4;h*=1.3;}
    const b=labelBox(connectorMid(pts),w,h,s.labelPlace??'center');
    if(![b.x,b.y,w,h,...Object.values(b.stub??{})].every(coord))return;
    const g=svg('g',{'data-connector-number':n,'data-connector-label':n},labels);interactive(g,n,labelsHost);
    if(b.stub)svg('line',{...b.stub,stroke:color,'stroke-width':width,'stroke-dasharray':dash,'stroke-linecap':'round'},g);
    const boxStyle={fill:SURFACE,stroke:selected?PRIMARY:color,'stroke-width':selected?1.8:1.2};
    const x=b.x-w/2,y=b.y-h/2;
    if(shape==='ellipse')svg('ellipse',{cx:b.x,cy:b.y,rx:w/2,ry:h/2,...boxStyle},g);
    else if(shape!=='none')svg('rect',{x,y,width:w,height:h,rx:shape==='pill'?h/2:shape==='rectangle'?2:8,...boxStyle},g);
    else if(selected)svg('rect',{x:x-2,y:y-2,width:w+4,height:h+4,rx:6,fill:'none',stroke:PRIMARY,'stroke-width':1.2,'stroke-dasharray':'3 3'},g);
    const t=svg('text',{x:b.x,'text-anchor':'middle','font-size':FONT,'font-family':FAMILY,'font-weight':500,fill:TEXT,stroke:shape==='none'?SURFACE:undefined,'stroke-width':shape==='none'?4:undefined,'stroke-linejoin':'round','paint-order':'stroke'},g);
    const base=b.y-(text.length-1)*LINE_H/2;
    text.forEach((ln,k)=>{svg('tspan',{x:b.x,y:base+k*LINE_H+FONT*0.35},t).textContent=ln||' ';});
    cover(b.x,b.y,w/2+3,h/2+3);
  });
  if(labelsHost===host)host.replaceChildren(lines,labels);else {host.replaceChildren(lines);labelsHost.replaceChildren(labels);}
  return bounds?{count,bounds}:{count};
}

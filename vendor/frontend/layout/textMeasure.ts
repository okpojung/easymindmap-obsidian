// Vendored base: core2 editor/node-renderer/textMeasure.ts (2026-11-14).
// Obsidian host extensions: interface font fallback and conservative font/ink
// metrics. Advance width alone and a fixed .75*lineHeight baseline do not cover
// large fallback fonts or italic overhang.
const APP_FONT="'Pretendard Variable','Pretendard','Inter',-apple-system,BlinkMacSystemFont,system-ui,sans-serif";
let ctx:CanvasRenderingContext2D|null=null,ctxFont='',hostDefaultFamily='';
export function setMeasurementDefaultFont(family?:string):void{hostDefaultFamily=family?.trim()||'';}
export interface MeasureOpts{bold?:boolean;italic?:boolean;weight?:number;family?:string}
export interface MeasuredText{width:number;ascent:number;descent:number;leftOverhang:number;rightOverhang:number}
const metricsCache=new Map<string,MeasuredText>(),CACHE_MAX=200_000;
let measureVer=0;
export function measureVersion():number{return measureVer;}
if(typeof document!=='undefined')document.fonts?.addEventListener?.('loadingdone',()=>{metricsCache.clear();measureVer++;});
function finite(v:unknown,fallback:number):number{return typeof v==='number'&&Number.isFinite(v)?v:fallback;}
export function measureTextMetricsPx(text:string,fontSize:number,opts:MeasureOpts={}):MeasuredText{
 const family=opts.family&&opts.family!=='inherit'?opts.family:hostDefaultFamily||APP_FONT;
 const weight=opts.weight??(opts.bold?700:500),font=`${opts.italic?'italic ':''}${weight} ${fontSize}px ${family}`,key=font+'\u0001'+text;
 const hit=metricsCache.get(key);if(hit)return hit;
 // eslint-disable-next-line obsidianmd/prefer-create-el -- detached measurement canvas; this shared layout library also runs where Obsidian's createEl helpers do not exist
 if(!ctx&&typeof document!=='undefined')ctx=document.createElement('canvas').getContext('2d');
 if(!ctx)return {width:Array.from(text).length*fontSize*.6,ascent:fontSize*.8,descent:fontSize*.2,leftOverhang:0,rightOverhang:0};
 if(ctxFont!==font){ctx.font=font;ctxFont=font;}
 const m=ctx.measureText(text),width=m.width;
 const result={width,
  ascent:Math.max(0,finite(m.fontBoundingBoxAscent,fontSize*.8),finite(m.actualBoundingBoxAscent,0)),
  descent:Math.max(0,finite(m.fontBoundingBoxDescent,fontSize*.2),finite(m.actualBoundingBoxDescent,0)),
  leftOverhang:Math.max(0,finite(m.actualBoundingBoxLeft,0)),
  rightOverhang:Math.max(0,finite(m.actualBoundingBoxRight,width)-width)};
 if(metricsCache.size>=CACHE_MAX)metricsCache.clear();metricsCache.set(key,result);return result;
}
export function measureTextPx(text:string,fontSize:number,opts:MeasureOpts={}):number{return measureTextMetricsPx(text,fontSize,opts).width;}
export function measureTextBlockMetrics(lines:readonly string[],fontSize:number,opts:MeasureOpts={}){
 let ascent=0,descent=0,leftOverhang=0,rightOverhang=0;
 for(const line of lines){const m=measureTextMetricsPx(line,fontSize,opts);ascent=Math.max(ascent,m.ascent);descent=Math.max(descent,m.descent);leftOverhang=Math.max(leftOverhang,m.leftOverhang);rightOverhang=Math.max(rightOverhang,m.rightOverhang);}
 return {ascent,descent,leftOverhang,rightOverhang};
}

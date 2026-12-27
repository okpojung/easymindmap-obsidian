import {sizeNodeForText} from '../vendor/frontend/editor/node-renderer/sizeNodeForText';
import {shapeTextBox} from '../vendor/frontend/editor/node-renderer/shapeTextBounds';
import {measureTextMetricsPx,measureTextBlockMetrics,setMeasurementDefaultFont} from '../vendor/frontend/layout/textMeasure';
import {STYLE_SHAPES} from '../src/styleContract';
let checks=0;function ok(v:unknown,s:string){checks++;if(!v)throw Error(s);}
const old=globalThis.document,fonts:string[]=[];
const context={font:'',measureText(s:string){
 fonts.push(this.font);const size=Number(this.font.match(/([\d.]+)px/)?.[1]||14),width=Array.from(s).length*size*(this.font.includes('HostWide') ? .9 : .65),italic=this.font.startsWith('italic ');
 return {width,fontBoundingBoxAscent:Math.ceil(size*1.07),fontBoundingBoxDescent:Math.ceil(size*.31),actualBoundingBoxAscent:size,actualBoundingBoxDescent:size*.2,actualBoundingBoxLeft:italic?size*.2:0,actualBoundingBoxRight:width+(italic?size*.3:0)};
}};
Object.defineProperty(globalThis,'document',{configurable:true,writable:true,value:{createElement:()=>({getContext:()=>context}),createElementNS:()=>({getContext:()=>context})}});
try{
 setMeasurementDefaultFont('HostWide');const host=measureTextMetricsPx('host family',24);ok(fonts[fonts.length-1]?.includes('HostWide'),'host fallback used');
 const explicit=measureTextMetricsPx('host family',24,{family:'Explicit'});ok(explicit.width<host.width,'explicit family wins');
 setMeasurementDefaultFont();measureTextMetricsPx('reset family',24);ok(!fonts[fonts.length-1]?.includes('HostWide'),'fallback does not leak after reset');
 const label='한글과 English 글자를 크게 기울여도 도형 경계 밖으로 나가면 안 됩니다';
 for(const shape of STYLE_SHAPES)for(const fontSize of [14,24,48,72])for(const pad of [undefined,'tight','wide'])for(const borderStyle of ['solid','double']){
  const n=sizeNodeForText(label,1,{shape,fontSize,pad,borderStyle,textItalic:true,textWeight:700,fontFamily:'Explicit'});
  const m=measureTextBlockMetrics(n.lines,fontSize,{family:'Explicit',italic:true,weight:700}),b=shapeTextBox(shape,n.w,n.h,n.padX,n.padY,borderStyle);
  ok(n.lineHeight>=m.ascent+m.descent,'line height covers full font metrics');
  const base=b.cy-n.lines.length*n.lineHeight/2+(n.lineHeight+m.ascent-m.descent)/2;
  ok(base-m.ascent>=b.top-1e-5,'first glyph metric box inside top');
  ok(base+(n.lines.length-1)*n.lineHeight+m.descent<=b.bottom+1e-5,'last glyph metric box inside bottom');
  for(const align of ['left','center','right']){
   const x=align==='left'?b.left+m.leftOverhang:align==='right'?b.right-m.rightOverhang:b.cx+(m.leftOverhang-m.rightOverhang)/2;
   for(const line of n.lines){const lm=measureTextMetricsPx(line,fontSize,{family:'Explicit',italic:true,weight:700}),start=align==='left'?x:align==='right'?x-lm.width:x-lm.width/2;
    ok(start-lm.leftOverhang>=b.left-1e-5,'italic left overhang inside');ok(start+lm.width+lm.rightOverhang<=b.right+1e-5,'italic right overhang inside');}
  }
 }
 for(const shape of ['star','diamond','pentagon']){
  const a=sizeNodeForText(label,1,{shape,fontSize:14,pad:'tight',maxW:320}),b=sizeNodeForText(label,1,{shape,fontSize:72,pad:'tight',maxW:320});
  ok(b.lines.length<=a.lines.length+1,'larger default font does not squeeze into fixed tiny wrapping width');
  ok(b.h/b.w<2,'large shape avoids extreme vertical aspect for this fixture');
 }
 console.log(`textMetricsV03: ${checks} assertions passed (synthetic tall-font metrics and italic overhang; actual font verification remains separate).`);
}finally{setMeasurementDefaultFont();if(old===undefined)Reflect.deleteProperty(globalThis,'document');else Object.defineProperty(globalThis,'document',{configurable:true,writable:true,value:old});}

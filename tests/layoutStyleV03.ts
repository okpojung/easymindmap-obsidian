import { sizeNodeForText, nodePadX, nodePadY, setLevelFontConfig, setLevelShapeConfig, CYLINDER_CAP } from '../vendor/frontend/editor/node-renderer/sizeNodeForText';
import { nodeSizingOpts } from '../vendor/frontend/layout/nodeSizingOpts';
import { shapeTextBox } from '../vendor/frontend/editor/node-renderer/shapeTextBounds';
import { computeLayout } from '../vendor/frontend/layout/LayoutEngine';
import type { SampleMap, NodeStyle, LayoutType, ShapeType } from '../vendor/emm-parser/model';
let checks = 0;
function ok(v: unknown, label: string) { checks++; if (!v) throw Error(label); }
function eq(a: unknown,b: unknown,label: string) { ok(JSON.stringify(a) === JSON.stringify(b),`${label}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`); }
const shapes: ShapeType[] = ['none','rounded','rectangle','pill','ellipse','hexagon','diamond','parallelogram','arrow-left','arrow-right','cylinder','document','offpage','pentagon','house','card','stored-data','tape','drum','star'];
const oldDocument = globalThis.document;
const fonts: string[] = [];
const ctx = {
 font: '',
 measureText(s: string) {
  fonts.push(this.font);
  const size = Number(this.font.match(/([\d.]+)px/)?.[1] ?? 14);
  const widthFactor = this.font.includes('WideTest') ? 1.1 : .6;
  const weightFactor = /700 /.test(this.font) ? 1.15 : 1;
  return {width:Array.from(s).length*size*widthFactor*weightFactor};
 },
};
// Deterministic canvas validates actual family/weight propagation, without jsdom.
Object.defineProperty(globalThis,'document',{configurable:true,writable:true,value:{createElement:(tag:string) => {eq(tag,'canvas','canvas measurement');return {getContext:()=>ctx};},createElementNS:(_ns:string,tag:string) => {eq(tag,'canvas','canvas measurement');return {getContext:()=>ctx};}}});
try {
 setLevelFontConfig(); setLevelShapeConfig();
 const base=sizeNodeForText('baseline',1);
 eq([base.fontSize,base.fontWeight,base.lineHeight,base.padX,base.padY],[14,600,18,14,9],'unchanged defaults');
 const s:NodeStyle={fontSize:30,fontFamily:'WideTest',fontWeight:'bold',fontStyle:'italic',padding:'wide',shapeType:'cylinder'};
 const opts=nodeSizingOpts({style:s});
 eq([opts.fontSize,opts.fontFamily,opts.textWeight,opts.textItalic,opts.pad,opts.shape],[30,'WideTest',700,true,'wide','cylinder'],'all style fields forwarded');
 const normal=sizeNodeForText('MMMMMMMM',1,{fontFamily:'NormalTest'});
 const wide=sizeNodeForText('MMMMMMMM',1,{fontFamily:'WideTest'});
 ok(wide.w>normal.w,'family changes measured width');
 const light=sizeNodeForText('MMMMMMMMMM',1,{textWeight:400,minW:1});
 const bold=sizeNodeForText('MMMMMMMMMM',1,{textWeight:700,minW:1});
 ok(bold.w>light.w,'weight changes measured width');
 const large=sizeNodeForText('MMMMMMMM',1,{fontSize:40});
 ok(large.h>normal.h && large.fontSize===40,'font size changes height and result');
 const tight=sizeNodeForText('MMMMMMMMMMMM',1,{pad:'tight'});
 const roomy=sizeNodeForText('MMMMMMMMMMMM',1,{pad:'wide'});
 ok(roomy.w>tight.w && roomy.h>tight.h,'padding affects dimensions');
 setLevelFontConfig([{size:22,family:'LevelTest'},{size:26,family:'LevelTest'}]);
 eq(sizeNodeForText('level',1).fontSize,26,'level font fallback');
 eq(sizeNodeForText('node',1,{fontSize:16,fontFamily:'NodeTest'}).fontSize,16,'node font wins');
 ok(fonts.some(f=>f.includes('16px NodeTest')),'node font family measured');
 setLevelFontConfig();
 setLevelShapeConfig(['cylinder','none']);
 eq(sizeNodeForText('X',1).padX,0,'level none fallback');
 eq(sizeNodeForText('X',1,{shape:'rounded'}).padX,14,'node shape wins');
 setLevelShapeConfig();
 for(const depth of [0,1,3]) for(const shape of shapes) for(const pad of [undefined,'tight','wide']) {
  const result=sizeNodeForText('가나다 ABCDEF 123456 긴문장 반복문장\n두번째 줄',depth,{shape,pad,fontSize:24,fontFamily:'NormalTest',textWeight:700});
  ok(Number.isFinite(result.w)&&Number.isFinite(result.h)&&result.w>0&&result.h>0,`${shape} finite dimensions`);
  eq(result.padX,nodePadX(depth,shape==='none',pad),`${shape} horizontal padding`);
  eq(result.padY,nodePadY(depth,shape==='none',pad),`${shape} vertical padding`);
  const cap=shape==='cylinder'?CYLINDER_CAP:0;
  ok(result.h>=result.lines.length*result.lineHeight+2*result.padY+cap,`${shape} full text block height`);
  const interior=shapeTextBox(shape,result.w,result.h,result.padX,result.padY);
  for(const line of result.lines) ok(Array.from(line).length*24*.6*1.15<=interior.width+.01,`${shape} measured line inside shape text region`);
 }
 const cylinder=sizeNodeForText('caps',1,{shape:'cylinder'}),rect=sizeNodeForText('caps',1,{shape:'rectangle'});
 ok(cylinder.h-rect.h>=CYLINDER_CAP,'cylinder keeps cap reserve and adds bottom-arc clearance');
 eq(sizeNodeForText('X',1,{shape:'none',pad:'wide'}).padX,0,'none ignores wide padding');
 ok(sizeNodeForText('X',1,{shape:'none'}).w<rect.w,'none reduced minimum');
 const layouts:LayoutType[]=['radial-bidirectional','radial-right','radial-left','tree-right','tree-down','hierarchy-right','process-tree-right','timeline','timeline-center'];
 for(const layout of layouts) {
  const map:SampleMap={title:'style',root:{id:'root',text:'Root',colorKey:'root',style:{fontSize:28,fontFamily:'RootTest',fontWeight:'normal',padding:'tight'}},branches:[{id:'a',text:'Styled branch long line with wrapping text',colorKey:'l1A',side:'right',style:s,children:[{id:'leaf',text:'Leaf',style:{fontSize:19,fontWeight:'normal',padding:'tight'},layoutType:'tree-down'}]}]};
  const nodes=computeLayout(map,layout,0,0);
  eq(nodes.length,3,`${layout} all nodes`);
  const root=nodes.find(n=>n.id==='root')!,child=nodes.find(n=>n.id==='a')!,leaf=nodes.find(n=>n.id==='leaf')!;
  eq([root._fontSize,root._fontWeight],[28,400],`${layout} root style`);
  eq([child._fontSize,child._fontWeight],[30,700],`${layout} branch style`);
  eq([leaf._fontSize,leaf._fontWeight],[19,400],`${layout} subtree style`);
  for(const n of nodes) ok(Number.isFinite(n.x)&&Number.isFinite(n.y)&&n.h>0&&n.w>0,`${layout} finite layout`);
 }
 ok(fonts.some(f=>f==='italic 700 30px WideTest'),'actual italic bold family font string');
 // Guard confirms the original content-sizing path remains intact.
 const content=nodeSizingOpts({sizeW:200,sizeH:100,notes:[{type:'paragraph'}],images:[{w:100,h:50}],style:s});
 eq([content.manualW,content.manualH,content.indicators,content.images?.length],[200,100,1,1],'existing content sizing preserved');
 console.log(`layoutStyleV03: ${checks} assertions passed (20 shape box sizing, fonts, padding, 9 layouts). Shape-interior clipping is NOT claimed.`);
} finally {
 setLevelFontConfig();setLevelShapeConfig();
 if(oldDocument===undefined) Reflect.deleteProperty(globalThis,'document');
 else Object.defineProperty(globalThis,'document',{configurable:true,writable:true,value:oldDocument});
}

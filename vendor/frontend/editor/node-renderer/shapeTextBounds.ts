/** Obsidian v0.3 host sizing extension (2026-11-15).
 * Conservative rectangles INSIDE the unchanged NodeShape geometry. Measurement
 * and painting must use this same contract; a rectangular outer bbox is not a
 * text-safe region for diamonds, stars, caps or slanted sides.
 */
export interface ShapeTextBox { left:number; top:number; right:number; bottom:number; width:number; height:number; cx:number; cy:number }
function box(left:number,top:number,right:number,bottom:number):ShapeTextBox {
 return {left,top,right,bottom,width:Math.max(0,right-left),height:Math.max(0,bottom-top),cx:(left+right)/2,cy:(top+bottom)/2};
}
export function shapeInteriorBox(shape:string|undefined,w:number,h:number,borderStyle?:string):ShapeTextBox {
 const inset=shape==='none'?0:borderStyle==='double'?5:0;
 const W=Math.max(0,w-inset*2),H=Math.max(0,h-inset*2);
 const rect=(l:number,t:number,r:number,b:number)=>box(inset+l,inset+t,inset+r,inset+b);
 const centered=(fx:number,fy:number)=>rect(W*(1-fx)/2,H*(1-fy)/2,W*(1+fx)/2,H*(1+fy)/2);
 switch(shape){
  case 'ellipse': case 'pill': return centered(Math.SQRT1_2,Math.SQRT1_2);
  case 'diamond': return centered(.5,.5);
  // This rectangle is inside the convex pentagon joining the five inner star
  // vertices (radius .45), therefore also inside the complete concave star.
  case 'star': return centered(.3,.22);
  case 'pentagon': return centered(.64,.5);
  case 'hexagon': {const i=Math.min(H/2,W*.25);return rect(i,0,W-i,H);}
  case 'parallelogram': {const s=Math.min(20,W*.16);return rect(s,0,W-s,H);}
  case 'arrow-left': return rect(Math.min(26,W*.24),0,W,H);
  case 'arrow-right': return rect(0,0,W-Math.min(26,W*.24),H);
  case 'house': return rect(0,Math.min(H*.35,W*.5),W,H);
  case 'offpage': return rect(0,0,W,H-Math.min(H*.35,W*.5));
  case 'card': return rect(Math.min(H*.35,16),0,W,H);
  case 'stored-data': {const k=Math.min(14,W*.15);return rect(k,0,W-k,H);}
  case 'cylinder': {const r=Math.min(9,H*.18);return rect(0,2*r,W,H-r);}
  case 'drum': {const r=Math.min(10,W*.12);return rect(r,0,W-2*r,H);}
  // Cubic extrema stay within these conservative horizontal bounds.
  case 'document': return rect(0,0,W,H-2.1*Math.min(8,H*.14));
  case 'tape': {const a=(1+1/Math.sqrt(3))*Math.min(7,H*.15);return rect(0,a,W,H-a);}
  default: return rect(0,0,W,H);
 }
}
export function shapeTextBox(shape:string|undefined,w:number,h:number,padX:number,padY:number,borderStyle?:string):ShapeTextBox {
 const b=shapeInteriorBox(shape,w,h,borderStyle);
 return box(b.left+padX,b.top+padY,b.right-padX,b.bottom-padY);
}
/** A wrapping budget, not a replacement for the final geometry fit. */
export function shapeWrapFraction(shape:string|undefined):number {
 switch(shape){
  case 'ellipse':case 'pill':return Math.SQRT1_2;
  case 'diamond':case 'hexagon':return .5;
  case 'star':return .3;
  case 'pentagon':case 'drum':return .64;
  case 'parallelogram':return .68;
  case 'arrow-left':case 'arrow-right':return .76;
  case 'stored-data':return .7;
  case 'card':return .8;
  default:return 1;
 }
}
/** Preserve padding, but grow the outer shape until the entire content box fits.
 * Wrapping is shape-aware before this call. Manual dimensions are lower bounds
 * when geometry would otherwise hide even a single glyph.
 */
export function fitShapeToContent(shape:string|undefined,contentW:number,contentH:number,padX:number,padY:number,minW:number,minH:number,borderStyle?:string):{w:number;h:number} {
 if(![contentW,contentH,padX,padY,minW,minH].every(v=>Number.isFinite(v)&&v>=0))throw new Error('INVALID_SHAPE_CONTENT_SIZE');
 const needW=contentW+padX*2,needH=contentH+padY*2,inset=shape==='none'?0:borderStyle==='double'?10:0;
 let w=Math.max(1,minW,needW+inset),h=Math.max(1,minH,needH+inset);
 const fits=(W:number,H:number)=>{const b=shapeInteriorBox(shape,W,H,borderStyle);return b.width+1e-7>=needW&&b.height+1e-7>=needH;};
 for(let i=0;i<32&&!fits(w,h);i++){
  const b=shapeInteriorBox(shape,w,h,borderStyle);
  w*=Math.max(1,needW/Math.max(.001,b.width));h*=Math.max(1,needH/Math.max(.001,b.height));
 }
 if(!fits(w,h))throw new Error('SHAPE_CONTENT_FIT_FAILED');
 // Height can influence hexagon/card insets; width can influence house/offpage
 // caps. Two height/width passes tighten these monotone, piecewise-linear bounds.
 for(let pass=0;pass<2;pass++){
  let low=Math.max(1,minH),high=h;
  for(let i=0;i<24;i++){const mid=(low+high)/2;if(fits(w,mid))high=mid;else low=mid;}h=high;
  low=Math.max(1,minW);high=w;
  for(let i=0;i<24;i++){const mid=(low+high)/2;if(fits(mid,h))high=mid;else low=mid;}w=high;
 }
 w=Math.ceil(w);h=Math.ceil(h);
 // Rounding height may slightly narrow slanted sides. Recheck, never assume.
 for(let i=0;i<16&&!fits(w,h);i++){
  const b=shapeInteriorBox(shape,w,h,borderStyle);
  w=Math.ceil(w*Math.max(1,needW/Math.max(.001,b.width)));h=Math.ceil(h*Math.max(1,needH/Math.max(.001,b.height)));
 }
 if(!fits(w,h))throw new Error('SHAPE_CONTENT_ROUNDING_FAILED');
 return {w,h};
}

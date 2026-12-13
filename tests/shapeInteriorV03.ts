import {sizeNodeForText} from '../vendor/frontend/editor/node-renderer/sizeNodeForText';
import {shapeTextBox} from '../vendor/frontend/editor/node-renderer/shapeTextBounds';
import {shapeGeometry, type ShapeGeometry} from '../src/shapes';
import {STYLE_SHAPES} from '../src/styleContract';
let checks=0;
function ok(v:unknown,label:string){checks++;if(!v)throw new Error(label);}
type P={x:number;y:number};
function polygonContains(points:P[],p:P):boolean{
 let inside=false;
 for(let i=0,j=points.length-1;i<points.length;j=i++){
  const a=points[j],b=points[i],cross=(p.x-a.x)*(b.y-a.y)-(p.y-a.y)*(b.x-a.x);
  if(Math.abs(cross)<1e-5&&p.x>=Math.min(a.x,b.x)-1e-5&&p.x<=Math.max(a.x,b.x)+1e-5&&p.y>=Math.min(a.y,b.y)-1e-5&&p.y<=Math.max(a.y,b.y)+1e-5)return true;
  if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
 }
 return inside;
}
function inside(g:ShapeGeometry,p:P):boolean|undefined{
 const a=g.attrs;
 if(g.tag==='polygon')return polygonContains(String(a.points).trim().split(/\s+/).map(s=>{const[x,y]=s.split(',').map(Number);return{x,y};}),p);
 if(g.tag==='ellipse')return ((p.x-Number(a.cx))/Number(a.rx))**2+((p.y-Number(a.cy))/Number(a.ry))**2<=1+1e-6;
 if(g.tag==='rect'){
  const x=Number(a.x),y=Number(a.y),w=Number(a.width),h=Number(a.height),rx=Math.min(Number(a.rx||0),w/2),ry=Math.min(Number(a.rx||0),h/2);
  if(p.x<x||p.x>x+w||p.y<y||p.y>y+h)return false;
  if(!rx||!ry)return true;
  const cx=Math.max(x+rx,Math.min(x+w-rx,p.x)),cy=Math.max(y+ry,Math.min(y+h-ry,p.y));
  return ((p.x-cx)/rx)**2+((p.y-cy)/ry)**2<=1+1e-6;
 }
 return undefined; // Composite/cubic paths require real SVG geometry, tested in app.
}
const samples=['한글과 English 글자가 도형 안에서 잘리지 않는지 확인합니다','짧은 글','ABCDEFGHIJKLMN\n가나다라마바사아자차카타파하',''];
for(const shape of STYLE_SHAPES)for(const depth of [0,1,3])for(const pad of [undefined,'tight','wide'])for(const borderStyle of ['solid','double'])for(const fontSize of [13,24,48])for(const text of samples){
 const n=sizeNodeForText(text,depth,{shape,pad,borderStyle,fontSize,textWeight:700});
 const b=shapeTextBox(shape,n.w,n.h,n.padX,n.padY,borderStyle),name=[shape,depth,pad,borderStyle,fontSize,text].join(':');
 ok([n.w,n.h,b.width,b.height,b.cx,b.cy].every(Number.isFinite),name+' finite');
 ok(b.height+1e-5>=n.lines.length*n.lineHeight,name+' full vertical text block fits interior');
 ok(b.width>=0,name+' nonnegative text width');
 if(shape==='none')continue;
 const inset=borderStyle==='double'?4.5:0;
 const geometry=shapeGeometry(shape,inset,inset,n.w-inset*2,n.h-inset*2,depth);
 for(const fx of [0,.25,.5,.75,1])for(const fy of [0,.25,.5,.75,1]){
  const result=inside(geometry,{x:b.left+b.width*fx,y:b.top+b.height*fy});
  if(result!==undefined)ok(result,name+' actual shape contains text rectangle');
 }
}
console.log(`shapeInteriorV03: ${checks} assertions passed (geometry-independent fit checks plus actual polygon/ellipse/rounded-rect interiors; composite/cubic SVG remains an app check).`);

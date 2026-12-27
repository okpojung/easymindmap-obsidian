import {drawConnectors,type ConnectorDrawOptions,type CBox} from '../src/connectorRender';
import {readConnectors,type ConnectorRow,type ConnectorSpec} from '../src/connectorPlans';
import {buildModel} from '../src/model';
import {arrowHead,connectorPoints,connectorPath,connectorJumps,connectorMid,jumpRadius,labelBox} from '../vendor/emm-ui/editor/canvas/connectorGeometry';
let checks=0;
function ck(v:unknown,why:string){if(!v)throw Error(why);checks++;}
function eq(a:unknown,b:unknown,why:string){ck(JSON.stringify(a)===JSON.stringify(b),why+': '+JSON.stringify(a));}
// Minimal SVG document: no global document, HTML parser, network or vault. Events
// bubble through ancestors; a stale subtree loses its parent on replacement.
class Ev {stopped=false;prevented=false;constructor(readonly type:string,readonly key='',readonly repeat=false){}stopPropagation(){this.stopped=true;}preventDefault(){this.prevented=true;}}
class Doc {
  coarse=false;measured=20;defaultView={matchMedia:()=>({matches:this.coarse})};
  createElementNS(ns:string,tag:string){if(ns==='http://www.w3.org/1999/xhtml'){if(tag!=='canvas')throw Error('unexpected HTML');return {getContext:()=>({font:'',measureText:()=>({width:this.measured})})} as unknown as El;}if(ns!=='http://www.w3.org/2000/svg')throw Error('wrong namespace');return new El(tag,this);}
  createElement(tag:string){if(tag!=='canvas')throw Error('unexpected HTML');return {getContext:()=>({font:'',measureText:()=>({width:this.measured})})};}
}
class El {
  attrs:Record<string,string>={};children:El[]=[];parent:El|null=null;textContent='';events=new Map<string,((e:Ev)=>void)[]>();
  constructor(readonly tag:string,readonly ownerDocument:Doc){}setAttribute(k:string,v:string){this.attrs[k]=v;}
  appendChild(e:El){e.parent=this;this.children.push(e);}replaceChildren(...cs:El[]){this.children.forEach(c=>c.parent=null);this.children=[];cs.forEach(c=>this.appendChild(c));}
  contains(e:El){for(let p:El|null=e;p;p=p.parent)if(p===this)return true;return false;}
  addEventListener(k:string,h:(e:Ev)=>void){this.events.set(k,[...(this.events.get(k)??[]),h]);}
  fire(k:string,key='',repeat=false){const e=new Ev(k,key,repeat);for(let p:El|null=this;p&&!e.stopped;p=p.parent)p.events.get(k)?.forEach(h=>h(e));return e;}
  all():El[]{return [this,...this.children.flatMap(c=>c.all())];}
  find(attr:string,value?:string){const e=this.all().find(x=>attr in x.attrs&&(value===undefined||x.attrs[attr]===value));if(!e)throw Error('missing '+attr);return e;}
}
const doc=new Doc(),host=new El('g',doc),labels=new El('g',doc),canvas=new El('svg',doc);canvas.appendChild(host);canvas.appendChild(labels);
const group=(el:El)=>el as unknown as SVGGElement;
const b=(x:number,y:number,w=20,h=20):CBox=>({x,y,w,h});
const boxes=new Map([[0,b(0,0)],[1,b(240,0)],[2,b(120,-100)],[3,b(120,140)]]);
const row=(number:number,fromIndex:number,toIndex:number,s:Partial<ConnectorSpec>={}):ConnectorRow=>({number,fromIndex,toIndex,spec:{from:'R > A',to:'R > B',...s},unknown:{}});
const checked:number[]=[];let canvasEvents=0;for(const k of ['pointerdown','mousedown','click','dblclick','keydown'])canvas.addEventListener(k,()=>canvasEvents++);
function draw(rows:ConnectorRow[],opts:Partial<ConnectorDrawOptions>={},bs=boxes){return drawConnectors(group(host),rows,bs,{onSelect:n=>checked.push(n),selected:null,...opts});}
const A=boxes.get(0)!,B=boxes.get(1)!,C=boxes.get(2)!,D=boxes.get(3)!;
const h=connectorPoints(A,B),v=connectorPoints(C,D,[],'bottom','top');
eq(h,[{x:10,y:0},{x:230,y:0}],'horizontal border anchors');
const j=connectorJumps([{pts:h,r:jumpRadius(2)},{pts:v,r:jumpRadius(1.6)}]);eq(j[0].get(0),[120],'interior crossing');
const expected=connectorPath(h,'elbow',undefined,{xs:j[0],r:jumpRadius(2)});ck(expected.includes(' A '),'actual jump semicircle');
const route=connectorPoints(b(0,0),b(0,130),[b(50,65)],'auto','auto',5);eq(route[1].x,105,'loop avoids obstacle then applies trunk offset');ck(connectorPath(route,'rounded').includes(' Q '),'rounded corners');
eq(labelBox(connectorMid(h),36,27,'above'),{x:120,y:-19.5,w:36,h:27},'above gap');
const raw='<image href="https://outside.invalid"/> & <script>',r1=row(71,0,1,{width:2,color:'#a1b2c3',arrows:'both',dash:'dotted',label:raw,labelShape:'ellipse',labelPlace:'branch'}),r2=row(9,2,3,{fromSide:'bottom',toSide:'top'});
const frozen=JSON.stringify([r1,r2]);const out=draw([r1,r2,row(100,0,99)],{selected:71,labelHost:group(labels)});
eq(out.count,2,'hidden endpoint suppressed');ck(out.bounds&&out.bounds.minX<10&&out.bounds.maxY>=90,'finite world bounds');eq(JSON.stringify([r1,r2]),frozen,'input snapshot untouched');
const g=host.find('data-connector-number','71'),path=g.find('data-connector-path'),hit=g.find('data-connector-hit'),lab=labels.find('data-connector-label','71');
eq(path.attrs.d,expected,'actual SVG uses crossing path');eq(hit.attrs.d,expected,'hit path follows drawn arc');eq([path.attrs.stroke,path.attrs['stroke-width'],path.attrs['stroke-dasharray']],['#a1b2c3','2','0.2 4.8'],'literal color and proportional dots');
eq([hit.attrs['stroke-width'],hit.attrs.stroke,hit.attrs.tabindex,hit.attrs.role],['14','transparent','0','button'],'keyboard accessible broad hit area');
eq(g.find('data-connector-arrow','start').attrs.d,arrowHead(h[0],h[1],11.4),'start arrow points outward');eq(g.find('data-connector-arrow','end').attrs.d,arrowHead(h[1],h[0],11.4),'end arrow points outward');
eq(g.find('data-connector-highlight').attrs['stroke-width'],'9','selected halo');eq(lab.children.find(x=>x.tag==='line')?.attrs.y2,'40','branch stub');
const ellipse=lab.children.find(x=>x.tag==='ellipse')!;eq([ellipse.attrs.rx,ellipse.attrs.ry],['24.5','17.55'],'ellipse size with measured width + core padding');
const span=lab.all().find(x=>x.tag==='tspan')!;eq(span.textContent,raw,'inert raw text');ck(!canvas.all().some(e=>['image','script','a','foreignObject'].includes(e.tag)||Object.keys(e.attrs).some(k=>k.includes('href')||k==='id')),'no external URL or ephemeral ID attributes');
const defaultG=host.find('data-connector-number','9');eq([defaultG.find('data-connector-path').attrs.stroke,defaultG.find('data-connector-path').attrs['stroke-width']],['#2563EB','1.6'],'Core defaults');eq(defaultG.children.filter(c=>'data-connector-arrow'in c.attrs).length,1,'default end only');
for(const k of ['pointerdown','mousedown','dblclick'])ck(hit.fire(k).stopped,'stop '+k);ck(hit.fire('click').stopped,'click suppressed');ck(span.fire('click').stopped,'label click suppressed');
for(const k of ['Enter',' ']){const ev=hit.fire('keydown',k);ck(ev.prevented&&ev.stopped,'stop keyboard '+k);}hit.fire('keydown','Enter',true);eq(checked,[71,71,71,71],'only declaration number once per actual activation');eq(canvasEvents,0,'no canvas empty-click/pan');
ck(!hit.fire('keydown','Tab').stopped,'normal tab navigation');
doc.coarse=true;draw([r1],{selected:71,readOnly:true,labelHost:group(labels)});const ro=host.find('data-connector-hit');eq(ro.attrs['stroke-width'],'24','coarse device width');ck(!host.all().some(e=>'data-selected'in e.attrs||'data-connector-highlight'in e.attrs),'no writable highlight in readonly');
ro.fire('click');eq(checked.length,5,'read-only inspection still allowed');hit.fire('click');eq(checked.length,5,'stale hit cannot select');ck(!labels.contains(span),'old label disposed');
for(const shape of ['none','rounded','rectangle','pill','ellipse'] as const)for(const place of ['above','below','center','branch'] as const){
  draw([row(1,0,1,{label:'a\nb',labelShape:shape,labelPlace:place,arrows:'none',dash:'dashed'})]);const l=host.find('data-connector-label'),e=l.children.find(x=>x.tag==='rect'||x.tag==='ellipse');let w=36,hh=44;if(shape==='ellipse'){w=w*1.25+4;hh*=1.3;}
  const lb=labelBox(connectorMid(h),w,hh,place),ts=l.all().filter(x=>x.tag==='tspan');eq(ts.map(t=>[t.attrs.x,t.attrs.y,t.textContent]),[[String(lb.x),String(lb.y-8.5+4.55),'a'],[String(lb.x),String(lb.y+8.5+4.55),'b']],shape+' '+place+' multiline positioning');
  eq(e?.tag,shape==='none'?undefined:shape==='ellipse'?'ellipse':'rect','shape');if(e?.tag==='rect')eq(+e.attrs.rx,shape==='pill'?22:shape==='rounded'?8:2,'rect radius');
  ck(!host.all().some(x=>'data-connector-arrow'in x.attrs),'no arrows');eq(host.find('data-connector-path').attrs['stroke-dasharray'],'6.4 4.8','dashes');
}
for(const bad of [NaN,Infinity,-Infinity,Number.MAX_VALUE]){const bs=new Map(boxes);bs.set(0,b(bad,0));eq(draw([r1,r2],{},bs).count,1,'nonfinite or overflowing endpoint');}
eq(draw([r1,row(71,1,0)]).count,0,'ambiguous declaration number');eq(draw([row(1,1,1),row(2,0,1,{offset:NaN})]),{count:0},'self link and nonfinite offset');
doc.measured=Infinity;draw([row(10,0,1,{label:'ok',color:'url(https://outside.invalid)'})],{color:'url(https://outside.invalid)'});eq(host.find('data-connector-path').attrs.stroke,'#2563EB','URL paints rejected');ck(!host.all().some(el=>Object.values(el.attrs).some(val=>/NaN|Infinity/.test(val))),'bad measurements never leak');
const m=buildModel('# Root\n\n```emm\nconnectors:\n  42:\n    from: Root > A\n    to: Root > B\n```\n\n## A\n\n## B','map')!,read=readConnectors(m);if(!read.ok)throw Error(read.reason);
eq(draw(read.rows,{},new Map([[1,A],[2,B]])).count,1,'actual canonical projection');host.find('data-connector-hit').fire('click');eq(checked[checked.length-1],42,'selected declaration not node or row index');
eq(draw([],{labelHost:group(labels)}),{count:0},'empty clears both layers and bounds');ck(!canvas.all().some(el=>'data-connector-number'in el.attrs),'no old connectors');
console.log(`connectorRenderV03: ${checks} checks passed`);

import {MapRenderer,type MapEvents,type RenderInput} from '../src/render';
import {buildModel} from '../src/model';

// SVG event recorder, with separate local document, hit target and pointer capture.
class Stub {
  parent:Stub|null=null;children:Stub[]=[];attrs:Record<string,string>={};style={};className='';textContent='';
  capture:number|null=null;listeners=new Map<string,((e:any)=>void)[]>();
  constructor(public tag:string){}
  classList={contains:(s:string)=>(this.attrs.class??'').split(' ').includes(s),add:(s:string)=>{this.attrs.class=(this.attrs.class??'')+' '+s;},remove:(..._:string[])=>{}};
  get ownerDocument(){return doc;} get firstChild(){return this.children[0];}
  getBoundingClientRect(){return {left:70,top:90,width:800,height:500};}
  setPointerCapture(id:number){this.capture=id;} hasPointerCapture(id:number){return this.capture===id;}releasePointerCapture(){this.capture=null;}
  appendChild(s:Stub){this.children.push(s);s.parent=this;return s;} removeChild(s:Stub){this.children.splice(this.children.indexOf(s),1);}remove(){this.parent?.removeChild(this);}
  getAttribute(k:string){return this.attrs[k]??null;}setAttribute(k:string,v:string){this.attrs[k]=v;}
  closest(q:string):Stub|null{return q==='.emm-node'&&this.classList.contains('emm-node')?this:this.parent?.closest(q)??null;}
  querySelector(){return null;}querySelectorAll(){return [];} getContext(){return null;} focus(){}
  addEventListener(k:string,f:(e:any)=>void,capture=false){const a=this.listeners.get(k)??[];capture?a.unshift(f):a.push(f);this.listeners.set(k,a);}
  fire(k:string,args:Record<string,unknown>={}){let stopped=false,blocked=false;const e={target:this,pointerId:1,button:0,clientX:0,clientY:0,preventDefault:()=>blocked=true,stopPropagation(){},stopImmediatePropagation:()=>stopped=true,...args};for(const f of this.listeners.get(k)??[]){f(e);if(stopped)break;}return blocked;}
  all():Stub[]{return [this,...this.children.flatMap(s=>s.all())];}
}
const doc={body:new Stub('body'),createElement:(k:string)=>new Stub(k),createElementNS:(_:string,k:string)=>new Stub(k),addEventListener(){},removeEventListener(){},elementFromPoint:()=>null};
let checks=0;function ck(v:unknown,msg:string){if(!v)throw Error(msg);checks++;}
const m=buildModel('# Root\n## A\n## B','note')!,other=buildModel(m.text,'note')!;
let sourceKey='one/note',chosen:number[][]=[],selected:(number|null)[]=[],singleDeletes=0,moves=0,menus:number[]=[],bulk:number[][]=[];
const events:Partial<MapEvents>={documentKey:()=>sourceKey,select:i=>{selected.push(i);},selectMany:(source,indices)=>{ck(source===m,'snapshot identity');chosen.push([...indices]);return true;},removeMany:(source,indices)=>{ck(source===m,'delete owner');bulk.push([...indices]);},remove:()=>singleDeletes++,move:()=>moves++};
const globals=globalThis as unknown as Record<string,unknown>,keys=['document','getComputedStyle'],prior=keys.map(k=>Object.getOwnPropertyDescriptor(globals,k));
try{
 Object.assign(globals,{document:doc,getComputedStyle:()=>({getPropertyValue:()=>'',fontFamily:'sans-serif'})});
 const mount=new Stub('div'),opts={lang:'ko' as const,compact:true,events},r=new MapRenderer(mount as unknown as HTMLElement,opts),priv=r as any;
 const input:RenderInput={model:m,selected:0,selectedIndices:[0],layout:'tree-right',readOnly:true,orphans:[]};r.render(input);
 const root=mount.children[0],svg=root.children[0],node=()=>svg.all().find(n=>n.attrs['data-i']==='1')!;
 const draw=(indices:number[],readOnly=true)=>r.render({...input,selected:indices[0]??null,selectedIndices:indices,readOnly});
 function geo(){priv.scale=2;priv.tx=30;priv.ty=40;priv.laid=new Map([[0,{x:-40,y:0,w:10,h:10}],[1,{x:10,y:10,w:10,h:10}],[2,{x:35,y:10,w:10,h:10}]]);}
 const event=(k:string,x:number,y:number,extra:Record<string,unknown>={})=>svg.fire(k,{clientX:x,clientY:y,...extra});
 const box=(mods:Record<string,unknown>={})=>{event('pointerdown',180,170,mods);event('pointermove',129,140,mods);event('pointerup',129,140,mods);};
 const eq=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
 try{
  geo();event('pointerdown',180,170);event('pointermove',129,140,{pointerId:2});ck(!priv.gesture.active,'foreign pointer ignored');
  event('pointermove',129,140);const rect=svg.children.find(e=>e.attrs.class==='emm-selection-box')!;ck(rect.attrs.x==='59'&&rect.attrs.y==='50'&&svg.capture===1,'reverse rectangle in local SVG coordinates');
  event('pointerup',129,140);ck(eq(chosen.pop(),[1,2])&&!rect.parent!.children.includes(rect)&&svg.capture===null,'intersecting (not enclosed) node and complete node selected in read-only mode');
  ck(svg.fire('click')&&!selected.length,'compatibility click cannot clear result');
  box({shiftKey:true});ck(eq(chosen.pop(),[0,1,2]),'shift rectangle unions');
  draw([1]);geo();box({metaKey:true});ck(eq(chosen.pop(),[2]),'command rectangle toggles');
  node().fire('click',{ctrlKey:true}); // An actual new pointerdown clears post-drag click suppression.
  event('pointerdown',120,150,{target:node(),ctrlKey:true});event('pointerup',120,150,{target:node(),ctrlKey:true});node().fire('click',{ctrlKey:true});ck(eq(chosen.pop(),[]),'ctrl node toggles selection');
  for(const reason of ['pointercancel','lostpointercapture','model','file']){
    geo();event('pointerdown',180,170);event('pointermove',129,140);
    if(reason==='model')r.render({...input,model:other});else if(reason==='file'){sourceKey='two/note';r.render(input);}else event(reason,129,140);
    event('pointerup',129,140);ck(!chosen.length&&!priv.gesture&&!svg.children.some(e=>e.attrs.class==='emm-selection-box'),reason+' discards gesture');sourceKey='one/note';r.render(input);
  }
  geo();opts.compact=false;priv.openNodeMenu=(i:number)=>menus.push(i);
  for(const over of [svg,node()]){
    event('pointerdown',100,100,{target:over,button:2});ck(svg.fire('contextmenu',{target:over}),'defer premature native contextmenu');
    event('pointermove',75,140);event('pointerup',75,140,{button:2});ck(priv.tx===5&&priv.ty===80,'right pan uses screen delta');
    ck(svg.fire('contextmenu',{target:over})&&svg.fire('click')&&!menus.length&&!selected.length,'no click or menu following right drag');geo();
  }
  event('pointerdown',120,150,{target:node(),button:2});event('pointerup',120,150,{button:2});svg.fire('contextmenu',{target:node()});ck(eq(menus,[1])&&eq(selected,[1]),'stationary right-click opens original node menu exactly once');
  priv.panMode=true;event('pointerdown',100,100);event('pointerup',105,110);ck(priv.tx===35&&priv.ty===50&&!chosen.length,'left pan mode retained');priv.panMode=false;opts.compact=true;
  draw([1,2],false);ck(svg.all().filter(n=>n.classList.contains('is-selected')).length===2,'all selected nodes highlighted');
  const ctx=priv.originalContext();ck(eq(ctx.multiSelectedIds,[m.flat[1].node.id,m.flat[2].node.id]),'canonical style context receives both IDs');
  root.fire('keydown',{key:'Delete'});ck(eq(bulk,[[1,2]])&&!singleDeletes,'bulk delete only');delete events.removeMany;root.fire('keydown',{key:'Backspace'});ck(!singleDeletes,'missing bulk delete never falls back');
  opts.compact=false;event('pointerdown',110,140,{target:node()});event('pointermove',160,180);event('pointerup',160,180);ck(!moves&&!priv.drag,'multi-node drag not represented as a one-node move');
  ck(priv.attachmentOwner({source:m,nodeId:m.flat[1].node.id,documentKey:sourceKey})===null,'no implicit primary attachment');
  let edits=0;priv.startEdit=()=>edits++;events.addChild=()=>edits++;events.addSibling=()=>edits++;for(const key of ['F2','Tab','Enter',' '])root.fire('keydown',{key});ck(!edits,'single-node add and rename refused');
 }finally{r.destroy();}
 console.log(`selectionRendererV03: ${checks} synthetic checks passed`);
}finally{keys.forEach((k,i)=>{if(prior[i])Object.defineProperty(globals,k,prior[i]!);else delete globals[k];});}

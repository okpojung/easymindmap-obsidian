import {MapRenderer,edgePath,type MapEvents} from '../src/render';
import {buildModel} from '../src/model';

let checks=0;
function check(ok:unknown,label:string){if(!ok)throw Error(label);checks++;}
// Compile-time regression: a renderer host can no longer advertise connector writes.
const noConnectorWrites:'writeConnector' extends keyof MapEvents ? never : true=true;
check(noConnectorWrites,'no connector host command');

// Recording SVG DOM; no browser, Obsidian, files or real canvas required.
class ElementStub {
  children:ElementStub[]=[]; attrs:Record<string,string>={};textContent='';className='';style={};
  listeners=new Map<string,(e:any)=>void>();
  classList={add:(name:string)=>{this.attrs.class=[this.attrs.class,name].filter(Boolean).join(' ');},remove:(name:string)=>{this.attrs.class=(this.attrs.class??'').split(' ').filter((c:string)=>c&&c!==name).join(' ');},toggle:(name:string,force?:boolean)=>{const has=(this.attrs.class??'').split(' ').includes(name);const want=force??!has;if(want&&!has)this.classList.add(name);if(!want&&has)this.classList.remove(name);return want;},contains:(name:string)=>(this.attrs.class??'').split(' ').includes(name)};
  constructor(readonly tag:string){}
  get ownerDocument(){return dom;}
  get firstChild(){return this.children[0];}
  appendChild(e:ElementStub){this.children.push(e);return e;}
  append(e:ElementStub){this.appendChild(e);}
  removeChild(e:ElementStub){this.children.splice(this.children.indexOf(e),1);}
  getContext(){return null;}
  setAttribute(k:string,v:string){this.attrs[k]=v;}
  getAttribute(k:string){return this.attrs[k]??null;}
  getBoundingClientRect(){return {width:800,height:600,left:0,top:0};}
  addEventListener(k:string,f:(e:any)=>void){this.listeners.set(k,f);}
  closest(){return null;}
  focus(){} remove(){}
  all():ElementStub[]{return [this,...this.children.flatMap(e=>e.all())];}
}
const dom={body:new ElementStub('body'),addEventListener(){},removeEventListener(){}, createElement:(tag:string)=>new ElementStub(tag),createElementNS:(_:string,tag:string)=>new ElementStub(tag)};
const tree='# R\n\n## A\n\n### Child\n\n## B\n';
const decl='\n```emm\nconnectors:\n  1:\n    from: R > A\n    to: R > B\n    label: IGNORED_LABEL\n    offset: 1950\n```\n';
function main(){
  const container=new ElementStub('div'),removed:number[]=[],picked:(number|null)[]=[];
  const renderer=new MapRenderer(container as unknown as HTMLElement,{lang:'ko',compact:true,events:{remove:n=>removed.push(n),select:n=>picked.push(n)}});
  let baseline='';
  try{
    for(const [name,source] of [['plain',tree],['legacy',tree+decl],['invalid',tree+decl.replace('    to: R > B','    to: MISSING')]]){
      const model=buildModel(source,'tree')!;
      const input={model,layout:'tree-right' as const,selected:null,orphans:[],readOnly:false};
      renderer.render(input);
      const root=container.children[0],all=root.all(),svg=all.find(e=>e.tag==='svg')!,world=svg.children[0];
      const edges=world.children.find(e=>e.classList.contains('emm-edges'))!.children;
      check(all.filter(e=>e.classList.contains('emm-node')).length===4,'all hierarchy nodes '+name);
      check(edges.length===3&&edges.every(e=>e.tag==='path'&&e.classList.contains('emm-edge')&&!!e.attrs.d),'three real hierarchy paths '+name);
      const laid=(renderer as any).laid;
      const expected=model.flat.filter(f=>f.parent>=0).map(f=>edgePath(laid.get(f.parent),laid.get(f.idx),input.layout)).sort();
      check(JSON.stringify(edges.map(e=>e.attrs.d).sort())===JSON.stringify(expected),'exact parent-child paths '+name);
      check(all.every(e=>!/(?:connector|connecting)/.test([e.className,e.attrs.class,e.attrs['data-testid']].join(' '))&&!e.textContent.includes('IGNORED_LABEL')),'no SVG, label, panel or warning '+name);
      const geometry=JSON.stringify([expected,(renderer as any).lastBox,world.attrs.transform]);
      if(name==='plain')baseline=geometry;else check(geometry===baseline,'legacy data cannot influence layout or fit '+name);
      const first=all.find(e=>e.classList.contains('emm-node')&&e.attrs['data-i']==='1')!;
      first.listeners.get('click')!({stopPropagation(){}});check(picked.pop()===1,'node target still selected '+name);
      function press(key:string){root.listeners.get('keydown')!({key,target:root,preventDefault(){}});}
      press('Delete');check(removed.length===0,'no deletion without selected node '+name);
      renderer.render({...input,selected:2});press('Backspace');check(removed.pop()===2,'keyboard deletion targets hierarchy node '+name);
      renderer.render({...input,selected:2,readOnly:true});press('Delete');check(!removed.length,'readonly node not deleted '+name);
    }
    const former=['toggleConnect','connectTo','activeConnector','changeConnector','deleteSelectedConnector','selectConnector','connectorProps'];
    check(former.every(k=>!(k in renderer)),'no renderer connector commands or panel binding');
    // Capture only the chosen panel title; do not mount a React UI or invoke a host write.
    let title='';(renderer as any).chrome={showPanel:(t:string)=>{title=t;},destroy(){}};
    renderer.openEditorPanel('style');check(title==='노드 스타일','style command opens a node panel');
  }finally{renderer.destroy();}
}
const globals=globalThis as unknown as Record<string,unknown>,previous=['document','getComputedStyle'].map(k=>Object.getOwnPropertyDescriptor(globals,k));
try{
  Object.assign(globals,{document:dom,getComputedStyle:()=>({getPropertyValue:()=>'',fontFamily:'sans-serif'})});
  main();console.log(`connectorRendererBoundaryV03: ${checks} synthetic checks passed`);
}finally{['document','getComputedStyle'].forEach((k,i)=>{if(previous[i])Object.defineProperty(globals,k,previous[i]!);else delete globals[k];});}

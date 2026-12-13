// Offline view projection: the layout/value-view map is never an edit source.
import {readNodeResources} from './nodeResourcePlans';
import type {Model} from './model';
import type {SampleMap,MindNode,SampleRoot,SampleBranch} from '../vendor/emm-ui/model';
import {collectMapTags} from '../vendor/emm-ui/editor/inspector-panels/mapTags';
export function projectNoteTags(source:Model,revision:number){
 const chips:string[][]=[],bad=new Set<number>();
 const nodes=source.flat.map(f=>{
   const n=f.node,owned=source.styles.get(f.path)?._source?.lines.some(l=>l.includes('obsidian-resources'));
   const r=owned?readNodeResources(source,f.idx):undefined;if(r&&!r.ok)bad.add(f.idx);
   const tags=r?.ok?r.tags:[];
   const copy={...n,tags:tags.slice(),children:undefined,notes:n.notes?.filter(b=>!(b.type==='code_block'&&b.lang?.toLowerCase()==='emm')).map(b=>({...b}))} as unknown as MindNode;
   const single={root:copy as unknown as SampleRoot,branches:[],title:''};
   const media=copy.image||copy.images?.length||copy.text.includes('```');
   chips.push([...new Set([...tags,...(copy.tag?[copy.tag]:[]),...(media?collectMapTags(single,{includeAuto:true}).map(([tag])=>tag):[])])]);return copy;
 });
 for(const f of source.flat)if(f.parent>=0)nodes[f.idx].children=f.children.map(i=>nodes[i]);
 const centers=source.flat.filter(f=>f.parent<0).map(f=>({root:nodes[f.idx] as unknown as SampleRoot,branches:f.children.map(i=>nodes[i] as SampleBranch)}));
 const map:SampleMap={title:source.title,...centers[0],centers:centers.slice(1)};
 return {source,revision,map,chips,bad};
}
export type NoteTagSnapshot=ReturnType<typeof projectNoteTags>;

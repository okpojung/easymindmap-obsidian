// Original EMM bulk/calendar data -> one verified, atomic Markdown transaction.
import type { OutlineItem } from '../vendor/emm-ui/utils/outlineLines';
import { planAddOutline } from './extendedEdits';
import { planOriginalStyle } from './originalPlans';
import { verifyPlan, type PlanResult } from './edits';
import { signature, type Model } from './model';

export function planOriginalOutline(before:Model,parent:number,items:OutlineItem[],calendar=false):PlanResult {
 const base=planAddOutline(before,parent,items,{calendarLabels:calendar});if('refuse'in base)return base;
 const first=verifyPlan(before,base);if(!first.ok)return {refuse:'verify'};
 const change=base.changes[0];if(base.changes.length!==1||change.from!==change.to)return {refuse:'verify'};
 const added=first.model.flat.filter(f=>f.titleFrom>=change.from&&f.titleFrom<change.from+change.insert.length);
 const flat:OutlineItem[]=[];const walk=(xs:OutlineItem[])=>{for(const x of xs){flat.push(x);walk(x.children??[]);}};walk(items);
 if(flat.length!==added.length)return {refuse:'verify'};
 const groups=new Map<string,{style:NonNullable<OutlineItem['style']>;paths:string[]}>();
 flat.forEach((item,k)=>{if(!item.style)return;const key=JSON.stringify(item.style),entry=groups.get(key)??{style:item.style,paths:[]};entry.paths.push(added[k].path);groups.set(key,entry);});
 let current=first.model;
 for(const {style,paths} of groups.values()){
  if(paths.some(path=>current.flat.filter(f=>f.path===path).length!==1))return {refuse:'verify'};
  const ids=paths.map(path=>current.flat.find(f=>f.path===path)!.node.id);
  const step=planOriginalStyle(current,ids,style);if('refuse'in step){if(step.refuse==='nochange')continue;return step;}
  const next=verifyPlan(current,step);if(!next.ok)return {refuse:'verify'};current=next.model;
 }
 if(current.text===first.text)return base;
 let start=0,end=0;while(start<before.text.length&&start<current.text.length&&before.text[start]===current.text[start])start++;
 while(end<before.text.length-start&&end<current.text.length-start&&before.text[before.text.length-1-end]===current.text[current.text.length-1-end])end++;
 const result={changes:[{from:start,to:before.text.length-end,insert:current.text.slice(start,current.text.length-end)}],expect:signature(current),expectStyles:current.styles,focus:base.focus,editNew:false,checkAfter:(after:Model)=>after.text===current.text};
 return verifyPlan(before,result).ok?result:{refuse:'verify'};
}

import type { OutlineItem } from './extendedEdits';
import { holidayName } from '@/utils/koreanHolidays';
import type { Lang } from './strings';

/** 여러 줄/탭 들여쓰기 입력. 코드/설정으로 실행하지 않고 노드 글로만 쓴다. */
export function parseOutlineInput(text:string):OutlineItem[] {
 if(text.length>100000)throw new Error('too large');
 const roots:OutlineItem[]=[], stack:{indent:number;item:OutlineItem}[]=[];let count=0;
 for(const raw of text.split(/\r?\n/)){
  if(!raw.trim())continue;
  if(++count>500)throw new Error('too many nodes');
  const indent=(/^\s*/.exec(raw)?.[0]??'').replace(/\t/g,'  ').length;
  const value=raw.trim().replace(/^[-*+]\s+/, '');
  if(!value||value.length>500)throw new Error('invalid text');
  const item:OutlineItem={text:value,children:[]};
  while(stack.length&&stack[stack.length-1].indent>=indent)stack.pop();
  if(stack.length)stack[stack.length-1].item.children!.push(item);else roots.push(item);
  stack.push({indent,item});
  if(stack.length>12)throw new Error('too deep');
 }
 return roots;
}
export function calendarOutline(year:number,month:number|undefined,lang:Lang):OutlineItem[] {
 if(!Number.isInteger(year)||year<1900||year>2199||month!==undefined&&(!Number.isInteger(month)||month<1||month>12))throw new Error('invalid calendar');
 const ko=lang==='ko';
 if(month===undefined)return Array.from({length:12},(_,i)=>({text:ko?`${i+1}월`:new Date(year,i,1).toLocaleString('en',{month:'long'}),children:[]}));
 const dows=ko?['일','월','화','수','목','금','토']:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
 const pad=(n:number)=>String(n).padStart(2,'0');
 const fmt=(d:Date,short=false)=>`${short?'':d.getFullYear()+'/'}${pad(d.getMonth()+1)}/${pad(d.getDate())}(${dows[d.getDay()]})`;
 const first=new Date(year,month-1,1),last=new Date(year,month,0),out:OutlineItem[]=[];
 const start=new Date(year,month-1,1-first.getDay());
 const jan1=new Date(year,0,1),firstSunday=Date.UTC(year,0,1-jan1.getDay());
 for(let s=start;s<=last;s=new Date(s.getFullYear(),s.getMonth(),s.getDate()+7)){
  const sat=new Date(s.getFullYear(),s.getMonth(),s.getDate()+6);
  const week=Math.floor((Date.UTC(s.getFullYear(),s.getMonth(),s.getDate())-firstSunday)/(7*86400000))+1;
  out.push({text:`[${pad(week)}${ko?'주':' week'}] ${fmt(s)} ~ ${fmt(sat,sat.getFullYear()===s.getFullYear())}`,children:Array.from({length:7},(_,i)=>{
   const d=new Date(s.getFullYear(),s.getMonth(),s.getDate()+i),holiday=holidayName(d);
   return {text:fmt(d)+(holiday?` [${holiday}]`:''),children:[]};
  })});
 }
 return out;
}

import {parseCodeAt} from '@/editor/node-renderer/mdCode';
export interface VisibleCodeBlock {start:number;end:number;lang:string;code:string}
/** Same nonempty-fence order as splitNodeParts, including empty fences before it. */
export function visibleCodeBlocks(text:string):VisibleCodeBlock[]{
 const lines=text.split('\n'),out:VisibleCodeBlock[]=[];
 for(let i=0;i<lines.length;){if(!/^\s*```/.test(lines[i])){i++;continue;}const parsed=parseCodeAt(lines,i);if(parsed){out.push({start:i,end:parsed.end,lang:parsed.lang??'',code:parsed.code.join('\n')});i=parsed.end;}else{let j=i+1;while(j<lines.length&&!/^\s*```/.test(lines[j]))j++;i=Math.min(lines.length,j+1);}}
 return out;
}
export function codeBlockMarkdown(lang:string,code:string):string {
 if(!code.trim()||code.length>100000||lang.length>100||/[\r\n`]/.test(lang)||/^\s*```/m.test(code))throw Error('Unsupported code fence or size');
 return '```'+lang.trim()+'\n'+code+'\n```';
}
export function replaceVisibleCodeBlock(text:string,index:number,lang:string,code:string):string {
 const hit=visibleCodeBlocks(text)[index];if(!hit)throw Error('Code block not found');
 const lines=text.split('\n');return [...lines.slice(0,hit.start),codeBlockMarkdown(lang,code),...lines.slice(hit.end)].join('\n');
}

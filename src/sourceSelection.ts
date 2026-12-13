import type {Model} from './model';

/** View-only source addresses: never resolve equal headings by title/path. */
export function nodeAtSourceLine(m:Model,line:number):number|null {
  if(!Number.isInteger(line)||line<m.bodyLine||line>=m.lines.length)return null;
  if(m.emm&&line>=m.emm.open&&(m.emm.close<0||line<=m.emm.close))return null;
  let at=-1,owner:number|null=null,ambiguous=false;
  for(const f of m.flat){
    if(f.line<0||f.line>line)continue;
    if(f.line>at){at=f.line;owner=f.idx;ambiguous=false;}
    else if(f.line===at)ambiguous=true;
  }
  return ambiguous?null:owner;
}
export function sourcePosition(m:Model,index:number):{line:number;ch:number}|null {
  const f=m.flat[index];if(!f||f.line<0||f.line>=m.lines.length)return null;
  return {line:f.line,ch:Math.max(0,Math.min(m.lines[f.line].length,f.titleFrom<0?0:f.titleFrom-m.lineStart[f.line]))};
}

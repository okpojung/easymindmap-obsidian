// Unsupported EMM connectors are opaque source data in the Obsidian plugin.
// Never resolve endpoints, render edges, retarget paths, or authorize edits to them.
// Ordinary Markdown changes may proceed only when these source slices stay intact.
export function opaqueConnectorSlices(text:string):string[] {
  const lines=text.match(/[^\r\n]*(?:\r\n|\n|\r|$)/g)??[],out:string[]=[];
  let fence:{char:string;length:number;emm:boolean}|null=null;
  const bare=(s:string)=>s.replace(/[\r\n]+$/,'');
  for(let i=0;i<lines.length;i++){
    const line=bare(lines[i]);
    if(!fence){const hit=/^ {0,3}(`{3,}|~{3,})([^\r\n]*)$/.exec(line);if(hit)fence={char:hit[1][0],length:hit[1].length,emm:hit[2].trim().toLowerCase()==='emm'};continue;}
    const close=new RegExp('^ {0,3}'+(fence.char==='`'?'`':'~')+'{'+fence.length+',}[ \\t]*$');
    if(close.test(line)){fence=null;continue;}
    if(!fence.emm)continue;
    const start=/^([ \t]*)(?:connectors|"connectors"|'connectors')[ \t]*:/i.exec(line);if(!start)continue;
    const indent=start[1].length;let end=i+1;
    for(;end<lines.length;end++){
      const s=bare(lines[end]);if(close.test(s))break;
      const next=/^([ \t]*)(?:[A-Za-z_$][\w$-]*|"[^"\r\n]+"|'[^'\r\n]+')[ \t]*:/.exec(s);
      if(next&&next[1].length<=indent)break;
    }
    out.push(lines.slice(i,end).join(''));i=end-1;
  }
  return out;
}
export function preservesOpaqueConnectors(before:string,after:string):boolean {
  return JSON.stringify(opaqueConnectorSlices(before))===JSON.stringify(opaqueConnectorSlices(after));
}

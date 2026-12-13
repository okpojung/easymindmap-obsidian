import {parseFragment,type HtmlAst} from '../../vendor/runtime/html-parser.mjs';
// parse5 produces a plain JS tree. Raw HTML is never parsed by a host DOM API.
const ALLOWED=new Set('div span p section article header footer main aside nav h1 h2 h3 h4 h5 h6 pre code blockquote ul ol li dl dt dd table caption colgroup col thead tbody tfoot tr th td img br hr b strong i em u s small sub sup mark a'.split(' '));
const DROP=new Set('script style meta link base iframe frame frameset object embed applet template noscript svg math form input button select option textarea audio video source track'.split(' '));
const VOID=new Set(['img','br','hr','col']);
const ATTRS=new Set(['class','style','colspan','rowspan','scope','alt','src','width','height','title']);
const CSS=new Set('color background-color font-size font-weight font-style line-height text-align text-decoration white-space overflow-wrap word-break border border-width border-style border-color border-radius border-collapse border-spacing padding padding-top padding-bottom padding-left padding-right margin margin-top margin-bottom margin-left margin-right width height min-width max-width min-height max-height display flex flex-direction flex-wrap flex-grow flex-shrink flex-basis align-items justify-content gap row-gap column-gap grid-template-columns grid-template-rows vertical-align opacity'.split(' '));
const escape=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
function style(source:string):string{
 const kept:string[]=[];for(const part of source.split(';')){const colon=part.indexOf(':');if(colon<0)continue;const name=part.slice(0,colon).trim().toLowerCase(),value=part.slice(colon+1).trim(),numbers=value.replace(/#[0-9a-f]{3,8}\b/gi,'').match(/-?\d*\.?\d+(?:e[+-]?\d+)?/gi)?.map(Number)??[],cap=name==='font-size'?96:/grid|flex|gap|padding|margin/.test(name)?128:2000;
  if(!CSS.has(name)||value.length>256||/url\s*\(|var\s*\(|env\s*\(|calc\s*\(|expression|@|\\|\/\*|\*\//i.test(value)||!/^[\w\s#.,%()+\-/'"]+$/.test(value)||numbers.some(n=>!Number.isFinite(n)||Math.abs(n)>cap))continue;kept.push(name+':'+value);
 }return kept.join(';');
}
function raster(src:string):boolean {
 const match=/^data:image\/(png|jpe?g|gif|webp);base64,([a-z0-9+/=\s]+)$/i.exec(src);if(!match||src.length>100000)return false;
 let b:string;try{b=atob(match[2].replace(/\s/g,''));}catch{return false;}const n=(i:number)=>b.charCodeAt(i),be=(i:number)=>n(i)*256+n(i+1),le=(i:number)=>n(i)+n(i+1)*256,le24=(i:number)=>n(i)+n(i+1)*256+n(i+2)*65536;let w=0,h=0;
 if(match[1].toLowerCase()==='png'&&b.startsWith('\x89PNG\r\n\x1a\n')&&b.length>=24){w=be(16)*65536+be(18);h=be(20)*65536+be(22);}
 else if(match[1].toLowerCase()==='gif'&&/^GIF8[79]a/.test(b)){w=le(6);h=le(8);}
 else if(/^jpe?g$/i.test(match[1])&&n(0)===255&&n(1)===216){for(let i=2;i+8<b.length;){if(n(i)!==255)break;const marker=n(i+1),length=be(i+2);if(length<2)break;if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)){h=be(i+5);w=be(i+7);break;}i+=length+2;}}
 else if(match[1].toLowerCase()==='webp'&&b.startsWith('RIFF')&&b.slice(8,12)==='WEBP'){
  if(b.slice(12,16)==='VP8X'&&b.length>=30){w=1+le24(24);h=1+le24(27);}else if(b.slice(12,16)==='VP8L'&&n(20)===47){w=1+n(21)+((n(22)&63)<<8);h=1+(n(22)>>6)+(n(23)<<2)+((n(24)&15)<<10);}else if(b.slice(12,16)==='VP8 '&&b.slice(23,26)==='\x9d\x01\x2a'){w=le(26)&16383;h=le(28)&16383;}
 }
 return Number.isFinite(w)&&Number.isFinite(h)&&w>0&&h>0&&w<=2048&&h<=2048&&w*h<=4000000;
}
export function htmlSourceForPreview(raw:string):string {
 if(raw.length>50000||(raw.match(/</g)?.length??0)>1500)throw Error('HTML preview is too large');
 const root=parseFragment(raw);let count=0;
 const walk=(node:HtmlAst,depth:number):string=>{if(++count>1500||depth>64)throw Error('HTML preview tree is too large');if(node.nodeName==='#text')return escape(node.value??'');if(node.nodeName==='#comment')return'';if(!node.tagName)return(node.childNodes??[]).map(n=>walk(n,depth+1)).join('');const tag=node.tagName.toLowerCase();if(DROP.has(tag)||(node.namespaceURI&&node.namespaceURI!=='http://www.w3.org/1999/xhtml'))return'';if(!ALLOWED.has(tag))return(node.childNodes??[]).map(n=>walk(n,depth+1)).join('');let attrs='';
  for(const a of node.attrs??[]){const name=a.name.toLowerCase();if(a.namespace||a.prefix||!ATTRS.has(name))continue;let value=a.value;if(name==='src'&&(tag!=='img'||!raster(value)))continue;if(name==='style'){value=style(value);if(!value)continue;}if(['width','height','colspan','rowspan'].includes(name)&&(!/^\d{1,4}$/.test(value)||Number(value)>(name==='colspan'||name==='rowspan'?32:2000)))continue;attrs+=' '+name+'="'+escape(value)+'"';}
  return'<'+tag+attrs+'>'+(VOID.has(tag)?'':(node.childNodes??[]).map(n=>walk(n,depth+1)).join('')+'</'+tag+'>');
 };return walk(root,0);
}

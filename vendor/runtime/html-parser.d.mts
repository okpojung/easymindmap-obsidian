export interface HtmlAst {nodeName:string;tagName?:string;namespaceURI?:string;value?:string;attrs?:{name:string;value:string;namespace?:string;prefix?:string}[];childNodes?:HtmlAst[]}
export function parseFragment(source:string):HtmlAst;

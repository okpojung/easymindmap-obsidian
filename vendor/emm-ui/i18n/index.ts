import editor from './dict/editor';
import common from './dict/common';
import inspector from './dict/inspector';
import panel from './dict/panel';
export type TrVars = Record<string, string | number>;
const ko: Record<string,string> = {...common,...inspector,...panel,...editor.ko};
export function tr(key:string, vars:TrVars = {}):string { const text=ko[key]; if(text === undefined) throw new Error('Missing original Korean translation: '+key); return text.replace(/\{(\w+)\}/g, (all,k)=>vars[k] == null ? all : String(vars[k])); }
export function useTr(){ return tr; }

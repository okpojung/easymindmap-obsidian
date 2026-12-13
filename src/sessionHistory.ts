// One recorder per view. Independent of Ctrl+Z/redo, disk, vault and timers.
// Observations must come from the host's current source, not speculative plans.
export interface SessionExpected { readonly documentKey:string; readonly revision:string|number }
export interface SessionCapture extends SessionExpected { readonly revision:string }
export interface SessionRow {
  readonly id:string; readonly documentKey:string; readonly title:string; readonly createdAt?:string;
}
export interface RestoreIntent extends SessionCapture { readonly rowId:string; readonly expected:string; readonly next:string }
export type RestoreDecision = {ok:true;intent:RestoreIntent} | {ok:false;reason:'readonly'|'stale'|'source-mismatch'|'unrecorded'|'missing-row'|'unchanged'};
export interface SessionHistoryLimits {maxRows:number;maxCodeUnits:number}
export const SESSION_HISTORY_LIMITS:Readonly<SessionHistoryLimits>=Object.freeze({maxRows:50,maxCodeUnits:2*1024*1024});
interface Entry {row:SessionRow;text:string;units:number;generation:number}
let serial=0;
/** maxCodeUnits bounds retained variable-length string data (UTF-16 units, not
 * a JS heap estimate). No second retained copy of the current source. One file
 * at a time: leaving clears all rows, even if that file is reopened later. */
export class SessionHistory {
  private readonly instance=++serial;
  private generation=0;
  private observedVersions=0;
  /** Per-view/per-document observed revision, independent of undo depth and retention. */
  get versionNumber():number|null{return this.key===null||!this.tracked?null:this.observedVersions||null;}
  private key:string|null=null;
  private entries:Entry[]=[];
  private units=0;
  private tracked=false;
  private issued=new WeakSet<RestoreIntent>();
  private readonly limits:SessionHistoryLimits;
  constructor(limits:Partial<SessionHistoryLimits>={}){
    this.limits={...SESSION_HISTORY_LIMITS,...limits};
    for(const k of ['maxRows','maxCodeUnits'] as const){const v=this.limits[k];if(!Number.isSafeInteger(v)||v<1||v>SESSION_HISTORY_LIMITS[k])throw new RangeError(k);}
  }
  private get revision(){return `${this.instance}:${this.generation}`;}
  get retainedCodeUnits(){return this.units;}
  capture():SessionCapture|null{return this.key===null?null:{documentKey:this.key,revision:this.revision};}
  isCurrent(c:SessionExpected):boolean{return this.key!==null&&this.key===c.documentKey&&this.revision===c.revision;}
  clear():void{this.observedVersions=0;this.key=null;this.entries=[];this.tracked=false;this.units=0;this.generation++;this.issued=new WeakSet();}
  /** Call synchronously upon observing a current file, including an external edit.
   * Optional timestamp is the observation time, NOT the file version/save time.
   * Even an oversized source invalidates old intents; it is never retained. */
  observe(documentKey:string,text:string,observedAtMs?:number):SessionCapture|null {
    if(typeof documentKey!=='string'||!documentKey||documentKey.length>this.limits.maxCodeUnits||typeof text!=='string'){this.clear();return null;}
    if(documentKey!==this.key){this.clear();this.key=documentKey;this.units=documentKey.length;}
    const last=this.entries[this.entries.length-1];if(this.tracked&&last.text===text)return this.capture();
    this.generation++;this.observedVersions++;this.tracked=false;
    const id=this.revision;
    const date=observedAtMs===undefined?null:new Date(observedAtMs);
    const room=this.limits.maxCodeUnits-documentKey.length;
    if(text.length+id.length>room)return this.capture();
    const stamp=date&&Number.isFinite(date.getTime())?date.toISOString():undefined;
    const createdAt=stamp && text.length+id.length+stamp.length<=room?stamp:undefined;
    const units=text.length+id.length+(createdAt?.length??0);
    while(this.entries.length&&(this.entries.length>=this.limits.maxRows||this.units+units>this.limits.maxCodeUnits))this.units-=this.entries.shift()!.units;
    const row:SessionRow=Object.freeze({id,documentKey:this.key!,title:'관측한 원문',...(createdAt?{createdAt}:{})});
    this.entries.push({row,text,units,generation:this.generation});this.units+=units;this.tracked=true;return this.capture();
  }
  /** Newest first. No synthetic versions, snapshot text or mutable entries exposed. */
  rows(c:SessionExpected):readonly SessionRow[]{return this.isCurrent(c)?this.entries.map(e=>e.row).reverse():[];}
  preview(c:SessionExpected,rowId:string):string|false{return this.isCurrent(c)?this.entries.find(e=>e.row.id===rowId)?.text??false:false;}
  restoreIntent(c:SessionExpected,rowId:string,actualCurrentSource:string,readOnly:boolean):RestoreDecision{
    if(readOnly!==false)return {ok:false,reason:'readonly'};
    if(!this.isCurrent(c))return {ok:false,reason:'stale'};
    if(!this.tracked)return {ok:false,reason:'unrecorded'};
    const head=this.entries[this.entries.length-1];if(head.text!==actualCurrentSource)return {ok:false,reason:'source-mismatch'};
    const next=this.preview(c,rowId);if(next===false)return {ok:false,reason:'missing-row'};
    if(next===head.text)return {ok:false,reason:'unchanged'};
    if(c.documentKey.length+`${this.instance}:${this.generation+1}`.length+next.length>this.limits.maxCodeUnits)return {ok:false,reason:'unrecorded'};
    const intent=Object.freeze({documentKey:c.documentKey,revision:this.revision,rowId,expected:head.text,next});this.issued.add(intent);return {ok:true,intent};
  }
  /** Only AFTER the host's successful single-file CAS, with the actual source
   * it observed. If the normal source listener already recorded that same write,
   * reuse its entry. A late completion must never switch files or rewind history. */
  recordRestored(intent:RestoreIntent,actual:{documentKey:string;text:string},observedAtMs?:number):boolean{
    if(!this.issued.delete(intent)||this.key!==intent.documentKey||actual.documentKey!==this.key||actual.text!==intent.next)return false;
    if(this.isCurrent(intent)){this.observe(actual.documentKey,actual.text,observedAtMs);return true;}
    const head=this.entries[this.entries.length-1];
    return this.tracked&&head.text===actual.text&&`${this.instance}:${head.generation-1}`===intent.revision;
  }
}

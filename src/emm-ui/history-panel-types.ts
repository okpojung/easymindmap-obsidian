import type { ThemeTokens } from '../../vendor/emm-ui/components/design-tokens/theme';

/** A full file identity, not a basename. Revision is an opaque, non-reused
 * source generation; change it on external edits as well as successful writes. */
export interface HistoryCapture { readonly documentKey: string; readonly revision: string | number }
export interface HistoryRow {
  /** Immutable snapshot id within documentKey. Never use a shifting array offset. */
  readonly id: string;
  readonly documentKey: string;
  readonly title: string;
  readonly group?: string;
  readonly version?: number;
  readonly createdAt?: string;
  readonly layoutType?: string;
  readonly nodeCount?: number;
  readonly bytes?: number;
}
export interface HistoryRequest extends HistoryCapture {
  /** Recheck after each await. False on unmount, source switch, row removal,
   * write permission loss or request completion. Not a substitute for atomic CAS. */
  readonly isCurrent: () => boolean;
}
export interface HistoryRowRequest extends HistoryRequest { readonly rowId: string }
export interface HistoryPanelProps extends HistoryCapture {
  t: ThemeTokens;
  /** Only actual snapshots from the current view session, in host order. */
  rows: readonly HistoryRow[];
  loading: boolean;
  error?: string | null;
  readOnly: boolean;
  /** Live host check (not a captured render prop comparison). Include view/file
   * identity, source revision and, for writes, current write authority. */
  isCurrent?: (expected: HistoryCapture, write: boolean) => boolean;
  /** Read only. Return literal snapshot text (including '') or false on refusal. */
  onPreview?: (request: HistoryRowRequest) => Promise<string | false>;
  /** Restore to this file, never open a copy. Host MUST atomically compare actual
   * source with the captured revision, check permission and stable row ownership,
   * and return true only AFTER the write has succeeded. Never use the old
   * revision to validate an already committed write: it may have advanced. */
  onRestore?: (request: HistoryRowRequest) => Promise<boolean>;
  /** Refresh the supplied session rows, without creating snapshots or writing. */
  onRefresh?: (request: HistoryRequest) => Promise<boolean>;
}

export type HistoryAction = 'preview' | 'restore' | 'refresh';
export type HistoryOutcome = {kind:'preview'; text:string} | {kind:'restored'|'refreshed'|'refused'|'stale'|'busy'};
export function sameHistoryCapture(a:HistoryCapture,b:HistoryCapture): boolean {
  return a.documentKey===b.documentKey && a.revision===b.revision;
}
/** One gate per mounted panel. Features without a live owner check fail closed. */
export class HistoryActionGate {
  private ticket: object | null = null;
  constructor(private readonly latest:()=>HistoryPanelProps|null) {}
  invalidate() { this.ticket=null; }
  async run(expected:HistoryCapture,action:HistoryAction,rowId?:string):Promise<HistoryOutcome> {
    if(this.ticket)return {kind:'busy'};
    const token=this.ticket={}, capture={documentKey:expected.documentKey,revision:expected.revision};
    const isCurrent=()=>{
      const p=this.latest();
      if(!p || token!==this.ticket || !sameHistoryCapture(capture,p) || !p.documentKey || !p.isCurrent) return false;
      if((action!=='refresh' && (p.loading || p.error)) || (action==='restore' && p.readOnly))return false;
      if(action!=='refresh' && (!rowId || p.rows.filter(r=>r.documentKey===p.documentKey && r.id===rowId).length!==1))return false;
      try{return p.isCurrent(capture,action==='restore')===true;}catch{return false;}
    };
    try{
      if(this.latest()?.loading || !isCurrent())return {kind:'stale'};
      const p=this.latest()!, req={...capture,isCurrent};
      if(action==='preview'){
        const text=await p.onPreview?.({...req,rowId:rowId!});
        return !isCurrent()?{kind:'stale'}:typeof text==='string'?{kind:'preview',text}:{kind:'refused'};
      }
      const ok=action==='restore'?await p.onRestore?.({...req,rowId:rowId!}):await p.onRefresh?.(req);
      // true is the host's *completed* CAS acknowledgement, not permission to
      // write. A successful write normally changes revision and may evict its
      // target. Only deliver that acknowledgement to the originating panel/file.
      if(action==='restore' && ok===true){
        return this.ticket===token && this.latest()?.documentKey===capture.documentKey?{kind:'restored'}:{kind:'stale'};
      }
      return !isCurrent()?{kind:'stale'}:ok===true?{kind:'refreshed'}:{kind:'refused'};
    }catch{return {kind:isCurrent()?'refused':'stale'};}
    finally{if(this.ticket===token)this.ticket=null;}
  }
}

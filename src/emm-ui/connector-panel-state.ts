import type { ThemeTokens } from '../../vendor/emm-ui/components/design-tokens/theme';
import type { ConnectorAction, ConnectorRow, ConnectorSpec } from '../connectorPlans';

export type ConnectorApplyResult = boolean | {ok:true;snapshot:object};
/** One mount per document unless documentKey is supplied. The host owns selection,
 * declaration parsing and CAS. A receipt identifies the verified, published model,
 * never a fresh read of the currently selected file after awaiting a write. */
export interface ConnectorPanelProps {
  t: ThemeTokens;
  snapshot: object;
  documentKey?: string | object;
  rows: readonly ConnectorRow[];
  selected: number | null;
  readOnly: boolean;
  /** Set on readConnectors failure. Never pass only rows:[] for an invalid declaration. */
  error?: string | null;
  onSelect(number: number | null): void;
  onApply: (action: ConnectorAction, expectedSnapshot: object) => Promise<ConnectorApplyResult>;
}
type Edit = Extract<ConnectorAction,{kind:'edit'}>;
type Fields = Omit<ConnectorSpec,'from'|'to'>;
type Draft = { revision:number; snapshot:object; row:ConnectorRow; fields:Fields; offsetText:string };
const keys = ['shape','width','dash','arrows','color','fromSide','toSide','offset','label','labelPlace','labelShape'] as const;
export const validColor = (s:string) => /^#(?:[a-f\d]{3}|[a-f\d]{4}|[a-f\d]{6}|[a-f\d]{8})$/i.test(s);
function diff(d:Draft): Edit['patch'] {
  return Object.fromEntries(keys.filter(k=>d.fields[k]!==d.row.spec[k]).map(k=>[k,d.fields[k]??null]));
}
export class ConnectorPanelSession {
  draft:Draft|null=null;
  epoch=0;
  pending=false;
  confirming=false;
  message='';
  private disposed=false;
  // Separate UI intent from document publication. Neither counter can go back on ABA.
  private ownerGeneration=0;
  private revision=0;
  private flight:{kind:'edit'|'delete';number:number;base:object}|null=null;
  private accepted:object|null=null;
  constructor(public props:ConnectorPanelProps,private readonly notify:()=>void){}
  get error(){
    if(this.props.error!=null)return this.props.error||'선언을 읽을 수 없습니다.';
    const nums=this.props.rows.map(r=>r.number);
    return nums.some(n=>!Number.isSafeInteger(n)||n<1)||new Set(nums).size!==nums.length?'연결선 번호가 유효하지 않거나 중복되었습니다.':'';
  }
  get current(){return this.props.rows.find(r=>r.number===this.props.selected);}
  get stale(){return !!this.draft&&(this.draft.revision!==this.revision||this.draft.snapshot!==this.props.snapshot||!this.current);}
  get writable(){return !this.disposed&&!this.props.readOnly&&!this.pending&&!this.error&&!this.stale&&!!this.current&&this.accepted!==this.props.snapshot;}
  get problem(){
    const d=this.draft;if(!d)return '';
    if(d.offsetText!==''&&(!/^-?\d+$/.test(d.offsetText)||Math.abs(Number(d.offsetText))>2000))return '줄기 위치는 -2000부터 2000까지의 정수여야 합니다.';
    const {label,color}=d.fields;
// eslint-disable-next-line no-control-regex -- rejects control characters typed into the connector label
    if(label&&(label.length>2048||label!==label.trim()||/[\x00-\x1f\x7f\u2028\u2029]/.test(label)))return '라벨은 앞뒤 공백 없는 한 줄(최대 2048자)로 입력하세요.';
    if(color!==undefined&&!validColor(color))return '색은 #RGB, #RGBA, #RRGGBB 또는 #RRGGBBAA 형식으로 입력하세요.';
    return '';
  }
  get changed(){return !!this.draft&&Object.keys(diff(this.draft)).length>0;}
  private clear(){this.draft=null;this.confirming=false;this.message='';this.epoch++;}
  update(next:ConnectorPanelProps){
    if(this.disposed)return;
    // A failed parse/removal can clear selection in the same host update that
    // invalidates the snapshot. Keep that orphaned draft inspectable/cancellable.
    const previous=this.props, moved=next.snapshot!==previous.snapshot;
    const switchedFile=next.documentKey!==previous.documentKey;
    const selectedChanged=next.selected!==previous.selected;
    const policyChanged=next.readOnly!==previous.readOnly||next.error!==previous.error;
    const f=this.flight;
    // Only the SAME publication may both remove the submitted row and reconcile
    // selection to null. A separate deselect while the row exists is user intent.
    const removedByPublication=f?.kind==='delete'&&moved&&previous.snapshot===f.base&&
      previous.selected===f.number&&next.selected===null&&!next.rows.some(r=>r.number===f.number);
    if(switchedFile||policyChanged||(selectedChanged&&!removedByPublication))this.ownerGeneration++;
    if(moved)this.revision++;
    const orphaned=this.draft&&next.selected===null&&this.revision!==this.draft.revision;
    if(switchedFile||(selectedChanged&&!orphaned))this.clear();
    if(moved||policyChanged){
      this.epoch++;this.confirming=false;this.message='';
    }
    this.props=next;this.notify();
  }
  destroy(){this.disposed=true;this.ownerGeneration++;this.flight=null;this.clear();}
  select(epoch:number,number:number|null){
    if(this.disposed||this.pending||this.error||epoch!==this.epoch||(number!==null&&!this.props.rows.some(r=>r.number===number)))return;
    if(number!==this.props.selected)this.ownerGeneration++;
    this.props.onSelect(number);
  }
  change(epoch:number,patch:Partial<Fields>,offsetText?:string){
    if(epoch!==this.epoch||!this.writable||this.confirming)return;
    const row=this.current!;
    const d=this.draft??{revision:this.revision,snapshot:this.props.snapshot,row,fields:{...row.spec},offsetText:String(row.spec.offset??'')};
    const fields={...d.fields,...patch};
    if(!fields.label){fields.label=undefined;fields.labelPlace=undefined;fields.labelShape=undefined;}
    this.draft={...d,fields,offsetText:offsetText??d.offsetText};this.message='';this.notify();
  }
  cancel(epoch:number){if(!this.disposed&&!this.pending&&epoch===this.epoch){this.ownerGeneration++;this.clear();this.notify();}}
  confirmDelete(epoch:number,confirm:boolean){
    if(epoch!==this.epoch||!this.writable||Object.keys(this.current!.unknown).length)return;
    this.confirming=confirm;this.message='';this.notify();
  }
  async apply(epoch:number,kind:'edit'|'delete'){
    if(epoch!==this.epoch||!this.writable)return;
    const d=this.draft,row=this.current!,snapshot=this.props.snapshot;
    let action:ConnectorAction;
    if(kind==='edit'){
      if(!d||!this.changed||this.problem||this.confirming)return;
      action={kind,number:row.number,patch:diff(d)};
    }else{
      if(!this.confirming||Object.keys(row.unknown).length)return;
      action={kind,number:row.number};
    }
    const host=this.props.onApply,owner=this.ownerGeneration,revision=this.revision;
    this.flight={kind,number:row.number,base:snapshot};
    this.pending=true;this.message='';this.notify();
    let result:ConnectorApplyResult=false;
    try{result=await host(action,snapshot);}catch{/* refusal, not a committed edit */}
    this.pending=false;this.flight=null;
    if(this.disposed)return;
    if(owner===this.ownerGeneration&&!this.props.readOnly&&!this.error){
      const selected=this.props.selected===row.number;
      const exists=this.props.rows.some(r=>r.number===row.number);
      const unchanged=this.epoch===epoch&&selected&&exists;
      // A verified CAS can publish its new model synchronously, before resolving.
      // Exactly one revision may intervene, never an excursion to another model.
      const echoed=typeof result==='object'&&result?.ok===true&&result.snapshot===this.props.snapshot&&
        revision+1===this.revision&&result.snapshot!==snapshot&&
        (kind==='edit'?selected&&exists:!exists&&(selected||this.props.selected===null));
      if((result===true&&unchanged)||echoed){
        this.clear();this.accepted=snapshot;
        if(kind==='delete'&&selected)this.props.onSelect(null);
      }else if(unchanged)this.message='변경을 적용하지 못했습니다. 원문과 쓰기 권한을 확인하세요.';
    }
    if(!this.disposed)this.notify();
  }
}

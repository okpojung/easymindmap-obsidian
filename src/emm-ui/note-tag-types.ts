import type {SampleMap, NoteBlock, NoteBlockType} from '../../vendor/emm-ui/model';
import type {ThemeTokens} from '../../vendor/emm-ui/components/design-tokens/theme';
import type {ResourceAction} from '../nodeResourcePlans';
import type {NodeNote, NodeNoteAction} from '../nodeNotePlans';
export type PanelTagAction=Extract<ResourceAction,{kind:`tag-${string}`}>;
/** Immutable source key (document AND revision), not an ephemeral node or note ID. */
export interface PanelOwner {nodeId:string; snapshot:string|number}
export interface NoteEditorRequest extends PanelOwner {
  ownerDocument:Document; mode:'add'|'edit'|'preview'; type:NoteBlockType; initial:Readonly<NodeNote>;
  index?:number; noteId?:string; readOnly:boolean;initialSize?:{rows:number;cols:number};
  /** Host retains the draft/dialog on false and displays the reason; explicit cancel is independent. */
  save:(draft:NodeNote)=>Promise<boolean>;
}
export interface NoteTagPanelProps {
  t:ThemeTokens; map:SampleMap; snapshot:string|number; selectedId:string|null;
  readOnly:boolean; part?:'all'|'tag'|'note'; coarse?:boolean;
  showTags:boolean; hiddenTags:readonly string[]; tagPainter:string|null;
  /** Validate snapshot again at actual write time. Resolve true only after verified persistence. */
  onTag:(owner:PanelOwner,action:PanelTagAction)=>Promise<boolean>;
  onNote:(owner:PanelOwner,action:NodeNoteAction)=>Promise<boolean>;
  onShowTags:(show:boolean)=>Promise<boolean>; onTagHidden:(tag:string,hidden:boolean)=>Promise<boolean>;
  /** Host handles canvas click/Esc/unmount and clears other painters when activating. */
  onTagPainter:(tag:string|null)=>Promise<boolean>;
  /** Must select, expand ancestors, and center without changing zoom. */
  onGoToNode:(owner:PanelOwner)=>Promise<boolean>;
  /** Acknowledges opening only, not saving. Mount portals in request.ownerDocument. */
  onOpenNoteEditor:(request:NoteEditorRequest)=>Promise<boolean>;
}
export type {NodeNote,NodeNoteAction,NoteBlock,NoteBlockType};

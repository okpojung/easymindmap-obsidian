import {createRoot} from 'react-dom/client';
import {CalendarNodeDialog} from '../../vendor/emm-ui/editor/dialogs/CalendarNodeDialog';
import {MultiAddDialog} from '../../vendor/emm-ui/editor/dialogs/MultiAddDialog';
import {THEMES} from '../../vendor/emm-ui/components/design-tokens/theme';
import type {YearMonth} from '../../vendor/emm-ui/utils/calendarNodes';
import type {OutlineItem} from '../../vendor/emm-ui/utils/outlineLines';
import { createIn } from '../domFactory';
let sequence=0;
export interface CreationDialogOptions {
 kind:'multi'|'calendar';ownerDocument:Document;dark:boolean;parentId:string;parentLabel:string;initial:YearMonth;
 onClose:()=>void;onOutline:(items:OutlineItem[])=>Promise<boolean>;onTable:(markdown:string)=>Promise<boolean>;
}
/** No global document/store; one pinned source model and one React root per dialog. */
export function mountOriginalCreationDialog(options:CreationDialogOptions):{destroy():void} {
 const doc=options.ownerDocument,key='emm-creation-'+(++sequence),mount=createIn(doc,'div');mount.className='emm-creation-dialog-mount';doc.body.appendChild(mount);
 const previous=doc.activeElement as HTMLElement|null,root=createRoot(mount);let destroyed=false;
 const focusGuard=(event:KeyboardEvent)=>{
  const dialog=doc.querySelector<HTMLElement>(`[data-emm-dialog-key="${key}"]`);if(!dialog||event.key!=='Tab'||event.isComposing)return;
  // Original multi-add uses Tab/Shift+Tab to indent text rather than change focus.
  if((event.target as HTMLElement)?.tagName==='TEXTAREA')return;
  const controls=Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),[tabindex="0"]')).filter(e=>e.getClientRects().length>0);
  const first=controls[0],last=controls[controls.length-1];if(!first)return;
  if(event.shiftKey&&(doc.activeElement===first||!dialog.contains(doc.activeElement))){event.preventDefault();last.focus();}
  else if(!event.shiftKey&&(doc.activeElement===last||!dialog.contains(doc.activeElement))){event.preventDefault();first.focus();}
 };
 doc.addEventListener('keydown',focusGuard,true);
 const destroy=()=>{if(destroyed)return;destroyed=true;doc.removeEventListener('keydown',focusGuard,true);root.unmount();mount.remove();if(previous?.isConnected)previous.focus({preventScroll:true});};
 const close=()=>{destroy();options.onClose();};
 const t=THEMES[options.dark?'dark':'light'];
 root.render(options.kind==='calendar'?<CalendarNodeDialog {...options} t={t} dialogKey={key} onClose={close}/>:<MultiAddDialog t={t} dialogKey={key} parentLabel={options.parentLabel} ownerDocument={doc} onClose={close} onSubmit={options.onOutline}/>);
 return {destroy};
}

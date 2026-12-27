import {createRoot} from 'react-dom/client';
import {CodeBlockDialog} from '../../vendor/emm-ui/editor/node-renderer/CodeBlockDialog';
import {THEMES} from '../../vendor/emm-ui/components/design-tokens/theme';
import { createIn } from '../domFactory';
let serial=0;
export function mountOriginalCodeDialog(options:{ownerDocument:Document;dark:boolean;initialLang?:string;initialCode?:string;onSave(lang:string,code:string):Promise<boolean>;onClose():void}):{destroy():void}{
 const doc=options.ownerDocument,key='emm-code-'+(++serial),mount=createIn(doc,'div');mount.className='emm-creation-dialog-mount';doc.body.appendChild(mount);
 const previous=doc.activeElement as HTMLElement|null,root=createRoot(mount);let destroyed=false;
 const guard=(e:KeyboardEvent)=>{if(e.key!=='Tab'||e.isComposing||(e.target as HTMLElement)?.tagName==='TEXTAREA')return;const dialog=doc.querySelector(`[data-emm-dialog-key="${key}"]`);if(!dialog)return;const controls=Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),[tabindex="0"]')).filter(el=>el.getClientRects().length>0),first=controls[0],last=controls[controls.length-1];if(!first)return;if(e.shiftKey&&(doc.activeElement===first||!dialog.contains(doc.activeElement))){e.preventDefault();last.focus();}else if(!e.shiftKey&&(doc.activeElement===last||!dialog.contains(doc.activeElement))){e.preventDefault();first.focus();}};
 doc.addEventListener('keydown',guard,true);
 const destroy=()=>{if(destroyed)return;destroyed=true;doc.removeEventListener('keydown',guard,true);root.unmount();mount.remove();if(previous?.isConnected)previous.focus({preventScroll:true});};
 const close=()=>{destroy();options.onClose();};
 root.render(<CodeBlockDialog {...options} t={THEMES[options.dark?'dark':'light']} dialogKey={key} onCancel={close}/>);
 return{destroy};
}

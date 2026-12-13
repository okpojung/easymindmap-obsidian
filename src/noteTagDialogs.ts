import type {NoteEditorRequest} from './emm-ui/note-tag-types';
import {mountOriginalCodeDialog} from './emm-ui/code-dialog';
import {mountOriginalTableDialog} from './emm-ui/table-dialog';
import {noteTableFromMd,noteTableToMd} from '../vendor/emm-ui/editor/inspector-panels/noteTable';
/** Dialog lifetime belongs to one view/document. Cancel is explicit; save only
 * closes on a confirmed write. No HTML execution, even in preview mode. */
export function mountNodeNoteDialog(r:NoteEditorRequest,dark:boolean,onClose:()=>void):{destroy():void}{
 const doc=r.ownerDocument, base={ownerDocument:doc,dark,onClose};
 if(!r.readOnly&&r.mode!=='preview'&&r.initial.html===undefined){
  if(r.type==='code_block')return mountOriginalCodeDialog({...base,initialLang:r.initial.lang,initialCode:r.initial.text,onSave:(lang,text)=>r.save({type:'code_block',text,...(lang?{lang}:{})})});
  if(r.type==='table')return mountOriginalTableDialog({...base,initialSize:r.initialSize,initialMd:r.mode==='edit'?noteTableToMd(r.initial.text):undefined,onSave:async md=>r.save({type:'table',text:noteTableFromMd(md)})});
 }
 const back=doc.createElement('div'),box=doc.createElement('div'),title=doc.createElement('b'),field=doc.createElement('textarea'),check=doc.createElement('input'),error=doc.createElement('p'),cancel=doc.createElement('button'),previous=doc.activeElement as HTMLElement|null;
 back.className='emm-note-dialog-backdrop '+(dark?'emm-theme-dark':'emm-theme-light');back.dataset.emmDialogKey='node-note';Object.assign(back.style,{position:'fixed',inset:'0',zIndex:'100010',background:'rgba(0,0,0,.24)',display:'grid',placeItems:'center'});
 box.dataset.testid='note-text-dialog';box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-label','노트');Object.assign(box.style,{background:'var(--background-primary)',color:'var(--text-normal)',border:'1px solid var(--background-modifier-border)',padding:'14px',borderRadius:'8px',width:'min(440px,90vw)',maxHeight:'80vh',overflow:'auto'});
 title.textContent=r.mode==='preview'?'노트 보기':'노트 편집';box.append(title);field.dataset.testid='note-draft-text';field.value=r.initial.text;field.readOnly=r.readOnly;field.rows=8;field.setAttribute('aria-label','노트 내용');field.style.cssText='width:100%;margin:10px 0;box-sizing:border-box';box.append(field);
 if(r.type==='checklist'){const label=doc.createElement('label');check.type='checkbox';check.checked=!!r.initial.checked;check.disabled=r.readOnly;label.append(check,doc.createTextNode(' 완료'));box.append(label);}
 error.setAttribute('role','alert');if(r.initial.html!==undefined)error.textContent='HTML 필드가 있는 노트는 텍스트 미리 보기만 가능합니다.';box.append(error);
 let busy=false,disposed=false;const destroy=()=>{if(disposed)return;disposed=true;back.remove();if(previous?.isConnected)previous.focus({preventScroll:true});};const close=()=>{destroy();onClose();};
 cancel.type='button';cancel.textContent=r.readOnly?'닫기':'취소';cancel.onclick=()=>{if(!busy)close();};box.append(cancel);
 if(!r.readOnly){const save=doc.createElement('button');save.type='button';save.dataset.testid='note-draft-save';save.textContent='저장';save.onclick=async()=>{if(busy)return;busy=true;save.disabled=cancel.disabled=field.disabled=check.disabled=true;try{if(await r.save({type:r.type,text:field.value,...(r.type==='checklist'?{checked:check.checked}:{})})){close();return;}error.textContent='저장하지 못했습니다. 원문과 편집 가능 여부를 확인하세요.';}catch{error.textContent='저장에 실패했습니다. 초안은 유지됩니다.';}finally{busy=false;save.disabled=cancel.disabled=field.disabled=check.disabled=false;if(!disposed)field.focus({preventScroll:true});}};box.append(save);}
 box.onkeydown=e=>{e.stopPropagation();if(e.key==='Escape'&&!busy){e.preventDefault();close();}else if(e.key==='Tab'){const elements=Array.from(box.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),textarea:not(:disabled)'));const last=elements[elements.length-1],next=e.shiftKey?last:elements[0];if(doc.activeElement===(e.shiftKey?elements[0]:last)){e.preventDefault();next?.focus();}}};back.onpointerdown=e=>{if(e.target===back){e.preventDefault();field.focus({preventScroll:true});}};back.append(box);doc.body.append(back);field.focus();return{destroy};
}

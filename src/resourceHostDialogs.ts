import type {ResourceIOContext} from './resourceConnection';
import { createIn } from './domFactory';

/** This modal belongs to the map's document, including in pop-out windows. */
export function askResourceMdName(ctx:ResourceIOContext):Promise<string|null> {
 const doc=ctx.ownerDocument,win=doc.defaultView;
 if(!win||!ctx.isCurrent())return Promise.resolve(null);
 return new Promise((resolve,reject)=>{
  const dialog=createIn(doc,'dialog'),form=createIn(doc,'form'),label=createIn(doc,'label'),field=createIn(doc,'input');
  const save=createIn(doc,'button'),cancel=createIn(doc,'button');
  dialog.className=(doc.body.classList.contains('theme-dark')?'theme-dark':'theme-light')+' emm-host-dialog';
  dialog.setAttribute('aria-label','새 Markdown 문서');dialog.dataset.testid='resource-new-md-dialog';
  label.textContent='새 Markdown 파일 이름';field.required=true;field.maxLength=255;field.placeholder='문서 이름.md';field.autocomplete='off';field.dataset.testid='resource-md-name';label.append(field);
  save.type='submit';save.textContent='만들기';cancel.type='button';cancel.textContent='취소';form.append(label,cancel,save);dialog.append(form);
  let settled=false,timer:number|undefined;
  const cleanup=()=>{if(timer!==undefined)win.clearInterval(timer);win.removeEventListener('pagehide',abort);dialog.remove();};
  const finish=(name:string|null)=>{if(!settled){settled=true;cleanup();resolve(name);}};
  const abort=()=>finish(null);
  form.onsubmit=e=>{e.preventDefault();finish(ctx.isCurrent()?field.value:null);};cancel.onclick=abort;
  dialog.oncancel=e=>{e.preventDefault();abort();};dialog.onclose=abort;
  try{if(!ctx.isCurrent()){abort();return;}doc.body.append(dialog);dialog.showModal();field.focus();
   win.addEventListener('pagehide',abort);timer=win.setInterval(()=>{if(!ctx.isCurrent()||!dialog.isConnected)abort();},250);
  }catch(e){cleanup();reject(e instanceof Error?e:new Error(String(e)));}
 });
}

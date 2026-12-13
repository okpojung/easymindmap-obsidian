import {IconTab} from '../../vendor/emm-ui/editor/inspector-panels/IconTab';
import { createRoot } from 'react-dom/client';
import { StyleTab } from '../../vendor/emm-ui/editor/inspector-panels/StyleTab';
import { LayoutTab } from '../../vendor/emm-ui/editor/inspector-panels/LayoutTab';
import { MapSettingsPanel } from '../../vendor/emm-ui/components/left-sidebar/MapSettingsPanel';
import { TemplatePanel } from '../../vendor/emm-ui/components/left-sidebar/TemplatePanel';
import { THEMES } from '../../vendor/emm-ui/components/design-tokens/theme';
import { HostStoreContext, OriginalPanelStore, useHostContext } from './store';
import type { OriginalPanelContext, OriginalPanelKey, OriginalPanelMount } from './types';
export * from './types';
export { I as OriginalIcons } from '../../vendor/emm-ui/components/icons';
export { THEMES as ORIGINAL_THEMES } from '../../vendor/emm-ui/components/design-tokens/theme';
function Panel({panelKey}:{panelKey:OriginalPanelKey}){
 const context=useHostContext(),t=THEMES[context.prefs.theme??'light'];
 return <fieldset className="emm-original-panel" data-emm-panel={panelKey} disabled={context.readOnly} aria-disabled={context.readOnly} style={{border:0,margin:0,padding:0,minWidth:0,color:t.text,background:t.surface}}>
 {panelKey==='icon'?<IconTab t={t} selectedId={context.selectedId}/>:panelKey==='style'?<StyleTab t={t} selectedId={context.selectedId}/>:panelKey==='layout'?<LayoutTab t={t}/>:panelKey==='settings'?<MapSettingsPanel t={t}/>:<TemplatePanel t={t}/>}
 </fieldset>;
}
/** One root and one external store per mount. Never reuse across Obsidian views. */
export function mountOriginalPanel(element:HTMLElement,key:OriginalPanelKey,context:OriginalPanelContext):OriginalPanelMount {
 const store=new OriginalPanelStore(context),root=createRoot(element);let destroyed=false;
 root.render(<HostStoreContext.Provider value={store}><Panel panelKey={key}/></HostStoreContext.Provider>);
 return {update(next){if(!destroyed)store.update(next);},destroy(){if(destroyed)return;destroyed=true;store.destroy();root.unmount();}};
}

export { mountOriginalSearch } from './search';
export type { OriginalSearchContext, OriginalSearchMount } from './search';

import { VariablesPanel } from './variables-panel';
import type { VariablesPanelProps } from './variable-types';
export function mountVariablePanel(el:HTMLElement, props:VariablesPanelProps) {
  const root=createRoot(el); const update=(p:VariablesPanelProps)=>root.render(<VariablesPanel {...p}/>);
  update(props); return { update, destroy:()=>root.unmount() };
}

import {NoteTagPanel,type NoteTagPanelProps} from './note-tag-panel';
export function mountNoteTagPanel(el:HTMLElement,props:NoteTagPanelProps){
 const root=createRoot(el);const update=(p:NoteTagPanelProps)=>root.render(<NoteTagPanel {...p}/>);
 update(props);return {update,destroy:()=>root.unmount()};
}

import {ResourcePanel, type ResourcePanelProps} from './resource-panels';
export function mountResourcePanel(el:HTMLElement,props:ResourcePanelProps){
 const root=createRoot(el);const update=(p:ResourcePanelProps)=>root.render(<ResourcePanel {...p}/>);
 update(props);return {update,destroy:()=>root.unmount()};
}

import {HistoryPanel,type HistoryPanelProps} from './history-panel';
export function mountHistoryPanel(el:HTMLElement,props:HistoryPanelProps){
  const root=createRoot(el);const update=(p:HistoryPanelProps)=>root.render(<HistoryPanel {...p}/>);
  update(props);return {update,destroy:()=>root.unmount()};
}

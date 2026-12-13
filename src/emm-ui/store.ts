import { createContext, useContext, useSyncExternalStore } from 'react';
import { mapCenters, type SampleMap, type MindNode, type SampleRoot } from '../../vendor/emm-ui/model';
import type { OriginalPanelContext, OriginalPanelCallbacks, OriginalTemplate } from './types';
export type UserTemplate = OriginalTemplate & {savedAt: string; nodeCount: number};
export class OriginalPanelStore {
  private current: OriginalPanelContext;
  private listeners = new Set<() => void>();
  private recent: string[] = [];
  private disposed = false;
  constructor(context: OriginalPanelContext) { this.current = context; }
  getSnapshot = () => this.current;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  update(context: OriginalPanelContext) { if(this.disposed) return; this.current = {...context}; for(const fn of this.listeners) fn(); }
  invoke<K extends keyof OriginalPanelCallbacks>(key: K, ...args: Parameters<NonNullable<OriginalPanelCallbacks[K]>>) {
    if (this.disposed || this.current.readOnly) return;
    const callback = this.current.callbacks[key] as ((...a: unknown[]) => void) | undefined;
    callback?.(...args);
  }
  readRecentColors = () => [...this.recent];
  pushRecentColor = (color: string) => { if(!this.disposed && !this.current.readOnly) this.recent = [color,...this.recent.filter(c=>c!==color)].slice(0,8); return this.readRecentColors(); };
  destroy() { if(this.disposed) return; this.disposed = true; this.current.callbacks.setHistoryPaused?.(false); this.listeners.clear(); this.recent = []; }
}
export const HostStoreContext = createContext<OriginalPanelStore | null>(null);
export function useHostStore(){const store=useContext(HostStoreContext);if(!store)throw new Error('Original EMM panel requires a host context');return store;}
export function useHostContext(){const store=useHostStore();return useSyncExternalStore(store.subscribe,store.getSnapshot,store.getSnapshot);}
export function findNodeInMap(map: SampleMap,id: string|null): MindNode|SampleRoot|null {
  if(!id)return null;
  const walk=(nodes: MindNode[]): MindNode|null=>{for(const node of nodes){if(node.id===id)return node;const found=walk(node.children??[]);if(found)return found;}return null;};
  for(const center of mapCenters(map)){if(center.root.id===id || (id==='root' && center.root===map.root))return center.root;const found=walk(center.branches);if(found)return found;}return null;
}
export function isCenterRootId(map: SampleMap,id:string|null){return !!id && (id==='root'||mapCenters(map).some(c=>c.root.id===id));}
function useDocumentState(){
 const host=useHostStore(),ctx=useHostContext();
 return {map:ctx.map,
 setNodeIcon:(id:string,icon:string|undefined)=>host.invoke('setNodeIcon',id,icon),
 setNodeIconSide:(id:string,side:'left'|'right')=>host.invoke('setNodeIconSide',id,side),
 updateNodesStyle:(...a:Parameters<OriginalPanelCallbacks['updateNodesStyle']>)=>host.invoke('updateNodesStyle',...a),
 updateNodesTextAlign:(...a:Parameters<OriginalPanelCallbacks['updateNodesTextAlign']>)=>host.invoke('updateNodesTextAlign',...a),
 updateNodeLayoutType:(id:string|null,layout:Parameters<OriginalPanelCallbacks['updateNodesLayoutType']>[1],includeChildren=false)=>{if(id)host.invoke('updateNodesLayoutType',[id],layout,includeChildren);},
 updateNodesLayoutType:(ids:string[],layout:Parameters<OriginalPanelCallbacks['updateNodesLayoutType']>[1],includeChildren=false)=>host.invoke('updateNodesLayoutType',ids,layout,includeChildren),
 setCanvasMode:(...a:Parameters<OriginalPanelCallbacks['setCanvasMode']>)=>host.invoke('setCanvasMode',...a),
 updateLevelFont:(...a:Parameters<OriginalPanelCallbacks['updateLevelFont']>)=>host.invoke('updateLevelFont',...a),
 resetLevelFonts:()=>host.invoke('resetLevelFonts'),
 setNoteFont:ctx.callbacks.setNoteFont&&!ctx.readOnly?(...a:Parameters<NonNullable<OriginalPanelCallbacks['setNoteFont']>>)=>host.invoke('setNoteFont',...a):undefined,
 setLevelLayout:(...a:Parameters<OriginalPanelCallbacks['setLevelLayout']>)=>host.invoke('setLevelLayout',...a),
 setLevelShape:(...a:Parameters<OriginalPanelCallbacks['setLevelShape']>)=>host.invoke('setLevelShape',...a)};
}
export function useDocumentStore<T>(selector:(state:ReturnType<typeof useDocumentState>)=>T):T {return selector(useDocumentState());}
function useEditorState(){const host=useHostStore(),ctx=useHostContext();return {...ctx.prefs,
 // Original code changes document first then UI mirror. Host owns the atomic document+prefs transaction.
 setLayoutType:(_layout:OriginalPanelContext['prefs']['layoutType'])=>{},
 setSpacingX:(spacingX:number)=>host.invoke('setSpacing',{spacingX}),setSpacingY:(spacingY:number)=>host.invoke('setSpacing',{spacingY}),resetSpacing:()=>host.invoke('setSpacing',{spacingX:1,spacingY:1})};}
export function useEditorUiStore<T>(selector:(state:ReturnType<typeof useEditorState>)=>T):T{return selector(useEditorState());}
export function useInteractionStore<T>(selector:(state:{selectedId:string|null;multiSelectedIds:string[];selectedConnectorId:null})=>T):T{const ctx=useHostContext();return selector({selectedId:ctx.selectedId,multiSelectedIds:ctx.multiSelectedIds??[],selectedConnectorId:null});}
export function useColorHost(){const host=useHostStore();return {setHistoryPaused:(paused:boolean)=>host.invoke('setHistoryPaused',paused),readRecentColors:host.readRecentColors,pushRecentColor:host.pushRecentColor};}
export function useTemplateHost(){const host=useHostStore(),ctx=useHostContext();return {templates:(ctx.templates??[]).map(t=>({...t,savedAt:t.savedAt??'',nodeCount:t.nodeCount??0})),register:(name:string)=>host.invoke('registerTemplate',name),apply:(template:OriginalTemplate)=>host.invoke('applyTemplate',template),remove:(id:string)=>host.invoke('removeTemplate',id)};}

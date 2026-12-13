import { createContext, useContext, useSyncExternalStore } from 'react';
import { mapCenters, type SampleMap, type MindNode } from '../../vendor/emm-ui/model';
import type { ThemeName } from '../../vendor/emm-ui/components/design-tokens/theme';
export interface OriginalSearchContext {
  /** Current document only, with canonical root/branches/centers and node notes. */
  map: SampleMap;
  selectedId: string | null;
  theme?: ThemeName;
  onSelect(id: string): void;
  /** Navigate to original Markdown source, including note-only hits. Never reopen a hidden note editor. */
  onJump?(id: string): void;
}
export interface OriginalSearchMount { update(context: OriginalSearchContext): void; destroy(): void }
function containsNode(map:SampleMap,id:string):boolean {
 const walk=(nodes:MindNode[]):boolean=>nodes.some(n=>n.id===id||walk(n.children??[]));
 return mapCenters(map).some(center=>center.root.id===id||walk(center.branches));
}
export class OriginalSearchStore {
 private state: {context: OriginalSearchContext; query:string};
 private listeners=new Set<()=>void>();
 private disposed=false;
 constructor(context:OriginalSearchContext){this.state={context,query:''};}
 getSnapshot=()=>this.state;
 subscribe=(listener:()=>void)=>{this.listeners.add(listener);return ()=>{this.listeners.delete(listener);};};
 private emit(){for(const listener of this.listeners)listener();}
 update(context:OriginalSearchContext){if(this.disposed)return;this.state={...this.state,context:{...context}};this.emit();}
 setQuery=(query:string)=>{if(this.disposed||query===this.state.query)return;this.state={...this.state,query};this.emit();};
 activate=(id:string)=>{if(this.disposed)return;const {context}=this.state;if(!containsNode(context.map,id))return;context.onSelect(id);context.onJump?.(id);};
 destroy(){if(this.disposed)return;this.disposed=true;this.listeners.clear();}
}
export const OriginalSearchStoreContext=createContext<OriginalSearchStore|null>(null);
export function useOriginalSearchHost(){
 const store=useContext(OriginalSearchStoreContext);
 if(!store)throw new Error('Original search requires an isolated host context');
 const snapshot=useSyncExternalStore(store.subscribe,store.getSnapshot,store.getSnapshot);
 return {...snapshot,setQuery:store.setQuery,activate:store.activate};
}

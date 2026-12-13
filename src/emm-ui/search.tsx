import { createRoot } from 'react-dom/client';
import { SearchPanel } from '../../vendor/emm-ui/components/left-sidebar/SearchPanel';
import { THEMES } from '../../vendor/emm-ui/components/design-tokens/theme';
import { OriginalSearchStore, OriginalSearchStoreContext, useOriginalSearchHost } from './search-store';
import type { OriginalSearchContext, OriginalSearchMount } from './search-store';
export type { OriginalSearchContext, OriginalSearchMount } from './search-store';
export function OriginalSearchRoot(){
 const {context}=useOriginalSearchHost();
 const t=THEMES[context.theme??'light'];
 return <div className="emm-original-panel emm-original-search" data-emm-panel="search" style={{color:t.text,background:t.surface}}><SearchPanel t={t}/></div>;
}
/** Read-only search of the supplied current map. Each mount has its own query and subscription. */
export function mountOriginalSearch(element:HTMLElement,context:OriginalSearchContext):OriginalSearchMount {
 const store=new OriginalSearchStore(context),root=createRoot(element);let destroyed=false;
 root.render(<OriginalSearchStoreContext.Provider value={store}><OriginalSearchRoot/></OriginalSearchStoreContext.Provider>);
 return {update(next){if(!destroyed)store.update(next);},destroy(){if(destroyed)return;destroyed=true;store.destroy();root.unmount();}};
}

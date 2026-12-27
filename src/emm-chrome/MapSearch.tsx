// Host adaptation of EMM core 64fe3eb586118f38ed927f4e7e42382877e5f302 MapSearch.
// Original SearchField/SearchResults and search algorithm are reused without a server store.
import {useEffect,useId,useLayoutEffect,useMemo,useRef,useState,type KeyboardEvent as ReactKeyboardEvent} from 'react';
import {createPortal} from 'react-dom';
import type {ThemeTokens} from '../../vendor/emm-ui/components/design-tokens/theme';
import type {SampleMap} from '../../vendor/emm-ui/model';
import {collectSearchHits} from '../../vendor/emm-ui/utils/mapSearch';
import {optionId,SearchField,SearchResults} from '../../vendor/emm-ui/components/left-sidebar/SearchResults';
import {I} from '../../vendor/emm-ui/components/icons';
import {TooltipIconBtn} from '../../vendor/emm-chrome/Tooltip';
import {useChromeHost} from './context';
export interface MapSearchContext{map:SampleMap;selectedId:string|null;documentKey:string;onChoose(id:string):void;onClear?():void;}
export function MapSearch({t,context,narrow,host}:{t:ThemeTokens;context:MapSearchContext;narrow:boolean;host:HTMLElement}){
 const {ownerDocument:doc,ownerWindow:win,lang}=useChromeHost();
 const [query,setQuery]=useState(''),[open,setOpen]=useState(false),[active,setActive]=useState(-1);
 const root=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null),scroll=useRef<HTMLDivElement>(null),popup=useRef<HTMLDivElement>(null),scrollTop=useRef(0),listId=useId();
 const results=useMemo(()=>collectSearchHits(context.map,query),[context.map,query]);
 const [position,setPosition]=useState({left:0,top:0,width:320,maxHeight:400});
 const positionMenu=()=>{const b=root.current?.getBoundingClientRect(),h=host.getBoundingClientRect();if(!b)return;const edge=8,width=Math.max(120,Math.min(440,h.width-edge*2,win.innerWidth-edge*2)),left=Math.max(Math.max(edge,h.left+edge),Math.min(b.left,Math.min(h.right,win.innerWidth)-width-edge)),top=b.bottom+6;const next={left,top,width,maxHeight:Math.max(80,Math.min(480,win.innerHeight-top-edge,h.bottom-top-edge))};setPosition(old=>(Object.keys(next) as (keyof typeof next)[]).every(k=>old[k]===next[k])?old:next);};
 useLayoutEffect(()=>{if(open)positionMenu();});
 useEffect(()=>{const inside=(target:EventTarget|null)=>!!target&&typeof (target as Node).nodeType==='number'&&(!!root.current?.contains(target as Node)||!!popup.current?.contains(target as Node));const outside=(e:PointerEvent)=>{if(!inside(e.target))setOpen(false);};const shortcut=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==='f'&&(host.contains(e.target as Node)||!!popup.current?.contains(e.target as Node))&&!host.querySelector('[role="dialog"][aria-modal="true"], .emm-dialog')){e.preventDefault();e.stopPropagation();setOpen(true);win.requestAnimationFrame(()=>input.current?.focus());}};doc.addEventListener('pointerdown',outside);doc.addEventListener('keydown',shortcut,true);win.addEventListener('resize',positionMenu);return()=>{doc.removeEventListener('pointerdown',outside);doc.removeEventListener('keydown',shortcut,true);win.removeEventListener('resize',positionMenu);};},[host,narrow]);
 useEffect(()=>{setQuery('');setOpen(false);setActive(-1);scrollTop.current=0;},[context.documentKey]);
 useLayoutEffect(()=>{if(open&&scroll.current)scroll.current.scrollTop=scrollTop.current;if(open&&narrow)input.current?.focus();},[open,narrow]);
 const change=(value:string)=>{setQuery(value);setActive(-1);scrollTop.current=0;setOpen(true);if(!value.trim())context.onClear?.();};
 const choose=(id:string)=>{if(!collectSearchHits(context.map,query).some(r=>r.id===id))return;setOpen(false);setActive(-1);input.current?.blur();context.onChoose(id);};
 // eslint-disable-next-line @typescript-eslint/no-deprecated -- keyCode 229 catches IME keydown events that isComposing misses on some platforms
 const keyDown=(e:ReactKeyboardEvent<HTMLInputElement>)=>{if(e.nativeEvent.isComposing||e.keyCode===229)return;if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setOpen(false);setActive(-1);return;}if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();e.stopPropagation();setOpen(true);const n=results.length;if(n){const next=active<0?(e.key==='ArrowDown'?0:n-1):(active+(e.key==='ArrowDown'?1:-1)+n)%n;setActive(next);win.requestAnimationFrame(()=>doc.getElementById(optionId(listId,results[next].id))?.scrollIntoView({block:'nearest'}));}}if(e.key==='Enter'&&open&&results.length){e.preventDefault();e.stopPropagation();choose(results[Math.max(0,active)]?.id??results[0].id);}};
 const field=<SearchField t={t} inputRef={input} query={query} onChange={change} onFocus={()=>setOpen(true)} onKeyDown={keyDown} listId={listId} expanded={open&&!!query.trim()} activeId={open&&active>=0&&results[active]?optionId(listId,results[active].id):undefined} testId={narrow?'map-search-panel-input':'map-search-input'}/>;
 return <div ref={root} data-testid="map-search-header" data-emm-owner={listId} className={narrow?'emm-map-search narrow':'emm-map-search'} onBlur={e=>{const target=e.relatedTarget as Node|null;if(target&&!root.current?.contains(target)&&!popup.current?.contains(target))setOpen(false);}}>
 {narrow?<TooltipIconBtn t={t} title={lang==='ko'?'검색':'Search'} testId="mobile-search-toggle" active={open} onClick={()=>setOpen(v=>!v)}><I.Search size={20}/></TooltipIconBtn>:field}
 {open&&(narrow||query.trim())&&createPortal(<div ref={popup} data-testid="map-search-dropdown" data-emm-owner={listId} className="emm-map-search-popup" onKeyDown={e=>e.stopPropagation()} style={{position:'fixed',top:position.top,left:position.left,width:position.width,maxHeight:position.maxHeight,boxSizing:'border-box',display:'flex',flexDirection:'column',border:'1px solid '+t.border,borderRadius:10,background:t.surface,padding:10,boxShadow:'0 8px 24px #0003',zIndex:100010}}>
 {narrow&&<div style={{display:'flex',gap:4,alignItems:'center',marginBottom:8}}>{field}<TooltipIconBtn t={t} title={lang==='ko'?'검색 닫기':'Close search'} testId="search-close" onClick={()=>setOpen(false)}><I.X size={18}/></TooltipIconBtn></div>}
 <div ref={scroll} style={{overflowY:'auto',overscrollBehavior:'contain',minHeight:0}} onScroll={e=>{scrollTop.current=e.currentTarget.scrollTop;}}><SearchResults t={t} query={query} results={results} selectedId={context.selectedId} listId={listId} activeIndex={active} onActive={setActive} onChoose={choose}/></div>
 </div>,doc.body)}
 </div>;
}

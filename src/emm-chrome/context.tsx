import { createContext, useContext } from 'react';
export interface ChromeHost {lang:'ko'|'en';ownerDocument:Document;ownerWindow:Window}
export const ChromeHostContext=createContext<ChromeHost|null>(null);
export function useChromeHost(){const c=useContext(ChromeHostContext);if(!c)throw new Error('Chrome host missing');return c;}
const copy:Record<string,[string,string]>={chromeExpand:['도구막대 펼치기','Expand toolbar'],chromeCollapse:['도구막대 접기','Collapse toolbar'],chromeMove:['도구막대 이동','Move toolbar'],chromeMoveHint:['끌거나 방향키로 이동. Home 또는 더블클릭으로 위치 초기화.','Drag or use arrow keys. Home or double-click resets position.'],chromeUnpin:['도구막대 고정 해제','Unpin toolbar'],chromePin:['도구막대 고정','Pin toolbar']};
export function useTr(){const {lang}=useChromeHost();return (key:string)=>copy[key.split('.').pop()!]?.[lang==='ko'?0:1]??key;}

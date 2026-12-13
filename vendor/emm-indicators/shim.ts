import { createContext, useContext, useEffect, useState } from 'react';
/** Per-mount input, not an application singleton/store. Zoom uses percent. */
export const IndicatorHostContext = createContext<{zoom: number; ownerWindow: Window | null}>({zoom:100,ownerWindow:null});
export function useViewportStore<T>(select: (state: {zoom: number}) => T): T {
  return select(useContext(IndicatorHostContext));
}
// useMedia/useCoarse algorithm copied from hooks/useViewport.ts; owner document
// window replaces the global window so Obsidian popout views stay independent.
export function useCoarse(): boolean {
  const {ownerWindow} = useContext(IndicatorHostContext);
  const q = '(pointer: coarse)';
  const [v, setV] = useState(() => !!ownerWindow?.matchMedia?.(q).matches);
  useEffect(() => {
    if (!ownerWindow || typeof ownerWindow.matchMedia !== 'function') return;
    const mq = ownerWindow.matchMedia(q);
    const on = () => setV(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [ownerWindow, q]);
  return v;
}
// Verbatim Korean subset: i18n/dict/editor.ts, 2026-11-14.
const labels: Record<string,string> = {
  'editor.indicator.parent': '상위 노드 추가',
  'editor.indicator.child': '하위 노드 추가',
  'editor.indicator.childLeft': '하위 노드 추가 (왼쪽)',
  'editor.indicator.before': '형제 노드 앞에 추가',
  'editor.indicator.after': '형제 노드 뒤에 추가',
};
export function useTr() { return (key: string): string => labels[key] ?? key; }

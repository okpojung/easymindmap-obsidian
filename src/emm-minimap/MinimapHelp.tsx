import { useId, useLayoutEffect, useRef } from 'react';
import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useChromeHost } from '../emm-chrome/context';
import { useMinimapTr } from './copy';
import {helpPopupPosition} from './helpPopupPosition';

// 원본 ThemeTokens 대신 필요한 색만 선택적으로 받는다. 없으면 Obsidian CSS 변수를 쓴다.
export interface MinimapHelpTheme { border?: string; textMuted?: string; surface?: string; text?: string }

const ROWS = ['click', 'drag', 'move', 'pin', 'wheel', 'shortcut'] as const;
const GLYPHS:Record<typeof ROWS[number],string>={click:'M4 3v13l4-4 4 7 3-2-4-6 6-1Z',drag:'M5 10V8a1.5 1.5 0 013 0v3-7a1.5 1.5 0 013 0v7-5a1.5 1.5 0 013 0v5-3a1.5 1.5 0 013 0v6c0 5-2 7-6 7s-6-4-8-7a1.5 1.5 0 012-2l3 3',move:'M3 12h18M12 3v18M3 12l4-4M3 12l4 4M21 12l-4-4M21 12l-4 4M12 3l-4 4M12 3l4 4M12 21l-4-4M12 21l4-4',pin:'M8 3h8l-1 6 4 4v2H5v-2l4-4-1-6ZM12 15v7',wheel:'M8 4l4-3 4 3M12 1v22M8 20l4 3 4-3',shortcut:'M2 5h20v14H2ZM5 9h2M10 9h2M15 9h2M5 12h2M10 12h2M15 12h2M6 16h12'};
const str = (v: unknown, d: string) => (typeof v === 'string' && v ? v : d);

export function MinimapHelp({ t, onClose, anchor }: { t?: MinimapHelpTheme; onClose: () => void; anchor?:HTMLElement|null }) {
  const tr = useMinimapTr();
  const { ownerDocument: doc, ownerWindow: win } = useChromeHost();
  const headingId = `emm-minimap-help-heading-${useId().replace(/[^A-Za-z0-9_-]/g, '')}`;
  const root = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useLayoutEffect(() => {
    const previous = doc.activeElement;
    const dialog = root.current?.querySelector<HTMLElement>('[role="dialog"]');
    if (!dialog) return;
    const position=()=>{const r=dialog.getBoundingClientRect(),a=anchor?.ownerDocument===doc&&anchor.isConnected?anchor.getBoundingClientRect():null,p=helpPopupPosition(a,r.width,r.height,win.innerWidth,win.innerHeight);dialog.style.left=p.x+'px';dialog.style.top=p.y+'px';};
    position();
    let frame=0;
    const schedule=()=>{win.cancelAnimationFrame(frame);frame=win.requestAnimationFrame(position);};
    const Observer=(win as Window & { ResizeObserver?: typeof ResizeObserver }).ResizeObserver;
    const observer=Observer?new Observer(schedule):null;observer?.observe(dialog);if(anchor)observer?.observe(anchor);
    win.addEventListener('resize',schedule);win.addEventListener('scroll',schedule,true);
    dialog.focus({preventScroll:true});
    const key = (e: KeyboardEvent) => {
      e.stopImmediatePropagation(); // 모달 뒤의 캔버스 단축키 차단
      if (e.key === 'Escape') { e.preventDefault(); close.current(); return; }
      if (e.key !== 'Tab') return;
      const controls = Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled)'));
      if (!controls.length) { e.preventDefault(); dialog.focus(); return; }
      const first = controls[0], last = controls[controls.length - 1];
      const active = doc.activeElement;
      const inside = !!active && controls.some(c => c === active);
      if (!inside || (e.shiftKey ? active === first : active === last)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    };
    win.addEventListener('keydown', key, true);
    return () => {
      win.removeEventListener('keydown', key, true);
      win.removeEventListener('resize',schedule);win.removeEventListener('scroll',schedule,true);observer?.disconnect();win.cancelAnimationFrame(frame);
      if (previous && previous.isConnected && typeof (previous as HTMLElement).focus === 'function') (previous as HTMLElement).focus();
    };
  }, [doc, win, anchor]);

  const border = str(t?.border, 'var(--background-modifier-border)');
  const muted = str(t?.textMuted, 'var(--text-muted)');
  const overlay: CSSProperties = {position:'fixed',inset:0,zIndex:100010,background:'transparent'};
  const frame: CSSProperties = {position:'fixed',left:8,top:8,width:'min(280px, calc(100vw - 16px))',maxHeight:'min(380px, calc(100vh - 16px))',boxSizing:'border-box',display:'flex',flexDirection:'column',background:str(t?.surface,'var(--background-primary)'),color:str(t?.text,'var(--text-normal)'),border:`1px solid ${border}`,borderRadius:8,boxShadow:'0 3px 14px rgba(0,0,0,.18)',outline:'none'};

  return createPortal(
    <div ref={root} onPointerDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()} onWheel={e => e.stopPropagation()}>
      <div style={overlay} data-testid="minimap-help-backdrop" onClick={e=>{if(e.target===e.currentTarget)close.current();}}>
        <div role="dialog" aria-modal="true" aria-labelledby={headingId} tabIndex={-1} data-testid="minimap-help-dialog" style={frame}>
          <div style={{padding:'11px 13px 9px',fontSize:13,fontWeight:700,flexShrink:0,borderBottom:`1px solid ${border}`}}><span id={headingId}>{tr('editor.minimap.small.title')}</span></div>
          <div style={{padding:'8px 13px',overflowY:'auto',minHeight:0,fontSize:12,lineHeight:1.6}}>
            {ROWS.map(row=><div key={row} style={{display:'flex',gap:8,alignItems:'flex-start',padding:'3px 0'}}>
              <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" style={{flexShrink:0,marginTop:3,color:row==='pin'?'#c34e7e':'#278fe5'}}><path d={GLYPHS[row]}/></svg>
              <span><strong style={{fontWeight:600}}>{tr(`editor.minimap.small.${row}.title`)}</strong><span style={{color:muted}}>{' · '+tr(`editor.minimap.small.${row}.body`)}</span></span>
            </div>)}
            <div style={{marginTop:8,color:muted,fontSize:11,lineHeight:1.55}}>{tr('editor.minimap.small.tip')}</div>
            <div style={{marginTop:5,color:muted,fontSize:11,lineHeight:1.55}}>{tr('editor.minimap.small.keyboard')}</div>
          </div>
          <div style={{padding:'8px 12px',borderTop:`1px solid ${border}`,display:'flex',justifyContent:'flex-end',flexShrink:0}}>
            <button type="button" data-testid="minimap-help-close" onClick={onClose} style={{minHeight:28,height:28,padding:'0 14px',fontSize:12}}>{tr('editor.minimap.small.confirm')}</button>
          </div>
        </div>
      </div>
    </div>,
    doc.body,
  );
}
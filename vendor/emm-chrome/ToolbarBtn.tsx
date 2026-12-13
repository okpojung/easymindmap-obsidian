// Literal subset of editor/canvas/CanvasFloatingToolbar.tsx; host imports only.
import { useState, type ReactNode } from 'react';
import type { ThemeTokens } from '../emm-ui/components/design-tokens/theme';
import { TooltipButton } from './Tooltip';
import { useCoarse } from './useViewport';
interface ToolbarBtnProps {
  t: ThemeTokens;
  title: string;
  children: ReactNode;
  highlight?: boolean;
  danger?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  testId?: string;
  ariaExpanded?: boolean;
}

export function ToolbarBtn({ t, title, children, highlight, danger, disabled, onClick, testId, ariaExpanded }: ToolbarBtnProps) {
  const [h, setH] = useState(false);
  // 손가락 — 누를 자리 40px (마우스는 예전 28px)
  const coarse = useCoarse();
  let bg = 'transparent';
  let color = t.text;

  if (disabled) {
    color = t.textSubtle;
  } else if (highlight) {
    bg = h ? t.primary : t.primarySoft;
    color = h ? '#fff' : t.primary;
  } else if (danger && h) {
    bg = t.danger + '18';
    color = t.danger;
  } else if (h) {
    bg = t.surfaceAlt;
  }

  return (
    <TooltipButton
      data-testid={testId}
      data-emm-icon-button=""
      title={title}
      aria-label={title}
      aria-expanded={ariaExpanded}
      disabled={disabled}
      onClick={onClick}
      onMouseEnter={() => setH(true)}
      onMouseLeave={() => setH(false)}
      style={{
        padding:0, minWidth:0, minHeight:0, boxSizing:'border-box', lineHeight:1, flexShrink:0,
        width: coarse ? 40 : 28, height: coarse ? 40 : 28, borderRadius: coarse ? 8 : 5,
        background: bg, color,
        border: 'none',
        cursor: disabled ? 'default' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        transition: 'background 120ms, color 120ms',
      }}>
      {children}
    </TooltipButton>
  );
}


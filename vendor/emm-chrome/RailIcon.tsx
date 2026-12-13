import { useState, type ReactNode } from 'react';
import type { ThemeTokens } from '../emm-ui/components/design-tokens/theme';
interface RailIconProps {
  t: ThemeTokens;
  title: string;
  active: boolean;
  disabled?: boolean;
  expanded: boolean;
  /** 폰(손가락 입력) — 누를 자리 40px */
  big?: boolean;
  testId?: string;
  emphasis?: boolean;
  onClick: () => void;
  children: ReactNode;
}

export function RailIcon({ t, title, active, disabled, expanded, big, testId, emphasis, onClick, children }: RailIconProps) {
  const [h, setH] = useState(false);
  const showIndicator = active && expanded;
  return (
    <button title={title} disabled={disabled}
      aria-label={title}
      data-testid={testId}
      data-emm-icon-button=""
      onClick={onClick}
      onMouseEnter={() => setH(true)}
      onMouseLeave={() => setH(false)}
      style={{
        padding:0, minWidth:0, minHeight:0, boxSizing:'border-box', lineHeight:1, flexShrink:0,
        margin: big ? '2px 6px' : '1px 7px',
        width: big ? 44 : 36, height: big ? 44 : 36, borderRadius: 6,
        background: emphasis ? (showIndicator || h ? '#C2410C' : '#9A3412') : showIndicator ? t.primarySoft : (h ? t.surfaceAlt : 'transparent'),
        color: emphasis ? '#FFFFFF' : showIndicator ? t.primary : t.text,
        border: emphasis ? '1px solid #C2410C' : showIndicator ? `1px solid ${t.primaryBorder}` : '1px solid transparent', cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        position: 'relative',
        transition: 'background 120ms, color 120ms',
      }}>
      {children}
      {showIndicator && (
        <span style={{
          position: 'absolute', left: big ? -6 : -7, top: 5, bottom: 5,
          width: 3, borderRadius: 2,
          background: t.primary,
        }} />
      )}
    </button>
  );
}


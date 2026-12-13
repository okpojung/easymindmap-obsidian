import type {ThemeTokens} from '../design-tokens/theme';
import {useTr} from '../../i18n';
export function DialogXButton({
  t, testId, onClose, disabled,
}: {
  t: ThemeTokens;
  /** `{대화상자 testId}-x` 로 준다 */
  testId: string;
  onClose: () => void;
  disabled?: boolean;
}) {
  const tr = useTr();
  return (
    <button
      type="button"
      data-testid={testId}
      data-mm-dialog-x=""
      className="emm-dialog-x"
      title={tr('common.close')}
      aria-label={tr('common.close')}
      onClick={() => { if (!disabled) onClose(); }}
      disabled={disabled}
      style={{
        position: 'absolute', top: 10, right: 10, width: 28, height: 28, borderRadius: 7, ['--emm-x-hover' as string]: t.surfaceAlt,
        border: 'none', background: 'transparent', color: t.textMuted,
        cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.4 : 1,
        fontSize: 18, lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
      /* hover 배경은 CSS(.emm-dialog-x:hover) — Obsidian 디렉터리 규칙상 고정값 inline style 금지 (2026-12-14) */

    >
      ×
    </button>
  );
}

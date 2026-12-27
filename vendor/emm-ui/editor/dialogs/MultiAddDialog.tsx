// MultiAddDialog — bulk child-node creation (Ctrl+Space).
// Spec: docs/03-editor-core/node/03-node-indicator.md §5 (Ctrl+Space → 다중 생성 팝업)
// Each non-empty line becomes a child of the selected node (or a branch of root
// when nothing is selected).

import { useEffect, useRef, useState } from 'react';
import type { ThemeTokens } from '../../components/design-tokens/theme';
import { countOutline, parseOutlineLines, type OutlineItem } from '../../utils/outlineLines';
import { DialogXButton } from '../../components/ui/DialogXButton';
import { useTr } from '../../i18n';
import { rich } from '../../i18n/rich';

// 폰 대화상자 규칙(data-mm-*) — 불러오기만 하면 CSS 가 한 번 들어간다

export function MultiAddDialog({t,parentLabel,ownerDocument,onClose,onSubmit,dialogKey}:{t:ThemeTokens;dialogKey:string;parentLabel:string;ownerDocument:Document;onClose:()=>void;onSubmit:(items:OutlineItem[])=>Promise<boolean>}) {
 const tr=useTr(),open=true;const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const setOpen=(value:boolean)=>{if(!value&&!busy)onClose();};
  const [text, setText] = useState('');
  const taRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (open) {
      setText('');
      ownerDocument.defaultView!.setTimeout(() => taRef.current?.focus(), 0);
    }
  }, [open]);

  if (!open) return null;


  // 들여쓰기(스페이스·탭)는 하위 노드 — utils/outlineLines (2026-09-08)
  const outline = parseOutlineLines(text);
  const lineCount = countOutline(outline);

  const submit=async()=>{if(busy||lineCount===0||lineCount>500)return;setBusy(true);setError('');try{if(await onSubmit(outline))onClose();else setError('원문이 변경됐거나 적용할 수 없는 위치입니다. 다시 확인해 주세요.');}catch{setError('적용하지 못했습니다. 원문을 확인해 주세요.');}finally{setBusy(false);}};

  return (
    <div
      onClick={() => setOpen(false)}
      data-mm-dialog-overlay=""
      style={{
        position: 'fixed', inset: 0, zIndex: 120000,
        background: 'rgba(0,0,0,0.35)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        data-testid="multi-add-dialog" data-emm-dialog-key={dialogKey} role="dialog" aria-modal="true" aria-label={tr('editor.multiAdd.title')}
        data-mm-dialog=""
        data-mm-touch=""
        style={{
          position: 'relative',
          width: 440, maxWidth: '92vw',
          background: t.surface, color: t.text,
          borderRadius: 12, border: `1px solid ${t.border}`,
          boxShadow: '0 12px 40px rgba(0,0,0,0.3)',
          padding: 18, fontFamily: 'inherit',
          maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto', boxSizing: 'border-box',
        }}
      >
        <DialogXButton t={t} testId="multi-add-dialog-x" onClose={() => setOpen(false)} />
        <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 4, paddingRight: 34 }}>{tr('editor.multiAdd.title')}</div>
        <div style={{ fontSize: 11.5, color: t.textMuted, marginBottom: 10 }}>
          {rich(tr('editor.multiAdd.desc'), { parent: <b style={{ color: t.text }}>{parentLabel}</b> }, { color: t.text })}
        </div>
        <textarea data-testid="multi-add-input" maxLength={100000}
          ref={taRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();if(e.nativeEvent.isComposing)return;
            if (e.key === 'Escape') { e.preventDefault(); setOpen(false); }
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void submit(); }
            // Tab 은 포커스를 옮기지 않고 **들여쓰기 두 칸**을 넣는다(Shift+Tab 은 뺀다)
            // — "스페이스 또는 탭으로 들여쓰기" (2026-09-08 요청)
            if (e.key === 'Tab') {
              e.preventDefault();
              const ta = e.currentTarget;
              const { selectionStart: s, selectionEnd: en, value } = ta;
              const lineStart = value.lastIndexOf('\n', s - 1) + 1;
              if (e.shiftKey) {
                const cut = value.slice(lineStart, lineStart + 2) === '  ' ? 2 : value[lineStart] === '\t' ? 1 : 0;
                if (!cut) return;
                const next = value.slice(0, lineStart) + value.slice(lineStart + cut);
                setText(next);
                ownerDocument.defaultView!.setTimeout(() => ta.setSelectionRange(Math.max(lineStart, s - cut), Math.max(lineStart, en - cut)), 0);
              } else {
                const next = value.slice(0, lineStart) + '  ' + value.slice(lineStart);
                setText(next);
                ownerDocument.defaultView!.setTimeout(() => ta.setSelectionRange(s + 2, en + 2), 0);
              }
            }
          }}
          rows={9}
          placeholder={tr('editor.multiAdd.placeholder')}
          style={{
            width: '100%', boxSizing: 'border-box',
            resize: 'vertical', borderRadius: 8,
            border: `1px solid ${t.border}`, background: t.surfaceAlt, color: t.text,
            padding: '8px 10px', fontSize: 13, lineHeight: 1.5,
            outline: 'none', fontFamily: 'inherit',
          }}
        />
        {error&&<div role="alert" style={{color:t.danger,marginTop:8}}>{error}</div>}
        <div style={{ display: 'flex', alignItems: 'center', marginTop: 12, gap: 8 }}>
          <span style={{ fontSize: 11.5, color: t.textMuted }}>{tr('editor.multiAdd.footer', { n: lineCount })}</span>
          <div style={{ flex: 1 }} />
          <button
            onClick={() => setOpen(false)}
            style={{
              padding: '7px 14px', borderRadius: 7, fontSize: 12.5, cursor: 'pointer',
              background: 'transparent', border: `1px solid ${t.border}`, color: t.text,
            }}
          >{tr('common.cancel')}</button>
          <button
            onClick={() => { void submit(); }}
            disabled={lineCount === 0||lineCount>500||busy} data-testid="multi-add-save"
            style={{
              padding: '7px 16px', borderRadius: 7, fontSize: 12.5, fontWeight: 600,
              cursor: lineCount === 0 ? 'default' : 'pointer',
              background: t.primary, border: `1px solid ${t.primary}`, color: '#fff',
              opacity: lineCount === 0 ? 0.5 : 1,
            }}
          >{tr('editor.multiAdd.submit', { n: lineCount })}</button>
        </div>
      </div>
    </div>
  );
}

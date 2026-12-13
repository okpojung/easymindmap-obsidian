// Original TemplatePanel UI; storage and application belong exclusively to the host.
import { useState } from 'react';
import { useTemplateHost } from '../../../../src/emm-ui/store';
import type { ThemeTokens } from '../design-tokens/theme';
import { useDocumentStore } from '../../../../src/emm-ui/store';
import type { UserTemplate } from '../../../../src/emm-ui/store';
import { libraryTemplates } from '../../utils/libraryTemplates';
import { useTr } from '../../i18n/index';

// 손가락 기기의 입력칸 16px·누를 자리 40px (data-mm-touch) — 불러오기만 하면 CSS 가 들어간다
export function TemplatePanel({ t }: { t: ThemeTokens }) {
  const map = useDocumentStore((s) => s.map);
  const host = useTemplateHost();

  const tr = useTr();
  // 기본 제공 템플릿 — 그릴 때마다 지금 언어로 짓는다 (작은 골격 7개라 가볍다)
  // Freeform is a new-document canvas mode, not a style to apply to the current map.
  const libTpls = libraryTemplates().filter((tpl) => tpl.id !== 'lib-freeform');
  const userTpls = host.templates;
  const [nameDraft, setNameDraft] = useState('');





  const register = () => { host.register(nameDraft.trim() || map.title); setNameDraft(''); };
  const apply = (tpl: UserTemplate | ReturnType<typeof libraryTemplates>[number]) => host.apply(tpl);
  const remove = (tpl: UserTemplate) => host.remove(tpl.id);

  const inputStyle = {
    flex: 1, fontSize: 11, padding: '5px 8px', borderRadius: 5,
    border: `1px solid ${t.border}`, background: t.surface, color: t.text,
    outline: 'none',
  } as const;

  return (
    <div data-mm-touch="" style={{ padding: 12 }}>
      {/* ---- 내 템플릿 (사용자 등록) ---- */}
      <div style={{
        fontSize: 11, color: t.textSubtle, marginBottom: 8,
        textTransform: 'uppercase', letterSpacing: 0.4, fontWeight: 600,
      }}>{tr('panel.template.mine')}</div>

      <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
        <input
          value={nameDraft}
          onChange={(e) => setNameDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') register(); }}
          placeholder={tr('panel.template.namePlaceholder', { title: map.title })}
          style={inputStyle}
        />
        <button onClick={register} title={tr('panel.template.registerTip')}
          style={{
            fontSize: 11, padding: '5px 9px', borderRadius: 5, fontWeight: 600,
            border: `1px solid ${t.primaryBorder}40`, background: t.primarySoft,
            color: t.primary, cursor: 'pointer', whiteSpace: 'nowrap',
          }}>{tr('panel.template.register')}</button>
      </div>
      <div style={{ fontSize: 10, color: t.textSubtle, lineHeight: 1.5, marginBottom: 8 }}>
        {'현재 내용은 유지하고 템플릿의 스타일·레이아웃만 적용합니다.'}
      </div>

      {userTpls.length === 0 && (
        <div style={{ fontSize: 10.5, color: t.textSubtle, marginBottom: 12 }}>
          {tr('panel.template.empty')}
        </div>
      )}
      {userTpls.map((tpl) => (
        <div key={tpl.id} style={{
          padding: '8px 10px', borderRadius: 8,
          background: t.surface, border: `1px solid ${t.border}`,
          marginBottom: 6,
        }}>
          <div style={{ fontSize: 12.5, fontWeight: 600, color: t.text, marginBottom: 2 }}>
            {tpl.name}
          </div>
          <div style={{ fontSize: 10, color: t.textMuted, marginBottom: 6 }}>
            {tr('panel.template.meta', { n: tpl.nodeCount, date: tpl.savedAt.slice(0, 10) })}
          </div>
          <div style={{ display: 'flex', gap: 4 }}>
            <button onClick={() => apply(tpl)}
              title={tr('panel.template.applyMineTip')}
              style={{
                fontSize: 10.5, padding: '3px 10px', borderRadius: 4, fontWeight: 600,
                border: `1px solid ${t.primaryBorder}40`, background: t.primarySoft,
                color: t.primary, cursor: 'pointer',
              }}>{tr('common.apply')}</button>
            <button onClick={() => remove(tpl)} title={tr('panel.template.removeTip')}
              style={{
                fontSize: 10.5, padding: '3px 10px', borderRadius: 4,
                border: `1px solid ${t.border}`, background: t.surfaceAlt,
                color: t.textMuted, cursor: 'pointer',
              }}>{tr('common.delete')}</button>
          </div>
        </div>
      ))}

      {/* ---- 기본 제공 템플릿 ---- */}
      <div style={{
        fontSize: 11, color: t.textSubtle, margin: '14px 0 8px',
        textTransform: 'uppercase', letterSpacing: 0.4, fontWeight: 600,
      }}>{tr('panel.template.library')}</div>

      {libTpls.map((tpl) => (
        <div key={tpl.id} style={{
          padding: 10, borderRadius: 8,
          background: t.surface, border: `1px solid ${t.border}`,
          marginBottom: 6,
        }}>
          <div style={{ display: 'flex', gap: 3, marginBottom: 6 }}>
            {tpl.colors.map((c, j) => (
              <span key={j} style={{ width: 18, height: 6, borderRadius: 3, background: c }} />
            ))}
          </div>
          <div style={{ fontSize: 13, fontWeight: 600, color: t.text, marginBottom: 2 }}>
            {tpl.name}
          </div>
          <div style={{ fontSize: 11, color: t.textMuted, marginBottom: 6 }}>{tpl.desc}</div>
          <button onClick={() => apply(tpl)}
            title={tr('panel.template.applyLibTip')}
            style={{
              fontSize: 10.5, padding: '3px 10px', borderRadius: 4, fontWeight: 600,
              border: `1px solid ${t.primaryBorder}40`, background: t.primarySoft,
              color: t.primary, cursor: 'pointer',
            }}>{tr('common.apply')}</button>
        </div>
      ))}
    </div>
  );
}

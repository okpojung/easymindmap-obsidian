// 공개 코어 `@/i18n` 의 플러그인용 대체물.
// 레이아웃 코드가 쓰는 것은 노드 툴팁 문구 몇 개뿐이라 React·zustand 를 끌어오지 않는다.

const DICT: Record<string, string> = {
  'editor.content.count': '{label} {n}',
  'editor.code.placeholderText': 'code',
};

export function tr(key: string, vars?: Record<string, unknown>): string {
  let s = DICT[key] ?? key.split('.').pop() ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

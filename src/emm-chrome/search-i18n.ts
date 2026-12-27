import {useChromeHost} from './context';
import {tr} from '../../vendor/emm-ui/i18n';
const en:Record<string,string>={'common.search':'Search','panel.search.placeholder':'Search nodes, notes, tags and links','panel.search.resultsN':'{n} results','panel.search.clickHint':'Select a result to close search and center the node at 100%.','panel.search.root':'Root','panel.search.kind.node':'Node','panel.search.kind.tag':'Tag','panel.search.kind.note':'Note','panel.search.kind.link':'Link'};
export function useLang(){return useChromeHost().lang;}
const koText = (key: string, vars: Record<string, string | number>): string => {
  const v: unknown = tr(key, vars);
  return typeof v === 'string' ? v : key;
};
const fill = (template: string, vars: Record<string, string | number>): string =>
  template.replace(/\{(\w+)\}/g, (all: string, k: string) => {
    const value: string | number | undefined = vars[k];
    return value === undefined ? all : String(value);
  });
export function useTr() {
  const { lang } = useChromeHost();
  return (key: string, vars: Record<string, string | number> = {}) => {
    if (key === 'panel.search.clickHint' && lang === 'ko') return '결과를 선택하면 검색을 닫고 노드를 100%로 가운데 표시합니다.';
    if (lang === 'ko') return koText(key, vars);
    const base: string = en[key] ?? koText(key, vars);
    return fill(base, vars);
  };
}

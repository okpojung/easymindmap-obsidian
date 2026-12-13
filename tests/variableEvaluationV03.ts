// Pinned calculator/format regression suite plus plugin projection/ownership checks.
import '../vendor/emm-ui/utils/variables/variables.test';
const assert = {
  equal(actual: unknown, expected: unknown) { if (actual !== expected) throw new Error(`Expected ${expected}, got ${actual}`); },
  deepEqual(actual: unknown, expected: unknown) { this.equal(JSON.stringify(actual), JSON.stringify(expected)); },
  match(text: string, pattern: RegExp) { if (!pattern.test(text)) throw new Error(`Missing ${pattern}`); },
  doesNotMatch(text: string, pattern: RegExp) { if (pattern.test(text)) throw new Error(`Unexpected ${pattern}`); },
};
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { VariablesPanel, type VariablesPanelProps, type VariablePanelMap } from '../src/emm-ui/variables-panel';
import { THEMES } from '../vendor/emm-ui/components/design-tokens/theme';
import { variableResults, variableUsage, applyVariableView } from '../vendor/emm-ui/utils/variables/mapVariables';
import { varQueryAt, varSegs } from '../vendor/emm-ui/utils/variables/varUi';

const id = 'a927da02-ea4a-4833-935b-84683ac546fc';
const map: VariablePanelMap = { root: { id, text: '수량 [&x] [&missing]' }, branches: [{text: '자식'}], settings: { variables: [
  { name:'x', type:'number', value:'1200' }, { name:'n', type:'node', value:id }, { name:'c', type:'count', value:id },
] } };
const results = variableResults(map);
assert.equal(results.get('n')?.display, '수량 1,200 #NAME?');
assert.equal(results.get('c')?.display,'1');
assert.equal(variableUsage(map).get('x')?.nodes,1);
assert.equal(applyVariableView(map,results).root.text,'수량 1,200 [&missing]');
assert.equal(map.root.text,'수량 [&x] [&missing]');
assert.deepEqual(varQueryAt('[&한',3), {start:0,q:'한'});
assert.equal(varSegs([{text:'[&x]'}],new Set(['x']))[0].v,'k');
const forbidden = (): never => { throw new Error('Rendering must not write'); };
const props: VariablesPanelProps = { t:THEMES.light, map, selectedNodeId:id, readOnlyInfo:null, valueView:false,
  onValueViewChange:forbidden, onSetVariables:forbidden, onSelectNode:forbidden, onCenterNode:forbidden };
const html = (extra:Partial<VariablesPanelProps>) => renderToStaticMarkup(createElement(VariablesPanel,{...props,...extra}));
const edit = html({}), ro = html({ readOnlyInfo:{dashboard:true} });
assert.match(edit,/data-testid="var-add-node"(?! disabled)/);
assert.match(html({selectedNodeId:'transient:0'}),/data-testid="var-add-node" disabled/);
assert.match(edit,/data-testid="var-register"/);
assert.doesNotMatch(edit,/data-testid="var-(?:db|api)/);
assert.doesNotMatch(ro,/data-testid="var-(?:add|delete|edit)"/);
assert.match(ro,/data-testid="var-copy"/);
assert.match(ro,/data-testid="var-view-value" aria-pressed="true" disabled/);
console.log('variableEvaluationV03: projection, read-only and offline panel checks passed');

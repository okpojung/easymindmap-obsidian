// Plugin-local, ordered definitions. This is not a Core MMD export format.
// Operates on a buildModel snapshot; never evaluates a formula or writes a file.
import { findEmmBlock } from './emmBlock';
import { verifyPlan, type Plan, type Refusal } from './edits';
import { applyChanges, type Change, type Model } from './model';

export const VARIABLE_TYPES = ['number', 'currency', 'date', 'time', 'percent', 'text', 'phone', 'koreanNumber', 'email', 'formula', 'node', 'count'] as const;
export type VariableType = typeof VARIABLE_TYPES[number];
export interface VariableDefinition { name: string; type: VariableType; format?: string; value?: string }
export type VariableAction =
  | {kind: 'add'; variable: VariableDefinition}
  | {kind: 'edit'; name: string; variable: VariableDefinition}
  | {kind: 'delete'; name: string}
  | {kind: 'move'; name: string; to: number};
export interface VariableUsage { nodes: number; formulas: string[] }
export const VARIABLE_LIMITS = { items: 128, name: 40, format: 256, value: 8192, bytes: 65536 } as const;
const field = 'obsidian-variables';
const reserved = new Set(('SUM AVERAGE MIN MAX COUNT COUNTA PRODUCT MEDIAN ROUND ROUNDUP ROUNDDOWN INT TRUNC ABS MOD POWER SQRT CEILING FLOOR PI IF IFERROR AND OR NOT TRUE FALSE CONCAT CONCATENATE TEXT LEN LEFT RIGHT MID UPPER LOWER TRIM VALUE TODAY NOW DATE TIME YEAR MONTH DAY HOUR MINUTE SECOND WEEKDAY EDATE DAYS __PROTO__ CONSTRUCTOR PROTOTYPE').split(' '));
type Reason = 'missing-declaration' | 'ambiguous-declaration' | 'invalid-metadata' | 'invalid-action' | 'in-use';
export type VariablePlanResult = Plan | {refuse: Refusal; reason?: Reason};
class Invalid extends Error { constructor(readonly reason: Reason) { super(reason); } }
function fail(reason: Reason = 'invalid-metadata'): never { throw new Invalid(reason); }
function reasonOf(e: unknown): Reason { return e instanceof Invalid ? e.reason : 'invalid-metadata'; }
function bounded(s: string): void {
  if (s.length > VARIABLE_LIMITS.bytes || new TextEncoder().encode(s).length > VARIABLE_LIMITS.bytes) fail();
}
function definition(v: unknown): VariableDefinition {
  if (!v || typeof v !== 'object') fail();
  const proto: unknown = Object.getPrototypeOf(v);
  if (proto !== Object.prototype && proto !== null) fail();
  const fields = new Map<string, unknown>();
  for (const k of Reflect.ownKeys(v)) {
    if (typeof k !== 'string' || !['name', 'type', 'format', 'value'].includes(k)) fail();
    const d = Object.getOwnPropertyDescriptor(v, k)!;
    if (!d.enumerable || !('value' in d)) fail();
    fields.set(k, d.value);
  }
  const name = fields.get('name'), type = fields.get('type');
  if (typeof name !== 'string' || !/^[A-Za-z_가-힣][A-Za-z0-9_.가-힣]{0,39}$/.test(name) || reserved.has(name.toUpperCase())) fail();
  if (!VARIABLE_TYPES.some(t => t === type)) fail();
  const result: VariableDefinition = {name, type: type as VariableType};
  for (const k of ['format', 'value'] as const) {
    if (!fields.has(k)) continue;
    const val = fields.get(k);
    if (typeof val !== 'string' || val.length > VARIABLE_LIMITS[k]) fail();
    result[k] = val;
  }
  return result;
}
function list(v: unknown): VariableDefinition[] {
  if (!Array.isArray(v) || v.length > VARIABLE_LIMITS.items) fail();
  const defs = v.map(definition), names = new Set(defs.map(d => d.name.toLowerCase()));
  if (names.size !== defs.length) fail();
  return defs;
}
// Payload must be a single JSON array. Tokenizing strings as units distinguishes
// brackets/# in a value from an optional trailing declaration comment. Decode
// member names before comparing them: JSON.parse alone drops duplicate keys.
function payload(raw: string): {defs: VariableDefinition[]; length: number} {
  if (!raw.startsWith('[')) fail();
  const stack: (Set<string> | null)[] = [];
  const tokens = /"(?:\\.|[^"\\])*"|[[\]{}]/g;
  // Bound the tokenizer even for an unclosed, oversize field.
  const head = raw.slice(0, VARIABLE_LIMITS.bytes + 1);
  for (const hit of head.matchAll(tokens)) {
    const tok = hit[0], end = hit.index + tok.length;
    if (tok === '[' || tok === '{') {
      if (stack.length >= 2) fail(); // only [ {scalar fields}, ... ]
      stack.push(tok === '[' ? null : new Set());
    } else if (tok === ']' || tok === '}') {
      stack.pop();
      if (!stack.length) {
        const json = raw.slice(0, end); bounded(json);
        if (!/^(?:[ \t]*|[ \t]+#[^\r\n]*)$/.test(raw.slice(end))) fail();
        return {defs: list(JSON.parse(json)), length: end};
      }
    } else if (/^[ \t]*:/.test(head.slice(end))) {
      const keys = stack[stack.length - 1], parsedKey: unknown = JSON.parse(tok);
      if (typeof parsedKey !== 'string') fail();
      const key = parsedKey;
      if (!keys || keys.has(key)) fail();
      keys.add(key);
    }
  }
  return fail();
}
interface Slot {defs: VariableDefinition[]; from: number; to: number; newline?: string}
function slot(m: Model): Slot {
  const b = m.emm;
  if (!b) fail('missing-declaration');
  if (b.close < 0 || /^\s/.test(m.lines[b.open]) || findEmmBlock(m.lines, b.close + 1) ||
      m.flat.some(f => f.line >= b.open && f.line <= b.close)) fail('ambiguous-declaration');
  let found: Slot | undefined, parent = '', ownRow = false;
  for (let i = b.open + 1; i < b.close; i++) {
    const line = m.lines[i];
    if (!line.trim() || /^[ \t]*#/.test(line)) continue;
    if (/^[ \t]/.test(line)) {
      if (ownRow || (!parent && /^\s*["']?obsidian-variables["']?\s*:/.test(line))) fail();
      continue; // a truly nested field belongs to its parent, not to us
    }
    parent = line; ownRow = false;
    const key = /^("(?:\\.|[^"\\])*"|'(?:''|[^'])*'|[\w-]+)[ \t]*:/.exec(line);
    if (!key) continue;
    const token = key[1];
    const isOurs = token === field || (token.startsWith('"') ? JSON.parse(token) === field : token === `'${field}'`);
    if (!isOurs) continue;
    if (found || token !== field) fail();
    const start = key[0].length + (/^[ \t]*/.exec(line.slice(key[0].length))![0].length);
    const {defs, length} = payload(line.slice(start));
    found = {defs, from: m.lineStart[i] + start, to: m.lineStart[i] + start + length};
    ownRow = true;
  }
  const at = m.lineStart[b.close];
  return found ?? {defs: [], from: at, to: at, newline: m.text.slice(at - 2, at) === '\r\n' ? '\r\n' : '\n'};
}
// Like the original panel: count nodes, not occurrences. Ordinary notes and
// string literals are not usages; formula references are case-sensitive names.
function usage(m: Model, defs: VariableDefinition[]): Map<string, VariableUsage> {
  const result = new Map<string, VariableUsage>();
  function get(name: string) {
    const entry = result.get(name) ?? {nodes: 0, formulas: []};
    result.set(name, entry); return entry;
  }
  for (const f of m.flat) {
    const names = new Set<string>(); let fenced = false;
    for (const line of f.node.text.split('\n')) {
      if (/^\s*```/.test(line)) { fenced = !fenced; continue; }
      if (fenced || !line.includes('[&')) continue;
      for (const hit of line.replace(/`[^`]*`/g, '\x00').matchAll(/\[&([A-Za-z_가-힣][A-Za-z0-9_.가-힣]{0,39})\]/g)) names.add(hit[1]);
    }
    for (const name of names) get(name).nodes++;
  }
  for (const v of defs) {
    if (v.type !== 'formula') continue;
    const source = v.value ?? '', refs = new Set<string>();
    // Consume numbers (including exponents), quoted Excel strings and whole
    // identifiers. Never evaluate expressions, including malformed ones.
    for (const t of source.matchAll(/"(?:[^"]|"")*"|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|[A-Za-z_가-힣][A-Za-z0-9_.가-힣]*/g)) {
      const name = t[0];
      if (!/^[A-Za-z_가-힣]/.test(name) || /^(TRUE|FALSE)$/i.test(name) || name === v.name || /^\s*\(/.test(source.slice(t.index + name.length))) continue;
      refs.add(name);
    }
    for (const name of refs) get(name).formulas.push(v.name);
  }
  return result;
}
export function readVariables(m: Model): {ok: true; variables: VariableDefinition[]; usage: Map<string, VariableUsage>} | {ok: false; reason: Reason} {
  try { const {defs} = slot(m); return {ok: true, variables: defs, usage: usage(m, defs)}; }
  catch (e) { return {ok: false, reason: reasonOf(e)}; }
}
// The caller passes the current host read-only flag and the unsynthesized model.
// The final empty list remains [] so inline comments and surrounding bytes survive.
export function planVariable(m: Model, action: VariableAction, readOnly = false): VariablePlanResult {
  if (readOnly || !m.editable) return {refuse: 'readonly'};
  try {
    const s = slot(m), defs = s.defs, before = JSON.stringify(defs);
    if (action.kind === 'add') defs.push(definition(action.variable));
    else {
      const pos = defs.findIndex(v => v.name === action.name);
      if (pos < 0) fail('invalid-action');
      if (action.kind === 'move') {
        if (!Number.isInteger(action.to) || action.to < 0 || action.to >= defs.length) fail('invalid-action');
        defs.splice(action.to, 0, defs.splice(pos, 1)[0]);
      } else if (action.kind === 'delete' || action.kind === 'edit') {
        const next = action.kind === 'edit' ? definition(action.variable) : null;
        if (next?.name !== action.name && usage(m, defs).has(action.name)) fail('in-use');
        if (next) defs[pos] = next; else defs.splice(pos, 1);
      } else fail('invalid-action');
    }
    const json = JSON.stringify(list(defs)).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
    if (JSON.stringify(defs) === before) return {refuse: 'nochange'};
    bounded(json);
    const change: Change = {from: s.from, to: s.to, insert: s.newline ? `${field}: ${json}${s.newline}` : json};
    const expectedText = applyChanges(m.text, [change]), expectedDefs = JSON.stringify(defs);
    const plan: Plan = {changes: [change], expect: null, expectStyles: m.styles, checkAfter: after => {
      if (!after.editable || after.text !== expectedText) return false;
      try { return JSON.stringify(slot(after).defs) === expectedDefs; } catch { return false; }
    }};
    return verifyPlan(m, plan).ok ? plan : {refuse: 'verify'};
  } catch (e) { return {refuse: 'kind', reason: reasonOf(e)}; }
}

// Bounded verbatim extraction of original pure search-summary helpers; no rich editor/dialog dependency.
const labels:Record<string,string> = {"editor.node.chipCode":"⧉코드","editor.node.chipTable":"⊞표"};
const trNow = (key:string):string => {const label=labels[key];if(label===undefined)throw new Error('Missing original search label');return label;};

export const CHECK_LINE_RE = /^[ \t]*[-*+][ \t]+\[([ xX])\][ \t]?(.*)$/;

export function parseCheckLine(
  line: string,
): { checked: boolean; text: string } | null {
  const m = CHECK_LINE_RE.exec(line);
  return m ? { checked: m[1] !== ' ', text: m[2] } : null;
}

export function splitPipeCells(line: string, opts?: { keepEscape?: boolean }): string[] {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const out: string[] = [];
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '\\' && s[i + 1] === '|') { cur += opts?.keepEscape ? '\\|' : '|'; i++; continue; }
    if (ch === '|') { out.push(cur.trim()); cur = ''; continue; }
    cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function isPipeRow(line: string): boolean {
  const s = line.trim();
  return s.length > 1 && s.includes('|');
}

function isSepRow(line: string): boolean {
  if (!isPipeRow(line)) return false;
  const cells = splitCells(line);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function splitCells(line: string): string[] {
  return splitPipeCells(line); // GFM `\\|` 이스케이프 존중
}

export function flattenNodeText(text: string): string {
  const lines = String(text || '').split('\n');
  const out: string[] = [];
  let inFence = false;
  let codeChip = false;
  let tableChip = false;
  for (const ln of lines) {
    if (/^\s*```/.test(ln)) {
      if (!inFence && !codeChip) { out.push(trNow('editor.node.chipCode')); codeChip = true; }
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    if (isPipeRow(ln) && splitCells(ln).length >= 2) {
      if (!isSepRow(ln) && !tableChip) { out.push(trNow('editor.node.chipTable')); tableChip = true; }
      continue;
    }
    const chk = parseCheckLine(ln);
    if (chk) { out.push(`${chk.checked ? '☑' : '☐'} ${chk.text}`); continue; }
    if (ln.trim()) out.push(ln.trim());
  }
  return out.join(' ');
}

// Pure functions extracted from original TableDialog at 64fe3eb.
import {escapePipe,cellFromLines,sepCellOfAlign,type MdTableAlign} from './mdTable';
const TABLE_MIN_COLS=2;
function cleanCell(s: string): string {
  return escapePipe(cellFromLines(String(s ?? '').split(/\r?\n/)));
}

export function buildMdTable(headers: string[], rows: string[][], aligns?: MdTableAlign[]): string {
  const cols = Math.max(TABLE_MIN_COLS, headers.length);
  const line = (cells: string[]) => {
    const out: string[] = [];
    for (let c = 0; c < cols; c++) out.push(cleanCell(cells[c] ?? ''));
    return `| ${out.join(' | ')} |`;
  };
  const body = rows.length ? rows : [[]];
  const sep = Array.from({ length: cols }, (_, c) => sepCellOfAlign(aligns?.[c] ?? null));
  return [line(headers), `|${sep.join('|')}|`, ...body.map(line)].join('\n');
}


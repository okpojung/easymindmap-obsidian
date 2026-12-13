import { mapCenters } from '../../model';
import type { MindNode, NoteBlock, SampleMap } from '../../model';
/** 모든 중심주제와 접힌 하위 노드까지 맵 순서대로 모은다. */
export function collectMapNotes(map: SampleMap): { nodeId: string; nodeText: string; index: number; block: NoteBlock }[] {
  const out: { nodeId: string; nodeText: string; index: number; block: NoteBlock }[] = [];
  const visit = (n: MindNode) => {
    let index=0;
    for (const block of n.notes ?? []) if (!(block.type === 'code_block' && block.lang?.toLowerCase() === 'emm')) out.push({ index:index++, nodeId: n.id, nodeText: n.text || '—', block });
    (n.children ?? []).forEach(visit);
  };
  for (const c of mapCenters(map)) { visit(c.root as MindNode); c.branches.forEach((n) => visit(n as MindNode)); }
  return out;
}

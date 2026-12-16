export interface NamedItem {text:string; children?: readonly NamedItem[]}

/** Per-open-note display-name counters. Not persisted and not part of undo history. */
export class DefaultNodeNames {
  private next = new Map<string, bigint>([['새 노드', 0n], ['New node', 0n]]);
  reset(): void { for (const base of this.next.keys()) this.next.set(base, 0n); }
  observe(text: string): void {
    for (const [base, next] of this.next) {
      if (text === base) { if (!next) this.next.set(base, 1n); return; }
      if (!text.startsWith(base + ' (')) continue;
      const match = /^ \(([1-9]\d{0,31})\)$/.exec(text.slice(base.length));
      if (match) { const n = BigInt(match[1]) + 1n; if (n > next) this.next.set(base, n); }
      return;
    }
  }
  observeItems(items: readonly NamedItem[]): void {
    for (const item of items) { this.observe(item.text); if (item.children) this.observeItems(item.children); }
  }
  peek(base: string): string { const n=this.next.get(base)??0n; return n ? `${base} (${n})` : base; }
}

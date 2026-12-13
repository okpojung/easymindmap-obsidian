import type { ThemeTokens } from '../../vendor/emm-ui/components/design-tokens/theme';

export type ResourceKind = 'link' | 'attach' | 'md';
export type ResourceActionName = 'add' | 'edit' | 'delete' | 'files' | 'paste' | 'newMd' | 'open' | 'download' | 'select' | 'center' | 'copy' | 'reference' | 'move';
/** true enables the action only when the corresponding callback also exists. A string is a visible refusal reason. */
export type ResourceCapabilities = Partial<Record<ResourceActionName, boolean | string>>;
interface RowBase {
  readonly nodeId: string;
  readonly nodeText: string;
  readonly id: string;
  /** Index within its own source array, never the filtered panel index. Revalidate at commit. */
  readonly index: number;
  readonly capabilities?: ResourceCapabilities;
  readonly moveUp?:boolean;
  readonly moveDown?:boolean;
}
export interface ResourceLinkRow extends RowBase {
  readonly kind: 'link';
  readonly source: 'local' | 'markdown';
  readonly url: string;
  readonly label?: string;
}
export interface ResourceFileRow extends RowBase {
  readonly kind: 'attach' | 'md';
  readonly name: string;
  readonly source?: 'markdown'|'local';
  readonly path?:string;
  readonly media?: 'image' | 'audio' | 'video';
  readonly size?: number;
}
export type ResourceRow = ResourceLinkRow | ResourceFileRow;
export interface ResourceLinkDraft { url: string; label?: string }
export type ResourceEdit = { kind: 'link'; row: ResourceLinkRow; draft: ResourceLinkDraft } | { kind: 'reference-name'; row: ResourceFileRow; name: string; path?:string };
export type ResourcePaste = { kind: 'link'; nodeId: string; ownerDocument: Document; /** Stage clipboard text; applied to URL input only after true. */ stageUrl(text: string): void } | { kind: 'attach'; nodeId: string; ownerDocument: Document };
export interface ResourceUpload { nodeId: string; kind: 'attach' | 'md'; name: string; loaded: number; total?: number }
/** Supply immutable map-wide rows in node order. Key the panel by note/map identity, not by revision.
 * Host must revalidate document, revision, row identity, selection and authority before committing.
 * true means the requested effect completed. Rows/progress change only through new host snapshots.
 * No callback is allowed to delete an underlying file; reference edits change display metadata only. */
export interface ResourcePanelProps {
  t: ThemeTokens;
  kind: ResourceKind;
  rows: readonly ResourceRow[];
  selectedId: string | null;
  selectedText?: string;
  readOnly: boolean;
  capabilities: ResourceCapabilities;
  progress?: readonly ResourceUpload[];
  snapshot?:object;
  onReference?(nodeId:string,path:string):Promise<boolean>;
  onMove?(row:ResourceRow,direction:-1|1):Promise<boolean>;
  onAdd?(nodeId: string, draft: ResourceLinkDraft): Promise<boolean>;
  onEdit?(edit: ResourceEdit): Promise<boolean>;
  onDelete?(row: ResourceRow, mode: 'reference-only'): Promise<boolean>;
  onFiles?(nodeId: string, kind: 'attach' | 'md', files: readonly File[]): Promise<boolean>;
  onPaste?(request: ResourcePaste): Promise<boolean>;
  /** Host creates, attaches and opens the new vault Markdown document. */
  onNewMd?(nodeId: string): Promise<boolean>;
  onOpen?(row: ResourceRow): Promise<boolean>;
  onDownload?(row: ResourceFileRow): Promise<boolean>;
  onSelect?(nodeId: string): Promise<boolean>;
  /** Expand ancestors and center at the current zoom, after onSelect succeeds. */
  onCenter?(nodeId: string): Promise<boolean>;
  onCopy?(row: ResourceLinkRow, ownerDocument: Document): Promise<boolean>;
}
export type ResourceTabProps = Omit<ResourcePanelProps, 'kind'>;

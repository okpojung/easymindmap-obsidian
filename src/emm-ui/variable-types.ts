import type { ThemeTokens } from '../../vendor/emm-ui/components/design-tokens/theme';
import type { MapVariable } from '../../vendor/emm-ui/model';

/** Raw (not value-substituted) UI projection. IDs are persisted obsidian-ids or
 * snapshot-scoped candidate UUIDs. A candidate becomes persistent only when a
 * confirmed atomic write stores the referenced target together with the definition. */
export interface VariablePanelNode {
  id?: string;
  text: string;
  style?: { shapeType?: string; fillColor?: string };
  children?: VariablePanelNode[];
}
export interface VariablePanelCenter { root: VariablePanelNode; branches: VariablePanelNode[] }
export interface VariablePanelMap extends VariablePanelCenter {
  centers?: VariablePanelCenter[];
  settings?: { variables?: MapVariable[] };
}
/** One panel instance per note (key by note identity when navigating). Callbacks
 * verify current note/revision and write authority at commit time. true means
 * the entire operation was committed; refresh map from that snapshot. */
export interface VariablesPanelProps {
  t: ThemeTokens;
  unavailableReason?: string;
  map: VariablePanelMap;
  selectedNodeId: string | null;
  readOnlyInfo: { dashboard?: boolean; viewer?: boolean } | null;
  valueView: boolean;
  onValueViewChange: (value: boolean) => void;
  onSetVariables: (next: MapVariable[]) => Promise<boolean>;
  onRenameVariable?: (oldName: string, next: MapVariable) => Promise<boolean>;
  onSelectNode: (id: string) => void;
  onCenterNode: (id: string) => void;
}

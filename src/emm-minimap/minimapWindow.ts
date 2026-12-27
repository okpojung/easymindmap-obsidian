// Browser-only UI preference. Never changes a map, its viewport or server state.
export type MinimapPin = 'user' | 'right' | 'left';
export interface MinimapSize { w: number; h: number }
export interface MinimapWindowState { pin: MinimapPin; point: { x: number; y: number } | null; size?: MinimapSize }
export const MINIMAP_WINDOW_KEY = 'obsidian.easymindmap.minimap.window.v1';
export const defaultMinimapWindow = (): MinimapWindowState => ({ pin: 'user', point: null });
export function parseMinimapWindow(raw: string | null): MinimapWindowState {
  try {
    const parsed: unknown = JSON.parse(raw ?? 'null');
    if (!parsed || typeof parsed !== 'object') return defaultMinimapWindow();
    const s = parsed as { pin?: unknown; point?: unknown; size?: unknown };
    const pin = s.pin;
    if (pin !== 'user' && pin !== 'right' && pin !== 'left') return defaultMinimapWindow();
    const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
    const p = s.point as { x?: unknown; y?: unknown } | null | undefined;
    const result: MinimapWindowState = { pin, point: p && num(p.x) && num(p.y)
      ? { x: Math.max(0, Math.min(1e7, p.x)), y: Math.max(0, Math.min(1e7, p.y)) } : null };
    const size = s.size as { w?: unknown; h?: unknown } | null | undefined;
    if (size && num(size.w) && num(size.h) && size.w > 0 && size.h > 0) {
      result.size = { w: Math.round(Math.max(132, Math.min(640, size.w))), h: Math.round(Math.max(96, Math.min(480, size.h))) };
    }
    return result;
  } catch { return defaultMinimapWindow(); }
}
export function loadMinimapWindow(storage: Pick<Storage, 'getItem'> | null): MinimapWindowState {
  try { return parseMinimapWindow(storage?.getItem(MINIMAP_WINDOW_KEY) ?? null); } catch { return defaultMinimapWindow(); }
}
export function saveMinimapWindow(s: MinimapWindowState, storage: Pick<Storage, 'setItem'> | null): void {
  try { storage?.setItem(MINIMAP_WINDOW_KEY, JSON.stringify(s)); } catch { /* Storage unavailable: keep in-memory behavior. */ }
}
export function nextMinimapPin(pin: MinimapPin): MinimapPin { return pin === 'user' ? 'right' : pin === 'right' ? 'left' : 'user'; }
export function minimapWindowPosition(s: MinimapWindowState, W: number, H: number, width: number, height: number, margin: number) {
  const maxX = Math.max(0, W - width - margin), maxY = Math.max(0, H - height - margin);
  const minX = Math.min(margin, maxX), minY = Math.min(margin, maxY);
  const x = s.pin === 'left' ? minX : s.pin === 'right' ? maxX : s.point?.x ?? maxX;
  const y = s.pin === 'user' ? s.point?.y ?? maxY : maxY;
  return { x: Math.max(minX, Math.min(maxX, x)), y: Math.max(minY, Math.min(maxY, y)) };
}
export function moveMinimapWindow(s: MinimapWindowState, x: number, y: number, W: number, H: number, width: number, height: number, margin: number): MinimapWindowState {
  if (s.pin !== 'user' || !Number.isFinite(x) || !Number.isFinite(y)) return s;
  return { ...s, pin: 'user', point: minimapWindowPosition({ ...s, pin: 'user', point: { x, y } }, W, H, width, height, margin) };
}

/** Clamp rendered size without overwriting the saved desktop preference. */
export function minimapWindowSize(s: MinimapWindowState, fallback: MinimapSize, W: number, H: number, margin: number): MinimapSize {
  const wanted = s.size ?? fallback;
  const maxW = Math.max(1, Math.min(640, W - 2 * margin - 10));
  const maxH = Math.max(1, Math.min(480, H - 2 * margin - 10));
  return { w: Math.min(maxW, Math.max(s.size ? Math.min(132, maxW) : 1, wanted.w)),
    h: Math.min(maxH, Math.max(s.size ? Math.min(96, maxH) : 1, wanted.h)) };
}
export function resizeMinimapWindow(s: MinimapWindowState, size: MinimapSize, anchor: { x: number; y: number }, W: number, H: number, margin: number): MinimapWindowState {
  if (!Number.isFinite(size.w) || !Number.isFinite(size.h)) return s;
  const next = minimapWindowSize({ ...s, size }, size, W, H, margin);
  const result = { ...s, size: { w: Math.floor(next.w), h: Math.floor(next.h) } };
  if (s.pin === 'user') result.point = minimapWindowPosition({ ...result, point: anchor }, W, H, result.size.w + 10, result.size.h + 10, margin);
  return result;
}

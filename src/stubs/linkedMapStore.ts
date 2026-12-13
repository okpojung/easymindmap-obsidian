// 공개 코어 `@/stores/linkedMapStore` 의 플러그인용 대체물.
// 연결 맵(서버의 다른 맵)은 플러그인 1단계에 없다 — 항상 비어 있다.

interface Entry {
  title?: string;
  state?: string;
}

export const useLinkedMapStore = {
  getState: (): { entries: Record<string, Entry | undefined> } => ({ entries: {} }),
};

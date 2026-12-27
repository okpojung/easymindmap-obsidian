// keyCode 229 catches IME keydown events that isComposing misses on some
// platforms. The legacy field is read structurally so the deprecated DOM
// declaration is never referenced.
export const imeKeydown = (e: { isComposing?: boolean }): boolean => e.isComposing === true || (e as { keyCode?: number }).keyCode === 229;

// 언어 감지 시험 전용 Obsidian API 대체물. 제품 빌드에는 포함하지 않는다.
let value: string | Error = 'en';
export function setTestLanguage(next: string | Error): void { value = next; }
export function getLanguage(): string {
  if (value instanceof Error) throw value;
  return value;
}

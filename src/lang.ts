// lang.ts — 화면 문구. Obsidian 언어가 한국어면 한국어, 아니면 영어.
import { getLanguage } from 'obsidian';

const KO = {
  cmdOpenBeside: '지금 노트를 옆에 마인드맵으로 열기',
  needNote: '먼저 Markdown 노트를 여세요.',
  mapSuffix: '맵',
};
const EN: typeof KO = {
  cmdOpenBeside: 'Open current note as mind map beside it',
  needNote: 'Open a Markdown note first.',
  mapSuffix: 'map',
};

export function lang(): 'ko' | 'en' {
  try {
    // 공식 API (최소 지원 버전 1.8.7부터). localStorage는 앱 언어와 다를 수 있다.
    const l = getLanguage().toLowerCase().split(/[-_]/)[0];
    return l === 'ko' ? 'ko' : 'en';
  } catch {
    return 'en';
  }
}

export function t(key: keyof typeof KO): string {
  return (lang() === 'ko' ? KO : EN)[key];
}

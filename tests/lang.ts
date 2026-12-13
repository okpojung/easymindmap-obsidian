import { lang, t } from '../src/lang';
import { setTestLanguage } from './obsidian-lang-stub';
let passed = 0;
for (const [input, expected] of [
  ['ko', 'ko'], ['ko-KR', 'ko'], ['KO_kr', 'ko'],
  ['en', 'en'], ['zh-Hans', 'en'], ['', 'en'], ['korean', 'en'],
] as const) {
  setTestLanguage(input);
  if (lang() !== expected) throw new Error(`language ${input}: ${lang()} !== ${expected}`);
  passed++;
}
setTestLanguage(new Error('API unavailable'));
if (lang() !== 'en') throw new Error('API error fallback failed');
passed++;
setTestLanguage('ko');
if (t('mapSuffix') !== '맵') throw new Error('Korean UI translation failed');
passed++;
console.log(`${passed} language PASS / 0 FAIL`);

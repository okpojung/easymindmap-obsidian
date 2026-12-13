import type { OriginalTemplate } from './emm-ui/types';
// EMM core 360175f, utils/libraryTemplates.ts의 '현재 맵에 적용' 속성 대응.
// 원본 골격/본문은 복사하지 않는다. 새 노트 생성과 템플릿 적용은 다른 작업이다.
import type { LayoutType, MapSettings } from '@emm/model';
import type { MapPreferences } from './preferences';
import type { Lang } from './strings';
export interface MapTemplate { original?: OriginalTemplate; id: string; name: string; desc: string; layout: LayoutType; preferences: Partial<MapPreferences>; user?: boolean }
const base = (): MapSettings => ({ levelFonts: [18,14,13,13,13].map(size=>({size,family:'',align:'center'})), levelShapes:[null,null,null,null,null],levelLayouts:[null,null,null,null,null],noteFont:{size:13,family:''} });
export function builtinTemplates(lang:Lang): MapTemplate[] {
 const ko=lang==='ko';
 const items: [string,string,string,LayoutType,(LayoutType|null)[]?][]=[
  ['lib-tree-progress','트리-진행트리맵','Tree / process tree','tree-right',[null,'process-tree-right','tree-right','process-tree-right','process-tree-right']],
  ['lib-progress-tree','진행트리-트리맵','Process tree / tree','process-tree-right',[null,'tree-right','tree-right',null,null]],
  ['lib-brainstorming','방사형 양쪽','Radial both sides','radial-bidirectional'],
  ['lib-roadmap','시간배치(타임라인)','Timeline','timeline'],
  ['lib-wbs','계층형 오른쪽','Hierarchy right','hierarchy-right'],
  ['lib-kanban','칸반 보드','Kanban board','kanban'],
  ['lib-meeting','회의록','Meeting notes','radial-right'],
 ];
 return items.map(([id,k,en,layout,levels])=>({id,name:ko?k:en,desc:ko?'내용은 유지하고 배치·레벨 속성만 적용합니다.':'Apply layout and level styling without changing content.',layout,preferences:{layout,spacingX:1,spacingY:1,settings:{...base(),levelLayouts:levels??[null,null,null,null,null]},template:id}}));
}
export function templateSnapshot(name:string,p:MapPreferences):MapTemplate {
 return {id:`user-${Date.now()}-${Math.random().toString(36).slice(2,8)}`,name:name.trim().slice(0,80),desc:'이 보관함 플러그인에 저장한 맵 설정',layout:p.layout,preferences:JSON.parse(JSON.stringify(p)),user:true};
}

import { useChromeHost } from '../emm-chrome/context';

// 원본 Core af867ae apps/frontend/src/i18n/dict/editor.ts 의 editor.minimap.* ko/en. [ko, en]
// 위치 저장 문구(help.move.body)만 기기의 Obsidian 로컬 UI 설정 기준으로 바꿨다.
const copy: Record<string, [string, string]> = {
  'editor.minimap.resize':['오른쪽 아래 모서리 드래그로 크기 조절 · 방향키 10px, Shift+방향키 50px','Drag the bottom-right corner to resize · Arrow keys 10px, Shift+arrow 50px'],
  'editor.minimap.small.title':['미니맵 사용법','Using the minimap'],
  'editor.minimap.small.confirm':['확인','OK'],
  'editor.minimap.small.click.title':['빈 곳 클릭','Click empty space'],
  'editor.minimap.small.click.body':['클릭한 위치로 맵 이동','Move the map to that point'],
  'editor.minimap.small.drag.title':['보기 영역 드래그','Drag view rectangle'],
  'editor.minimap.small.drag.body':['현재 화면 이동','Pan the current view'],
  'editor.minimap.small.move.title':['상단 바 드래그','Drag title bar'],
  'editor.minimap.small.move.body':['미니맵 위치 이동','Move the minimap window'],
  'editor.minimap.small.pin.title':['핀 버튼','Pin button'],
  'editor.minimap.small.pin.body':['사용자 / 우측 / 좌측 고정','User / right / left position'],
  'editor.minimap.small.wheel.title':['휠 · Shift+휠','Wheel · Shift+wheel'],
  'editor.minimap.small.wheel.body':['맵 세로 / 가로 이동 · Ctrl+휠 확대','Pan vertically / horizontally · Ctrl+wheel zoom'],
  'editor.minimap.small.shortcut.title':['Alt+H','Alt+H'],
  'editor.minimap.small.shortcut.body':['미니맵 숨기기 / 표시','Hide / show minimap'],
  'editor.minimap.small.tip':['상단에 마우스를 올리면 이동 바와 버튼이 나타납니다. 터치에서는 항상 표시됩니다.','Hover at the top to reveal the title bar and buttons. Always visible on touch screens.'],
  'editor.minimap.small.keyboard':['오른쪽 아래 모서리를 드래그하면 미니맵 크기를 조절할 수 있습니다.','Drag the bottom-right corner to resize the minimap.'],
  'editor.minimap.title': ['미니맵', 'Minimap'],
  'editor.minimap.move': ['타이틀바를 드래그하여 이동 · 방향키로 10px, Shift+방향키로 50px 이동', 'Drag title bar to move · Arrow keys: 10px, Shift+Arrow: 50px'],
  'editor.minimap.pinned': ['고정 중입니다. 핀을 눌러 사용자 위치 모드로 바꾸면 이동할 수 있습니다.', 'Pinned. Click the pin to return to user position mode before moving.'],
  'editor.minimap.pin.user': ['위치: 사용자 · 클릭하면 우측 하단 고정', 'Position: User · Click to pin bottom right'],
  'editor.minimap.pin.right': ['위치: 우측 하단 고정 · 클릭하면 좌측 하단 고정', 'Position: Bottom right · Click to pin bottom left'],
  'editor.minimap.pin.left': ['위치: 좌측 하단 고정 · 클릭하면 사용자 위치', 'Position: Bottom left · Click to restore user position'],
  'editor.minimap.close': ['미니맵 닫기 (Alt+H)', 'Close minimap (Alt+H)'],
  'editor.minimap.help': ['미니맵 도움말', 'Minimap help'],
  'editor.minimap.help.close': ['닫기', 'Close'],
  'editor.minimap.help.intro': ['전체 맵과 현재 보고 있는 영역을 작게 확인하고, 원하는 곳으로 빠르게 이동합니다.', 'See the whole map and your current view at a glance, then navigate quickly.'],
  'editor.minimap.help.bar.title': ['회색 타이틀바', 'Gray title bar'],
  'editor.minimap.help.bar.body': ['미니맵 상단에 마우스를 올리면 나타납니다. 터치 화면에서는 항상 표시됩니다.', 'Hover over the top of the minimap to reveal it. It stays visible on touch screens.'],
  'editor.minimap.help.move.title': ['미니맵 창 위치 이동', 'Move the minimap window'],
  'editor.minimap.help.move.body': [
    '사용자 위치 모드에서 회색 타이틀바를 드래그하세요. 타이틀바에 키보드 초점을 두고 방향키로도 이동할 수 있습니다. 위치는 이 기기의 Obsidian 로컬 UI 설정에만 저장되며 문서 본문에는 기록되지 않습니다.',
    'In user position mode, drag the gray title bar. Focus the bar and use arrow keys to move it with the keyboard. The position is saved only in this device\'s Obsidian local UI settings and is never written into the document body.',
  ],
  'editor.minimap.help.pin.title': ['왼쪽 고정핀', 'Left pin button'],
  'editor.minimap.help.pin.body': ['누를 때마다 사용자 위치 → 우측 하단 고정 → 좌측 하단 고정 순서로 바뀝니다. 고정을 풀면 마지막 사용자 위치로 돌아옵니다.', 'Each click cycles User position → Bottom right → Bottom left. Unpinning restores your last user position.'],
  'editor.minimap.help.navigate.title': ['맵 화면 이동', 'Navigate the map'],
  'editor.minimap.help.navigate.body': ['미니맵 안의 화면 사각형을 끌거나 빈 곳을 클릭하면 실제 맵 화면이 이동합니다. 타이틀바 드래그는 미니맵 창만 옮깁니다.', 'Drag the view rectangle or click empty space inside the minimap to pan the actual map. Dragging the title bar moves only the minimap window.'],
  'editor.minimap.help.wheel.title': ['휠로 맵 이동·확대', 'Pan and zoom with the wheel'],
  'editor.minimap.help.wheel.body': ['미니맵 안의 휠은 실제 맵을 위아래로, Shift+휠은 좌우로 이동합니다. Ctrl/Cmd+휠은 화면 중심으로 확대·축소합니다.', 'Wheel over the minimap pans the actual map vertically; Shift+wheel pans horizontally. Ctrl/Cmd+wheel zooms around the canvas centre.'],
  'editor.minimap.help.shortcut.title': ['열기와 닫기', 'Open and close'],
  'editor.minimap.help.shortcut.body': ['하단 미니맵 버튼 또는 Alt+H로 켜고 끕니다. ×는 미니맵을 닫고, 이 도움말은 닫기 또는 Esc로 닫습니다.', 'Use the bottom minimap button or Alt+H to toggle it. × closes the minimap. Close this help with Close or Esc.'],
};

export function useMinimapTr(): (key: string) => string {
  const { lang } = useChromeHost();
  return (key: string) => copy[key]?.[lang === 'ko' ? 0 : 1] ?? key;
}
// view.ts — 오른쪽 분할창의 맵 화면. 글과 같은 노트 파일 하나를 맵으로 보고 고친다.

import { ItemView, MarkdownRenderer, Notice, Scope, setIcon, type ViewStateResult, type WorkspaceLeaf } from 'obsidian';
import type { LayoutType } from '@emm/model';
import { LAYOUTS } from './render';
import { MapController, type Host } from './controller';
import { createResourceHost } from './resourceHost';
import { createDesktopResourceDownload } from './resourceDownload';
import { lang, t } from './lang';
import type EasyMindMapPlugin from './main';

export const VIEW_TYPE = 'easymindmap-map';

interface MapViewState {
  file?: string;
  layout?: LayoutType;
}

export class MindMapView extends ItemView {
  filePath: string | null = null;
  private ctl: MapController | null = null;
  private loadVersion = 0;
  private layout: LayoutType = 'radial-bidirectional';

  constructor(leaf: WorkspaceLeaf, private plugin: EasyMindMapPlugin) {
    super(leaf);
    this.scope = new Scope(this.app.scope);
    this.scope.register([], 'F2', (evt) => {
      const root = this.ctl?.renderer.element, target = evt.target as Element | null;
      if (!root || !target || !root.contains(target)) return;
      if (!target.closest('input,textarea,select,button,[contenteditable="true"]')) this.ctl?.startRename();
      return false;
    });
  }

  getViewType(): string {
    return VIEW_TYPE;
  }

  getDisplayText(): string {
    return this.filePath ? `${baseName(this.filePath)} · ${t('mapSuffix')}` : 'EasyMindMap';
  }

  getIcon(): string {
    return 'git-fork';
  }

  private host(): Host {
    return {
      lang: lang(),
      icon: (el,name) => setIcon(el,name),
      save: () => this.filePath ? this.plugin.saveFile(this.filePath) : Promise.reject(new Error('Missing note')),
      view: (mode) => { if(mode==='split'&&this.filePath)void this.plugin.openTextBeside(this.filePath,this.leaf); },
      templates: () => this.plugin.userTemplates(),
      storeTemplate: (template) => this.plugin.storeTemplate(template),
      removeTemplate: (id) => this.plugin.removeTemplate(id),
      title: () => baseName(this.filePath ?? ''),
      documentKey: () => this.filePath ?? '',
      resources: createResourceHost(this.app, message => { new Notice(message); }, {
        download: createDesktopResourceDownload(this.contentEl.ownerDocument),
        beforeOpen: doc => {
          if(doc!==this.contentEl.ownerDocument)throw new Error('Resource owner window changed');
          this.ctl?.renderer?.exitFullscreen();
        },
      }),
      write: (expected, next, changes) =>
        this.filePath ? this.plugin.writeFile(this.filePath, expected, next, changes) : Promise.resolve('conflict' as const),
      hasEditorHistory: () => !!this.filePath && !!this.plugin.editorFor(this.filePath),
      undo: () => !!this.filePath && this.plugin.editorHistory(this.filePath, 'undo'),
      redo: () => !!this.filePath && this.plugin.editorHistory(this.filePath, 'redo'),
      jump: (line) => { if (this.filePath) this.plugin.jumpTo(this.filePath, line); },
      followSource:(expected,position)=>{if(this.filePath)this.plugin.followMapSelection(this,this.filePath,expected,position);},
      renderMarkdown: (el, md) => { void MarkdownRenderer.render(this.app, md, el, this.filePath ?? '', this); },
      notice: (msg) => { new Notice(msg); },
      layoutChanged: (l) => { this.layout = l; this.app.workspace.requestSaveLayout(); },
    };
  }

  async onOpen(): Promise<void> {
    this.contentEl.empty();
    this.contentEl.addClass('emm-view');
    this.ctl = new MapController(this.contentEl, this.host(), this.layout);
    // 전체화면에서는 맵 DOM이 leaf 밖으로 이동한다. 포커스 시에도 Obsidian의 단축키 대상은 이 맵이어야 한다.
    this.registerDomEvent(this.ctl.renderer.element, 'focusin', () => {
      // Identity comparison against this view's own leaf; read structurally because getActiveViewOfType cannot compare a specific leaf.
      if ((this.app.workspace as unknown as { activeLeaf: unknown }).activeLeaf !== this.leaf) this.app.workspace.setActiveLeaf(this.leaf, { focus: false });
    });
    if (this.filePath) await this.reload();
  }

  async onClose(): Promise<void> {
    this.loadVersion++;
    this.ctl?.destroy();
    this.ctl = null;
  }

  async setState(state: MapViewState, result: ViewStateResult): Promise<void> {
    if (state?.layout && LAYOUTS.some((l) => l.id === state.layout)) {
      this.layout = state.layout;
      this.ctl?.setLayout(this.layout);
    }
    if (state?.file && state.file !== this.filePath) {
      this.filePath = state.file;
      await this.reload();
    }
    await super.setState(state, result);
  }

  getState(): Record<string, unknown> {
    return { ...super.getState(), file: this.filePath, layout: this.layout };
  }

  renamed(path: string): void {
    this.filePath = path;
    void this.reload();
  }

  async reload(): Promise<void> {
    const version = ++this.loadVersion, filePath = this.filePath, ctl = this.ctl;
    if (!filePath || !ctl) return;
    const text = await this.plugin.readCurrent(filePath);
    if (version !== this.loadVersion || filePath !== this.filePath || ctl !== this.ctl) return;
    if (text != null) ctl.setText(text);
  }

  get mapElement():HTMLElement|undefined {return this.ctl?.renderer.element;}

  followEditorPosition(path:string,text:string,line:number):boolean {
    if(this.filePath!==path||!this.ctl)return false;
    if(this.ctl.model?.text!==text)this.update(text);
    return this.ctl.followEditorPosition(text,line);
  }

  update(text: string): void {
    this.loadVersion++;
    this.ctl?.setText(text);
  }
}

function baseName(path: string): string {
  const name = path.split('/').pop() ?? path;
  return name.replace(/\.md$/i, '');
}

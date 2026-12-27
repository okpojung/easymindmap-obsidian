// EasyMindMap for Obsidian — 노트 .md 하나를 왼쪽은 글, 오른쪽은 맵으로 보고 고친다.
//
// 설계: easymindmap docs/04-extensions/integrations/30-obsidian-integration.md (v2.0)
//   1단계 보기 · 2단계 맵에서 편집(바뀐 범위만 쓰기) · 3단계 색·접힘(emm 블록)·노트·노트 안 맵
//   · 원본은 노트 파일 하나. 쓰기 전에 원문이 기대와 같은지 확인한다.
//   · 열린 편집기에는 Editor.transaction 한 번으로, 편집기가 없을 때만 Vault.process 로 쓴다.

import { MarkdownRenderChild, MarkdownView, Notice, Plugin, TFile, sanitizeHTMLToDom, type WorkspaceLeaf } from 'obsidian';
import { MindMapView, VIEW_TYPE } from './view';
import { MapRenderer } from './render';
import type { Change } from './model';
import { applyChanges } from './model';
import { S } from './strings';
import { lang, t } from './lang';
import type { MapTemplate } from './templates';

import {configureHtmlSanitizer} from './emm-ui/safe-html';
import {disposeCodeRenders} from './emm-ui/code-render';
const SYNC_DELAY_MS = 100;

export default class EasyMindMapPlugin extends Plugin {
  private timers = new Map<string, number>();
  private data: Record<string, unknown> & { templates?: MapTemplate[] } = {};
  private dataSave: Promise<void> = Promise.resolve();
  private positionTimers=new Map<MarkdownView,{id:number;win:Window}>();
  private positionDocuments=new Map<Document,()=>void>();
  private composingDocuments=new Set<Document>();
  private followingMap=0;

  async onload(): Promise<void> {
    configureHtmlSanitizer(sanitizeHTMLToDom);
    const loaded: unknown = await this.loadData();
    if (loaded && typeof loaded === 'object' && !Array.isArray(loaded)) this.data = loaded as Record<string, unknown> & { templates?: MapTemplate[] };
    this.data.templates = Array.isArray(this.data.templates) ? this.data.templates.filter(t => t && typeof t.id === 'string' && t.id.startsWith('user-') && typeof t.name === 'string' && t.preferences && typeof t.preferences === 'object').slice(0,100) : [];
    this.registerView(VIEW_TYPE, (leaf) => new MindMapView(leaf, this));

    this.addCommand({
      id: 'open-map-beside',
      name: t('cmdOpenBeside'),
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        if (!file || file.extension !== 'md') return false;
        if (!checking) void this.openBeside(file);
        return true;
      },
    });

    this.addRibbonIcon('git-fork', t('cmdOpenBeside'), () => {
      const file = this.app.workspace.getActiveFile();
      if (!file || file.extension !== 'md') {
        new Notice(t('needNote'));
        return;
      }
      void this.openBeside(file);
    });

    // 노트 안 맵: ```easymindmap 코드블록 → 작은 맵 (보기 전용)
    this.registerMarkdownCodeBlockProcessor('easymindmap', (src, el, ctx) => {
      el.addClass('emm-embed');
      const r = new MapRenderer(el, { lang: lang(), compact: true });
      r.renderText(src, ctx.sourcePath.split('/').pop()?.replace(/\.md$/i, '') ?? 'map');
      const child = new MarkdownRenderChild(el);
      child.onunload = () => r.destroy();
      ctx.addChild(child);
    });

    // ```emm 맵 설정 블록 → 읽기 화면에서는 접힌 작은 상자로
    this.registerMarkdownCodeBlockProcessor('emm', (src, el) => {
      const d = el.createEl('details', { cls: 'emm-decl' });
      d.createEl('summary', { text: S(lang(), 'emmTitle') });
      d.createEl('pre', { text: src });
    });

    // 글 편집창에서 치는 대로 — 저장(약 2초)을 기다리지 않는다
    this.registerEvent(
      this.app.workspace.on('editor-change', (editor, info) => {
        const path = info.file?.path;
        if (!path || this.viewsFor(path).length === 0) return;
        this.schedule(path, () => info.file?.path===path?editor.getValue():null);
        if(info instanceof MarkdownView)this.queueEditorPosition(info);
      }),
    );

    // 편집창이 없는 상태에서 파일이 바뀐 경우 (다른 프로그램·동기화)
    this.registerEvent(
      this.app.vault.on('modify', (file) => {
        if (!(file instanceof TFile) || this.viewsFor(file.path).length === 0) return;
        if (this.editorFor(file.path)) return; // editor-change 가 이미 처리한다
        this.schedule(file.path, () => this.app.vault.cachedRead(file));
      }),
    );

    this.registerEvent(
      this.app.vault.on('rename', (file, oldPath) => {
        for (const v of this.viewsFor(oldPath)) v.renamed(file.path);
      }),
    );
    // Native DOM events + the public Editor API cover source/live-preview mode,
    // without depending on private CodeMirror fields or taking editor focus.
    this.watchPositionDocument(this.app.workspace.containerEl.ownerDocument);
    const watchLeaves=()=>{for(const leaf of this.app.workspace.getLeavesOfType('markdown'))this.watchPositionDocument(leaf.view.containerEl.ownerDocument);};
    watchLeaves();
    this.registerEvent(this.app.workspace.on('layout-change',watchLeaves));
    this.registerEvent(this.app.workspace.on('window-open',(_workspace,win)=>this.watchPositionDocument(win.document)));
    this.registerEvent(this.app.workspace.on('window-close',(_workspace,win)=>{this.positionDocuments.get(win.document)?.();}));
    this.register(()=>this.clearPositionSync());
  }

  private watchPositionDocument(doc:Document):void {
    if(this.positionDocuments.has(doc))return;
    const update=()=>{
      if(this.followingMap||this.composingDocuments.has(doc))return;
      for(const leaf of this.app.workspace.getLeavesOfType('markdown')){
        const v=leaf.view;
        if(v instanceof MarkdownView&&v.containerEl.ownerDocument===doc&&v.getMode()==='source'&&v.editor.hasFocus())this.queueEditorPosition(v);
      }
    };
    const start=()=>{this.composingDocuments.add(doc);};
    const end=()=>{this.composingDocuments.delete(doc);update();};
    for(const event of ['pointerup','keyup','selectionchange','input','focusin'])doc.addEventListener(event,update,true);
    doc.addEventListener('compositionstart',start,true);doc.addEventListener('compositionend',end,true);
    this.positionDocuments.set(doc,()=>{
      for(const event of ['pointerup','keyup','selectionchange','input','focusin'])doc.removeEventListener(event,update,true);
      doc.removeEventListener('compositionstart',start,true);doc.removeEventListener('compositionend',end,true);
      this.positionDocuments.delete(doc);this.composingDocuments.delete(doc);
      for(const [v,t] of this.positionTimers)if(v.containerEl.ownerDocument===doc){t.win.clearTimeout(t.id);this.positionTimers.delete(v);}
    });
  }

  private queueEditorPosition(view:MarkdownView):void {
    const file=view.file,doc=view.containerEl.ownerDocument,win=doc.defaultView;
    if(!file||!win||this.followingMap||this.composingDocuments.has(doc)||view.getMode()!=='source'||!view.editor.hasFocus()||!this.viewsFor(file.path).length)return;
    const old=this.positionTimers.get(view);if(old)old.win.clearTimeout(old.id);
    const path=file.path;
    const id=win.setTimeout(()=>{
      this.positionTimers.delete(view);
      if(this.followingMap||this.composingDocuments.has(doc)||view.file!==file||file.path!==path||!view.containerEl.isConnected||view.getMode()!=='source'||!view.editor.hasFocus())return;
      const text=view.editor.getValue(),line=view.editor.getCursor('head').line;
      for(const map of this.viewsFor(path))map.followEditorPosition(path,text,line);
    },SYNC_DELAY_MS);
    this.positionTimers.set(view,{id,win});
  }

  private clearPositionSync():void {
    for(const t of this.positionTimers.values())t.win.clearTimeout(t.id);
    this.positionTimers.clear();for(const dispose of [...this.positionDocuments.values()])dispose();
  }

  /** Map→MD uses the exact source snapshot and visible same-file panes only. */
  followMapSelection(map:MindMapView,path:string,expected:string,pos:{line:number;ch:number}):void {
    const root=map.mapElement,doc=root?.ownerDocument,active=doc?.activeElement;
    // Identity comparison against this map's own leaf; the workspace field is read structurally because getActiveViewOfType cannot compare a specific leaf.
    const activeLeafNow=(this.app.workspace as unknown as {activeLeaf:unknown}).activeLeaf;
    if(!root||map.filePath!==path||activeLeafNow!==map.leaf||active&&active!==doc?.body&&!root.contains(active))return;
    this.followingMap++;
    try{
      for(const leaf of this.app.workspace.getLeavesOfType('markdown')){
        const view=leaf.view;
        if(!(view instanceof MarkdownView)||view.file?.path!==path||!view.containerEl.getClientRects().length||view.editor.getValue()!==expected)continue;
        const pending=this.positionTimers.get(view);if(pending){pending.win.clearTimeout(pending.id);this.positionTimers.delete(view);}
        if(view.getMode()==='preview')view.previewMode.applyScroll(pos.line);
        else {view.editor.setCursor(pos);view.editor.scrollIntoView({from:pos,to:pos},true);}
      }
    }finally{this.followingMap--;}
  }

  userTemplates(): MapTemplate[] { return this.data.templates ?? []; }

  async storeTemplate(template: MapTemplate): Promise<void> {
    this.data.templates = [...this.userTemplates().filter(t=>t.id!==template.id),template].slice(-100);
    this.dataSave = this.dataSave.catch(()=>{}).then(()=>this.saveData(this.data)); await this.dataSave;
  }
  async removeTemplate(id: string): Promise<void> {
    this.data.templates = this.userTemplates().filter(t=>t.id!==id);
    this.dataSave = this.dataSave.catch(()=>{}).then(()=>this.saveData(this.data)); await this.dataSave;
  }
  async saveFile(path: string): Promise<void> {
    const ed=this.editorFor(path);
    if(ed) await ed.view.save();
    else if(!(this.app.vault.getAbstractFileByPath(path) instanceof TFile)) throw new Error('Missing note');
  }
  async openTextBeside(path: string,mapLeaf: WorkspaceLeaf): Promise<void> {
    if(!this.editorFor(path)) { const file=this.app.vault.getAbstractFileByPath(path);if(!(file instanceof TFile))return;const leaf=this.app.workspace.getLeaf('split','vertical');await leaf.openFile(file,{active:false}); }
    this.app.workspace.setActiveLeaf(mapLeaf,{focus:true});
  }

  onunload(): void {
    disposeCodeRenders();
    this.timers.forEach((id) => window.clearTimeout(id));
    this.timers.clear();
    this.clearPositionSync();
  }

  viewsFor(path: string): MindMapView[] {
    return this.app.workspace
      .getLeavesOfType(VIEW_TYPE)
      .map((l) => l.view)
      .filter((v): v is MindMapView => v instanceof MindMapView && v.filePath === path);
  }

  /** 이 파일을 열고 있는 글 편집창 (있으면) */
  editorFor(path: string): { leaf: WorkspaceLeaf; view: MarkdownView } | null {
    for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
      const view = leaf.view;
      if (view instanceof MarkdownView && view.file?.path === path) return { leaf, view };
    }
    return null;
  }

  /** 편집창의 저장 전 글을 먼저, 없으면 파일을 읽는다 */
  async readCurrent(path: string): Promise<string | null> {
    const ed = this.editorFor(path);
    if (ed) return ed.view.editor.getValue();
    const file = this.app.vault.getAbstractFileByPath(path);
    return file instanceof TFile ? this.app.vault.cachedRead(file) : null;
  }

  /**
   * 맵에서 고친 것을 쓴다 — 지금 원문이 expected 와 같을 때만.
   * 열린 편집기: Editor.transaction 한 번 (커서가 튀지 않고, 편집기 되돌리기에 들어간다).
   * 편집기 없음: Vault.process 안에서 다시 확인하고 쓴다.
   */
  async writeFile(path: string, expected: string, next: string, changes: Change[]): Promise<'ok' | 'conflict'> {
    const ed = this.editorFor(path);
    if (ed) {
      const editor = ed.view.editor;
      if (editor.getValue() !== expected) return 'conflict';
      editor.transaction({
        changes: changes.map((c) => ({ from: editor.offsetToPos(c.from), to: editor.offsetToPos(c.to), text: c.insert })),
      });
      if (editor.getValue() !== next) {
        // 기대와 다르게 적용됐다 — 되돌리고 쓰지 않은 것으로 한다
        editor.undo();
        return 'conflict';
      }
      return 'ok';
    }
    const file = this.app.vault.getAbstractFileByPath(path);
    if (!(file instanceof TFile)) return 'conflict';
    let ok = true;
    await this.app.vault.process(file, (data) => {
      if (data !== expected) { ok = false; return data; }
      const out = applyChanges(data, changes);
      if (out !== next) { ok = false; return data; }
      return out;
    });
    return ok ? 'ok' : 'conflict';
  }

  /** 맵에서 Ctrl+Z — 편집기가 열려 있으면 편집기 되돌리기를 쓴다 (기록이 하나로 이어진다) */
  editorHistory(path: string, which: 'undo' | 'redo'): boolean {
    const ed = this.editorFor(path);
    if (!ed) return false;
    if (which === 'undo') ed.view.editor.undo();
    else ed.view.editor.redo();
    return true;
  }

  private schedule(path: string, read: () => string | null | Promise<string|null>): void {
    window.clearTimeout(this.timers.get(path));
    this.timers.set(
      path,
      window.setTimeout(() => {
        this.timers.delete(path);
        void Promise.resolve(read()).then((text) => {
          if(text!==null)for (const v of this.viewsFor(path)) v.update(text);
        });
      }, SYNC_DELAY_MS),
    );
  }

  async openBeside(file: TFile): Promise<void> {
    const existing = this.viewsFor(file.path)[0];
    if (existing) {
      await this.app.workspace.revealLeaf(existing.leaf);
      return;
    }
    const leaf = this.app.workspace.getLeaf('split', 'vertical');
    await leaf.setViewState({ type: VIEW_TYPE, active: false, state: { file: file.path } });
  }

  /** 맵에서 노드를 두 번 누르거나 '글에서 보기' — 글 편집창의 그 줄로 */
  jumpTo(path: string, line: number): void {
    const ed = this.editorFor(path);
    if (!ed) return;
    const pos = { line, ch: 0 };
    ed.view.editor.setCursor(pos);
    ed.view.editor.scrollIntoView({ from: pos, to: pos }, true);
    this.app.workspace.setActiveLeaf(ed.leaf, { focus: true });
  }
}

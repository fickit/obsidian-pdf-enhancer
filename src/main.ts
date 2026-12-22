import { Notice, Plugin, TFile, WorkspaceLeaf } from "obsidian";
import { PdfViewerAdapter } from "./pdf/PdfViewerAdapter";
import { PdfLeafController } from "./pdf/SelectionManager";
import { ShortcutManager } from "./shortcuts/ShortcutManager";
import { AnnotationStore } from "./storage/AnnotationStore";
import { BacklinkIndex } from "./storage/BacklinkIndex";
import { DEFAULT_SETTINGS, PdfEnhancerSettings } from "./types/settings";
import { ActivePenState } from "./types/sync";
import { SelectionToolbar } from "./ui/SelectionToolbar";
import { PdfEnhancerSettingTab } from "./ui/SettingsTab";

export default class PdfEnhancerPlugin extends Plugin {
  settings: PdfEnhancerSettings = DEFAULT_SETTINGS;
  store!: AnnotationStore;
  backlinkIndex!: BacklinkIndex;
  penState: ActivePenState = {
    enabled: false,
    colorId: DEFAULT_SETTINGS.defaultColorId,
  };

  private toolbar!: SelectionToolbar;
  private shortcutManager!: ShortcutManager;
  private controllers = new Map<WorkspaceLeaf, { filePath: string; controller: PdfLeafController }>();
  private statusBarEl: HTMLElement | null = null;

  async onload(): Promise<void> {
    await this.loadSettings();

    const pluginDir = this.manifest.dir ?? `.obsidian/plugins/${this.manifest.id}`;
    this.store = new AnnotationStore(this.app, pluginDir);
    await this.store.initialize();

    this.backlinkIndex = new BacklinkIndex(this.app);
    this.toolbar = new SelectionToolbar();

    this.statusBarEl = this.addStatusBarItem();
    this.statusBarEl.addClass("pdf-enhancer-status-bar");
    this.statusBarEl.addEventListener("click", () => {
      this.penState.enabled = !this.penState.enabled;
      this.updateStatusBar();
      new Notice(
        this.penState.enabled
          ? `PDF Enhancer: 高亮笔模式已开启（划词即标，按 Esc 退出）`
          : "PDF Enhancer: 已退出高亮笔模式"
      );
    });
    this.updateStatusBar();

    this.shortcutManager = new ShortcutManager(
      this,
      () => this.getActivePdfController(),
      this.toolbar,
      () => this.updateStatusBar()
    );
    this.shortcutManager.register();

    this.app.workspace.onLayoutReady(() => {
      this.backlinkIndex.rebuildAll();
      this.syncOpenPdfLeaves();
    });

    // Track PDF leaves opening, closing, or switching files
    this.registerEvent(
      this.app.workspace.on("layout-change", () => {
        this.syncOpenPdfLeaves();
      })
    );

    this.registerEvent(
      this.app.workspace.on("active-leaf-change", () => {
        this.toolbar.hide();
        this.syncOpenPdfLeaves();
      })
    );

    // Keep BacklinkIndex synchronized with Obsidian's metadataCache
    this.registerEvent(
      this.app.metadataCache.on("changed", (file) => {
        if (file instanceof TFile && file.extension === "md") {
          this.backlinkIndex.indexFile(file);
        }
      })
    );

    this.registerEvent(
      this.app.vault.on("delete", (file) => {
        if (file instanceof TFile && file.extension === "md") {
          this.backlinkIndex.removeFile(file.path);
        }
      })
    );

    // Keep AnnotationStore path-index updated when PDFs are renamed or moved
    this.registerEvent(
      this.app.vault.on("rename", (file, oldPath) => {
        if (file instanceof TFile && file.extension === "pdf") {
          void this.store.handleFileRename(oldPath, file.path);
        } else if (file instanceof TFile && file.extension === "md") {
          this.backlinkIndex.removeFile(oldPath);
          this.backlinkIndex.indexFile(file);
        }
      })
    );

    this.registerBaseCommands();
    this.addSettingTab(new PdfEnhancerSettingTab(this.app, this));
  }

  async onunload(): Promise<void> {
    this.toolbar?.hide();
    for (const entry of this.controllers.values()) {
      entry.controller.destroy();
    }
    this.controllers.clear();

    if (this.store) {
      await this.store.flushAll();
    }
  }

  async loadSettings(): Promise<void> {
    const loaded = (await this.loadData()) as Partial<PdfEnhancerSettings> | null;
    this.settings = Object.assign({}, DEFAULT_SETTINGS, loaded);
    this.penState.colorId = this.settings.defaultColorId;
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  getActivePdfController(): PdfLeafController | null {
    const activeLeaf = this.app.workspace.activeLeaf;
    if (activeLeaf && this.controllers.has(activeLeaf)) {
      return this.controllers.get(activeLeaf)!.controller;
    }
    return null;
  }

  private syncOpenPdfLeaves(): void {
    const openPdfLeaves = new Set<WorkspaceLeaf>();
    this.app.workspace.iterateAllLeaves((leaf) => {
      if (PdfViewerAdapter.isPdfLeaf(leaf)) {
        openPdfLeaves.add(leaf);
      }
    });

    // Clean up closed or non-PDF leaves
    for (const [leaf, entry] of this.controllers.entries()) {
      if (!openPdfLeaves.has(leaf)) {
        entry.controller.destroy();
        this.controllers.delete(leaf);
      }
    }

    // Mount new PDF leaves or re-mount if leaf navigated to a different PDF file
    for (const leaf of openPdfLeaves) {
      const adapter = new PdfViewerAdapter(leaf);
      const filePath = adapter.file?.path;
      if (!filePath) continue;

      const existing = this.controllers.get(leaf);
      if (existing) {
        if (existing.filePath === filePath) continue;
        existing.controller.destroy();
        this.controllers.delete(leaf);
      }

      const controller = new PdfLeafController(leaf, this, this.toolbar);
      this.controllers.set(leaf, { filePath, controller });
      void controller.initialize();
    }
  }

  private updateStatusBar(): void {
    if (!this.statusBarEl) return;
    const color = this.settings.colors.find((c) => c.id === this.penState.colorId);
    const label = color ? color.name : this.penState.colorId;
    const hex = color ? color.hex : "#ffd43b";

    this.statusBarEl.empty();
    const dot = this.statusBarEl.createSpan({ cls: "pdf-enhancer-status-dot" });
    dot.style.backgroundColor = hex;

    const text = this.penState.enabled
      ? `高亮笔: ${label} (开)`
      : `高亮笔: ${label}`;
    this.statusBarEl.createSpan({ text });
    this.statusBarEl.toggleClass("is-pen-active", this.penState.enabled);
  }

  private registerBaseCommands(): void {
    this.addCommand({
      id: "toggle-scroll-sync",
      name: "切换 PDF ↔ Markdown 双向滚动同步",
      callback: async () => {
        this.settings.enableScrollSync = !this.settings.enableScrollSync;
        await this.saveSettings();
        new Notice(
          this.settings.enableScrollSync
            ? "PDF Enhancer: 已开启双向滚动同步"
            : "PDF Enhancer: 已关闭双向滚动同步"
        );
      },
    });

    this.addCommand({
      id: "toggle-highlighter-pen",
      name: "切换连续高亮笔模式",
      callback: () => {
        this.penState.enabled = !this.penState.enabled;
        this.updateStatusBar();
        new Notice(
          this.penState.enabled
            ? `PDF Enhancer: 高亮笔模式已开启 (${this.penState.colorId})`
            : "PDF Enhancer: 已退出高亮笔模式"
        );
      },
    });
  }
}

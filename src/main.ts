import { Notice, Plugin, TFile, WorkspaceLeaf, setIcon } from "obsidian";
import { CardPacker } from "./export/CardPacker";
import { getColorDisplayName, setLanguage, t } from "./i18n";
import { PdfViewerAdapter } from "./pdf/PdfViewerAdapter";
import { PdfLeafController } from "./pdf/SelectionManager";
import { ShortcutManager } from "./shortcuts/ShortcutManager";
import { AnnotationStore } from "./storage/AnnotationStore";
import { BacklinkIndex } from "./storage/BacklinkIndex";
import { BidirectionalSync } from "./sync/BidirectionalSync";
import {
  DEFAULT_COLORS,
  DEFAULT_SETTINGS,
  PdfEnhancerSettings,
} from "./types/settings";
import { ActivePenState } from "./types/sync";
import { SelectionToolbar } from "./ui/SelectionToolbar";
import { PdfEnhancerSettingTab } from "./ui/SettingsTab";
import {
  PdfSidebarView,
  VIEW_TYPE_PDF_ENHANCER_SIDEBAR,
} from "./ui/SidebarView";

export default class PdfEnhancerPlugin extends Plugin {
  settings: PdfEnhancerSettings = DEFAULT_SETTINGS;
  store!: AnnotationStore;
  backlinkIndex!: BacklinkIndex;
  cardPacker!: CardPacker;
  bidirectionalSync!: BidirectionalSync;
  penState: ActivePenState = {
    enabled: false,
    colorId: DEFAULT_SETTINGS.defaultColorId,
  };

  private toolbar!: SelectionToolbar;
  private shortcutManager!: ShortcutManager;
  private controllers = new Map<
    WorkspaceLeaf,
    { filePath: string; controller: PdfLeafController }
  >();
  private lastActivePdfLeaf: WorkspaceLeaf | null = null;
  private statusBarEl: HTMLElement | null = null;
  private syncStatusBarEl: HTMLElement | null = null;
  private dynamicStyleEl: HTMLStyleElement | null = null;

  async onload(): Promise<void> {
    await this.loadSettings();
    setLanguage(this.settings.language);
    this.applyDynamicColorStyles();

    const pluginDir = this.manifest.dir ?? `.obsidian/plugins/${this.manifest.id}`;
    this.store = new AnnotationStore(this.app, pluginDir);
    await this.store.initialize();

    this.backlinkIndex = new BacklinkIndex(this.app);
    this.cardPacker = new CardPacker(this.app, this);
    this.bidirectionalSync = new BidirectionalSync(this.app, this);
    this.bidirectionalSync.registerGlobalGuards();
    this.toolbar = new SelectionToolbar();

    this.registerView(
      VIEW_TYPE_PDF_ENHANCER_SIDEBAR,
      (leaf) => new PdfSidebarView(leaf, this)
    );

    this.addRibbonIcon("highlighter", t().ribbonOpenSidebar, () => {
      void this.activateSidebar();
    });

    this.syncStatusBarEl = this.addStatusBarItem();
    this.syncStatusBarEl.addClass("pdf-enhancer-status-bar");
    this.syncStatusBarEl.addEventListener("click", async () => {
      this.settings.enableScrollSync = !this.settings.enableScrollSync;
      await this.saveSettings();
      this.updateSyncStatusBar();
      new Notice(
        this.settings.enableScrollSync ? t().noticeSyncOn : t().noticeSyncOff
      );
    });
    this.updateSyncStatusBar();

    this.statusBarEl = this.addStatusBarItem();
    this.statusBarEl.addClass("pdf-enhancer-status-bar");
    this.statusBarEl.addEventListener("click", () => {
      this.penState.enabled = !this.penState.enabled;
      this.updateStatusBar();
      const color = this.settings.colors.find((c) => c.id === this.penState.colorId);
      const label = color ? getColorDisplayName(color.id, color.name) : this.penState.colorId;
      new Notice(
        this.penState.enabled ? t().noticePenOn(label) : t().noticePenOff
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
      this.app.workspace.on("active-leaf-change", (leaf) => {
        this.toolbar.hide();
        this.syncOpenPdfLeaves();

        if (leaf && this.controllers.has(leaf)) {
          this.lastActivePdfLeaf = leaf;
          const ctrl = this.controllers.get(leaf)!.controller;
          this.syncSidebarToController(ctrl);
        }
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
    if (this.dynamicStyleEl) {
      this.dynamicStyleEl.remove();
      this.dynamicStyleEl = null;
    }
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
    // Backfill icon property & migrate legacy default Chinese labels to English
    const legacyNames = new Set(["重点", "观点", "概念", "存疑", "金句"]);
    const defaultById = new Map(DEFAULT_COLORS.map((c) => [c.id, c]));
    this.settings.colors = this.settings.colors.map((c) => {
      const def = defaultById.get(c.id);
      return {
        ...c,
        name: def && legacyNames.has(c.name) ? def.name : c.name,
        icon: c.icon ?? def?.icon ?? "highlighter",
      };
    });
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

  getLastActivePdfController(): PdfLeafController | null {
    const active = this.getActivePdfController();
    if (active) return active;

    if (this.lastActivePdfLeaf && this.controllers.has(this.lastActivePdfLeaf)) {
      return this.controllers.get(this.lastActivePdfLeaf)!.controller;
    }

    const first = this.controllers.values().next().value;
    return first ? first.controller : null;
  }

  getControllerByFingerprint(fingerprint: string): PdfLeafController | null {
    for (const entry of this.controllers.values()) {
      if (entry.controller.currentFingerprint === fingerprint) {
        return entry.controller;
      }
    }
    return null;
  }

  getControllerByPdfPath(pdfPath: string): PdfLeafController | null {
    for (const entry of this.controllers.values()) {
      if (entry.filePath === pdfPath) {
        return entry.controller;
      }
    }
    return null;
  }

  getControllerByLeaf(leaf: WorkspaceLeaf): PdfLeafController | null {
    return this.controllers.get(leaf)?.controller ?? null;
  }

  notifyPdfControllerReady(controller: PdfLeafController): void {
    const activeLeaf = this.app.workspace.activeLeaf;
    if (
      activeLeaf === controller.leaf ||
      !this.lastActivePdfLeaf ||
      !this.controllers.has(this.lastActivePdfLeaf)
    ) {
      this.lastActivePdfLeaf = controller.leaf;
      this.syncSidebarToController(controller);
    }
  }

  async activateSidebar(): Promise<PdfSidebarView | null> {
    const existing = this.app.workspace.getLeavesOfType(
      VIEW_TYPE_PDF_ENHANCER_SIDEBAR
    );
    let leaf: WorkspaceLeaf | null = existing[0] ?? null;

    if (!leaf) {
      leaf = this.app.workspace.getRightLeaf(false);
      if (!leaf) return null;
      await leaf.setViewState({
        type: VIEW_TYPE_PDF_ENHANCER_SIDEBAR,
        active: true,
      });
    }

    this.app.workspace.revealLeaf(leaf);
    const view = leaf.view;
    if (view instanceof PdfSidebarView) {
      const ctrl = this.getLastActivePdfController();
      if (ctrl) {
        this.syncSidebarToController(ctrl);
      }
      return view;
    }
    return null;
  }

  async focusHighlightInSidebar(
    highlightId: string,
    editComment: boolean
  ): Promise<void> {
    const sidebar = await this.activateSidebar();
    sidebar?.focusHighlight(highlightId, editComment);
  }

  focusHighlightInSidebarIfOpen(highlightId: string): void {
    const leaves = this.app.workspace.getLeavesOfType(
      VIEW_TYPE_PDF_ENHANCER_SIDEBAR
    );
    for (const leaf of leaves) {
      if (leaf.view instanceof PdfSidebarView) {
        leaf.view.focusHighlight(highlightId, false);
      }
    }
  }

  private syncSidebarToController(controller: PdfLeafController): void {
    const fp = controller.currentFingerprint;
    const path = controller.adapter.file?.path ?? null;
    const leaves = this.app.workspace.getLeavesOfType(
      VIEW_TYPE_PDF_ENHANCER_SIDEBAR
    );
    for (const leaf of leaves) {
      if (leaf.view instanceof PdfSidebarView) {
        leaf.view.setActivePdf(fp, path);
      }
    }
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
        if (this.lastActivePdfLeaf === leaf) {
          this.lastActivePdfLeaf = null;
        }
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

    if (this.controllers.size === 0) {
      const leaves = this.app.workspace.getLeavesOfType(
        VIEW_TYPE_PDF_ENHANCER_SIDEBAR
      );
      for (const leaf of leaves) {
        if (leaf.view instanceof PdfSidebarView) {
          leaf.view.setActivePdf(null, null);
        }
      }
    }
  }

  applyLanguage(): void {
    setLanguage(this.settings.language);
    this.refreshUiLocale();
  }

  refreshAllColorsAndUi(): void {
    this.applyDynamicColorStyles();
    for (const entry of this.controllers.values()) {
      entry.controller.rerenderHighlights();
    }
    this.refreshUiLocale();
  }

  applyDynamicColorStyles(): void {
    if (!this.dynamicStyleEl) {
      this.dynamicStyleEl = document.createElement("style");
      this.dynamicStyleEl.id = "pdf-enhancer-dynamic-colors";
      document.head.appendChild(this.dynamicStyleEl);
    }

    const rules = this.settings.colors.map((c) => {
      const rgb = hexToRgbTriplet(c.hex);
      const safeIcon = c.icon.replace(/[^a-z0-9-]/gi, "");
      return `.callout[data-callout="pdf-${c.id}"] {\n  --callout-color: ${rgb};\n  --callout-icon: lucide-${safeIcon};\n}`;
    });

    this.dynamicStyleEl.textContent = rules.join("\n\n");
  }

  refreshUiLocale(): void {
    this.updateSyncStatusBar();
    this.updateStatusBar();
    const leaves = this.app.workspace.getLeavesOfType(
      VIEW_TYPE_PDF_ENHANCER_SIDEBAR
    );
    for (const leaf of leaves) {
      if (leaf.view instanceof PdfSidebarView) {
        leaf.view.render();
      }
    }
  }

  private updateSyncStatusBar(): void {
    if (!this.syncStatusBarEl) return;
    this.syncStatusBarEl.setText(
      this.settings.enableScrollSync ? t().statusSyncOn : t().statusSyncOff
    );
    this.syncStatusBarEl.toggleClass(
      "is-pen-active",
      this.settings.enableScrollSync
    );
  }

  private updateStatusBar(): void {
    if (!this.statusBarEl) return;
    const color = this.settings.colors.find((c) => c.id === this.penState.colorId);
    const label = color
      ? getColorDisplayName(color.id, color.name)
      : this.penState.colorId;
    const hex = color ? color.hex : "#ffd43b";
    const iconName = color?.icon ?? "highlighter";

    this.statusBarEl.empty();
    const iconSpan = this.statusBarEl.createSpan({ cls: "pdf-enhancer-status-icon" });
    iconSpan.style.color = hex;
    setIcon(iconSpan, iconName);

    const text = this.penState.enabled
      ? t().statusPenOn(label)
      : t().statusPenOff(label);
    this.statusBarEl.createSpan({ text });
    this.statusBarEl.toggleClass("is-pen-active", this.penState.enabled);
  }

  private registerBaseCommands(): void {
    this.addCommand({
      id: "open-pdf-sidebar",
      name: t().cmdOpenSidebar,
      callback: () => {
        void this.activateSidebar();
      },
    });

    this.addCommand({
      id: "toggle-scroll-sync",
      name: t().cmdToggleScrollSync,
      callback: async () => {
        this.settings.enableScrollSync = !this.settings.enableScrollSync;
        await this.saveSettings();
        this.updateSyncStatusBar();
        new Notice(
          this.settings.enableScrollSync ? t().noticeSyncOn : t().noticeSyncOff
        );
      },
    });

    this.addCommand({
      id: "toggle-highlighter-pen",
      name: t().cmdTogglePen,
      callback: () => {
        this.penState.enabled = !this.penState.enabled;
        this.updateStatusBar();
        const color = this.settings.colors.find((c) => c.id === this.penState.colorId);
        const label = color
          ? getColorDisplayName(color.id, color.name)
          : this.penState.colorId;
        new Notice(
          this.penState.enabled ? t().noticePenOn(label) : t().noticePenOff
        );
      },
    });
  }
}

function hexToRgbTriplet(hex: string): string {
  const cleaned = hex.replace("#", "").trim();
  const full =
    cleaned.length === 3
      ? cleaned
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : cleaned;
  const num = parseInt(full, 16);
  if (Number.isNaN(num) || full.length !== 6) {
    return "235, 179, 5";
  }
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `${r}, ${g}, ${b}`;
}

import { Notice, Plugin, TFile } from "obsidian";
import { AnnotationStore } from "./storage/AnnotationStore";
import { BacklinkIndex } from "./storage/BacklinkIndex";
import { DEFAULT_SETTINGS, PdfEnhancerSettings } from "./types/settings";
import { ActivePenState } from "./types/sync";
import { PdfEnhancerSettingTab } from "./ui/SettingsTab";

export default class PdfEnhancerPlugin extends Plugin {
  settings: PdfEnhancerSettings = DEFAULT_SETTINGS;
  store!: AnnotationStore;
  backlinkIndex!: BacklinkIndex;
  penState: ActivePenState = {
    enabled: false,
    colorId: DEFAULT_SETTINGS.defaultColorId,
  };

  async onload(): Promise<void> {
    await this.loadSettings();

    const pluginDir = this.manifest.dir ?? `.obsidian/plugins/${this.manifest.id}`;
    this.store = new AnnotationStore(this.app, pluginDir);
    await this.store.initialize();

    this.backlinkIndex = new BacklinkIndex(this.app);

    this.app.workspace.onLayoutReady(() => {
      this.backlinkIndex.rebuildAll();
    });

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
        new Notice(
          this.penState.enabled
            ? `PDF Enhancer: 高亮笔模式已开启 (${this.penState.colorId})`
            : "PDF Enhancer: 已退出高亮笔模式"
        );
      },
    });
  }
}

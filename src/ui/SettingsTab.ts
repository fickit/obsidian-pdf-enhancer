import { App, PluginSettingTab, Setting } from "obsidian";
import type PdfEnhancerPlugin from "../main";
import { ExportTemplateStyle } from "../types/settings";

export class PdfEnhancerSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: PdfEnhancerPlugin) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl("h2", { text: "PDF Enhancer 设置" });

    new Setting(containerEl)
      .setName("启用 PDF 单键快捷键")
      .setDesc("焦点在 PDF 阅读区时，支持按 1~5 快速高亮、H 默认色高亮、C 高亮并注释、Esc 退出高亮笔模式。")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.enableSingleKeyShortcuts)
          .onChange(async (value) => {
            this.plugin.settings.enableSingleKeyShortcuts = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("默认开启双向滚动同步")
      .setDesc("滚动 PDF 时自动平滑同步已打开的关联 Markdown 笔记位置（不抢占输入焦点）。")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.enableScrollSync)
          .onChange(async (value) => {
            this.plugin.settings.enableScrollSync = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("滚动同步防抖延迟 (ms)")
      .setDesc("PDF 滚动停止后多久触发 Markdown 跟随，建议 150 ~ 300ms。")
      .addSlider((slider) =>
        slider
          .setLimits(100, 500, 50)
          .setValue(this.plugin.settings.scrollSyncDebounceMs)
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.scrollSyncDebounceMs = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("主题卡片导出模板")
      .setDesc("批量打包高亮到 Markdown 笔记时使用的格式。")
      .addDropdown((dropdown) =>
        dropdown
          .addOption("callout", "Obsidian Callout（推荐）")
          .addOption("blockquote", "简洁引用块")
          .addOption("bullet", "无序列表")
          .setValue(this.plugin.settings.exportTemplate)
          .onChange(async (value) => {
            this.plugin.settings.exportTemplate = value as ExportTemplateStyle;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("新建主题卡片默认目录")
      .setDesc("留空则创建在库根目录，例如：Notes/Cards")
      .addText((text) =>
        text
          .setPlaceholder("Notes/Cards")
          .setValue(this.plugin.settings.defaultCardFolder)
          .onChange(async (value) => {
            this.plugin.settings.defaultCardFolder = value.trim();
            await this.plugin.saveSettings();
          })
      );
  }
}

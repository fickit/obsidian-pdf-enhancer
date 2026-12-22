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

    containerEl.createEl("h2", { text: "PDF Enhancer Settings" });

    new Setting(containerEl)
      .setName("Enable PDF single-key shortcuts")
      .setDesc("When focused inside a PDF viewer, press 1–5 to highlight, H for active pen color, C to highlight & comment, and Esc to exit pen mode.")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.enableSingleKeyShortcuts)
          .onChange(async (value) => {
            this.plugin.settings.enableSingleKeyShortcuts = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Enable bidirectional scroll sync by default")
      .setDesc("Smoothly sync open linked Markdown notes as you scroll through a PDF without stealing keyboard focus.")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.enableScrollSync)
          .onChange(async (value) => {
            this.plugin.settings.enableScrollSync = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Scroll sync debounce (ms)")
      .setDesc("Delay after scrolling stops before syncing open Markdown views (recommended: 150–300 ms).")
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
      .setName("Topic card export template")
      .setDesc("Markdown format used when packing highlights into notes.")
      .addDropdown((dropdown) =>
        dropdown
          .addOption("callout", "Color-coded Callout (Recommended)")
          .addOption("blockquote", "Clean Blockquote")
          .addOption("bullet", "Bullet List")
          .setValue(this.plugin.settings.exportTemplate)
          .onChange(async (value) => {
            this.plugin.settings.exportTemplate = value as ExportTemplateStyle;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Default folder for new topic cards")
      .setDesc("Leave blank to create new cards in the vault root (e.g., Notes/Cards).")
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

import { App, PluginSettingTab, Setting } from "obsidian";
import { LanguageSetting, t } from "../i18n";
import type PdfEnhancerPlugin from "../main";
import { ExportTemplateStyle } from "../types/settings";

export class PdfEnhancerSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: PdfEnhancerPlugin) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    const i18n = t();
    containerEl.empty();

    containerEl.createEl("h2", { text: i18n.settingsTitle });

    new Setting(containerEl)
      .setName(i18n.settingsLanguageName)
      .setDesc(i18n.settingsLanguageDesc)
      .addDropdown((dropdown) =>
        dropdown
          .addOption("en", i18n.settingsLanguageEn)
          .addOption("zh", i18n.settingsLanguageZh)
          .addOption("auto", i18n.settingsLanguageAuto)
          .setValue(this.plugin.settings.language)
          .onChange(async (value) => {
            this.plugin.settings.language = value as LanguageSetting;
            await this.plugin.saveSettings();
            this.plugin.applyLanguage();
            this.display();
          })
      );

    new Setting(containerEl)
      .setName(i18n.settingsSingleKeyName)
      .setDesc(i18n.settingsSingleKeyDesc)
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.enableSingleKeyShortcuts)
          .onChange(async (value) => {
            this.plugin.settings.enableSingleKeyShortcuts = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName(i18n.settingsScrollSyncName)
      .setDesc(i18n.settingsScrollSyncDesc)
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.enableScrollSync)
          .onChange(async (value) => {
            this.plugin.settings.enableScrollSync = value;
            await this.plugin.saveSettings();
            this.plugin.refreshUiLocale();
          })
      );

    new Setting(containerEl)
      .setName(i18n.settingsDebounceName)
      .setDesc(i18n.settingsDebounceDesc)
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
      .setName(i18n.settingsTemplateName)
      .setDesc(i18n.settingsTemplateDesc)
      .addDropdown((dropdown) =>
        dropdown
          .addOption("callout", i18n.settingsTemplateCallout)
          .addOption("blockquote", i18n.settingsTemplateBlockquote)
          .addOption("bullet", i18n.settingsTemplateBullet)
          .setValue(this.plugin.settings.exportTemplate)
          .onChange(async (value) => {
            this.plugin.settings.exportTemplate = value as ExportTemplateStyle;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName(i18n.settingsFolderName)
      .setDesc(i18n.settingsFolderDesc)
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

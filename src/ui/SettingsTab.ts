import { App, PluginSettingTab, Setting, setIcon } from "obsidian";
import { getColorDisplayName, LanguageSetting, t } from "../i18n";
import type PdfEnhancerPlugin from "../main";
import {
  AVAILABLE_ICONS,
  DEFAULT_COLORS,
  ExportTemplateStyle,
  SnapshotLocationMode,
} from "../types/settings";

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

    // Snapshot image storage location
    new Setting(containerEl)
      .setName(i18n.settingsSnapshotLocName)
      .setDesc(i18n.settingsSnapshotLocDesc)
      .addDropdown((dropdown) =>
        dropdown
          .addOption("obsidian", i18n.settingsSnapshotLocObsidian)
          .addOption("same-folder", i18n.settingsSnapshotLocSameFolder)
          .addOption("custom", i18n.settingsSnapshotLocCustom)
          .setValue(this.plugin.settings.snapshotLocationMode)
          .onChange(async (value) => {
            this.plugin.settings.snapshotLocationMode = value as SnapshotLocationMode;
            await this.plugin.saveSettings();
            this.display();
          })
      );

    if (this.plugin.settings.snapshotLocationMode === "custom") {
      new Setting(containerEl)
        .setName(i18n.settingsSnapshotCustomFolderName)
        .setDesc(i18n.settingsSnapshotCustomFolderDesc)
        .addText((text) =>
          text
            .setPlaceholder("Attachments/PDF")
            .setValue(this.plugin.settings.snapshotCustomFolder)
            .onChange(async (value) => {
              this.plugin.settings.snapshotCustomFolder = value.trim();
              await this.plugin.saveSettings();
            })
        );
    }

    // Highlight Colors & Icons customization
    containerEl.createEl("h3", { text: i18n.settingsColorsHeading });
    containerEl.createEl("p", {
      cls: "setting-item-description",
      text: i18n.settingsColorsDesc,
    });

    this.plugin.settings.colors.forEach((color) => {
      const setting = new Setting(containerEl)
        .setClass("pdf-enhancer-color-setting")
        .setName(i18n.settingsColorSlotLabel(color.shortcutKey));

      // Live preview badge inside setting name
      const previewDot = setting.nameEl.createSpan({
        cls: "pdf-enhancer-color-dot pdf-enhancer-setting-preview-dot",
      });
      const updatePreview = () => {
        previewDot.style.setProperty("--dot-color", color.hex);
        previewDot.empty();
        setIcon(previewDot, color.icon);
      };
      updatePreview();

      // Label text input
      setting.addText((text) =>
        text
          .setValue(getColorDisplayName(color.id, color.name))
          .onChange(async (value) => {
            const trimmed = value.trim();
            if (!trimmed) return;
            color.name = trimmed;
            await this.plugin.saveSettings();
            this.plugin.refreshAllColorsAndUi();
          })
      );

      // Color picker
      setting.addColorPicker((picker) =>
        picker.setValue(color.hex).onChange(async (value) => {
          color.hex = value;
          updatePreview();
          await this.plugin.saveSettings();
          this.plugin.refreshAllColorsAndUi();
        })
      );

      // Icon dropdown
      setting.addDropdown((dropdown) => {
        for (const ic of AVAILABLE_ICONS) {
          dropdown.addOption(ic.id, ic.label);
        }
        dropdown.setValue(color.icon).onChange(async (value) => {
          color.icon = value;
          updatePreview();
          await this.plugin.saveSettings();
          this.plugin.refreshAllColorsAndUi();
        });
      });
    });

    new Setting(containerEl).addButton((btn) =>
      btn.setButtonText(i18n.settingsResetColors).onClick(async () => {
        this.plugin.settings.colors = DEFAULT_COLORS.map((c) => ({ ...c }));
        await this.plugin.saveSettings();
        this.plugin.refreshAllColorsAndUi();
        this.display();
      })
    );
  }
}

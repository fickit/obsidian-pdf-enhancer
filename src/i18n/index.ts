import { moment } from "obsidian";
import { en, I18nDict } from "./en";
import { zh } from "./zh";

export type LanguageSetting = "en" | "zh" | "auto";
export type ResolvedLocale = "en" | "zh";

let currentLocale: ResolvedLocale = "en";

export function resolveLocale(setting: LanguageSetting): ResolvedLocale {
  if (setting === "en" || setting === "zh") {
    return setting;
  }
  const obsidianLocale = (moment.locale() || "en").toLowerCase();
  return obsidianLocale.startsWith("zh") ? "zh" : "en";
}

export function setLanguage(setting: LanguageSetting): ResolvedLocale {
  currentLocale = resolveLocale(setting);
  return currentLocale;
}

export function getLocale(): ResolvedLocale {
  return currentLocale;
}

export function t(): I18nDict {
  return currentLocale === "zh" ? zh : en;
}

/**
 * Returns the localized display name for built-in color slots while preserving
 * any custom user-renamed color label.
 */
export function getColorDisplayName(colorId: string, fallbackName: string): string {
  const dict = t();
  switch (colorId) {
    case "yellow":
      return dict.colorYellow;
    case "green":
      return dict.colorGreen;
    case "blue":
      return dict.colorBlue;
    case "pink":
      return dict.colorPink;
    case "purple":
      return dict.colorPurple;
    default:
      return fallbackName;
  }
}

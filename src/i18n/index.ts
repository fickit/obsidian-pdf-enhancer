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

const BUILTIN_DEFAULT_NAMES = new Set([
  "Key Point",
  "Insight",
  "Concept",
  "Question",
  "Quote",
  "重点",
  "观点",
  "概念",
  "存疑",
  "金句",
]);

/**
 * Returns the localized display name for built-in default color labels,
 * while preserving any custom user-edited label verbatim.
 */
export function getColorDisplayName(colorId: string, storedName: string): string {
  if (storedName && !BUILTIN_DEFAULT_NAMES.has(storedName)) {
    return storedName;
  }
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
      return storedName;
  }
}

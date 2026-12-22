import type { LanguageSetting } from "../i18n";

export interface HighlightColor {
  id: string;
  name: string;
  /** CSS hex or rgb color */
  hex: string;
  /** Shortcut digit 1-5 for quick single-key highlighting */
  shortcutKey: string;
  /** Obsidian Lucide icon name used in toolbar, sidebar, and exported callouts */
  icon: string;
}

export type ExportTemplateStyle = "callout" | "blockquote" | "bullet";

export type SnapshotLocationMode = "obsidian" | "same-folder" | "custom";

export const AVAILABLE_ICONS: Array<{ id: string; label: string }> = [
  { id: "star", label: "Star" },
  { id: "lightbulb", label: "Lightbulb" },
  { id: "book-open", label: "Book" },
  { id: "help-circle", label: "Question" },
  { id: "quote", label: "Quote" },
  { id: "bookmark", label: "Bookmark" },
  { id: "flame", label: "Flame" },
  { id: "heart", label: "Heart" },
  { id: "flag", label: "Flag" },
  { id: "check-circle", label: "Check" },
  { id: "alert-triangle", label: "Alert" },
  { id: "sparkles", label: "Sparkles" },
  { id: "tag", label: "Tag" },
  { id: "pin", label: "Pin" },
  { id: "pencil", label: "Pencil" },
  { id: "message-square", label: "Comment" },
  { id: "target", label: "Target" },
  { id: "zap", label: "Zap" },
];

export interface PdfEnhancerSettings {
  /** Interface language ("en" default, "zh" Simplified Chinese, or "auto") */
  language: LanguageSetting;
  colors: HighlightColor[];
  defaultColorId: string;
  /** Enable single-key shortcuts (1-5, H, C, Esc) when focused inside a PDF viewer */
  enableSingleKeyShortcuts: boolean;
  /** Enable PDF -> Markdown scroll sync by default */
  enableScrollSync: boolean;
  /** Debounce delay (ms) for PDF scroll sync */
  scrollSyncDebounceMs: number;
  /** Export format when packing highlights into Markdown cards */
  exportTemplate: ExportTemplateStyle;
  /** Default folder when creating a new topic card (empty = vault root) */
  defaultCardFolder: string;
  /** Where to save snapshot PNG attachments when packing into Markdown */
  snapshotLocationMode: SnapshotLocationMode;
  /** Custom folder path when snapshotLocationMode === "custom" */
  snapshotCustomFolder: string;
}

export const DEFAULT_COLORS: HighlightColor[] = [
  { id: "yellow", name: "Key Point", hex: "#ffd43b", shortcutKey: "1", icon: "star" },
  { id: "green", name: "Insight", hex: "#69db7c", shortcutKey: "2", icon: "lightbulb" },
  { id: "blue", name: "Concept", hex: "#74c0fc", shortcutKey: "3", icon: "book-open" },
  { id: "pink", name: "Question", hex: "#faa2c1", shortcutKey: "4", icon: "help-circle" },
  { id: "purple", name: "Quote", hex: "#b197fc", shortcutKey: "5", icon: "quote" },
];

export const DEFAULT_SETTINGS: PdfEnhancerSettings = {
  language: "en",
  colors: DEFAULT_COLORS,
  defaultColorId: "yellow",
  enableSingleKeyShortcuts: true,
  enableScrollSync: true,
  scrollSyncDebounceMs: 200,
  exportTemplate: "callout",
  defaultCardFolder: "",
  snapshotLocationMode: "obsidian",
  snapshotCustomFolder: "Attachments/PDF",
};

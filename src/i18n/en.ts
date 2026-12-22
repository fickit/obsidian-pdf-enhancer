export const en = {
  // Default color names
  colorYellow: "Key Point",
  colorGreen: "Insight",
  colorBlue: "Concept",
  colorPink: "Question",
  colorPurple: "Quote",

  // Ribbon & Commands
  ribbonOpenSidebar: "Open PDF Highlights & Comments Sidebar",
  cmdOpenSidebar: "Open PDF highlights & comments sidebar",
  cmdToggleScrollSync: "Toggle PDF ↔ Markdown scroll sync",
  cmdTogglePen: "Toggle continuous highlighter pen mode",
  cmdHighlightDefault: "Highlight selection with active pen color",
  cmdHighlightComment: "Highlight selection and add comment",
  cmdUndoHighlight: "Undo last highlight in active PDF",
  cmdTogglePenColor: (name: string, key: string) =>
    `Toggle highlighter pen: ${name} (${key})`,

  // Status bar
  statusSyncOn: "🔗 Sync: ON",
  statusSyncOff: "🔗 Sync: OFF",
  statusPenOn: (label: string) => `Pen: ${label} (ON)`,
  statusPenOff: (label: string) => `Pen: ${label}`,

  // Notices
  noticeSyncOn: "PDF Enhancer: Scroll sync ON",
  noticeSyncOff: "PDF Enhancer: Scroll sync OFF",
  noticePenOn: (label: string) =>
    `PDF Enhancer: Pen [${label}] ON (select text to highlight, Esc to exit)`,
  noticePenOff: "PDF Enhancer: Highlighter pen OFF",
  noticeUndo: "PDF Enhancer: Undid last highlight",
  noticeAreaSnapshotSaved: "PDF Enhancer: Area snapshot saved",
  noticeCommentSaved: "PDF Enhancer: Comment saved",
  noticeSnapshotSaved: "Snapshot saved.",
  noticeSnapshotFailed:
    "Snapshot failed: please wait for the PDF page to finish rendering.",
  noticeOpenPdfFirst: "Please open the corresponding PDF tab first.",
  noticeNoHighlightsToExport: "No highlights or comments in this PDF yet.",
  noticeExportedAll: (count: number, name: string) =>
    `Exported ${count} highlights to ${name}`,
  noticePackedExisting: (count: number, name: string) =>
    `Packed ${count} highlight${count > 1 ? "s" : ""} into "${name}"`,
  noticePackFailed: "Failed to pack highlights. See console for details.",
  noticeEnterCardTitle: "Please enter a card title.",
  noticeCreatedCard: (name: string) => `Created topic card "${name}"`,
  noticeCreateCardFailed: "Failed to create topic card. See console for details.",
  noticeLinkedNoteNotFound: "Linked note not found (it may have been deleted).",

  // Floating toolbar & quick popover
  toolbarColorTitle: (name: string, key: string) => `${name} (Key ${key})`,
  toolbarComment: "Comment",
  toolbarCommentTitle: "Highlight and add a comment (Key C)",
  toolbarSnapshot: "Snapshot",
  toolbarSnapshotTitle: "Highlight and capture a high-res canvas snapshot",
  popoverDelete: "Delete",
  popoverDeleteTitle: "Delete this highlight",
  popoverPlaceholder: "Add a comment... (Ctrl+Enter to save, Esc to close)",
  popoverSave: "Save",
  highlightNoteTooltip: (comment: string) => `Note: ${comment}`,

  // Sidebar View
  sidebarTitle: "PDF Highlights",
  sidebarEmptyTitle: "No Active PDF",
  sidebarEmptyDesc:
    "Open any PDF file and highlight text to see your highlights and comments here.",
  sidebarExportAll: "Export All",
  sidebarExportAllTitle: "Export all highlights and comments in this PDF to Markdown",
  sidebarSearchPlaceholder: "Search quotes or comments...",
  sidebarAllColors: "All Colors",
  sidebarFilterAll: "All",
  sidebarFilterUnpacked: "Unpacked",
  sidebarFilterCommented: "Commented",
  sidebarSelectedCount: (count: number) => `${count} selected`,
  sidebarSelectAll: "Select All",
  sidebarPackToCard: "Pack to Card",
  sidebarCancel: "Cancel",
  sidebarListEmptyNoHighlights:
    "Select text in the PDF (or press 1–5 / C) to create your first highlight.",
  sidebarListEmptyNoMatch: "No highlights match the current filter.",
  sidebarPackedBadge: (count: number) => `Packed · ${count}`,
  sidebarPackedBadgeTitle: (paths: string) =>
    `Packed into: ${paths} (click to jump)`,
  sidebarSnap: "Snap",
  sidebarResnap: "Resnap",
  sidebarSnapTitle: "Capture a crisp canvas snapshot for formulas or figures",
  sidebarEditQuote: "Edit",
  sidebarEditQuoteTitle: "Edit extracted text (supports Markdown & $LaTeX$)",
  sidebarPackSingle: "Pack",
  sidebarPackSingleTitle: "Pack into an existing note or new topic card",
  sidebarDeleteTitle: "Delete highlight",
  sidebarEditQuotePlaceholder:
    "Edit quote text — supports Markdown & $LaTeX$ (Ctrl+Enter to save)",
  sidebarSaveText: "Save Text",
  sidebarCommentPlaceholder:
    "Write your comment... (Ctrl+Enter to save & return to PDF, Esc to cancel)",
  sidebarCommentTooltip: "Click to edit comment (supports Markdown & $LaTeX$)",
  sidebarAddComment: "+ Add comment",

  // Pack Modal
  packModalTitle: "Pack Highlights into Topic Card",
  packModalSummary: (count: number, pages: string) =>
    `${count} highlight${count > 1 ? "s" : ""} selected (${pages})`,
  packTabExisting: "Append to Existing Note",
  packTabNew: "Create New Topic Card",
  packSearchNotesPlaceholder: "Search Markdown notes in vault...",
  packConfirmExisting: "Pack into Selected Note",
  packInsertPosition: "Insert position:",
  packAppendEnd: "Append to end of note (default)",
  packNoMatchingNotes: "No matching notes found. Try creating a new topic card.",
  packCardTitleLabel: "Card title",
  packCardTitlePlaceholder: "Enter topic card title...",
  packFolderLabel: "Folder (leave blank for vault root)",
  packFolderPlaceholder: "e.g., Notes/Cards",
  packCreateButton: "Create Topic Card",
  packDefaultCardSuffix: "Topic Card",
  packExportAllSuffix: "Annotations",
  markdownNotePrefix: "**Note**:",

  // Settings Tab
  settingsTitle: "PDF Enhancer Settings",
  settingsLanguageName: "Interface language",
  settingsLanguageDesc:
    "Choose the display language for PDF Enhancer (switches immediately).",
  settingsLanguageEn: "English (Default)",
  settingsLanguageZh: "简体中文",
  settingsLanguageAuto: "Auto (Follow Obsidian)",
  settingsSingleKeyName: "Enable PDF single-key shortcuts",
  settingsSingleKeyDesc:
    "When focused inside a PDF viewer, press 1–5 to highlight, H for active pen color, C to highlight & comment, and Esc to exit pen mode.",
  settingsScrollSyncName: "Enable bidirectional scroll sync by default",
  settingsScrollSyncDesc:
    "Smoothly sync open linked Markdown notes as you scroll through a PDF without stealing keyboard focus.",
  settingsDebounceName: "Scroll sync debounce (ms)",
  settingsDebounceDesc:
    "Delay after scrolling stops before syncing open Markdown views (recommended: 150–300 ms).",
  settingsTemplateName: "Topic card export template",
  settingsTemplateDesc: "Markdown format used when packing highlights into notes.",
  settingsTemplateCallout: "Color-coded Callout (Recommended)",
  settingsTemplateBlockquote: "Clean Blockquote",
  settingsTemplateBullet: "Bullet List",
  settingsFolderName: "Default folder for new topic cards",
  settingsFolderDesc:
    "Leave blank to create new cards in the vault root (e.g., Notes/Cards).",
  settingsSnapshotLocName: "Snapshot image storage location",
  settingsSnapshotLocDesc:
    "Choose where snapshot PNGs are saved when packing highlights into Markdown.",
  settingsSnapshotLocObsidian: "Follow Obsidian attachment settings (Default)",
  settingsSnapshotLocSameFolder: "Same folder as target Markdown note",
  settingsSnapshotLocCustom: "Custom folder",
  settingsSnapshotCustomFolderName: "Custom snapshot folder",
  settingsSnapshotCustomFolderDesc:
    "Vault-relative folder for snapshot PNGs (e.g., Attachments/PDF).",
  settingsColorsHeading: "Highlight Colors & Icons",
  settingsColorsDesc:
    "Customize label, color, and icon for each slot (1–5). Changes update PDF overlays, sidebar, toolbar, and Markdown callouts immediately.",
  settingsColorSlotLabel: (key: string) => `Slot ${key}`,
  settingsResetColors: "Reset colors & icons to defaults",
  noticeCrossPageSnapshotSaved: (pages: string) =>
    `PDF Enhancer: Stitched cross-page snapshot saved (${pages})`,
};

export type I18nDict = typeof en;

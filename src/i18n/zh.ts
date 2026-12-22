import type { I18nDict } from "./en";

export const zh: I18nDict = {
  // Default color names
  colorYellow: "重点",
  colorGreen: "观点",
  colorBlue: "概念",
  colorPink: "存疑",
  colorPurple: "金句",

  // Ribbon & Commands
  ribbonOpenSidebar: "打开 PDF 高亮与注释侧边栏",
  cmdOpenSidebar: "打开 PDF 高亮与注释侧边栏",
  cmdToggleScrollSync: "切换 PDF ↔ Markdown 双向滚动同步",
  cmdTogglePen: "切换连续高亮笔模式",
  cmdHighlightDefault: "使用当前高亮笔颜色标记选段",
  cmdHighlightComment: "高亮选段并添加注释",
  cmdUndoHighlight: "撤销当前 PDF 最近一次高亮",
  cmdTogglePenColor: (name: string, key: string) =>
    `切换高亮笔：${name} (${key})`,

  // Status bar
  statusSyncOn: "🔗 同步: 开",
  statusSyncOff: "🔗 同步: 关",
  statusPenOn: (label: string) => `高亮笔: ${label} (开)`,
  statusPenOff: (label: string) => `高亮笔: ${label}`,

  // Notices
  noticeSyncOn: "PDF Enhancer: 已开启双向滚动同步",
  noticeSyncOff: "PDF Enhancer: 已关闭双向滚动同步",
  noticePenOn: (label: string) =>
    `PDF Enhancer: 高亮笔 [${label}] 已开启（划词即标，按 Esc 退出）`,
  noticePenOff: "PDF Enhancer: 已退出高亮笔模式",
  noticeUndo: "PDF Enhancer: 已撤销最近一次高亮",
  noticeAreaSnapshotSaved: "PDF Enhancer: 已框选保存公式/图表区域快照",
  noticeCommentSaved: "PDF Enhancer: 注释已保存",
  noticeSnapshotSaved: "已保存选区高清快照",
  noticeSnapshotFailed: "截取失败：请确认该 PDF 页面已完成渲染",
  noticeOpenPdfFirst: "请先打开对应的 PDF 标签页",
  noticeNoHighlightsToExport: "当前 PDF 还没有任何高亮或注释",
  noticeExportedAll: (count: number, name: string) =>
    `已导出 ${count} 条高亮到 ${name}`,
  noticePackedExisting: (count: number, name: string) =>
    `已将 ${count} 条高亮归入「${name}」`,
  noticePackFailed: "归入笔记失败，请查看控制台日志",
  noticeEnterCardTitle: "请输入卡片标题",
  noticeCreatedCard: (name: string) => `已创建主题卡片「${name}」`,
  noticeCreateCardFailed: "创建卡片失败，请查看控制台日志",
  noticeLinkedNoteNotFound: "未找到已归档的目标笔记（可能已被删除）",

  // Floating toolbar & quick popover
  toolbarColorTitle: (name: string, key: string) => `${name} (快捷键 ${key})`,
  toolbarComment: "注释",
  toolbarCommentTitle: "高亮并添加注释 (快捷键 C)",
  toolbarSnapshot: "截图",
  toolbarSnapshotTitle: "高亮并保存高清公式/原文快照",
  popoverDelete: "删除",
  popoverDeleteTitle: "删除该高亮",
  popoverPlaceholder: "添加注释... (Ctrl+Enter 保存, Esc 关闭)",
  popoverSave: "保存",
  highlightNoteTooltip: (comment: string) => `批注: ${comment}`,

  // Sidebar View
  sidebarTitle: "PDF 高亮与注释",
  sidebarEmptyTitle: "未检测到打开的 PDF",
  sidebarEmptyDesc:
    "打开任意 PDF 文档并划词高亮，这里会自动展示你的所有高亮与注释。",
  sidebarExportAll: "导出全部",
  sidebarExportAllTitle: "将当前 PDF 所有高亮与注释导出为 Markdown",
  sidebarSearchPlaceholder: "搜索高亮原文或注释...",
  sidebarAllColors: "全部色",
  sidebarFilterAll: "全部",
  sidebarFilterUnpacked: "未归档",
  sidebarFilterCommented: "有注释",
  sidebarSelectedCount: (count: number) => `已选 ${count} 条`,
  sidebarSelectAll: "全选当前",
  sidebarPackToCard: "打包到卡片",
  sidebarCancel: "取消",
  sidebarListEmptyNoHighlights:
    "在 PDF 中划词高亮（或按 1~5 / C）即可添加到此处",
  sidebarListEmptyNoMatch: "当前筛选条件下没有匹配的高亮",
  sidebarPackedBadge: (count: number) => `已归档 · ${count}`,
  sidebarPackedBadgeTitle: (paths: string) =>
    `已归入：${paths}（点击跳转）`,
  sidebarSnap: "截图",
  sidebarResnap: "重截",
  sidebarSnapTitle: "从 PDF 画布截取高清原文/公式快照",
  sidebarEditQuote: "改文",
  sidebarEditQuoteTitle: "编辑摘录原文（支持 Markdown 与 $LaTeX$）",
  sidebarPackSingle: "打包",
  sidebarPackSingleTitle: "归入已有笔记或新建主题卡片",
  sidebarDeleteTitle: "删除该高亮",
  sidebarEditQuotePlaceholder:
    "编辑摘录原文，支持 Markdown 与 $LaTeX$ 公式 (Ctrl+Enter 保存)",
  sidebarSaveText: "保存原文",
  sidebarCommentPlaceholder:
    "写下你的思考与批注... (Ctrl+Enter 保存并返回 PDF, Esc 取消)",
  sidebarCommentTooltip: "点击编辑注释（支持 Markdown 与 $LaTeX$）",
  sidebarAddComment: "+ 添加注释",

  // Pack Modal
  packModalTitle: "打包高亮到主题卡片",
  packModalSummary: (count: number, pages: string) =>
    `已选 ${count} 条高亮（${pages}）`,
  packTabExisting: "归入已有笔记",
  packTabNew: "新建主题卡片",
  packSearchNotesPlaceholder: "搜索库内 Markdown 笔记...",
  packConfirmExisting: "归入选中笔记",
  packInsertPosition: "插入位置：",
  packAppendEnd: "追加到笔记末尾（默认）",
  packNoMatchingNotes: "没有匹配的笔记，可以切换到「新建主题卡片」",
  packCardTitleLabel: "卡片标题",
  packCardTitlePlaceholder: "输入主题卡片标题...",
  packFolderLabel: "存放目录（留空为库根目录）",
  packFolderPlaceholder: "例如：Notes/Cards",
  packCreateButton: "创建并写入卡片",
  packDefaultCardSuffix: "主题卡片",
  packExportAllSuffix: "批注汇总",
  markdownNotePrefix: "**批注**：",

  // Settings Tab
  settingsTitle: "PDF Enhancer 设置",
  settingsLanguageName: "界面语言 / Language",
  settingsLanguageDesc: "切换插件界面显示语言（立即生效）。",
  settingsLanguageEn: "English (Default)",
  settingsLanguageZh: "简体中文",
  settingsLanguageAuto: "跟随 Obsidian 系统语言",
  settingsSingleKeyName: "启用 PDF 单键快捷键",
  settingsSingleKeyDesc:
    "焦点在 PDF 阅读区时，支持按 1~5 快速高亮、H 默认色高亮、C 高亮并注释、Esc 退出高亮笔模式。",
  settingsScrollSyncName: "默认开启双向滚动同步",
  settingsScrollSyncDesc:
    "滚动 PDF 时自动平滑同步已打开的关联 Markdown 笔记位置（不抢占输入焦点）。",
  settingsDebounceName: "滚动同步防抖延迟 (ms)",
  settingsDebounceDesc:
    "PDF 滚动停止后多久触发 Markdown 跟随，建议 150 ~ 300ms。",
  settingsTemplateName: "主题卡片导出模板",
  settingsTemplateDesc: "批量打包高亮到 Markdown 笔记时使用的格式。",
  settingsTemplateCallout: "彩色图标 Callout（推荐）",
  settingsTemplateBlockquote: "简洁引用块",
  settingsTemplateBullet: "无序列表",
  settingsFolderName: "新建主题卡片默认目录",
  settingsFolderDesc: "留空则创建在库根目录，例如：Notes/Cards",
  settingsSnapshotLocName: "截图附件存储位置",
  settingsSnapshotLocDesc: "选择打包高亮到 Markdown 时，快照 PNG 图片的保存位置。",
  settingsSnapshotLocObsidian: "跟随 Obsidian 默认附件设置（默认）",
  settingsSnapshotLocSameFolder: "与目标 Markdown 笔记同目录",
  settingsSnapshotLocCustom: "指定自定义目录",
  settingsSnapshotCustomFolderName: "自定义截图目录",
  settingsSnapshotCustomFolderDesc: "相对于库根目录的路径（例如：Attachments/PDF）。",
  settingsColorsHeading: "高亮颜色与图标自定义",
  settingsColorsDesc:
    "自定义 1–5 号高亮笔的名称、颜色与图标。修改后立即联动更新 PDF 高亮、浮层、侧边栏、状态栏及 Markdown Callout。",
  settingsColorSlotLabel: (key: string) => `槽位 ${key}`,
  settingsResetColors: "恢复默认颜色与图标",
  noticeCrossPageSnapshotSaved: (pages: string) =>
    `PDF Enhancer: 已无缝拼接保存跨页快照 (${pages})`,
};

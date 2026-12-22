# PDF Enhancer 技术架构方案

[English](./ARCHITECTURE.md) | **简体中文**

## 1. 设计目标

`pdf-enhancer` 是面向 Obsidian 的两阶段 PDF 精读与知识沉淀插件，核心解决三个痛点：
1. **阅读与整理解耦**：读时轻量划词高亮 + 随手写注释，读后按主题批量打包进 Markdown 卡片，避免碎片文件爆炸。
2. **毫秒级双向联动**：PDF 滚动 ↔ Markdown 平滑跟随、左侧智能分列复用、精准定位与柔和原色淡出提示，绝不抢占输入焦点。
3. **高性能与零数据锁定**：打开 PDF 零全库扫描，沉淀知识 100% 原生 Markdown，卸载插件后链接与笔记完全可用。

---

## 2. 核心架构分层

```mermaid
flowchart TD
    subgraph UI["UI 交互层 (src/ui, src/shortcuts, src/i18n)"]
        Toolbar["SelectionToolbar 划词浮层"]
        Sidebar["SidebarView 伴生高亮侧边栏"]
        Shortcuts["ShortcutManager 高亮笔与单键快捷键"]
        PackModal["PackModal 批量打包/归档弹窗"]
        I18n["i18n 中英文即时切换"]
    end

    subgraph Engine["核心引擎层 (src/pdf, src/sync, src/export)"]
        Adapter["PdfViewerAdapter (隔离 Obsidian PDF.js 内部 API)"]
        Renderer["HighlightRenderer (归一化百分比覆盖层)"]
        Sync["BidirectionalSync (左侧分列跳转 + 防抖互锁滚动)"]
        Packer["CardPacker (彩色 Callout 模板 + 快照附件写入)"]
    end

    subgraph Data["三层存储底座 (src/storage)"]
        Store["AnnotationStore (按指纹分片 JSON + 快照存储)"]
        Index["BacklinkIndex (基于 metadataCache.links 的 O(1) 映射)"]
    end

    UI --> Engine
    Engine --> Data
```

---

## 3. 关键技术设计

### 3.1 三层存储与抗改名机制
1. **热数据层（Sidecar JSON + Snapshots）**：
   * 路径：`.obsidian/plugins/pdf-enhancer/store/<fingerprint>.json` 与 `snapshots/<hl-id>.png`
   * 使用 PDF.js 文档指纹 `documentFingerprint` 作为主键，配合 `path-index.json` 与 `vault.on('rename')` 实时追踪，改名移动不丢高亮。
   * 写入采用 300ms 防抖异步落盘，绝不修改原 PDF 文件。
2. **知识沉淀层（100% 原生 Markdown）**：
   * 打包到 Markdown 卡片时，将 `hl-id` 无痕嵌入页码链接参数中（`[[paper.pdf#page=12&hl=hl-a1b2c3|p.12]]`），渲染时仅显示 `p.12`，无多余可见块 ID。
   * `BacklinkIndex` 直接读取 Obsidian 原生 `metadataCache.getFileCache(file).links`（同时向下兼容旧版 `^hl-` 块 ID），零正则全库扫描实现 O(1) 行级定位。
3. **高清与跨页拼接快照**：
   * 直接从 PDF.js 已渲染的高清 `<canvas>` 裁剪切片，跨页框选（`extraRegions`）自动跳过页间缝隙垂直无缝拼接为单张 PNG；打包时按 `snapshotLocationMode`（跟随 Obsidian / 与笔记同目录 / 自定义目录）写入库内并以 `![[...]]` 嵌入。
4. **动态颜色与图标全链路联动**：
   * 动态注入 `<style id="pdf-enhancer-dynamic-colors">` 将每个自定义槽位的 RGB 与 Lucide 图标同步到 `.callout[data-callout="pdf-<id>"]`，并实时刷新已打开 PDF 的高亮层、侧边栏与状态栏。

### 3.2 跨缩放比的高亮坐标模型
* 坐标以 `.canvasWrapper` / `.textLayer`（padding-box，避开 `.page` 的 `9px` 透明边框偏移）为基准，归一化为 `[0, 1]` 百分比矩形 `NormalizedRect { x, y, width, height }`，天然适配任意缩放比例与矩形框选。

### 3.3 左侧分列复用与双向同步滚动
* 捕获阶段拦截 Markdown 内的 `.pdf` 内部链接点击：未打开时调用 `createLeafBySplit(sourceLeaf, "vertical", true)` 在左侧分列打开；已打开时直接复用该 PDF 视图并精准滚到目标高亮位置（视口上方 40%）。
* PDF → Markdown 滚动同步采用 200ms 防抖、650ms 互锁及 1.5s Markdown 打字/滚轮冷却期，绝不抢占输入焦点。

### 3.4 国际化（i18n）
* 零外部依赖的类型安全词典（`src/i18n/en.ts`、`src/i18n/zh.ts`），默认英文，支持在设置中即时切换 `English` / `简体中文` / `Auto`。

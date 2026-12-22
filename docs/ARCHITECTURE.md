# PDF Enhancer 技术架构方案

## 1. 设计目标

`pdf-enhancer` 是面向 Obsidian 的两阶段 PDF 精读与知识沉淀插件，核心解决三个痛点：
1. **阅读与整理解耦**：读时轻量划词高亮 + 随手写注释，读后按主题批量打包进 Markdown 卡片，避免碎片文件爆炸。
2. **毫秒级双向联动**：PDF 滚动 ↔ Markdown 平滑跟随、脉冲提示、不抢焦点，新标记自动定位。
3. **高性能与零数据锁定**：打开 PDF 零全库扫描，沉淀知识 100% 原生 Markdown，卸载插件后链接与笔记完全可用。

---

## 2. 核心架构分层

```mermaid
flowchart TD
    subgraph UI["UI 交互层 (src/ui & src/shortcuts)"]
        Toolbar["SelectionToolbar 划词浮层"]
        Sidebar["SidebarView 伴生高亮侧边栏"]
        Shortcuts["ShortcutManager 高亮笔与单键快捷键"]
        PackModal["PackModal 批量打包/归档弹窗"]
    end

    subgraph Engine["核心引擎层 (src/pdf & src/sync & src/export)"]
        Adapter["PdfViewerAdapter (隔离 Obsidian PDF.js 内部 API)"]
        Renderer["HighlightRenderer (归一化百分比覆盖层)"]
        Sync["BidirectionalSync (防抖视口检测 + 互锁滚动)"]
        Packer["CardPacker (模板渲染 + Markdown 写入)"]
    end

    subgraph Data["三层存储底座 (src/storage)"]
        Store["AnnotationStore (按指纹分片 JSON + 防抖落盘)"]
        Index["BacklinkIndex (基于 Obsidian metadataCache 块 ID 映射)"]
    end

    UI --> Engine
    Engine --> Data
```

---

## 3. 关键技术设计

### 3.1 三层存储与抗改名机制
1. **热数据层（Sidecar JSON）**：
   * 路径：`.obsidian/plugins/pdf-enhancer/store/<fingerprint>.json`
   * 使用 PDF.js 提供的文档指纹 `documentFingerprint` 作为主键，并维护一份轻量 `path-index.json`（`pdfPath -> fingerprint`）。
   * 监听 Obsidian `vault.on('rename')` 实时更新路径；即使在 Obsidian 外部重命名或移动 PDF，重新打开时仍可通过文档指纹自动恢复全部高亮与注释。
   * 写入采用 300ms 防抖异步落盘，绝不修改原 PDF 文件，避免闪屏与同步流量膨胀。
2. **知识沉淀层（100% 原生 Markdown）**：
   * 打包到 Markdown 卡片时，生成标准 Obsidian Callout / 列表块，并附带原生页码链接与原生块 ID：
     ```markdown
     > [!quote] [[paper.pdf#page=12|p.12]]
     > 原文摘录内容...
     >
     > **批注**：我的理解...
     ^hl-a1b2c3
     ```
   * **架构红利**：Obsidian 原生 `metadataCache.getFileCache(file).blocks` 会自动解析所有 `^hl-xxxxxx` 及其精确行号！我们无需自己写正则扫全库，直接即可构建 O(1) 的 `hl-id ↔ (mdPath, line)` 内存索引。
3. **外部导出层（按需触发）**：
   * V1 提供一键导出当前 PDF 全部高亮与注释为 Markdown；V2 按需引入 `pdf-lib` 手动写回 PDF 文件。

### 3.2 跨缩放比的高亮坐标模型
* 每条高亮在 PDF 页面上的区域使用**归一化百分比坐标** `NormalizedRect { x, y, width, height }`（取值范围 `[0, 1]`），同时保留文本选区文本内容 `text`。
* 渲染时直接以 CSS 百分比定位在 PDF 页面 Overlay 层，天然适配任意缩放比例（50% ~ 400%）与高分屏，且同一套数据模型可直接兼容后续的「矩形图表框选」。

### 3.3 双向同步滚动（防抖 + 互锁 + 不抢焦点）
* **范围可控**：通过 PDF 工具栏「🔗 同步跟随」开关控制，仅同步当前工作区**已打开**的关联 Markdown 视图（支持锁定单个目标笔记）。
* **PDF → Markdown**：监听 PDF 容器滚动（200ms 防抖），检测进入视口中心区的高亮 `id`，通过 `BacklinkIndex` 查到 `(mdPath, line)`，调用 CodeMirror `scrollIntoView` / 预览区 DOM `scrollIntoView` 平滑居中，并对目标行施加 1.2s CSS 脉冲动画，**不调用 `focus()`**。
* **互锁防回环**：任一侧触发程序化滚动时设置 500ms `syncLock`；检测到用户正在右侧编辑器打字时自动暂挂跟随。

### 3.4 快捷键与高亮笔系统
* **双层绑定**：所有命令注册为 Obsidian 原生 `Command`（用户可在设置中自由改键）；同时在 PDF 视图注册局部键盘监听支持高频单键（`1`~`5` 选色直标、`H` 默认色、`C` 高亮并注释、`Esc` 退出高亮笔模式）。
* **防误触守卫**：单键事件严格校验 `activeElement` 不属于 `INPUT` / `TEXTAREA` / `contentEditable` / CodeMirror 编辑器，确保绝不干扰输入。

### 3.5 Obsidian PDF.js 内部 API 隔离
* 所有涉及 Obsidian `PDFView` 内部结构（如 `viewer.child.pdfViewer`、页面容器挂载点）的访问全部收敛在 `src/pdf/PdfViewerAdapter.ts` 中，对外暴露类型安全的稳定接口与事件，最大程度降低 Obsidian 版本升级带来的维护成本。

---

## 4. 目录结构

```text
src/
├── main.ts                  # 插件主入口与模块装配
├── types/                   # 数据模型与配置类型
│   ├── annotation.ts        # 高亮、注释、归一化坐标、分片存储结构
│   ├── settings.ts          # 插件配置、高亮笔色板、输出模板
│   └── sync.ts              # 双向同步与反链索引类型
├── storage/                 # 存储与索引层
│   ├── AnnotationStore.ts   # 按 PDF 指纹分片的 JSON 存储
│   └── BacklinkIndex.ts     # 基于 metadataCache 的 hl-id 行级映射
├── pdf/                     # PDF 视图适配与渲染层
│   ├── PdfViewerAdapter.ts  # 隔离封装 Obsidian PDFView / PDF.js
│   ├── HighlightRenderer.ts # 覆盖层高亮渲染与交互
│   └── SelectionManager.ts  # 选区解析与连续高亮笔模式
├── shortcuts/               # 快捷键与高亮笔管理
│   └── ShortcutManager.ts
├── sync/                    # 双向滚动与精准跳转引擎
│   └── BidirectionalSync.ts
├── export/                  # 批量打包与 Markdown 导出
│   └── CardPacker.ts
├── ui/                      # 界面组件
│   ├── SidebarView.ts       # PDF 伴生高亮侧边栏
│   ├── SelectionToolbar.ts  # 划词选色浮层
│   ├── PackModal.ts         # 批量归入/建卡弹窗
│   └── SettingsTab.ts       # 设置页
└── utils/                   # 通用工具（ID 生成、防抖等）
```

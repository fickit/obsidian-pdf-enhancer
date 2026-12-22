<p align="center">
  <img src="./docs/assets/logo.svg" alt="PDF Enhancer Logo" width="110" />
</p>

<h1 align="center">PDF Enhancer for Obsidian</h1>

<p align="center">
  <strong>English</strong> | <a href="./README.zh-CN.md">简体中文</a> · <a href="./docs/assets/promo-video.mp4">Watch 30s Launch Promo (MP4)</a>
</p>

A fast, local-first **two-stage PDF reading, annotating, and knowledge synthesis workbench** built on top of Obsidian's native PDF viewer.

Instead of forcing every highlight into a separate note or dumping raw excerpts into a single endless file, **PDF Enhancer** separates **low-friction reading** from **thematic knowledge packing**—while keeping your PDFs and Markdown notes smoothly synchronized.

---

## Philosophy

1. **Zero-Friction Reading**: Highlight passages, crop formulas/figures, and jot down comments without leaving the PDF or cluttering your vault with fragmented files.
2. **N:1 Thematic Packing**: Highlights are discrete evidence; notes are synthesized themes. Select related highlights scattered across pages and pack them into an existing note (or under a specific heading) or a new topic card in one click.
3. **100% Native Markdown & Zero Lock-In**: Hot highlight coordinates stay out of your vault tree in lightweight per-PDF JSON shards, while packed knowledge lives as clean, standard Obsidian Markdown—fully readable even if the plugin is disabled.

---

## Key Features

### 1. Soft, Non-Destructive Highlighting & Semantic Categories
* Highlights are rendered as zoom-independent overlays directly over Obsidian's native PDF.js viewer—**your original PDF files are never modified**.
* Uses `mix-blend-mode: multiply` with soft opacity so black text and math formulas stay sharp in both Light and Dark themes.
* Five customizable semantic categories with unified **color + Lucide icon** styling across the floating toolbar, status bar, sidebar, and exported Markdown callouts (edit labels, hex colors, and choose from 18 Lucide icons in Settings—changes apply live everywhere):

| Key | Category | Color | Icon | Exported Callout |
| :---: | :--- | :--- | :--- | :--- |
| `1` | **Key Point** | Yellow (`#ffd43b`) | `star` | `[!pdf-yellow]` |
| `2` | **Insight** | Green (`#69db7c`) | `lightbulb` | `[!pdf-green]` |
| `3` | **Concept** | Blue (`#74c0fc`) | `book-open` | `[!pdf-blue]` |
| `4` | **Question** | Pink (`#faa2c1`) | `help-circle` | `[!pdf-pink]` |
| `5` | **Quote** | Purple (`#b197fc`) | `quote` | `[!pdf-purple]` |

### 2. Keyboard Highlighter Pen & Single-Key Shortcuts
Keep your hands on the keyboard while reading (automatically disabled whenever you are typing in an input, comment box, or Markdown editor):

| Shortcut | Action |
| :--- | :--- |
| `1` – `5` | Instantly highlight the current PDF selection with color 1–5 |
| `H` | Highlight selection with the active/default pen color |
| `C` or `Shift + H` | Highlight selection, open sidebar, and focus the comment box |
| `Alt + 1` – `5` | Toggle **Continuous Highlighter Pen Mode** (release mouse to highlight automatically) |
| `Alt + Drag` | Rectangular area crop for standalone LaTeX equations, diagrams, or tables |
| `Ctrl/Cmd + Z` | Undo the most recent highlight in the active PDF |
| `Esc` | Dismiss floating toolbar or exit Highlighter Pen Mode |
| `Ctrl/Cmd + Enter` | Save comment in sidebar and return focus directly to the PDF |

All core actions are also registered as native Obsidian commands and can be rebound in **Settings → Hotkeys**.

### 3. Companion Highlights & Comments Sidebar
* Click the **Highlighter** ribbon icon (or run `Open PDF highlights & comments sidebar`) to view all highlights and comments for the active PDF sorted by page and reading order.
* **Native Markdown & LaTeX Rendering**: Quotes and comments are rendered via Obsidian's `MarkdownRenderer`, so `$W^Q, W^K, W^V$` and display math render cleanly right in the sidebar.
* **Inline Quote & Comment Editing**: Click **Edit** on any card to fix missing PDF math glyphs or refine quotes, or click any comment to edit inline.
* **Instant Filtering**: Filter by keyword, color category, or status (`All`, `Unpacked`, `Commented`).

![Quick Highlighting, Keyboard Shortcuts & Sidebar Comments](./docs/assets/demo-highlight-comment.webp)

### 4. High-Res & Cross-Page Formula / Figure Snapshots
* PDFs with vector equations or missing font Unicode mappings can lose math symbols when copied as text.
* Capture crisp, HiDPI PNG snapshots directly from PDF.js's `<canvas>`:
  * Click **Snapshot** on the selection floating toolbar,
  * Click **Snap / Resnap** on any existing sidebar card, or
  * Hold **`Alt + Drag`** on any PDF page to crop standalone equations, charts, or tables.
* **Seamless Cross-Page Stitching**: Dragging `Alt + Drag` across a page break (e.g., bottom of page 53 to top of page 54) automatically crops each page, strips the dark page gap, and stitches them vertically into a single seamless PNG (`p.53–54`).
* **Configurable Attachment Location**: Choose where packed snapshot PNGs are saved in Settings—**Follow Obsidian attachment settings**, **Same folder as target Markdown note**, or a **Custom folder** (e.g., `Attachments/PDF`).

![Cross-Page Alt+Drag Seamless Snapshot Stitching](./docs/assets/demo-crosspage-crop.webp)

### 5. Batch Packing into Native Markdown Topic Cards
* Check any number of highlights across different pages in the sidebar and click **Pack to Card**:
  * **Append to Existing Note**: Search vault notes and append to the end or directly under any chosen `# / ## / ###` heading.
  * **Create New Topic Card**: Generate a new note with clean YAML frontmatter (`source`, `created`, `tags`).
* Choose between **Color-coded Callout** (default), **Clean Blockquote**, or **Bullet List** in settings, and switch the plugin interface live between **English**, **简体中文**, or **Auto (Follow Obsidian)**.
* Highlight IDs are embedded cleanly inside the page link (`[[paper.pdf#page=53&hl=hl-xxxxxxxx|p.53]]`)—rendering as just `p.53` with zero visible block-ID clutter.

### 6. Smooth Left-Split Navigation & Bidirectional Scroll Sync
* **Smart Left-Split PDF Opening**: Clicking any `p.N` link in a Markdown note opens the PDF in a **left vertical split** without replacing your note. Clicking subsequent links reuses the same left PDF pane and glides smoothly to the exact highlight position (no duplicate tabs).
* **Exact Highlight Positioning & Soft Visual Cue**: Jumping between sidebar, Markdown, and PDF scrolls directly to the highlight's vertical position (~40% from viewport top) and gently deepens the highlight's own color before fading back out—no jarring blinking or outlines.
* **Bidirectional Scroll Sync**: Toggle `🔗 Sync: ON/OFF` from the status bar. Scrolling a PDF smoothly syncs open linked Markdown notes to the matching callout without stealing keyboard focus, backed by debouncing, mutual scroll locks, and typing-cooldown guards.

![Color-Coded Callouts & Smooth Left-Split Bidirectional Sync](./docs/assets/demo-pack-sync.webp)

---

## Usage Workflow

1. **Open a PDF** in Obsidian and click the **Highlighter** ribbon icon to open the right sidebar.
2. **Read & Collect**:
   * Select text and pick a color from the floating toolbar (or press `1`–`5` / `H`).
   * Press `C` to highlight and immediately type a comment (`Ctrl+Enter` saves and returns focus to the PDF).
   * Hold `Alt + Drag` over equations or charts to save high-res snapshots.
   * For heavy reading sessions, press `Alt + 1` (or click the status bar **Pen** pill) to enter continuous pen mode.
3. **Organize & Synthesize**:
   * In the sidebar, filter by `Unpacked` or by color, check related highlights across pages, and click **Pack to Card**.
   * Pick an existing note + heading or create a new topic card.
4. **Review with Bidirectional Sync**:
   * Click any `p.N` link inside your packed callouts—the PDF opens cleanly on the left and glides straight to the exact highlight.
   * Scroll the PDF with `🔗 Sync: ON` to keep your Markdown note aligned automatically.

---

## Architecture & Storage

* **Hot Annotation Store**: Stored per PDF under `.obsidian/plugins/pdf-enhancer/store/<fingerprint>.json` using PDF.js's `documentFingerprint` plus vault `rename` tracking—instant loading with zero vault-wide scanning, and highlights survive file renames/moves.
* **O(1) Backlink Index**: Powered directly by Obsidian's native `metadataCache.links` (no regex file scanning).
* **Knowledge Layer**: 100% standard Obsidian Markdown notes and native image attachments.

For detailed technical design, see [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md).

---

## Installation & Development

### Requirements
* Node.js 18+
* Obsidian 1.6.0+

### Build from Source

```bash
npm install
npm run dev       # Watch mode (compiles main.js on change)
npm run typecheck # Run TypeScript strict type-checking
npm run build     # Type-check + minified production bundle
```

To install manually in any Obsidian vault, copy `main.js`, `manifest.json`, and `styles.css` into:

```text
<your-vault>/.obsidian/plugins/pdf-enhancer/
```

Then enable **PDF Enhancer** under **Settings → Community plugins**.

> **Local Testing Tip**: If a `test-vault/` directory exists in the repository root, `esbuild.config.mjs` automatically copies `main.js`, `manifest.json`, and `styles.css` into `test-vault/.obsidian/plugins/pdf-enhancer/` after every build.

---

## License

MIT

# PDF Enhancer Technical Architecture

**English** | [简体中文](./ARCHITECTURE.zh-CN.md)

## 1. Design Goals

`pdf-enhancer` is a two-stage PDF reading and knowledge synthesis plugin for Obsidian designed around three core principles:
1. **Decouple Reading from Organizing**: Fast, low-friction highlighting, formula cropping, and inline commenting while reading; N:1 batch packing into thematic Markdown cards afterward.
2. **Smooth Bidirectional Sync**: Left-split PDF opening with pane reuse, exact highlight scrolling, soft self-colored fade cues, and focus-safe debounced scroll sync.
3. **High Performance & Zero Lock-In**: Zero vault-wide scanning on PDF open, 100% native Markdown output, and full readability even if the plugin is disabled.

---

## 2. Layered Architecture

```mermaid
flowchart TD
    subgraph UI["UI & Interaction Layer (src/ui, src/shortcuts, src/i18n)"]
        Toolbar["SelectionToolbar (Floating color & snapshot bar)"]
        Sidebar["SidebarView (Companion highlights & comments panel)"]
        Shortcuts["ShortcutManager (Highlighter pen & single-key shortcuts)"]
        PackModal["PackModal (Batch pack to existing note or new card)"]
        I18n["i18n (Live English / Chinese switching)"]
    end

    subgraph Engine["Core Engine Layer (src/pdf, src/sync, src/export)"]
        Adapter["PdfViewerAdapter (Isolates Obsidian PDF.js internals)"]
        Renderer["HighlightRenderer (Zoom-independent normalized overlays)"]
        Sync["BidirectionalSync (Left-split navigation + debounced scroll sync)"]
        Packer["CardPacker (Color-coded callouts + snapshot attachments)"]
    end

    subgraph Data["Three-Layer Storage (src/storage)"]
        Store["AnnotationStore (Per-PDF fingerprint JSON + snapshots)"]
        Index["BacklinkIndex (O(1) mapping via metadataCache.links)"]
    end

    UI --> Engine
    Engine --> Data
```

---

## 3. Key Technical Decisions

### 3.1 Three-Layer Storage & Rename Resilience
1. **Hot Store (Sidecar JSON + Snapshots)**:
   * Stored under `.obsidian/plugins/pdf-enhancer/store/<fingerprint>.json` and `snapshots/<hl-id>.png`.
   * Keyed by PDF.js `documentFingerprint` alongside a lightweight `path-index.json` updated on `vault.on('rename')`, so highlights survive file renames and moves.
   * Uses 300ms debounced async writes and never touches the original PDF binary.
2. **Knowledge Layer (100% Native Markdown)**:
   * Highlight IDs are embedded cleanly inside the PDF link hash (`[[paper.pdf#page=12&hl=hl-a1b2c3|p.12]]`), rendering solely as `p.12` with no visible block-ID clutter.
   * `BacklinkIndex` reads Obsidian's native `metadataCache.getFileCache(file).links` (with legacy `^hl-` block ID fallback) for O(1) line-level lookup without scanning files.
3. **High-Res & Cross-Page Canvas Snapshots**:
   * Crops directly from PDF.js's HiDPI `<canvas>` and stitches multi-page `extraRegions` vertically without page gaps into a single PNG. On pack, saves PNGs according to `snapshotLocationMode` (`obsidian` / `same-folder` / `custom`) so exported Markdown notes are completely self-contained.
4. **Dynamic Color & Icon Sync**:
   * Injects a managed `<style id="pdf-enhancer-dynamic-colors">` element mapping each customizable slot's RGB and Lucide icon to `.callout[data-callout="pdf-<id>"]`, while live-refreshing open PDF overlays, sidebar cards, and status bar.

### 3.2 Zoom-Independent Coordinate Model
* Selection and area rectangles are normalized to `[0, 1]` relative to `.canvasWrapper` / `.textLayer` (the padding-box, avoiding PDF.js's 9px transparent `.page` border offset), ensuring pixel-accurate alignment at any zoom level.

### 3.3 Left-Split Reuse & Focus-Safe Scroll Sync
* Capture-phase click interception on `.pdf` internal links inside Markdown views opens unopened PDFs via `createLeafBySplit(sourceLeaf, "vertical", true)` (left split) and reuses existing PDF panes on subsequent clicks without duplicating tabs.
* PDF → Markdown scroll sync combines 200ms debouncing, a 650ms mutual sync lock, and a 1.5s Markdown typing/wheeling cooldown so it never fights the user or steals focus.

### 3.4 Internationalization (i18n)
* Zero-dependency, type-safe locale dictionaries (`src/i18n/en.ts`, `src/i18n/zh.ts`) with English as default and live switching between `English`, `简体中文`, and `Auto (Follow Obsidian)`.

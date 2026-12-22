import { Notice, WorkspaceLeaf } from "obsidian";
import { t } from "../i18n";
import type PdfEnhancerPlugin from "../main";
import {
  PageHighlightRegion,
  PdfAnnotationDocument,
  PdfHighlight,
} from "../types/annotation";
import { SelectionToolbar } from "../ui/SelectionToolbar";
import { generateHighlightId } from "../utils/id";
import { HighlightRenderer } from "./HighlightRenderer";
import { PdfViewerAdapter } from "./PdfViewerAdapter";

/**
 * Manages highlighting, continuous highlighter pen mode, overlay rendering,
 * and quick commenting for a single open PDF WorkspaceLeaf.
 */
export class PdfLeafController {
  readonly adapter: PdfViewerAdapter;
  readonly renderer: HighlightRenderer;
  private doc: PdfAnnotationDocument | null = null;
  private fingerprint: string | null = null;
  private undoStack: string[] = [];
  private cleanupFns: Array<() => void> = [];
  private disposed = false;

  constructor(
    public readonly leaf: WorkspaceLeaf,
    private readonly plugin: PdfEnhancerPlugin,
    private readonly toolbar: SelectionToolbar
  ) {
    this.adapter = new PdfViewerAdapter(leaf);
    this.renderer = new HighlightRenderer(
      this.adapter,
      () => this.plugin.settings.colors,
      (highlight, evt) => this.handleHighlightClick(highlight, evt)
    );
  }

  get currentFingerprint(): string | null {
    return this.fingerprint;
  }

  async initialize(): Promise<void> {
    const file = this.adapter.file;
    if (!file) return;

    const fp = await this.adapter.getFingerprint();
    if (this.disposed || !fp) return;

    this.fingerprint = fp;
    this.doc = await this.plugin.store.loadDocument(fp, file.path);
    if (this.disposed) return;

    // Render overlays on currently visible pages & whenever PDF.js re-renders a page
    this.renderer.renderAllVisiblePages(this.doc.highlights);
    this.plugin.bidirectionalSync.attachToController(this);
    this.plugin.notifyPdfControllerReady(this);

    const offPageRender = this.adapter.onPageRendered(({ pageNumber, pageEl }) => {
      if (!this.doc) return;
      const pageHighlights = this.doc.highlights.filter(
        (h) =>
          h.page === pageNumber ||
          Boolean(h.extraRegions?.some((r) => r.page === pageNumber))
      );
      this.renderer.renderPage(pageEl, pageHighlights, pageNumber);
    });
    this.cleanupFns.push(offPageRender);

    // Re-render whenever store updates this document
    const offStore = this.plugin.store.onChange((changedFp) => {
      if (changedFp === this.fingerprint && this.doc) {
        this.renderer.renderAllVisiblePages(this.doc.highlights);
      }
    });
    this.cleanupFns.push(offStore);

    // Listen for mouseup inside PDF view to trigger pen mode or floating selection toolbar
    const onMouseUp = (evt: MouseEvent) => {
      // Ignore clicks inside our own highlight rects
      const target = evt.target as HTMLElement | null;
      if (target?.closest(".pdf-enhancer-highlight-rect")) return;

      // Let browser finalize selection state before reading
      requestAnimationFrame(() => {
        if (this.disposed) return;
        const capture = this.adapter.captureSelection();
        if (!capture) return;

        if (this.plugin.penState.enabled) {
          this.createHighlightFromCapture(
            capture.page,
            capture.text,
            capture.rects,
            this.plugin.penState.colorId,
            false,
            capture.clientRect
          );
          return;
        }

        this.toolbar.showForSelection(
          capture.clientRect,
          this.plugin.settings.colors,
          this.plugin.penState.colorId,
          {
            onPickColor: (colorId) => {
              this.plugin.penState.colorId = colorId;
              this.createHighlightFromCapture(
                capture.page,
                capture.text,
                capture.rects,
                colorId,
                false,
                capture.clientRect
              );
            },
            onHighlightAndComment: (colorId) => {
              this.createHighlightFromCapture(
                capture.page,
                capture.text,
                capture.rects,
                colorId,
                true,
                capture.clientRect
              );
            },
            onHighlightWithSnapshot: (colorId) => {
              void this.createHighlightFromCapture(
                capture.page,
                capture.text,
                capture.rects,
                colorId,
                false,
                capture.clientRect,
                true
              );
            },
          }
        );
      });
    };

    this.adapter.containerEl.addEventListener("mouseup", onMouseUp);
    this.cleanupFns.push(() =>
      this.adapter.containerEl.removeEventListener("mouseup", onMouseUp)
    );

    // Alt + Drag rectangular area crop for standalone LaTeX equations & figures
    this.setupAreaCropListener();
  }

  /**
   * Highlights the current text selection in this PDF view (triggered by keyboard shortcuts).
   */
  highlightCurrentSelection(colorId: string, openComment: boolean): boolean {
    if (!this.fingerprint || !this.doc) return false;
    const capture = this.adapter.captureSelection();
    if (!capture) return false;

    this.toolbar.hide();
    this.createHighlightFromCapture(
      capture.page,
      capture.text,
      capture.rects,
      colorId,
      openComment,
      capture.clientRect
    );
    return true;
  }

  undoLastHighlight(): boolean {
    if (!this.fingerprint || this.undoStack.length === 0) return false;
    const lastId = this.undoStack.pop()!;
    const removed = this.plugin.store.removeHighlight(this.fingerprint, lastId);
    if (removed) {
      new Notice(t().noticeUndo);
    }
    return removed;
  }

  rerenderHighlights(): void {
    if (this.doc) {
      this.renderer.renderAllVisiblePages(this.doc.highlights);
    }
  }

  destroy(): void {
    this.disposed = true;
    this.plugin.bidirectionalSync.detachFromController(this);
    for (const fn of this.cleanupFns) {
      fn();
    }
    this.cleanupFns = [];
    this.renderer.clearAll();
    this.adapter.destroy();
  }

  private setupAreaCropListener(): void {
    const container = this.adapter.containerEl;

    const onMouseDown = (startEvt: MouseEvent) => {
      if (!startEvt.altKey || startEvt.button !== 0) return;
      const target = startEvt.target as HTMLElement | null;
      const pageEl = target?.closest<HTMLElement>(".page[data-page-number]");
      if (!pageEl) return;

      startEvt.preventDefault();
      startEvt.stopPropagation();

      const startX = startEvt.clientX;
      const startY = startEvt.clientY;

      const box = document.createElement("div");
      box.className = "pdf-enhancer-crop-box";
      box.style.left = `${startX}px`;
      box.style.top = `${startY}px`;
      box.style.width = "0px";
      box.style.height = "0px";
      document.body.appendChild(box);

      const onMove = (moveEvt: MouseEvent) => {
        const left = Math.min(startX, moveEvt.clientX);
        const top = Math.min(startY, moveEvt.clientY);
        const width = Math.abs(moveEvt.clientX - startX);
        const height = Math.abs(moveEvt.clientY - startY);
        box.style.left = `${left}px`;
        box.style.top = `${top}px`;
        box.style.width = `${width}px`;
        box.style.height = `${height}px`;
      };

      const onUp = (upEvt: MouseEvent) => {
        window.removeEventListener("mousemove", onMove, true);
        window.removeEventListener("mouseup", onUp, true);
        box.remove();

        const dragLeft = Math.min(startX, upEvt.clientX);
        const dragTop = Math.min(startY, upEvt.clientY);
        const dragRight = Math.max(startX, upEvt.clientX);
        const dragBottom = Math.max(startY, upEvt.clientY);
        if (dragRight - dragLeft < 12 || dragBottom - dragTop < 12) return;

        // Collect intersections across ALL visible pages (supports cross-page crops!)
        const regions: PageHighlightRegion[] = [];
        for (const { pageNumber, pageEl: pEl } of this.adapter.getRenderedPages()) {
          const contentEl =
            pEl.querySelector<HTMLElement>(".canvasWrapper") ??
            pEl.querySelector<HTMLElement>(".textLayer") ??
            pEl;
          const cr = contentEl.getBoundingClientRect();
          if (cr.width <= 0 || cr.height <= 0) continue;

          const interLeft = Math.max(dragLeft, cr.left);
          const interTop = Math.max(dragTop, cr.top);
          const interRight = Math.min(dragRight, cr.right);
          const interBottom = Math.min(dragBottom, cr.bottom);
          if (interRight - interLeft < 6 || interBottom - interTop < 6) continue;

          const normX = Math.max(0, Math.min(1, (interLeft - cr.left) / cr.width));
          const normY = Math.max(0, Math.min(1, (interTop - cr.top) / cr.height));
          const normW = Math.min(1 - normX, (interRight - interLeft) / cr.width);
          const normH = Math.min(1 - normY, (interBottom - interTop) / cr.height);

          regions.push({
            page: pageNumber,
            rects: [{ x: normX, y: normY, width: normW, height: normH }],
          });
        }

        if (regions.length === 0) return;
        regions.sort((a, b) => a.page - b.page);

        void this.createAreaHighlight(regions, this.plugin.penState.colorId);
      };

      window.addEventListener("mousemove", onMove, true);
      window.addEventListener("mouseup", onUp, true);
    };

    container.addEventListener("mousedown", onMouseDown, true);
    this.cleanupFns.push(() =>
      container.removeEventListener("mousedown", onMouseDown, true)
    );
  }

  private async createAreaHighlight(
    regions: PageHighlightRegion[],
    colorId: string
  ): Promise<void> {
    if (!this.fingerprint || regions.length === 0) return;

    const id = generateHighlightId();
    const png = await this.adapter.captureMultiPageSnapshot(regions);
    let snapshotPath: string | undefined;
    if (png) {
      snapshotPath = await this.plugin.store.saveSnapshot(id, png);
    }

    const [primary, ...extra] = regions;
    const now = Date.now();
    const highlight: PdfHighlight = {
      id,
      page: primary.page,
      kind: "area",
      colorId,
      text: "",
      comment: "",
      rects: primary.rects,
      extraRegions: extra.length > 0 ? extra : undefined,
      snapshotPath,
      packedInto: [],
      createdAt: now,
      updatedAt: now,
    };

    this.plugin.store.addHighlight(this.fingerprint, highlight);
    this.undoStack.push(highlight.id);
    this.renderer.setActiveHighlight(highlight.id);
    this.renderer.flashHighlight(highlight.id);
    void this.plugin.focusHighlightInSidebar(highlight.id, false);

    if (extra.length > 0) {
      const lastPage = extra[extra.length - 1].page;
      new Notice(t().noticeCrossPageSnapshotSaved(`p.${primary.page}–${lastPage}`));
    } else {
      new Notice(t().noticeAreaSnapshotSaved);
    }
  }

  private async createHighlightFromCapture(
    page: number,
    text: string,
    rects: PdfHighlight["rects"],
    colorId: string,
    openComment: boolean,
    anchorRect: DOMRect,
    captureSnapshot = false
  ): Promise<void> {
    if (!this.fingerprint) return;

    const id = generateHighlightId();
    let snapshotPath: string | undefined;
    if (captureSnapshot) {
      const png = await this.adapter.captureRegionSnapshot(page, rects);
      if (png) {
        snapshotPath = await this.plugin.store.saveSnapshot(id, png);
      }
    }

    const now = Date.now();
    const highlight: PdfHighlight = {
      id,
      page,
      kind: "text",
      colorId,
      text,
      comment: "",
      rects,
      snapshotPath,
      packedInto: [],
      createdAt: now,
      updatedAt: now,
    };

    this.plugin.store.addHighlight(this.fingerprint, highlight);
    this.undoStack.push(highlight.id);
    this.adapter.clearSelection();
    this.renderer.setActiveHighlight(highlight.id);
    this.renderer.flashHighlight(highlight.id);

    if (openComment) {
      // Open sidebar and immediately focus inline comment box (seamless keyboard loop)
      void this.plugin.focusHighlightInSidebar(highlight.id, true);
    } else {
      this.plugin.focusHighlightInSidebarIfOpen(highlight.id);
    }
  }

  private handleHighlightClick(highlight: PdfHighlight, evt: MouseEvent): void {
    this.plugin.focusHighlightInSidebarIfOpen(highlight.id);

    // Sync any currently open Markdown note containing this highlight
    this.plugin.bidirectionalSync.syncOpenMarkdownToHighlight(highlight.id);

    // Ctrl/Cmd + Click directly jumps to the packed Markdown card
    if ((evt.ctrlKey || evt.metaKey) && highlight.packedInto.length > 0) {
      void this.plugin.bidirectionalSync.jumpToMarkdownForHighlight(
        highlight.id,
        highlight.packedInto
      );
      return;
    }

    const target = evt.currentTarget as HTMLElement | null;
    const rect = target?.getBoundingClientRect() ?? new DOMRect(evt.clientX, evt.clientY, 1, 1);
    this.openHighlightPopover(highlight, rect, false);
  }

  private openHighlightPopover(
    highlight: PdfHighlight,
    anchorRect: DOMRect,
    autoFocusComment: boolean
  ): void {
    if (!this.fingerprint) return;
    const fp = this.fingerprint;

    this.toolbar.showForHighlight(
      highlight,
      anchorRect,
      this.plugin.settings.colors,
      {
        onChangeColor: (id, colorId) => {
          this.plugin.store.updateHighlight(fp, id, { colorId });
        },
        onSaveComment: (id, comment) => {
          this.plugin.store.updateHighlight(fp, id, { comment });
          new Notice(t().noticeCommentSaved);
        },
        onDelete: (id) => {
          this.plugin.store.removeHighlight(fp, id);
          this.renderer.setActiveHighlight(null);
        },
      },
      autoFocusComment
    );
  }
}

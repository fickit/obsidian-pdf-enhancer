import { TFile, WorkspaceLeaf } from "obsidian";
import { NormalizedRect } from "../types/annotation";

/**
 * Defensive typings for Obsidian's internal PDFView / PDF.js wrapper.
 * All access to private internals is strictly isolated inside this file.
 */
interface PdfJsEventBus {
  on: (eventName: string, listener: (evt: Record<string, unknown>) => void) => void;
  off: (eventName: string, listener: (evt: Record<string, unknown>) => void) => void;
}

interface PdfJsDocument {
  fingerprints?: Array<string | null>;
  fingerprint?: string;
  numPages?: number;
}

interface PdfJsViewer {
  pdfDocument?: PdfJsDocument | null;
  eventBus?: PdfJsEventBus;
  container?: HTMLElement;
  currentPageNumber?: number;
  scrollPageIntoView?: (params: { pageNumber: number }) => void;
}

interface InternalPdfView {
  getViewType(): string;
  file?: TFile | null;
  containerEl: HTMLElement;
  viewer?: {
    child?: {
      pdfViewer?: PdfJsViewer;
      pdfLoadingTask?: { promise?: Promise<PdfJsDocument> };
    };
  };
}

export interface PdfSelectionCapture {
  page: number;
  text: string;
  rects: NormalizedRect[];
  /** Bounding rect in viewport coordinates for positioning floating toolbar */
  clientRect: DOMRect;
}

export interface PdfPageRenderInfo {
  pageNumber: number;
  pageEl: HTMLElement;
}

/**
 * Isolates all interactions with Obsidian's native PDFView and PDF.js.
 */
export class PdfViewerAdapter {
  private readonly view: InternalPdfView;
  private pageRenderCallbacks = new Set<(info: PdfPageRenderInfo) => void>();
  private cleanupFns: Array<() => void> = [];
  private attached = false;

  constructor(public readonly leaf: WorkspaceLeaf) {
    this.view = leaf.view as unknown as InternalPdfView;
  }

  static isPdfLeaf(leaf: WorkspaceLeaf | null | undefined): leaf is WorkspaceLeaf {
    if (!leaf?.view) return false;
    return leaf.view.getViewType() === "pdf";
  }

  get file(): TFile | null {
    return this.view.file ?? null;
  }

  get containerEl(): HTMLElement {
    return this.view.containerEl;
  }

  private getPdfViewer(): PdfJsViewer | undefined {
    return this.view.viewer?.child?.pdfViewer;
  }

  getScrollContainer(): HTMLElement | null {
    const pdfViewer = this.getPdfViewer();
    if (pdfViewer?.container) return pdfViewer.container;
    return (
      this.containerEl.querySelector<HTMLElement>(".pdf-viewer-container") ??
      this.containerEl.querySelector<HTMLElement>(".viewerContainer")
    );
  }

  /**
   * Resolves the stable PDF.js documentFingerprint quickly without stalling on large PDFs.
   */
  async getFingerprint(): Promise<string | null> {
    const readDirect = (): string | null => {
      const doc = this.getPdfViewer()?.pdfDocument;
      return doc?.fingerprints?.[0] ?? doc?.fingerprint ?? null;
    };

    const direct = readDirect();
    if (direct) return direct;

    const loadingPromise = this.view.viewer?.child?.pdfLoadingTask?.promise;
    if (loadingPromise) {
      try {
        const loadedDoc = await Promise.race([
          loadingPromise,
          new Promise<null>((r) => setTimeout(() => r(null), 800)),
        ]);
        const fp = loadedDoc?.fingerprints?.[0] ?? loadedDoc?.fingerprint;
        if (fp) return fp;
      } catch {
        // Fall through to quick retry / path fallback
      }
    }

    // Brief retry for PDFView initialization (max ~500ms)
    for (let i = 0; i < 5; i++) {
      await new Promise((r) => setTimeout(r, 100));
      const fp = readDirect();
      if (fp) return fp;
    }

    // Deterministic fallback so large PDFs never block highlighting
    return this.file ? `path_${this.file.path}` : null;
  }

  getPageElement(pageNumber: number): HTMLElement | null {
    return this.containerEl.querySelector<HTMLElement>(
      `.page[data-page-number="${pageNumber}"]`
    );
  }

  getRenderedPages(): PdfPageRenderInfo[] {
    const pages = this.containerEl.querySelectorAll<HTMLElement>(
      ".page[data-page-number]"
    );
    const result: PdfPageRenderInfo[] = [];
    pages.forEach((pageEl) => {
      const num = Number(pageEl.dataset.pageNumber);
      if (!Number.isNaN(num) && num > 0) {
        result.push({ pageNumber: num, pageEl });
      }
    });
    return result;
  }

  scrollToPage(pageNumber: number): void {
    const pdfViewer = this.getPdfViewer();
    if (pdfViewer?.scrollPageIntoView) {
      pdfViewer.scrollPageIntoView({ pageNumber });
      return;
    }
    const pageEl = this.getPageElement(pageNumber);
    pageEl?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  onPageRendered(callback: (info: PdfPageRenderInfo) => void): () => void {
    this.pageRenderCallbacks.add(callback);
    this.ensureObserversAttached();
    return () => this.pageRenderCallbacks.delete(callback);
  }

  /**
   * Captures the current text selection if it lies inside this PDF view.
   * Returns normalized page coordinates in [0, 1].
   */
  captureSelection(): PdfSelectionCapture | null {
    const selection = this.containerEl.win.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
      return null;
    }

    const text = selection.toString().replace(/\s+/g, " ").trim();
    if (!text) return null;

    const range = selection.getRangeAt(0);
    const anchorNode = range.commonAncestorContainer;
    if (!this.containerEl.contains(anchorNode)) {
      return null;
    }

    const startEl =
      range.startContainer.nodeType === Node.ELEMENT_NODE
        ? (range.startContainer as HTMLElement)
        : range.startContainer.parentElement;
    const pageEl = startEl?.closest<HTMLElement>(".page[data-page-number]");
    if (!pageEl) return null;

    const pageNumber = Number(pageEl.dataset.pageNumber);
    if (Number.isNaN(pageNumber) || pageNumber <= 0) return null;

    // Measure against .canvasWrapper / .textLayer (padding-box) instead of .page (border-box),
    // because PDF.js gives .page a 9px transparent border while position:absolute;inset:0
    // overlays are positioned relative to the padding-box.
    const contentEl =
      pageEl.querySelector<HTMLElement>(".canvasWrapper") ??
      pageEl.querySelector<HTMLElement>(".textLayer") ??
      pageEl;
    const contentRect = contentEl.getBoundingClientRect();
    if (contentRect.width <= 0 || contentRect.height <= 0) return null;

    const rawRects = Array.from(range.getClientRects()).filter(
      (r) =>
        r.width > 1 &&
        r.height > 1 &&
        r.bottom > contentRect.top &&
        r.top < contentRect.bottom &&
        r.right > contentRect.left &&
        r.left < contentRect.right
    );

    if (rawRects.length === 0) return null;

    const mergedRects = mergeLineRects(rawRects);
    const normalized: NormalizedRect[] = mergedRects.map((r) => {
      const left = clamp01((r.left - contentRect.left) / contentRect.width);
      const top = clamp01((r.top - contentRect.top) / contentRect.height);
      const right = clamp01((r.right - contentRect.left) / contentRect.width);
      const bottom = clamp01((r.bottom - contentRect.top) / contentRect.height);
      return {
        x: left,
        y: top,
        width: Math.max(0.002, right - left),
        height: Math.max(0.002, bottom - top),
      };
    });

    const clientRect = range.getBoundingClientRect();
    return {
      page: pageNumber,
      text,
      rects: normalized,
      clientRect,
    };
  }

  clearSelection(): void {
    const selection = this.containerEl.win.getSelection();
    selection?.removeAllRanges();
  }

  destroy(): void {
    for (const fn of this.cleanupFns) {
      fn();
    }
    this.cleanupFns = [];
    this.pageRenderCallbacks.clear();
    this.attached = false;
  }

  private ensureObserversAttached(): void {
    if (this.attached) return;
    this.attached = true;

    const notifyPage = (pageNumber: number) => {
      const pageEl = this.getPageElement(pageNumber);
      if (!pageEl) return;
      for (const cb of this.pageRenderCallbacks) {
        cb({ pageNumber, pageEl });
      }
    };

    // Batched page notification via requestAnimationFrame to prevent redundant renders
    const pendingPages = new Set<number>();
    let rafId: number | null = null;
    const scheduleNotifyPage = (pageNumber: number) => {
      pendingPages.add(pageNumber);
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        const pages = Array.from(pendingPages);
        pendingPages.clear();
        for (const num of pages) {
          notifyPage(num);
        }
      });
    };
    this.cleanupFns.push(() => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      pendingPages.clear();
    });

    const eventBus = this.getPdfViewer()?.eventBus;
    if (eventBus) {
      const onRendered = (evt: Record<string, unknown>) => {
        const pageNumber = Number(evt.pageNumber);
        if (!Number.isNaN(pageNumber) && pageNumber > 0) {
          scheduleNotifyPage(pageNumber);
        }
      };
      eventBus.on("pagerendered", onRendered);
      eventBus.on("textlayerrendered", onRendered);
      this.cleanupFns.push(() => {
        eventBus.off("pagerendered", onRendered);
        eventBus.off("textlayerrendered", onRendered);
      });
    }

    // MutationObserver fallback: ONLY react to PDF.js page/layer rebuilds,
    // strictly ignoring our own .pdf-enhancer-overlay-layer mutations to avoid infinite loops!
    const isOwnNode = (node: Node): boolean => {
      if (!(node instanceof HTMLElement)) return false;
      return (
        node.classList.contains("pdf-enhancer-overlay-layer") ||
        node.classList.contains("pdf-enhancer-highlight-rect") ||
        node.closest(".pdf-enhancer-overlay-layer") !== null
      );
    };

    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (isOwnNode(mutation.target)) continue;

        const hasExternalChange =
          Array.from(mutation.addedNodes).some((n) => !isOwnNode(n)) ||
          Array.from(mutation.removedNodes).some((n) => !isOwnNode(n));
        if (!hasExternalChange) continue;

        const target = mutation.target as HTMLElement;
        const pageEl = target.closest?.<HTMLElement>(".page[data-page-number]");
        if (pageEl) {
          const num = Number(pageEl.dataset.pageNumber);
          if (!Number.isNaN(num) && num > 0) {
            scheduleNotifyPage(num);
          }
        }
        mutation.addedNodes.forEach((node) => {
          if (node instanceof HTMLElement && node.matches?.(".page[data-page-number]")) {
            const num = Number(node.dataset.pageNumber);
            if (!Number.isNaN(num) && num > 0) {
              scheduleNotifyPage(num);
            }
          }
        });
      }
    });

    observer.observe(this.containerEl, {
      childList: true,
      subtree: true,
    });
    this.cleanupFns.push(() => observer.disconnect());
  }
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/**
 * Merges adjacent/overlapping client rects on the same horizontal text line
 * to reduce DOM node count and prevent double-blended seams.
 */
function mergeLineRects(rects: DOMRect[]): DOMRect[] {
  if (rects.length <= 1) return rects;

  const sorted = [...rects].sort((a, b) =>
    Math.abs(a.top - b.top) > 4 ? a.top - b.top : a.left - b.left
  );

  const merged: DOMRect[] = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = sorted[i];
    const sameLine =
      Math.abs(prev.top - curr.top) < Math.min(prev.height, curr.height) * 0.5 &&
      Math.abs(prev.bottom - curr.bottom) < Math.min(prev.height, curr.height) * 0.5;
    const horizontallyClose = curr.left <= prev.right + 4;

    if (sameLine && horizontallyClose) {
      const left = Math.min(prev.left, curr.left);
      const top = Math.min(prev.top, curr.top);
      const right = Math.max(prev.right, curr.right);
      const bottom = Math.max(prev.bottom, curr.bottom);
      merged[merged.length - 1] = new DOMRect(left, top, right - left, bottom - top);
    } else {
      merged.push(curr);
    }
  }
  return merged;
}

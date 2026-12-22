import { t } from "../i18n";
import { PdfHighlight } from "../types/annotation";
import { HighlightColor } from "../types/settings";
import { PdfViewerAdapter } from "./PdfViewerAdapter";

const OVERLAY_CLASS = "pdf-enhancer-overlay-layer";
const RECT_CLASS = "pdf-enhancer-highlight-rect";

export interface HighlightClickHandler {
  (highlight: PdfHighlight, event: MouseEvent): void;
}

/**
 * Renders non-destructive highlight overlays on top of PDF.js pages
 * using zoom-independent normalized coordinates.
 */
export class HighlightRenderer {
  private activeHighlightId: string | null = null;

  constructor(
    private readonly adapter: PdfViewerAdapter,
    private readonly getColors: () => HighlightColor[],
    private readonly onHighlightClick: HighlightClickHandler
  ) {}

  renderAllVisiblePages(highlights: PdfHighlight[]): void {
    const byPage = new Map<number, PdfHighlight[]>();
    const addToPage = (pageNum: number, h: PdfHighlight) => {
      const list = byPage.get(pageNum) ?? [];
      list.push(h);
      byPage.set(pageNum, list);
    };

    for (const h of highlights) {
      addToPage(h.page, h);
      if (h.extraRegions) {
        for (const region of h.extraRegions) {
          if (region.page !== h.page) {
            addToPage(region.page, h);
          }
        }
      }
    }

    for (const { pageNumber, pageEl } of this.adapter.getRenderedPages()) {
      this.renderPage(pageEl, byPage.get(pageNumber) ?? [], pageNumber);
    }
  }

  renderPage(
    pageEl: HTMLElement,
    pageHighlights: PdfHighlight[],
    pageNumber?: number
  ): void {
    let overlay = pageEl.querySelector<HTMLElement>(`:scope > .${OVERLAY_CLASS}`);
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.className = OVERLAY_CLASS;
      pageEl.appendChild(overlay);
    }

    overlay.empty();
    if (pageHighlights.length === 0) return;

    const currentPage = pageNumber ?? Number(pageEl.dataset.pageNumber);
    const colorMap = new Map(this.getColors().map((c) => [c.id, c.hex]));
    const fallbackHex = "#ffd43b";

    for (const highlight of pageHighlights) {
      const hex = colorMap.get(highlight.colorId) ?? fallbackHex;
      const hasComment = highlight.comment.trim().length > 0;
      const isPacked = highlight.packedInto.length > 0;

      // Pick the rects belonging to `currentPage` (supports cross-page highlights)
      const rectsForPage =
        highlight.page === currentPage
          ? highlight.rects
          : highlight.extraRegions?.find((r) => r.page === currentPage)?.rects ?? [];

      rectsForPage.forEach((rect, idx) => {
        const el = document.createElement("div");
        el.className = RECT_CLASS;
        if (this.activeHighlightId === highlight.id) {
          el.classList.add("is-active");
        }
        if (hasComment && idx === 0 && highlight.page === currentPage) {
          el.classList.add("has-comment");
        }
        if (isPacked && idx === 0 && highlight.page === currentPage) {
          el.classList.add("is-packed");
        }

        el.dataset.highlightId = highlight.id;
        el.dataset.page = String(currentPage);
        el.style.left = `${rect.x * 100}%`;
        el.style.top = `${rect.y * 100}%`;
        el.style.width = `${rect.width * 100}%`;
        el.style.height = `${rect.height * 100}%`;
        el.style.backgroundColor = hex;

        if (hasComment) {
          el.title = t().highlightNoteTooltip(highlight.comment);
        }

        el.addEventListener("click", (evt) => {
          evt.stopPropagation();
          this.setActiveHighlight(highlight.id);
          this.onHighlightClick(highlight, evt);
        });

        overlay!.appendChild(el);
      });
    }
  }

  setActiveHighlight(highlightId: string | null): void {
    this.activeHighlightId = highlightId;
    const allRects = this.adapter.containerEl.querySelectorAll<HTMLElement>(
      `.${RECT_CLASS}`
    );
    allRects.forEach((el) => {
      el.classList.toggle("is-active", el.dataset.highlightId === highlightId);
    });
  }

  flashHighlight(highlightId: string): void {
    const rects = this.adapter.containerEl.querySelectorAll<HTMLElement>(
      `.${RECT_CLASS}[data-highlight-id="${highlightId}"]`
    );
    rects.forEach((el) => {
      el.classList.remove("pdf-enhancer-pdf-pulse");
      // Force reflow so re-triggering the animation works cleanly
      void el.offsetWidth;
      el.classList.add("pdf-enhancer-pdf-pulse");
    });
  }

  clearAll(): void {
    const overlays = this.adapter.containerEl.querySelectorAll(`.${OVERLAY_CLASS}`);
    overlays.forEach((el) => el.remove());
  }
}

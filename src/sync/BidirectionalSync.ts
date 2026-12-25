import { App, MarkdownView, TFile, WorkspaceLeaf } from "obsidian";
import type PdfEnhancerPlugin from "../main";
import { PdfLeafController } from "../pdf/SelectionManager";
import { debounce } from "../utils/debounce";

const SYNC_LOCK_MS = 650;
const MD_USER_COOLDOWN_MS = 1500;
const PDF_PAGE_REGEX = /(?:^|&)page=(\d+)/i;
const PDF_HL_REGEX = /(?:^|&)hl=(hl-[a-z0-9]+)/i;

/**
 * Bidirectional synchronization engine between open PDF views and
 * currently open Markdown notes referencing highlights (^hl-xxxxxxxx).
 *
 * Guarantees:
 * - Zero focus stealing when PDF scroll updates Markdown
 * - Debounced viewport focus-band detection (no scroll thrashing)
 * - Mutual sync lock + user-typing cooldown to prevent ping-pong loops
 */
export class BidirectionalSync {
  private syncLockUntil = 0;
  private lastMdUserActivityAt = 0;
  private lastSyncedHighlightByLeaf = new WeakMap<PdfLeafController, string>();
  private controllerCleanups = new WeakMap<PdfLeafController, () => void>();

  constructor(
    private readonly app: App,
    private readonly plugin: PdfEnhancerPlugin
  ) {}

  registerGlobalGuards(): void {
    // Pause PDF -> MD auto-follow briefly whenever the user is typing in Markdown
    this.plugin.registerDomEvent(window, "keydown", (evt: KeyboardEvent) => {
      const target = evt.target as HTMLElement | null;
      if (target?.closest(".cm-editor")) {
        this.lastMdUserActivityAt = Date.now();
      }
    });

    // Also pause briefly when the user manually wheels inside a Markdown view
    this.plugin.registerDomEvent(
      window,
      "wheel",
      (evt: WheelEvent) => {
        const target = evt.target as HTMLElement | null;
        if (target?.closest(".markdown-source-view, .markdown-reading-view")) {
          this.lastMdUserActivityAt = Date.now();
        }
      },
      { passive: true }
    );

    // Intercept clicks on PDF links inside Markdown (e.g. Callout page links)
    // so the PDF opens smoothly in a LEFT split and reuses that pane on subsequent clicks
    const onDocumentClick = (evt: MouseEvent) => {
      if (evt.button !== 0 || evt.altKey || evt.shiftKey) return;
      const target = evt.target as HTMLElement | null;
      const linkEl = target?.closest<HTMLAnchorElement>("a.internal-link");
      if (!linkEl) return;

      // Only intercept links inside Markdown views (never inside our own PDF view)
      if (!linkEl.closest(".markdown-source-view, .markdown-reading-view")) return;

      const dataHref =
        linkEl.getAttribute("data-href") ?? linkEl.getAttribute("href") ?? "";
      if (!/\.pdf(?:#|$)/i.test(dataHref)) return;

      evt.preventDefault();
      evt.stopPropagation();
      void this.openPdfLinkInLeftSplit(dataHref, linkEl);
    };

    document.addEventListener("click", onDocumentClick, true);
    this.plugin.register(() => {
      document.removeEventListener("click", onDocumentClick, true);
    });
  }

  /**
   * Opens a PDF link in an existing PDF pane (reusing it without creating duplicates),
   * or splits cleanly to the LEFT of the current Markdown note if not open yet,
   * then smoothly scrolls to the exact highlight/page.
   */
  async openPdfLinkInLeftSplit(
    dataHref: string,
    linkEl: HTMLElement
  ): Promise<void> {
    const [rawPath, rawHash = ""] = dataHref.split("#");
    const sourceLeaf = this.findMarkdownLeafForElement(linkEl);
    const sourcePath =
      sourceLeaf?.view instanceof MarkdownView
        ? sourceLeaf.view.file?.path ?? ""
        : "";

    const pdfFile = this.app.metadataCache.getFirstLinkpathDest(
      rawPath,
      sourcePath
    );
    if (!(pdfFile instanceof TFile) || pdfFile.extension.toLowerCase() !== "pdf") {
      return;
    }

    const pageMatch = PDF_PAGE_REGEX.exec(rawHash);
    const hlMatch = PDF_HL_REGEX.exec(rawHash);
    const page = pageMatch ? Number(pageMatch[1]) : 1;
    const hlId = hlMatch ? hlMatch[1] : null;

    // Prevent PDF scroll from immediately bouncing back to Markdown
    this.syncLockUntil = Date.now() + SYNC_LOCK_MS;

    // 1. Reuse already-open PDF pane if this PDF is already open
    let controller = this.plugin.getControllerByPdfPath(pdfFile.path);
    if (controller) {
      this.scrollControllerToTarget(controller, page, hlId);
      return;
    }

    // 2. Otherwise split cleanly to the LEFT of the Markdown note (before = true)
    const pdfLeaf = sourceLeaf
      ? this.app.workspace.createLeafBySplit(sourceLeaf, "vertical", true)
      : this.app.workspace.getLeaf("split", "vertical");

    await pdfLeaf.openFile(pdfFile, { active: false });

    // Wait briefly for PdfLeafController + PDF.js pages to mount
    for (let i = 0; i < 25; i++) {
      controller =
        this.plugin.getControllerByLeaf(pdfLeaf) ??
        this.plugin.getControllerByPdfPath(pdfFile.path);
      if (controller && controller.currentFingerprint && controller.adapter.getPageElement(page)) {
        break;
      }
      await new Promise((r) => window.setTimeout(r, 100));
    }

    if (controller) {
      this.syncLockUntil = Date.now() + SYNC_LOCK_MS;
      this.scrollControllerToTarget(controller, page, hlId);
    }
  }

  private scrollControllerToTarget(
    controller: PdfLeafController,
    page: number,
    hlId: string | null
  ): void {
    const fp = controller.currentFingerprint;
    const doc = fp ? this.plugin.store.getCachedDocument(fp) : undefined;
    const highlight = hlId ? doc?.highlights.find((h) => h.id === hlId) : undefined;

    if (highlight) {
      const alreadyRendered = Boolean(
        controller.adapter.containerEl.querySelector(
          `.pdf-enhancer-highlight-rect[data-highlight-id="${highlight.id}"]`
        )
      );

      controller.adapter.scrollToHighlight(
        highlight.page,
        highlight.id,
        highlight.rects
      );
      controller.renderer.setActiveHighlight(highlight.id);
      this.plugin.focusHighlightInSidebarIfOpen(highlight.id);

      if (alreadyRendered) {
        controller.renderer.flashHighlight(highlight.id);
      } else {
        window.setTimeout(() => {
          controller.renderer.setActiveHighlight(highlight.id);
          controller.renderer.flashHighlight(highlight.id);
        }, 220);
      }
      return;
    }

    if (page > 0) {
      controller.adapter.scrollToPage(page);
    }
  }

  private findMarkdownLeafForElement(el: HTMLElement): WorkspaceLeaf | null {
    const mdLeaves = this.app.workspace.getLeavesOfType("markdown");
    for (const leaf of mdLeaves) {
      if (leaf.view.containerEl.contains(el)) {
        return leaf;
      }
    }
    return this.app.workspace.getMostRecentLeaf();
  }

  attachToController(controller: PdfLeafController): void {
    this.detachFromController(controller);

    const scrollEl = controller.adapter.getScrollContainer();
    if (!scrollEl) return;

    const debouncedSync = debounce(() => {
      this.handlePdfScroll(controller);
    }, Math.max(80, this.plugin.settings.scrollSyncDebounceMs));

    const onScroll = () => {
      if (!this.plugin.settings.enableScrollSync) return;
      if (Date.now() < this.syncLockUntil) return;
      debouncedSync();
    };

    scrollEl.addEventListener("scroll", onScroll, { passive: true });
    this.controllerCleanups.set(controller, () => {
      debouncedSync.cancel();
      scrollEl.removeEventListener("scroll", onScroll);
    });
  }

  detachFromController(controller: PdfLeafController): void {
    const cleanup = this.controllerCleanups.get(controller);
    if (cleanup) {
      cleanup();
      this.controllerCleanups.delete(controller);
    }
  }

  /**
   * Programmatically scrolls any open Markdown view containing `highlightId`
   * to the exact block line, with a subtle visual flash and NO focus stealing.
   */
  syncOpenMarkdownToHighlight(highlightId: string): boolean {
    const locations = this.plugin.backlinkIndex.getLocations(highlightId);
    if (locations.length === 0) return false;

    const mdLeaves = this.app.workspace.getLeavesOfType("markdown");
    let syncedAny = false;

    for (const loc of locations) {
      const leaf = mdLeaves.find((l) => {
        const view = l.view;
        return view instanceof MarkdownView && view.file?.path === loc.mdPath;
      });
      if (!leaf || !(leaf.view instanceof MarkdownView)) continue;

      this.scrollMarkdownViewQuietly(leaf.view, loc.startLine);
      syncedAny = true;
    }

    return syncedAny;
  }

  /**
   * Jumps to (and opens if necessary) the Markdown note containing `highlightId`.
   */
  async jumpToMarkdownForHighlight(
    highlightId: string,
    fallbackPaths: string[]
  ): Promise<boolean> {
    this.syncLockUntil = Date.now() + SYNC_LOCK_MS;

    const locations = this.plugin.backlinkIndex.getLocations(highlightId);
    if (locations.length > 0) {
      // Prefer an already-open Markdown leaf if multiple notes reference this highlight
      const openPaths = new Set(
        this.app.workspace
          .getLeavesOfType("markdown")
          .map((l) => (l.view instanceof MarkdownView ? l.view.file?.path : null))
          .filter((p): p is string => Boolean(p))
      );
      const preferred =
        locations.find((loc) => openPaths.has(loc.mdPath)) ?? locations[0];
      const file = this.app.vault.getAbstractFileByPath(preferred.mdPath);
      if (file instanceof TFile) {
        await this.plugin.cardPacker.openAndFlashLine(file, preferred.startLine);
        return true;
      }
    }

    for (const path of fallbackPaths) {
      const file = this.app.vault.getAbstractFileByPath(path);
      if (file instanceof TFile) {
        await this.plugin.cardPacker.openAndFlashLine(file, 0);
        return true;
      }
    }

    return false;
  }

  private handlePdfScroll(controller: PdfLeafController): void {
    if (!this.plugin.settings.enableScrollSync) return;
    if (Date.now() < this.syncLockUntil) return;
    if (Date.now() - this.lastMdUserActivityAt < MD_USER_COOLDOWN_MS) return;

    const focusedId = controller.adapter.getFocusedHighlightId();
    if (!focusedId) return;

    if (this.lastSyncedHighlightByLeaf.get(controller) === focusedId) return;
    this.lastSyncedHighlightByLeaf.set(controller, focusedId);

    this.syncLockUntil = Date.now() + SYNC_LOCK_MS;
    controller.renderer.setActiveHighlight(focusedId);
    this.syncOpenMarkdownToHighlight(focusedId);
  }

  private scrollMarkdownViewQuietly(view: MarkdownView, line: number): void {
    const safeLine = Math.max(0, line);
    if (view.getMode() === "source") {
      // CodeMirror 6 scrollIntoView without changing cursor or stealing focus
      view.editor.scrollIntoView(
        { from: { line: safeLine, ch: 0 }, to: { line: safeLine + 2, ch: 0 } },
        true
      );
      const scroller = view.contentEl.querySelector<HTMLElement>(".cm-scroller");
      if (scroller) {
        scroller.classList.remove("pdf-enhancer-flash");
        void scroller.offsetWidth;
        scroller.classList.add("pdf-enhancer-flash");
      }
    } else {
      view.previewMode.applyScroll(safeLine);
      const preview = view.contentEl.querySelector<HTMLElement>(".markdown-preview-view");
      if (preview) {
        preview.classList.remove("pdf-enhancer-flash");
        void preview.offsetWidth;
        preview.classList.add("pdf-enhancer-flash");
      }
    }
  }
}

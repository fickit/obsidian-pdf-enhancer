import { ItemView, MarkdownRenderer, Notice, TFile, WorkspaceLeaf, setIcon } from "obsidian";
import { sortHighlights } from "../export/CardPacker";
import { getColorDisplayName, t } from "../i18n";
import type PdfEnhancerPlugin from "../main";
import { PdfAnnotationDocument, PdfHighlight } from "../types/annotation";
import { PackModal } from "./PackModal";

export const VIEW_TYPE_PDF_ENHANCER_SIDEBAR = "pdf-enhancer-sidebar";

type StatusFilter = "all" | "unpacked" | "commented";

/**
 * Companion right-sidebar view for the active PDF:
 * - Lists all highlights & comments sorted by page/position
 * - Native Markdown + LaTeX rendering for quotes and comments
 * - Inline quote editing (for fixing missing PDF math glyphs) + canvas snapshots
 * - Inline comment editing (Ctrl+Enter saves & returns focus to PDF)
 * - Multi-select batch packing into existing notes or new topic cards
 */
export class PdfSidebarView extends ItemView {
  private activeFingerprint: string | null = null;
  private activePdfPath: string | null = null;
  private searchQuery = "";
  private colorFilter: string | null = null;
  private statusFilter: StatusFilter = "all";
  private selectedIds = new Set<string>();
  private activeHighlightId: string | null = null;
  private editingHighlightId: string | null = null;
  private editingQuoteId: string | null = null;
  private offStoreChange: (() => void) | null = null;

  constructor(leaf: WorkspaceLeaf, private readonly plugin: PdfEnhancerPlugin) {
    super(leaf);
  }

  getViewType(): string {
    return VIEW_TYPE_PDF_ENHANCER_SIDEBAR;
  }

  getDisplayText(): string {
    return t().sidebarTitle;
  }

  getIcon(): string {
    return "highlighter";
  }

  async onOpen(): Promise<void> {
    this.containerEl.addClass("pdf-enhancer-sidebar-root");
    this.offStoreChange = this.plugin.store.onChange((fp) => {
      if (
        fp === this.activeFingerprint &&
        !this.editingHighlightId &&
        !this.editingQuoteId
      ) {
        this.render();
      }
    });

    const activeCtrl = this.plugin.getLastActivePdfController();
    if (activeCtrl?.currentFingerprint && activeCtrl.adapter.file) {
      this.activeFingerprint = activeCtrl.currentFingerprint;
      this.activePdfPath = activeCtrl.adapter.file.path;
    }

    this.render();
  }

  async onClose(): Promise<void> {
    if (this.offStoreChange) {
      this.offStoreChange();
      this.offStoreChange = null;
    }
    this.contentEl.empty();
  }

  setActivePdf(fingerprint: string | null, pdfPath: string | null): void {
    if (
      this.activeFingerprint === fingerprint &&
      this.activePdfPath === pdfPath
    ) {
      return;
    }
    this.activeFingerprint = fingerprint;
    this.activePdfPath = pdfPath;
    this.selectedIds.clear();
    this.editingHighlightId = null;
    this.render();
  }

  focusHighlight(highlightId: string, editComment = false): void {
    this.activeHighlightId = highlightId;

    if (editComment) {
      this.editingHighlightId = highlightId;
      this.render();
    } else {
      // Fast path: if the card is already in DOM, update active state without full re-render
      const existingCard = this.contentEl.querySelector<HTMLElement>(
        `.pdf-enhancer-card[data-highlight-id="${highlightId}"]`
      );
      if (!existingCard) {
        this.render();
      } else {
        this.updateActiveCardClass(highlightId);
      }
    }

    window.requestAnimationFrame(() => {
      const cardEl = this.contentEl.querySelector<HTMLElement>(
        `.pdf-enhancer-card[data-highlight-id="${highlightId}"]`
      );
      if (!cardEl) return;

      cardEl.scrollIntoView({ behavior: "smooth", block: "center" });
      cardEl.classList.remove("pdf-enhancer-card-pulse");
      void cardEl.offsetWidth;
      cardEl.classList.add("pdf-enhancer-card-pulse");

      if (editComment) {
        const textarea = cardEl.querySelector<HTMLTextAreaElement>(
          ".pdf-enhancer-card-textarea"
        );
        if (textarea) {
          textarea.focus();
          textarea.selectionStart = textarea.value.length;
          textarea.selectionEnd = textarea.value.length;
        }
      }
    });
  }

  private updateActiveCardClass(highlightId: string | null): void {
    const cards = this.contentEl.querySelectorAll<HTMLElement>(".pdf-enhancer-card");
    cards.forEach((el) => {
      el.classList.toggle("is-active", el.dataset.highlightId === highlightId);
    });
  }

  private getCurrentDocument(): PdfAnnotationDocument | null {
    if (!this.activeFingerprint) return null;
    return this.plugin.store.getCachedDocument(this.activeFingerprint) ?? null;
  }

  private getFilteredHighlights(doc: PdfAnnotationDocument): PdfHighlight[] {
    const q = this.searchQuery.trim().toLowerCase();
    const filtered = doc.highlights.filter((h) => {
      if (this.colorFilter && h.colorId !== this.colorFilter) return false;
      if (this.statusFilter === "unpacked" && h.packedInto.length > 0) return false;
      if (this.statusFilter === "commented" && h.comment.trim().length === 0) return false;
      if (q) {
        const inText = h.text.toLowerCase().includes(q);
        const inComment = h.comment.toLowerCase().includes(q);
        if (!inText && !inComment) return false;
      }
      return true;
    });
    return sortHighlights(filtered);
  }

  render(): void {
    const i18n = t();
    const container = this.contentEl;
    container.empty();
    container.addClass("pdf-enhancer-sidebar");

    const doc = this.getCurrentDocument();
    if (!doc || !this.activePdfPath) {
      const empty = container.createDiv({ cls: "pdf-enhancer-sidebar-empty" });
      empty.createDiv({
        cls: "pdf-enhancer-empty-title",
        text: i18n.sidebarEmptyTitle,
      });
      empty.createDiv({
        cls: "pdf-enhancer-empty-desc",
        text: i18n.sidebarEmptyDesc,
      });
      return;
    }

    const pdfName = this.activePdfPath.split("/").pop() ?? this.activePdfPath;
    const filtered = this.getFilteredHighlights(doc);

    // 1. Header
    const header = container.createDiv({ cls: "pdf-enhancer-sb-header" });
    const titleWrap = header.createDiv({ cls: "pdf-enhancer-sb-title-wrap" });
    titleWrap.createDiv({
      cls: "pdf-enhancer-sb-filename",
      text: pdfName,
      attr: { title: this.activePdfPath },
    });
    titleWrap.createSpan({
      cls: "pdf-enhancer-sb-count",
      text: `${doc.highlights.length}`,
    });

    const headerActions = header.createDiv({ cls: "pdf-enhancer-sb-actions" });
    const exportBtn = headerActions.createEl("button", {
      cls: "pdf-enhancer-sb-btn",
      text: i18n.sidebarExportAll,
      attr: { title: i18n.sidebarExportAllTitle },
    });
    exportBtn.addEventListener("click", () => {
      void this.plugin.cardPacker.exportAllToMarkdown(doc);
    });

    // 2. Filter bar
    const filterBar = container.createDiv({ cls: "pdf-enhancer-sb-filters" });
    const searchInput = filterBar.createEl("input", {
      type: "search",
      cls: "pdf-enhancer-sb-search",
      placeholder: i18n.sidebarSearchPlaceholder,
      value: this.searchQuery,
    });
    searchInput.addEventListener("input", () => {
      this.searchQuery = searchInput.value;
      this.renderCardList(listEl, doc);
    });

    // Color dots row
    const colorRow = filterBar.createDiv({ cls: "pdf-enhancer-sb-color-row" });
    const allColorBtn = colorRow.createEl("button", {
      cls: `pdf-enhancer-sb-pill ${this.colorFilter === null ? "is-active" : ""}`,
      text: i18n.sidebarAllColors,
    });
    allColorBtn.addEventListener("click", () => {
      this.colorFilter = null;
      this.render();
    });

    for (const c of this.plugin.settings.colors) {
      const label = getColorDisplayName(c.id, c.name);
      const dot = colorRow.createEl("button", {
        cls: `pdf-enhancer-color-dot ${this.colorFilter === c.id ? "is-selected" : ""}`,
        attr: { title: label },
      });
      dot.style.setProperty("--dot-color", c.hex);
      setIcon(dot, c.icon);
      dot.addEventListener("click", () => {
        this.colorFilter = this.colorFilter === c.id ? null : c.id;
        this.render();
      });
    }

    // Status filter row
    const statusRow = filterBar.createDiv({ cls: "pdf-enhancer-sb-status-row" });
    const statusOptions: Array<{ id: StatusFilter; label: string }> = [
      { id: "all", label: i18n.sidebarFilterAll },
      { id: "unpacked", label: i18n.sidebarFilterUnpacked },
      { id: "commented", label: i18n.sidebarFilterCommented },
    ];
    for (const opt of statusOptions) {
      const pill = statusRow.createEl("button", {
        cls: `pdf-enhancer-sb-pill ${this.statusFilter === opt.id ? "is-active" : ""}`,
        text: opt.label,
      });
      pill.addEventListener("click", () => {
        this.statusFilter = opt.id;
        this.render();
      });
    }

    // 3. Batch selection bar (shown whenever >= 1 highlight is checked)
    if (this.selectedIds.size > 0) {
      const batchBar = container.createDiv({ cls: "pdf-enhancer-sb-batch-bar" });
      batchBar.createSpan({
        cls: "pdf-enhancer-sb-batch-count",
        text: i18n.sidebarSelectedCount(this.selectedIds.size),
      });

      const batchBtns = batchBar.createDiv({ cls: "pdf-enhancer-sb-batch-btns" });
      const selectAllBtn = batchBtns.createEl("button", {
        cls: "pdf-enhancer-sb-btn",
        text: i18n.sidebarSelectAll,
      });
      selectAllBtn.addEventListener("click", () => {
        filtered.forEach((h) => this.selectedIds.add(h.id));
        this.render();
      });

      const packBtn = batchBtns.createEl("button", {
        cls: "mod-cta pdf-enhancer-sb-btn",
        text: i18n.sidebarPackToCard,
      });
      packBtn.addEventListener("click", () => {
        const chosen = doc.highlights.filter((h) => this.selectedIds.has(h.id));
        this.openPackModal(doc, chosen);
      });

      const clearBtn = batchBtns.createEl("button", {
        cls: "pdf-enhancer-sb-btn",
        text: i18n.sidebarCancel,
      });
      clearBtn.addEventListener("click", () => {
        this.selectedIds.clear();
        this.render();
      });
    }

    // 4. Card list
    const listEl = container.createDiv({ cls: "pdf-enhancer-sb-list" });
    this.renderCardList(listEl, doc);
  }

  private renderCardList(listEl: HTMLElement, doc: PdfAnnotationDocument): void {
    const i18n = t();
    listEl.empty();
    const items = this.getFilteredHighlights(doc);

    if (items.length === 0) {
      listEl.createDiv({
        cls: "pdf-enhancer-sb-list-empty",
        text:
          doc.highlights.length === 0
            ? i18n.sidebarListEmptyNoHighlights
            : i18n.sidebarListEmptyNoMatch,
      });
      return;
    }

    const colorMap = new Map(this.plugin.settings.colors.map((c) => [c.id, c]));

    for (const h of items) {
      const color = colorMap.get(h.colorId);
      const isChecked = this.selectedIds.has(h.id);
      const isEditing = this.editingHighlightId === h.id;

      const isActive = this.activeHighlightId === h.id;
      const card = listEl.createDiv({
        cls: `pdf-enhancer-card ${isChecked ? "is-checked" : ""} ${isActive ? "is-active" : ""}`,
        attr: { "data-highlight-id": h.id },
      });
      const hlHex = color?.hex ?? "#ffd43b";
      card.style.borderLeftColor = hlHex;
      card.style.setProperty("--hl-color", hlHex);

      // Card header: checkbox + page + color label + packed badge + quick actions
      const cardHeader = card.createDiv({ cls: "pdf-enhancer-card-header" });

      const leftMeta = cardHeader.createDiv({ cls: "pdf-enhancer-card-meta" });
      const checkbox = leftMeta.createEl("input", {
        type: "checkbox",
        cls: "pdf-enhancer-card-checkbox",
      });
      checkbox.checked = isChecked;
      checkbox.addEventListener("click", (e) => e.stopPropagation());
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) {
          this.selectedIds.add(h.id);
        } else {
          this.selectedIds.delete(h.id);
        }
        this.render();
      });

      const lastPage =
        h.extraRegions && h.extraRegions.length > 0
          ? Math.max(h.page, ...h.extraRegions.map((r) => r.page))
          : h.page;
      const pageBadge = leftMeta.createSpan({
        cls: "pdf-enhancer-card-page",
        text: lastPage > h.page ? `p.${h.page}–${lastPage}` : `p.${h.page}`,
      });
      pageBadge.addEventListener("click", () => this.jumpToPdfHighlight(h));

      if (color) {
        const badge = leftMeta.createSpan({ cls: "pdf-enhancer-card-color-badge" });
        const iconSpan = badge.createSpan({ cls: "pdf-enhancer-card-color-icon" });
        iconSpan.style.color = color.hex;
        setIcon(iconSpan, color.icon);
        badge.createSpan({
          cls: "pdf-enhancer-card-color-name",
          text: getColorDisplayName(color.id, color.name),
        });
      }

      if (h.packedInto.length > 0) {
        const packedBadge = leftMeta.createEl("button", {
          cls: "pdf-enhancer-card-packed-badge",
          text: i18n.sidebarPackedBadge(h.packedInto.length),
          attr: { title: i18n.sidebarPackedBadgeTitle(h.packedInto.join(", ")) },
        });
        packedBadge.addEventListener("click", (e) => {
          e.stopPropagation();
          void this.jumpToPackedMarkdown(h);
        });
      }

      const rightActions = cardHeader.createDiv({ cls: "pdf-enhancer-card-actions" });

      const snapBtn = rightActions.createEl("button", {
        cls: "pdf-enhancer-card-action-btn",
        text: h.snapshotPath ? i18n.sidebarResnap : i18n.sidebarSnap,
        attr: { title: i18n.sidebarSnapTitle },
      });
      snapBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        void this.captureSnapshotForHighlight(doc, h);
      });

      const editQuoteBtn = rightActions.createEl("button", {
        cls: "pdf-enhancer-card-action-btn",
        text: i18n.sidebarEditQuote,
        attr: { title: i18n.sidebarEditQuoteTitle },
      });
      editQuoteBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.editingQuoteId = this.editingQuoteId === h.id ? null : h.id;
        this.render();
      });

      const singlePackBtn = rightActions.createEl("button", {
        cls: "pdf-enhancer-card-action-btn",
        text: i18n.sidebarPackSingle,
        attr: { title: i18n.sidebarPackSingleTitle },
      });
      singlePackBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.openPackModal(doc, [h]);
      });

      const delBtn = rightActions.createEl("button", {
        cls: "pdf-enhancer-card-action-btn is-danger",
        text: "×",
        attr: { title: i18n.sidebarDeleteTitle },
      });
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.selectedIds.delete(h.id);
        this.plugin.store.removeHighlight(doc.fingerprint, h.id);
      });

      // Snapshot image (if captured for formulas / area crops)
      if (h.snapshotPath) {
        const snapWrap = card.createDiv({ cls: "pdf-enhancer-card-snapshot" });
        const img = snapWrap.createEl("img", {
          attr: {
            src: this.plugin.store.getSnapshotResourcePath(h.snapshotPath),
            alt: `Page ${h.page} snapshot`,
          },
        });
        img.addEventListener("click", () => this.jumpToPdfHighlight(h));
      }

      // Quote text (supports inline editing + native Markdown/LaTeX rendering)
      if (this.editingQuoteId === h.id) {
        const quoteEditWrap = card.createDiv({ cls: "pdf-enhancer-card-comment-wrap" });
        const qArea = quoteEditWrap.createEl("textarea", {
          cls: "pdf-enhancer-card-textarea",
          placeholder: i18n.sidebarEditQuotePlaceholder,
        });
        qArea.value = h.text;
        qArea.rows = 3;

        const saveQuote = () => {
          const nextText = qArea.value.trim();
          this.editingQuoteId = null;
          if (nextText !== h.text) {
            this.plugin.store.updateHighlight(doc.fingerprint, h.id, { text: nextText });
          } else {
            this.render();
          }
        };

        qArea.addEventListener("keydown", (e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
            e.preventDefault();
            saveQuote();
          } else if (e.key === "Escape") {
            e.preventDefault();
            this.editingQuoteId = null;
            this.render();
          }
        });

        const qFooter = quoteEditWrap.createDiv({ cls: "pdf-enhancer-card-edit-footer" });
        const qCancel = qFooter.createEl("button", {
          cls: "pdf-enhancer-sb-btn",
          text: i18n.sidebarCancel,
        });
        qCancel.addEventListener("click", () => {
          this.editingQuoteId = null;
          this.render();
        });
        const qSave = qFooter.createEl("button", {
          cls: "mod-cta pdf-enhancer-sb-btn",
          text: i18n.sidebarSaveText,
        });
        qSave.addEventListener("click", saveQuote);

        window.requestAnimationFrame(() => qArea.focus());
      } else if (h.text.trim().length > 0) {
        const quoteEl = card.createDiv({ cls: "pdf-enhancer-card-quote" });
        void MarkdownRenderer.render(
          this.app,
          h.text,
          quoteEl,
          this.activePdfPath ?? "",
          this
        );
        quoteEl.addEventListener("click", () => this.jumpToPdfHighlight(h));
      }

      // Comment section
      const commentWrap = card.createDiv({ cls: "pdf-enhancer-card-comment-wrap" });
      if (isEditing) {
        const textarea = commentWrap.createEl("textarea", {
          cls: "pdf-enhancer-card-textarea",
          placeholder: i18n.sidebarCommentPlaceholder,
        });
        textarea.value = h.comment;
        textarea.rows = 3;

        const saveAndClose = (returnFocusToPdf: boolean) => {
          const nextComment = textarea.value.trim();
          this.editingHighlightId = null;
          if (nextComment !== h.comment) {
            this.plugin.store.updateHighlight(doc.fingerprint, h.id, {
              comment: nextComment,
            });
          } else {
            this.render();
          }
          if (returnFocusToPdf) {
            const ctrl = this.plugin.getControllerByFingerprint(doc.fingerprint);
            if (ctrl) {
              this.app.workspace.setActiveLeaf(ctrl.leaf, { focus: true });
            }
          }
        };

        textarea.addEventListener("keydown", (e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
            e.preventDefault();
            saveAndClose(true);
          } else if (e.key === "Escape") {
            e.preventDefault();
            this.editingHighlightId = null;
            this.render();
          }
        });

        const editFooter = commentWrap.createDiv({
          cls: "pdf-enhancer-card-edit-footer",
        });
        const cancelBtn = editFooter.createEl("button", {
          cls: "pdf-enhancer-sb-btn",
          text: i18n.sidebarCancel,
        });
        cancelBtn.addEventListener("click", () => {
          this.editingHighlightId = null;
          this.render();
        });

        const saveBtn = editFooter.createEl("button", {
          cls: "mod-cta pdf-enhancer-sb-btn",
          text: i18n.popoverSave,
        });
        saveBtn.addEventListener("click", () => saveAndClose(false));
      } else if (h.comment.trim().length > 0) {
        const commentBox = commentWrap.createDiv({
          cls: "pdf-enhancer-card-comment",
          attr: { title: i18n.sidebarCommentTooltip },
        });
        void MarkdownRenderer.render(
          this.app,
          h.comment,
          commentBox,
          this.activePdfPath ?? "",
          this
        );
        commentBox.addEventListener("click", () => {
          this.focusHighlight(h.id, true);
        });
      } else {
        const addBtn = commentWrap.createEl("button", {
          cls: "pdf-enhancer-card-add-comment",
          text: i18n.sidebarAddComment,
        });
        addBtn.addEventListener("click", () => {
          this.focusHighlight(h.id, true);
        });
      }
    }
  }

  private async captureSnapshotForHighlight(
    doc: PdfAnnotationDocument,
    highlight: PdfHighlight
  ): Promise<void> {
    const ctrl = this.plugin.getControllerByFingerprint(doc.fingerprint);
    if (!ctrl) {
      new Notice(t().noticeOpenPdfFirst);
      return;
    }

    const allRegions = [
      { page: highlight.page, rects: highlight.rects },
      ...(highlight.extraRegions ?? []),
    ];

    // Ensure the page is scrolled into view so its <canvas> is rendered
    let png = await ctrl.adapter.captureMultiPageSnapshot(allRegions);
    if (!png) {
      ctrl.adapter.scrollToPage(highlight.page);
      await new Promise((r) => window.setTimeout(r, 250));
      png = await ctrl.adapter.captureMultiPageSnapshot(allRegions);
    }

    if (!png) {
      new Notice(t().noticeSnapshotFailed);
      return;
    }

    const snapshotPath = await this.plugin.store.saveSnapshot(highlight.id, png);
    this.plugin.store.updateHighlight(doc.fingerprint, highlight.id, {
      snapshotPath,
    });
    new Notice(t().noticeSnapshotSaved);
  }

  private openPackModal(doc: PdfAnnotationDocument, highlights: PdfHighlight[]): void {
    if (highlights.length === 0) return;
    new PackModal(
      this.app,
      this.plugin.cardPacker,
      highlights,
      doc.pdfPath,
      doc.fingerprint,
      this.plugin.settings.defaultCardFolder,
      () => {
        this.selectedIds.clear();
        this.render();
      }
    ).open();
  }

  private jumpToPdfHighlight(highlight: PdfHighlight): void {
    this.activeHighlightId = highlight.id;
    this.updateActiveCardClass(highlight.id);

    if (!this.activeFingerprint) return;
    const ctrl = this.plugin.getControllerByFingerprint(this.activeFingerprint);
    if (!ctrl) {
      new Notice(t().noticeOpenPdfFirst);
      return;
    }

    const alreadyRendered = Boolean(
      ctrl.adapter.containerEl.querySelector(
        `.pdf-enhancer-highlight-rect[data-highlight-id="${highlight.id}"]`
      )
    );

    ctrl.adapter.scrollToHighlight(highlight.page, highlight.id, highlight.rects);
    ctrl.renderer.setActiveHighlight(highlight.id);

    if (alreadyRendered) {
      ctrl.renderer.flashHighlight(highlight.id);
    } else {
      window.setTimeout(() => {
        ctrl.renderer.setActiveHighlight(highlight.id);
        ctrl.renderer.flashHighlight(highlight.id);
      }, 200);
    }
  }

  private async jumpToPackedMarkdown(highlight: PdfHighlight): Promise<void> {
    const locations = this.plugin.backlinkIndex.getLocations(highlight.id);
    if (locations.length > 0) {
      const target = locations[0];
      const file = this.app.vault.getAbstractFileByPath(target.mdPath);
      if (file instanceof TFile) {
        await this.plugin.cardPacker.openAndFlashLine(file, target.startLine);
        return;
      }
    }

    // Fallback to stored packedInto path
    const fallbackPath = highlight.packedInto[0];
    if (fallbackPath) {
      const file = this.app.vault.getAbstractFileByPath(fallbackPath);
      if (file instanceof TFile) {
        await this.plugin.cardPacker.openAndFlashLine(file, 0);
        return;
      }
    }

    new Notice(t().noticeLinkedNoteNotFound);
  }
}

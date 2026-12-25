import { App, Modal, Notice, TFile } from "obsidian";
import { CardPacker } from "../export/CardPacker";
import { t } from "../i18n";
import { PdfHighlight } from "../types/annotation";

type PackMode = "existing" | "new";

/**
 * Modal for packing one or more selected highlights into either:
 * 1) An existing Markdown note (appended to end or under a chosen heading), or
 * 2) A brand-new topic card Markdown note.
 */
export class PackModal extends Modal {
  private mode: PackMode = "existing";
  private selectedFile: TFile | null = null;
  private selectedHeading = "";
  private searchQuery = "";
  private newCardTitle = "";
  private newCardFolder = "";

  constructor(
    app: App,
    private readonly packer: CardPacker,
    private readonly highlights: PdfHighlight[],
    private readonly pdfPath: string,
    private readonly fingerprint: string,
    defaultFolder: string,
    private readonly onPacked?: () => void
  ) {
    super(app);
    this.newCardFolder = defaultFolder;
    const pdfBase =
      pdfPath.split("/").pop()?.replace(/\.pdf$/i, "") ?? t().packDefaultCardSuffix;
    this.newCardTitle = `${pdfBase} - ${t().packDefaultCardSuffix}`;
  }

  onOpen(): void {
    const { contentEl } = this;
    const i18n = t();
    contentEl.empty();
    contentEl.addClass("pdf-enhancer-pack-modal");

    const pages = Array.from(new Set(this.highlights.map((h) => h.page))).sort(
      (a, b) => a - b
    );
    const pageSummary = pages.map((p) => `p.${p}`).join(", ");

    contentEl.createEl("h3", { text: i18n.packModalTitle });
    contentEl.createDiv({
      cls: "pdf-enhancer-pack-summary",
      text: i18n.packModalSummary(this.highlights.length, pageSummary),
    });

    // Mode switcher tabs
    const tabsEl = contentEl.createDiv({ cls: "pdf-enhancer-pack-tabs" });
    const existingTab = tabsEl.createEl("button", {
      text: i18n.packTabExisting,
      cls: "pdf-enhancer-pack-tab",
    });
    const newTab = tabsEl.createEl("button", {
      text: i18n.packTabNew,
      cls: "pdf-enhancer-pack-tab",
    });

    const bodyEl = contentEl.createDiv({ cls: "pdf-enhancer-pack-body" });

    const renderBody = () => {
      existingTab.toggleClass("is-active", this.mode === "existing");
      newTab.toggleClass("is-active", this.mode === "new");
      bodyEl.empty();

      if (this.mode === "existing") {
        this.renderExistingMode(bodyEl);
      } else {
        this.renderNewCardMode(bodyEl);
      }
    };

    existingTab.addEventListener("click", () => {
      this.mode = "existing";
      renderBody();
    });
    newTab.addEventListener("click", () => {
      this.mode = "new";
      renderBody();
    });

    renderBody();
  }

  onClose(): void {
    this.contentEl.empty();
  }

  private renderExistingMode(container: HTMLElement): void {
    const i18n = t();
    const searchInput = container.createEl("input", {
      type: "text",
      cls: "pdf-enhancer-pack-input",
      placeholder: i18n.packSearchNotesPlaceholder,
      value: this.searchQuery,
    });

    const listEl = container.createDiv({ cls: "pdf-enhancer-pack-note-list" });
    const headingWrap = container.createDiv({ cls: "pdf-enhancer-pack-heading-wrap" });

    const footerEl = container.createDiv({ cls: "pdf-enhancer-pack-footer" });
    const confirmBtn = footerEl.createEl("button", {
      text: i18n.packConfirmExisting,
      cls: "mod-cta",
    });
    confirmBtn.disabled = !this.selectedFile;

    const allFiles = this.app.vault
      .getMarkdownFiles()
      .sort((a, b) => b.stat.mtime - a.stat.mtime);

    const renderHeadingSelector = () => {
      headingWrap.empty();
      if (!this.selectedFile) return;

      const cache = this.app.metadataCache.getFileCache(this.selectedFile);
      const headings = cache?.headings ?? [];
      if (headings.length === 0) return;

      headingWrap.createEl("label", {
        text: i18n.packInsertPosition,
        cls: "pdf-enhancer-pack-label",
      });
      const select = headingWrap.createEl("select", {
        cls: "dropdown pdf-enhancer-pack-select",
      });
      select.createEl("option", { value: "", text: i18n.packAppendEnd });
      for (const h of headings) {
        const prefix = "#".repeat(h.level);
        select.createEl("option", {
          value: h.heading,
          text: `${prefix} ${h.heading}`,
        });
      }
      select.value = this.selectedHeading;
      select.addEventListener("change", () => {
        this.selectedHeading = select.value;
      });
    };

    const renderList = () => {
      listEl.empty();
      const q = this.searchQuery.trim().toLowerCase();
      const matches = (
        q
          ? allFiles.filter((f) => f.path.toLowerCase().includes(q))
          : allFiles
      ).slice(0, 30);

      if (matches.length === 0) {
        listEl.createDiv({
          cls: "pdf-enhancer-pack-empty",
          text: i18n.packNoMatchingNotes,
        });
        return;
      }

      for (const file of matches) {
        const item = listEl.createDiv({ cls: "pdf-enhancer-pack-note-item" });
        if (this.selectedFile?.path === file.path) {
          item.addClass("is-selected");
        }
        item.createDiv({ cls: "pdf-enhancer-pack-note-title", text: file.basename });
        if (file.parent && file.parent.path !== "/") {
          item.createDiv({ cls: "pdf-enhancer-pack-note-path", text: file.parent.path });
        }
        item.addEventListener("click", () => {
          this.selectedFile = file;
          this.selectedHeading = "";
          confirmBtn.disabled = false;
          renderList();
          renderHeadingSelector();
        });
      }
    };

    searchInput.addEventListener("input", () => {
      this.searchQuery = searchInput.value;
      renderList();
    });

    confirmBtn.addEventListener("click", () => {
      void (async () => {
        if (!this.selectedFile) return;
        confirmBtn.disabled = true;
        try {
          const res = await this.packer.packIntoExistingNote(
            this.selectedFile,
            this.highlights,
            this.pdfPath,
            this.fingerprint,
            this.selectedHeading || undefined
          );
          this.close();
          this.onPacked?.();
          await this.packer.openAndFlashLine(res.file, res.insertedLine);
          new Notice(
            i18n.noticePackedExisting(this.highlights.length, res.file.basename)
          );
        } catch (err) {
          console.error("[pdf-enhancer] Failed to pack into existing note:", err);
          new Notice(i18n.noticePackFailed);
          confirmBtn.disabled = false;
        }
      })();
    });

    renderList();
    renderHeadingSelector();
    window.requestAnimationFrame(() => searchInput.focus());
  }

  private renderNewCardMode(container: HTMLElement): void {
    const i18n = t();
    container.createEl("label", {
      text: i18n.packCardTitleLabel,
      cls: "pdf-enhancer-pack-label",
    });
    const titleInput = container.createEl("input", {
      type: "text",
      cls: "pdf-enhancer-pack-input",
      placeholder: i18n.packCardTitlePlaceholder,
      value: this.newCardTitle,
    });
    titleInput.addEventListener("input", () => {
      this.newCardTitle = titleInput.value;
    });

    container.createEl("label", {
      text: i18n.packFolderLabel,
      cls: "pdf-enhancer-pack-label",
    });
    const folderInput = container.createEl("input", {
      type: "text",
      cls: "pdf-enhancer-pack-input",
      placeholder: i18n.packFolderPlaceholder,
      value: this.newCardFolder,
    });
    folderInput.addEventListener("input", () => {
      this.newCardFolder = folderInput.value;
    });

    const footerEl = container.createDiv({ cls: "pdf-enhancer-pack-footer" });
    const createBtn = footerEl.createEl("button", {
      text: i18n.packCreateButton,
      cls: "mod-cta",
    });

    const doCreate = async () => {
      const title = this.newCardTitle.trim();
      if (!title) {
        new Notice(i18n.noticeEnterCardTitle);
        return;
      }
      createBtn.disabled = true;
      try {
        const res = await this.packer.packIntoNewCard(
          title,
          this.newCardFolder,
          this.highlights,
          this.pdfPath,
          this.fingerprint
        );
        this.close();
        this.onPacked?.();
        await this.packer.openAndFlashLine(res.file, res.insertedLine);
        new Notice(i18n.noticeCreatedCard(res.file.basename));
      } catch (err) {
        console.error("[pdf-enhancer] Failed to create new card:", err);
        new Notice(i18n.noticeCreateCardFailed);
        createBtn.disabled = false;
      }
    };

    createBtn.addEventListener("click", () => void doCreate());
    titleInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        void doCreate();
      }
    });

    window.requestAnimationFrame(() => {
      titleInput.focus();
      titleInput.select();
    });
  }
}

import { App, Modal, Notice, TFile } from "obsidian";
import { CardPacker } from "../export/CardPacker";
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
    const pdfBase = pdfPath.split("/").pop()?.replace(/\.pdf$/i, "") ?? "Topic Card";
    this.newCardTitle = `${pdfBase} - Topic Card`;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("pdf-enhancer-pack-modal");

    const pages = Array.from(new Set(this.highlights.map((h) => h.page))).sort(
      (a, b) => a - b
    );
    const pageSummary = pages.map((p) => `p.${p}`).join(", ");

    contentEl.createEl("h3", { text: "Pack Highlights into Topic Card" });
    contentEl.createDiv({
      cls: "pdf-enhancer-pack-summary",
      text: `${this.highlights.length} highlight${this.highlights.length > 1 ? "s" : ""} selected (${pageSummary})`,
    });

    // Mode switcher tabs
    const tabsEl = contentEl.createDiv({ cls: "pdf-enhancer-pack-tabs" });
    const existingTab = tabsEl.createEl("button", {
      text: "Append to Existing Note",
      cls: "pdf-enhancer-pack-tab",
    });
    const newTab = tabsEl.createEl("button", {
      text: "Create New Topic Card",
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
    const searchInput = container.createEl("input", {
      type: "text",
      cls: "pdf-enhancer-pack-input",
      placeholder: "Search Markdown notes in vault...",
      value: this.searchQuery,
    });

    const listEl = container.createDiv({ cls: "pdf-enhancer-pack-note-list" });
    const headingWrap = container.createDiv({ cls: "pdf-enhancer-pack-heading-wrap" });

    const footerEl = container.createDiv({ cls: "pdf-enhancer-pack-footer" });
    const confirmBtn = footerEl.createEl("button", {
      text: "Pack into Selected Note",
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
        text: "Insert position:",
        cls: "pdf-enhancer-pack-label",
      });
      const select = headingWrap.createEl("select", {
        cls: "dropdown pdf-enhancer-pack-select",
      });
      select.createEl("option", { value: "", text: "Append to end of note (default)" });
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
          text: "No matching notes found. Try creating a new topic card.",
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

    confirmBtn.addEventListener("click", async () => {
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
          `Packed ${this.highlights.length} highlight${this.highlights.length > 1 ? "s" : ""} into "${res.file.basename}"`
        );
      } catch (err) {
        console.error("[pdf-enhancer] Failed to pack into existing note:", err);
        new Notice("Failed to pack highlights. See console for details.");
        confirmBtn.disabled = false;
      }
    });

    renderList();
    renderHeadingSelector();
    requestAnimationFrame(() => searchInput.focus());
  }

  private renderNewCardMode(container: HTMLElement): void {
    container.createEl("label", { text: "Card title", cls: "pdf-enhancer-pack-label" });
    const titleInput = container.createEl("input", {
      type: "text",
      cls: "pdf-enhancer-pack-input",
      placeholder: "Enter topic card title...",
      value: this.newCardTitle,
    });
    titleInput.addEventListener("input", () => {
      this.newCardTitle = titleInput.value;
    });

    container.createEl("label", {
      text: "Folder (leave blank for vault root)",
      cls: "pdf-enhancer-pack-label",
    });
    const folderInput = container.createEl("input", {
      type: "text",
      cls: "pdf-enhancer-pack-input",
      placeholder: "e.g., Notes/Cards",
      value: this.newCardFolder,
    });
    folderInput.addEventListener("input", () => {
      this.newCardFolder = folderInput.value;
    });

    const footerEl = container.createDiv({ cls: "pdf-enhancer-pack-footer" });
    const createBtn = footerEl.createEl("button", {
      text: "Create Topic Card",
      cls: "mod-cta",
    });

    const doCreate = async () => {
      const title = this.newCardTitle.trim();
      if (!title) {
        new Notice("Please enter a card title.");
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
        new Notice(`Created topic card "${res.file.basename}"`);
      } catch (err) {
        console.error("[pdf-enhancer] Failed to create new card:", err);
        new Notice("Failed to create topic card. See console for details.");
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

    requestAnimationFrame(() => {
      titleInput.focus();
      titleInput.select();
    });
  }
}

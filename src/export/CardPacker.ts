import { App, MarkdownView, Notice, TFile, normalizePath } from "obsidian";
import { getColorDisplayName, t } from "../i18n";
import type PdfEnhancerPlugin from "../main";
import { PdfAnnotationDocument, PdfHighlight } from "../types/annotation";

export interface PackResult {
  file: TFile;
  /** 0-indexed line where the first newly inserted highlight begins */
  insertedLine: number;
}

/**
 * Formats highlights + comments into 100% native Obsidian Markdown
 * with page links and native block IDs (^hl-xxxxxxxx), and writes them
 * into existing notes or new topic cards.
 */
export class CardPacker {
  constructor(
    private readonly app: App,
    private readonly plugin: PdfEnhancerPlugin
  ) {}

  async renderHighlightBlock(
    highlight: PdfHighlight,
    pdfPath: string,
    targetMdPath: string
  ): Promise<string> {
    const pdfFile = this.app.vault.getAbstractFileByPath(pdfPath);
    const linkTarget =
      pdfFile instanceof TFile
        ? this.app.metadataCache.fileToLinktext(pdfFile, targetMdPath)
        : pdfPath;
    // Embed highlight ID inside the PDF link hash so Obsidian renders only "p.N"
    // with zero visible ^hl-xxxxxx clutter, while BacklinkIndex still resolves it in O(1).
    const lastPage =
      highlight.extraRegions && highlight.extraRegions.length > 0
        ? Math.max(highlight.page, ...highlight.extraRegions.map((r) => r.page))
        : highlight.page;
    const pageLabel =
      lastPage > highlight.page
        ? `p.${highlight.page}–${lastPage}`
        : `p.${highlight.page}`;
    const pageLink = `[[${linkTarget}#page=${highlight.page}&hl=${highlight.id}|${pageLabel}]]`;

    const i18n = t();
    const colorObj = this.plugin.settings.colors.find(
      (c) => c.id === highlight.colorId
    );
    const colorLabel = colorObj
      ? getColorDisplayName(colorObj.id, colorObj.name)
      : highlight.colorId;
    const calloutType = `pdf-${highlight.colorId}`;
    const quoteText = highlight.text.trim();
    const commentText = highlight.comment.trim();
    const style = this.plugin.settings.exportTemplate;

    // Copy snapshot PNG into configured attachment location so packed Markdown is 100% standalone
    let snapshotEmbed = "";
    if (highlight.snapshotPath) {
      const bin = await this.plugin.store.readSnapshotBinary(highlight.snapshotPath);
      if (bin) {
        const attachPath = await this.resolveSnapshotAttachmentPath(
          `${highlight.id}.png`,
          targetMdPath
        );
        const existing = this.app.vault.getAbstractFileByPath(attachPath);
        let attachFile: TFile;
        if (existing instanceof TFile) {
          attachFile = existing;
        } else {
          attachFile = await this.app.vault.createBinary(attachPath, bin);
        }
        const imgLink = this.app.metadataCache.fileToLinktext(
          attachFile,
          targetMdPath
        );
        snapshotEmbed = `![[${imgLink}]]`;
      }
    }

    if (style === "bullet") {
      const mainText = quoteText || snapshotEmbed;
      const snapSuffix = quoteText && snapshotEmbed ? ` ${snapshotEmbed}` : "";
      const commentSuffix = commentText
        ? ` — ${i18n.markdownNotePrefix} ${commentText.replace(/\n+/g, " ")}`
        : "";
      return `- ${mainText} (${pageLink})${snapSuffix}${commentSuffix}`;
    }

    if (style === "blockquote") {
      const lines: string[] = [];
      if (quoteText) {
        lines.push(...quoteText.split("\n").map((l) => `> ${l}`));
      }
      if (snapshotEmbed) {
        lines.push(`> ${snapshotEmbed}`);
      }
      lines.push(`> — ${pageLink}`);
      if (commentText) {
        lines.push(`> ${i18n.markdownNotePrefix} ${commentText.replace(/\n/g, "\n> ")}`);
      }
      return lines.join("\n");
    }

    // Default: Color-coded Obsidian Callout with matching icon
    const lines = [`> [!${calloutType}] ${colorLabel} · ${pageLink}`];
    if (quoteText) {
      lines.push(...quoteText.split("\n").map((l) => `> ${l}`));
    }
    if (snapshotEmbed) {
      if (quoteText) lines.push(">");
      lines.push(`> ${snapshotEmbed}`);
    }
    if (commentText) {
      lines.push(">");
      lines.push(`> ${i18n.markdownNotePrefix} ${commentText.replace(/\n/g, "\n> ")}`);
    }
    return lines.join("\n");
  }

  async packIntoExistingNote(
    targetFile: TFile,
    highlights: PdfHighlight[],
    pdfPath: string,
    fingerprint: string,
    headingText?: string
  ): Promise<PackResult> {
    const sorted = sortHighlights(highlights);
    const renderedBlocks = await Promise.all(
      sorted.map((h) => this.renderHighlightBlock(h, pdfPath, targetFile.path))
    );
    const blocks = renderedBlocks.join("\n\n");

    const original = await this.app.vault.read(targetFile);
    const lines = original.split("\n");
    let insertIndex = lines.length;

    if (headingText) {
      const cache = this.app.metadataCache.getFileCache(targetFile);
      const headings = cache?.headings ?? [];
      const targetIdx = headings.findIndex((h) => h.heading === headingText);
      if (targetIdx !== -1) {
        const targetLevel = headings[targetIdx].level;
        // Find next heading of same or higher level
        let nextHeadingLine = lines.length;
        for (let i = targetIdx + 1; i < headings.length; i++) {
          if (headings[i].level <= targetLevel) {
            nextHeadingLine = headings[i].position.start.line;
            break;
          }
        }
        // Trim trailing blank lines right before the next heading
        insertIndex = nextHeadingLine;
        while (insertIndex > headings[targetIdx].position.end.line + 1 && lines[insertIndex - 1].trim() === "") {
          insertIndex--;
        }
      }
    }

    const before = lines.slice(0, insertIndex).join("\n");
    const after = lines.slice(insertIndex).join("\n");
    const prefixSep = before.length === 0 ? "" : before.endsWith("\n") ? "\n" : "\n\n";
    const suffixSep = after.length === 0 ? "\n" : after.startsWith("\n") ? "\n" : "\n\n";
    const updated = `${before}${prefixSep}${blocks}${suffixSep}${after}`;

    const insertedLine =
      before.length === 0
        ? 0
        : before.split("\n").length + (prefixSep === "\n\n" ? 1 : 0);

    await this.app.vault.modify(targetFile, updated);
    this.markHighlightsPacked(fingerprint, sorted, targetFile.path);

    return { file: targetFile, insertedLine };
  }

  async packIntoNewCard(
    title: string,
    folder: string,
    highlights: PdfHighlight[],
    pdfPath: string,
    fingerprint: string
  ): Promise<PackResult> {
    const cleanTitle = sanitizeFileName(title) || t().packDefaultCardSuffix;
    const cleanFolder = folder.trim().replace(/^\/+|\/+$/g, "");

    if (cleanFolder) {
      await this.ensureFolderExists(cleanFolder);
    }

    const basePath = cleanFolder ? `${cleanFolder}/${cleanTitle}` : cleanTitle;
    let filePath = normalizePath(`${basePath}.md`);
    let counter = 1;
    while (this.app.vault.getAbstractFileByPath(filePath)) {
      filePath = normalizePath(`${basePath} ${counter}.md`);
      counter++;
    }

    const sorted = sortHighlights(highlights);
    const pdfFile = this.app.vault.getAbstractFileByPath(pdfPath);
    const sourceLink =
      pdfFile instanceof TFile
        ? this.app.metadataCache.fileToLinktext(pdfFile, filePath)
        : pdfPath;
    const today = new Date().toISOString().slice(0, 10);

    const header = [
      "---",
      `source: "[[${sourceLink}]]"`,
      `created: ${today}`,
      "tags:",
      "  - pdf-card",
      "---",
      "",
      `# ${cleanTitle}`,
      "",
    ].join("\n");

    const renderedBlocks = await Promise.all(
      sorted.map((h) => this.renderHighlightBlock(h, pdfPath, filePath))
    );
    const body = renderedBlocks.join("\n\n");

    const content = `${header}${body}\n`;
    const file = await this.app.vault.create(filePath, content);
    this.markHighlightsPacked(fingerprint, sorted, file.path);

    return { file, insertedLine: header.split("\n").length - 1 };
  }

  async exportAllToMarkdown(doc: PdfAnnotationDocument): Promise<TFile | null> {
    const i18n = t();
    if (doc.highlights.length === 0) {
      new Notice(i18n.noticeNoHighlightsToExport);
      return null;
    }

    const pdfName = doc.pdfPath.split("/").pop()?.replace(/\.pdf$/i, "") ?? "PDF";
    const title = `${pdfName} - ${i18n.packExportAllSuffix}`;
    const folder = this.plugin.settings.defaultCardFolder;

    const result = await this.packIntoNewCard(
      title,
      folder,
      doc.highlights,
      doc.pdfPath,
      doc.fingerprint
    );
    await this.openAndFlashLine(result.file, result.insertedLine);
    new Notice(i18n.noticeExportedAll(doc.highlights.length, result.file.basename));
    return result.file;
  }

  /**
   * Opens (or reuses) a Markdown leaf for `file`, smoothly scrolls to `line`,
   * and applies a temporary visual flash without disrupting the PDF pane.
   */
  async openAndFlashLine(file: TFile, line: number): Promise<void> {
    let targetLeaf = this.app.workspace
      .getLeavesOfType("markdown")
      .find((leaf) => {
        const view = leaf.view as MarkdownView;
        return view.file?.path === file.path;
      });

    if (!targetLeaf) {
      targetLeaf = this.app.workspace.getLeaf("split");
      await targetLeaf.openFile(file);
    } else {
      await this.app.workspace.revealLeaf(targetLeaf);
    }

    const view = targetLeaf.view;
    if (!(view instanceof MarkdownView)) return;

    const safeLine = Math.max(0, line);
    if (view.getMode() === "source") {
      const editor = view.editor;
      editor.scrollIntoView(
        { from: { line: safeLine, ch: 0 }, to: { line: safeLine + 2, ch: 0 } },
        true
      );
      // Flash the visible CodeMirror line element
      window.requestAnimationFrame(() => {
        const cmEl = view.contentEl.querySelector<HTMLElement>(".cm-scroller");
        if (!cmEl) return;
        const activeLine = view.contentEl.querySelector<HTMLElement>(".cm-active") ?? cmEl;
        activeLine.classList.remove("pdf-enhancer-flash");
        void activeLine.offsetWidth;
        activeLine.classList.add("pdf-enhancer-flash");
      });
    } else {
      // Reading view fallback
      view.previewMode.applyScroll(safeLine);
    }
  }

  private markHighlightsPacked(
    fingerprint: string,
    highlights: PdfHighlight[],
    mdPath: string
  ): void {
    for (const h of highlights) {
      if (!h.packedInto.includes(mdPath)) {
        this.plugin.store.updateHighlight(fingerprint, h.id, {
          packedInto: [...h.packedInto, mdPath],
        });
      }
    }
  }

  private async resolveSnapshotAttachmentPath(
    fileName: string,
    targetMdPath: string
  ): Promise<string> {
    const mode = this.plugin.settings.snapshotLocationMode;
    if (mode === "same-folder") {
      const lastSlash = targetMdPath.lastIndexOf("/");
      const dir = lastSlash >= 0 ? targetMdPath.slice(0, lastSlash) : "";
      if (dir) await this.ensureFolderExists(dir);
      return normalizePath(dir ? `${dir}/${fileName}` : fileName);
    }

    if (mode === "custom") {
      const customDir = this.plugin.settings.snapshotCustomFolder
        .trim()
        .replace(/^\/+|\/+$/g, "");
      if (customDir) {
        await this.ensureFolderExists(customDir);
        return normalizePath(`${customDir}/${fileName}`);
      }
      return normalizePath(fileName);
    }

    return await this.app.fileManager.getAvailablePathForAttachment(
      fileName,
      targetMdPath
    );
  }

  private async ensureFolderExists(folderPath: string): Promise<void> {
    const parts = folderPath.split("/").filter(Boolean);
    let current = "";
    for (const part of parts) {
      current = current ? `${current}/${part}` : part;
      if (!this.app.vault.getAbstractFileByPath(current)) {
        await this.app.vault.createFolder(current);
      }
    }
  }
}

export function sortHighlights(highlights: PdfHighlight[]): PdfHighlight[] {
  return [...highlights].sort((a, b) => {
    if (a.page !== b.page) return a.page - b.page;
    const ay = a.rects[0]?.y ?? 0;
    const by = b.rects[0]?.y ?? 0;
    return ay - by;
  });
}

function sanitizeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, " ").replace(/\s+/g, " ").trim();
}

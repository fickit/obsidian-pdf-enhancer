import { App, TFile } from "obsidian";
import { MarkdownBacklinkLocation } from "../types/sync";

const HIGHLIGHT_BLOCK_PREFIX = "hl-";

/**
 * In-memory O(1) index mapping highlight block IDs ("hl-xxxxxxxx") to
 * their exact Markdown file path and line numbers.
 *
 * Uses Obsidian's native metadataCache.blocks (zero regex scanning).
 */
export class BacklinkIndex {
  private byHighlightId = new Map<string, MarkdownBacklinkLocation[]>();
  private byFilePath = new Map<string, string[]>();

  constructor(private readonly app: App) {}

  rebuildAll(): void {
    this.byHighlightId.clear();
    this.byFilePath.clear();
    for (const file of this.app.vault.getMarkdownFiles()) {
      this.indexFile(file);
    }
  }

  indexFile(file: TFile): void {
    this.removeFile(file.path);

    const cache = this.app.metadataCache.getFileCache(file);
    const blocks = cache?.blocks;
    if (!blocks) return;

    const idsInFile: string[] = [];
    for (const [blockId, blockInfo] of Object.entries(blocks)) {
      if (!blockId.startsWith(HIGHLIGHT_BLOCK_PREFIX)) continue;

      const loc: MarkdownBacklinkLocation = {
        mdPath: file.path,
        startLine: blockInfo.position.start.line,
        endLine: blockInfo.position.end.line,
      };

      const existing = this.byHighlightId.get(blockId) ?? [];
      existing.push(loc);
      this.byHighlightId.set(blockId, existing);
      idsInFile.push(blockId);
    }

    if (idsInFile.length > 0) {
      this.byFilePath.set(file.path, idsInFile);
    }
  }

  removeFile(mdPath: string): void {
    const ids = this.byFilePath.get(mdPath);
    if (!ids) return;

    for (const id of ids) {
      const locs = this.byHighlightId.get(id);
      if (!locs) continue;
      const filtered = locs.filter((l) => l.mdPath !== mdPath);
      if (filtered.length > 0) {
        this.byHighlightId.set(id, filtered);
      } else {
        this.byHighlightId.delete(id);
      }
    }
    this.byFilePath.delete(mdPath);
  }

  getLocations(highlightId: string): MarkdownBacklinkLocation[] {
    return this.byHighlightId.get(highlightId) ?? [];
  }
}

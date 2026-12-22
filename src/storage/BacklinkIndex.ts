import { App, TFile } from "obsidian";
import { MarkdownBacklinkLocation } from "../types/sync";

const HIGHLIGHT_BLOCK_PREFIX = "hl-";
const HIGHLIGHT_LINK_REGEX = /[#&]hl=(hl-[a-z0-9]+)/i;

/**
 * In-memory O(1) index mapping highlight IDs ("hl-xxxxxxxx") to
 * their exact Markdown file path and line numbers.
 *
 * Uses Obsidian's native metadataCache.links (via #page=N&hl=hl-xxx)
 * and metadataCache.blocks (^hl-xxx fallback) — zero file scanning.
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
    if (!cache) return;

    const seenInFile = new Set<string>();
    const addEntry = (id: string, startLine: number, endLine: number) => {
      const loc: MarkdownBacklinkLocation = {
        mdPath: file.path,
        startLine,
        endLine,
      };
      const existing = this.byHighlightId.get(id) ?? [];
      if (!existing.some((e) => e.mdPath === loc.mdPath && e.startLine === loc.startLine)) {
        existing.push(loc);
        this.byHighlightId.set(id, existing);
      }
      seenInFile.add(id);
    };

    // 1. Primary: clean link parameter (#page=N&hl=hl-xxxxxxxx)
    if (cache.links) {
      for (const linkItem of cache.links) {
        const match = HIGHLIGHT_LINK_REGEX.exec(linkItem.link);
        if (!match) continue;
        addEntry(
          match[1],
          linkItem.position.start.line,
          linkItem.position.end.line
        );
      }
    }

    // 2. Fallback: legacy ^hl-xxxxxxxx block IDs
    if (cache.blocks) {
      for (const [blockId, blockInfo] of Object.entries(cache.blocks)) {
        if (!blockId.startsWith(HIGHLIGHT_BLOCK_PREFIX)) continue;
        addEntry(
          blockId,
          blockInfo.position.start.line,
          blockInfo.position.end.line
        );
      }
    }

    if (seenInFile.size > 0) {
      this.byFilePath.set(file.path, Array.from(seenInFile));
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

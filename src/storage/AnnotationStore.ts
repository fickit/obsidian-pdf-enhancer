import { App, normalizePath } from "obsidian";
import {
  PathFingerprintIndex,
  PdfAnnotationDocument,
  PdfHighlight,
} from "../types/annotation";

const STORE_DIR_NAME = "store";
const SNAPSHOT_DIR_NAME = "snapshots";
const PATH_INDEX_FILE = "path-index.json";
const SAVE_DEBOUNCE_MS = 300;

/**
 * Per-PDF sharded JSON storage backed by PDF.js documentFingerprint.
 * - Zero vault-wide scanning on PDF open
 * - Debounced async writes to avoid disk thrashing
 * - Rename-safe via fingerprint + vault rename listener
 */
export class AnnotationStore {
  private readonly storeDir: string;
  private readonly snapshotDir: string;
  private readonly pathIndexFile: string;
  private pathIndex: PathFingerprintIndex = {};
  private cache = new Map<string, PdfAnnotationDocument>();
  private saveTimers = new Map<string, number>();
  private listeners = new Set<(fingerprint: string) => void>();

  constructor(private readonly app: App, pluginDir: string) {
    this.storeDir = normalizePath(`${pluginDir}/${STORE_DIR_NAME}`);
    this.snapshotDir = normalizePath(`${pluginDir}/${SNAPSHOT_DIR_NAME}`);
    this.pathIndexFile = normalizePath(`${this.storeDir}/${PATH_INDEX_FILE}`);
  }

  async initialize(): Promise<void> {
    const adapter = this.app.vault.adapter;
    if (!(await adapter.exists(this.storeDir))) {
      await adapter.mkdir(this.storeDir);
    }
    if (!(await adapter.exists(this.snapshotDir))) {
      await adapter.mkdir(this.snapshotDir);
    }
    if (await adapter.exists(this.pathIndexFile)) {
      try {
        const raw = await adapter.read(this.pathIndexFile);
        this.pathIndex = JSON.parse(raw) as PathFingerprintIndex;
      } catch (err) {
        console.error("[pdf-enhancer] Failed to parse path-index.json:", err);
        this.pathIndex = {};
      }
    }
  }

  onChange(listener: (fingerprint: string) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emitChange(fingerprint: string): void {
    for (const listener of this.listeners) {
      listener(fingerprint);
    }
  }

  private getDocPath(fingerprint: string): string {
    const safeId = fingerprint.replace(/[^a-zA-Z0-9_-]/g, "_");
    return normalizePath(`${this.storeDir}/${safeId}.json`);
  }

  getFingerprintByPath(pdfPath: string): string | undefined {
    return this.pathIndex[pdfPath];
  }

  getCachedDocument(fingerprint: string): PdfAnnotationDocument | undefined {
    return this.cache.get(fingerprint);
  }

  async loadDocument(
    fingerprint: string,
    pdfPath: string
  ): Promise<PdfAnnotationDocument> {
    const existing = this.cache.get(fingerprint);
    if (existing) {
      if (existing.pdfPath !== pdfPath) {
        existing.pdfPath = pdfPath;
        await this.updatePathMapping(pdfPath, fingerprint);
        this.scheduleSave(fingerprint);
      }
      return existing;
    }

    const adapter = this.app.vault.adapter;
    const filePath = this.getDocPath(fingerprint);
    let doc: PdfAnnotationDocument;

    if (await adapter.exists(filePath)) {
      try {
        const raw = await adapter.read(filePath);
        doc = JSON.parse(raw) as PdfAnnotationDocument;
        doc.pdfPath = pdfPath;
      } catch (err) {
        console.error(`[pdf-enhancer] Failed to read ${filePath}:`, err);
        doc = this.createEmptyDocument(fingerprint, pdfPath);
      }
    } else {
      doc = this.createEmptyDocument(fingerprint, pdfPath);
    }

    this.cache.set(fingerprint, doc);
    await this.updatePathMapping(pdfPath, fingerprint);
    return doc;
  }

  async handleFileRename(oldPath: string, newPath: string): Promise<void> {
    const fingerprint = this.pathIndex[oldPath];
    if (!fingerprint) return;

    delete this.pathIndex[oldPath];
    this.pathIndex[newPath] = fingerprint;
    await this.persistPathIndex();

    const doc = this.cache.get(fingerprint);
    if (doc) {
      doc.pdfPath = newPath;
      this.scheduleSave(fingerprint);
    }
  }

  addHighlight(fingerprint: string, highlight: PdfHighlight): void {
    const doc = this.cache.get(fingerprint);
    if (!doc) return;
    doc.highlights.push(highlight);
    doc.updatedAt = Date.now();
    this.scheduleSave(fingerprint);
    this.emitChange(fingerprint);
  }

  updateHighlight(
    fingerprint: string,
    highlightId: string,
    patch: Partial<
      Pick<PdfHighlight, "colorId" | "comment" | "text" | "snapshotPath" | "packedInto">
    >
  ): PdfHighlight | undefined {
    const doc = this.cache.get(fingerprint);
    if (!doc) return undefined;
    const target = doc.highlights.find((h) => h.id === highlightId);
    if (!target) return undefined;

    Object.assign(target, patch, { updatedAt: Date.now() });
    doc.updatedAt = Date.now();
    this.scheduleSave(fingerprint);
    this.emitChange(fingerprint);
    return target;
  }

  async saveSnapshot(highlightId: string, pngData: ArrayBuffer): Promise<string> {
    const filePath = normalizePath(`${this.snapshotDir}/${highlightId}.png`);
    await this.app.vault.adapter.writeBinary(filePath, pngData);
    return filePath;
  }

  async readSnapshotBinary(snapshotPath: string): Promise<ArrayBuffer | null> {
    const adapter = this.app.vault.adapter;
    if (!(await adapter.exists(snapshotPath))) return null;
    return await adapter.readBinary(snapshotPath);
  }

  getSnapshotResourcePath(snapshotPath: string): string {
    return this.app.vault.adapter.getResourcePath(snapshotPath);
  }

  removeHighlight(fingerprint: string, highlightId: string): boolean {
    const doc = this.cache.get(fingerprint);
    if (!doc) return false;
    const target = doc.highlights.find((h) => h.id === highlightId);
    if (!target) return false;

    doc.highlights = doc.highlights.filter((h) => h.id !== highlightId);
    doc.updatedAt = Date.now();
    this.scheduleSave(fingerprint);
    this.emitChange(fingerprint);

    // Clean up orphaned snapshot file asynchronously
    if (target.snapshotPath) {
      const snap = target.snapshotPath;
      void this.app.vault.adapter.exists(snap).then((exists) => {
        if (exists) void this.app.vault.adapter.remove(snap);
      });
    }
    return true;
  }

  async flushAll(): Promise<void> {
    const pending = Array.from(this.saveTimers.keys());
    for (const fp of pending) {
      const timer = this.saveTimers.get(fp);
      if (timer !== undefined) window.clearTimeout(timer);
      this.saveTimers.delete(fp);
      await this.writeDocumentNow(fp);
    }
  }

  private createEmptyDocument(
    fingerprint: string,
    pdfPath: string
  ): PdfAnnotationDocument {
    return {
      version: 1,
      fingerprint,
      pdfPath,
      updatedAt: Date.now(),
      highlights: [],
    };
  }

  private scheduleSave(fingerprint: string): void {
    const existing = this.saveTimers.get(fingerprint);
    if (existing !== undefined) window.clearTimeout(existing);

    const timer = window.setTimeout(() => {
      this.saveTimers.delete(fingerprint);
      void this.writeDocumentNow(fingerprint);
    }, SAVE_DEBOUNCE_MS);
    this.saveTimers.set(fingerprint, timer);
  }

  private async writeDocumentNow(fingerprint: string): Promise<void> {
    const doc = this.cache.get(fingerprint);
    if (!doc) return;
    const filePath = this.getDocPath(fingerprint);
    await this.app.vault.adapter.write(filePath, JSON.stringify(doc, null, 2));
  }

  private async updatePathMapping(
    pdfPath: string,
    fingerprint: string
  ): Promise<void> {
    if (this.pathIndex[pdfPath] === fingerprint) return;
    this.pathIndex[pdfPath] = fingerprint;
    await this.persistPathIndex();
  }

  private async persistPathIndex(): Promise<void> {
    await this.app.vault.adapter.write(
      this.pathIndexFile,
      JSON.stringify(this.pathIndex, null, 2)
    );
  }
}

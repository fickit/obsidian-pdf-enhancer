/**
 * Normalized rectangle relative to a PDF page's viewport (values in [0, 1]).
 * Zoom-independent and compatible with both text selections and rectangular crops.
 */
export interface NormalizedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type HighlightKind = "text" | "area";

export interface PageHighlightRegion {
  /** 1-indexed PDF page number */
  page: number;
  rects: NormalizedRect[];
}

export interface PdfHighlight {
  /** Stable unique identifier, e.g. "hl-a1b2c3d4" */
  id: string;
  /** Primary 1-indexed PDF page number */
  page: number;
  kind: HighlightKind;
  /** Highlight pen color ID (references HighlightColor.id) */
  colorId: string;
  /** Extracted text content (empty string for pure area crops) */
  text: string;
  /** Optional user comment/annotation written in the sidebar */
  comment: string;
  /** Normalized bounding rects on the primary page */
  rects: NormalizedRect[];
  /** Additional page regions for cross-page area crops/snapshots */
  extraRegions?: PageHighlightRegion[];
  /** Optional PNG snapshot stored in plugin snapshots dir (for formulas/figures) */
  snapshotPath?: string;
  /** Vault-relative paths of Markdown notes where this highlight has been packed */
  packedInto: string[];
  createdAt: number;
  updatedAt: number;
}

/**
 * Per-PDF sidecar JSON schema stored under:
 * .obsidian/plugins/pdf-enhancer/store/<fingerprint>.json
 */
export interface PdfAnnotationDocument {
  version: 1;
  /** PDF.js documentFingerprint (survives file rename/move) */
  fingerprint: string;
  /** Last known vault-relative path to the PDF */
  pdfPath: string;
  updatedAt: number;
  highlights: PdfHighlight[];
}

/**
 * Lightweight path -> fingerprint lookup map stored in store/path-index.json
 */
export type PathFingerprintIndex = Record<string, string>;

export interface MarkdownBacklinkLocation {
  mdPath: string;
  /** 0-indexed start line in the Markdown file */
  startLine: number;
  /** 0-indexed end line in the Markdown file */
  endLine: number;
}

export interface ActivePenState {
  /** When true, releasing mouse selection immediately highlights with colorId */
  enabled: boolean;
  colorId: string;
}

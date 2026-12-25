import { setIcon } from "obsidian";
import { getColorDisplayName, t } from "../i18n";
import { PdfHighlight } from "../types/annotation";
import { HighlightColor } from "../types/settings";

export interface SelectionToolbarCallbacks {
  onPickColor: (colorId: string) => void;
  onHighlightAndComment: (colorId: string) => void;
  onHighlightWithSnapshot: (colorId: string) => void;
}

export interface HighlightPopoverCallbacks {
  onChangeColor: (highlightId: string, colorId: string) => void;
  onSaveComment: (highlightId: string, comment: string) => void;
  onDelete: (highlightId: string) => void;
}

/**
 * Lightweight floating toolbar shown near a PDF text selection,
 * and quick-edit popover shown when clicking an existing highlight.
 */
export class SelectionToolbar {
  private el: HTMLElement | null = null;
  private docClickCleanup: (() => void) | null = null;

  showForSelection(
    anchorRect: DOMRect,
    colors: HighlightColor[],
    defaultColorId: string,
    callbacks: SelectionToolbarCallbacks
  ): void {
    this.hide();

    const container = createDiv({ cls: "pdf-enhancer-floating-toolbar" });

    const i18n = t();
    for (const color of colors) {
      const label = getColorDisplayName(color.id, color.name);
      const btn = container.createEl("button", {
        cls: "pdf-enhancer-color-dot",
        attr: {
          type: "button",
          title: i18n.toolbarColorTitle(label, color.shortcutKey),
          "aria-label": label,
        },
      });
      btn.setCssProps({ "--dot-color": color.hex });
      setIcon(btn, color.icon);
      btn.addEventListener("mousedown", (e) => e.preventDefault());
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.hide();
        callbacks.onPickColor(color.id);
      });
    }

    container.createDiv({ cls: "pdf-enhancer-toolbar-divider" });

    const commentBtn = container.createEl("button", {
      cls: "pdf-enhancer-toolbar-action",
      text: i18n.toolbarComment,
      attr: { type: "button", title: i18n.toolbarCommentTitle },
    });
    commentBtn.addEventListener("mousedown", (e) => e.preventDefault());
    commentBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.hide();
      callbacks.onHighlightAndComment(defaultColorId);
    });

    const snapBtn = container.createEl("button", {
      cls: "pdf-enhancer-toolbar-action",
      text: i18n.toolbarSnapshot,
      attr: { type: "button", title: i18n.toolbarSnapshotTitle },
    });
    snapBtn.addEventListener("mousedown", (e) => e.preventDefault());
    snapBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.hide();
      callbacks.onHighlightWithSnapshot(defaultColorId);
    });

    this.mountAt(container, anchorRect);
  }

  showForHighlight(
    highlight: PdfHighlight,
    anchorRect: DOMRect,
    colors: HighlightColor[],
    callbacks: HighlightPopoverCallbacks,
    autoFocusComment = false
  ): void {
    this.hide();

    const container = createDiv({ cls: "pdf-enhancer-highlight-popover" });

    // Top bar: color dots + delete button
    const topBar = container.createDiv({ cls: "pdf-enhancer-popover-header" });

    const i18n = t();
    const colorRow = topBar.createDiv({ cls: "pdf-enhancer-popover-colors" });
    for (const color of colors) {
      const label = getColorDisplayName(color.id, color.name);
      const btn = colorRow.createEl("button", {
        cls:
          color.id === highlight.colorId
            ? "pdf-enhancer-color-dot is-selected"
            : "pdf-enhancer-color-dot",
        attr: { type: "button", title: label },
      });
      btn.setCssProps({ "--dot-color": color.hex });
      setIcon(btn, color.icon);
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        callbacks.onChangeColor(highlight.id, color.id);
        colorRow
          .querySelectorAll(".pdf-enhancer-color-dot")
          .forEach((d) => d.classList.remove("is-selected"));
        btn.classList.add("is-selected");
      });
    }

    const delBtn = topBar.createEl("button", {
      cls: "pdf-enhancer-popover-delete",
      text: i18n.popoverDelete,
      attr: { type: "button", title: i18n.popoverDeleteTitle },
    });
    delBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.hide();
      callbacks.onDelete(highlight.id);
    });

    // Comment textarea
    const textarea = container.createEl("textarea", {
      cls: "pdf-enhancer-popover-textarea",
      placeholder: i18n.popoverPlaceholder,
    });
    textarea.value = highlight.comment;
    textarea.rows = 3;
    textarea.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        callbacks.onSaveComment(highlight.id, textarea.value.trim());
        this.hide();
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        this.hide();
      }
    });

    // Footer actions
    const footer = container.createDiv({ cls: "pdf-enhancer-popover-footer" });

    footer.createSpan({
      cls: "pdf-enhancer-popover-meta",
      text: `p.${highlight.page}`,
    });

    const saveBtn = footer.createEl("button", {
      cls: "mod-cta pdf-enhancer-popover-save",
      text: i18n.popoverSave,
      attr: { type: "button" },
    });
    saveBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      callbacks.onSaveComment(highlight.id, textarea.value.trim());
      this.hide();
    });

    this.mountAt(container, anchorRect);

    if (autoFocusComment) {
      window.requestAnimationFrame(() => {
        textarea.focus();
        textarea.selectionStart = textarea.value.length;
        textarea.selectionEnd = textarea.value.length;
      });
    }
  }

  isOpen(): boolean {
    return this.el !== null;
  }

  hide(): void {
    if (this.docClickCleanup) {
      this.docClickCleanup();
      this.docClickCleanup = null;
    }
    if (this.el) {
      this.el.remove();
      this.el = null;
    }
  }

  private mountAt(el: HTMLElement, anchorRect: DOMRect): void {
    document.body.appendChild(el);
    this.el = el;

    const elRect = el.getBoundingClientRect();
    const margin = 8;
    let top = anchorRect.top - elRect.height - margin;
    if (top < margin) {
      top = anchorRect.bottom + margin;
    }

    let left = anchorRect.left + anchorRect.width / 2 - elRect.width / 2;
    left = Math.max(margin, Math.min(window.innerWidth - elRect.width - margin, left));

    el.setCssStyles({
      top: `${Math.round(top)}px`,
      left: `${Math.round(left)}px`,
    });

    const onOutsideMouseDown = (evt: MouseEvent) => {
      if (this.el && !this.el.contains(evt.target as Node)) {
        this.hide();
      }
    };
    // Defer listener so the triggering click/mouseup doesn't immediately dismiss
    const timer = window.setTimeout(() => {
      document.addEventListener("mousedown", onOutsideMouseDown, true);
    }, 0);

    this.docClickCleanup = () => {
      window.clearTimeout(timer);
      document.removeEventListener("mousedown", onOutsideMouseDown, true);
    };
  }
}

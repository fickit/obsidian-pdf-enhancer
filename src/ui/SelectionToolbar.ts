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

    const container = document.createElement("div");
    container.className = "pdf-enhancer-floating-toolbar";

    const i18n = t();
    for (const color of colors) {
      const label = getColorDisplayName(color.id, color.name);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pdf-enhancer-color-dot";
      btn.style.setProperty("--dot-color", color.hex);
      btn.title = i18n.toolbarColorTitle(label, color.shortcutKey);
      btn.setAttribute("aria-label", label);
      setIcon(btn, color.icon);
      btn.addEventListener("mousedown", (e) => e.preventDefault());
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.hide();
        callbacks.onPickColor(color.id);
      });
      container.appendChild(btn);
    }

    const divider = document.createElement("div");
    divider.className = "pdf-enhancer-toolbar-divider";
    container.appendChild(divider);

    const commentBtn = document.createElement("button");
    commentBtn.type = "button";
    commentBtn.className = "pdf-enhancer-toolbar-action";
    commentBtn.textContent = i18n.toolbarComment;
    commentBtn.title = i18n.toolbarCommentTitle;
    commentBtn.addEventListener("mousedown", (e) => e.preventDefault());
    commentBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.hide();
      callbacks.onHighlightAndComment(defaultColorId);
    });
    container.appendChild(commentBtn);

    const snapBtn = document.createElement("button");
    snapBtn.type = "button";
    snapBtn.className = "pdf-enhancer-toolbar-action";
    snapBtn.textContent = i18n.toolbarSnapshot;
    snapBtn.title = i18n.toolbarSnapshotTitle;
    snapBtn.addEventListener("mousedown", (e) => e.preventDefault());
    snapBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.hide();
      callbacks.onHighlightWithSnapshot(defaultColorId);
    });
    container.appendChild(snapBtn);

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

    const container = document.createElement("div");
    container.className = "pdf-enhancer-highlight-popover";

    // Top bar: color dots + delete button
    const topBar = document.createElement("div");
    topBar.className = "pdf-enhancer-popover-header";

    const i18n = t();
    const colorRow = document.createElement("div");
    colorRow.className = "pdf-enhancer-popover-colors";
    for (const color of colors) {
      const label = getColorDisplayName(color.id, color.name);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pdf-enhancer-color-dot";
      if (color.id === highlight.colorId) {
        btn.classList.add("is-selected");
      }
      btn.style.setProperty("--dot-color", color.hex);
      btn.title = label;
      setIcon(btn, color.icon);
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        callbacks.onChangeColor(highlight.id, color.id);
        colorRow
          .querySelectorAll(".pdf-enhancer-color-dot")
          .forEach((d) => d.classList.remove("is-selected"));
        btn.classList.add("is-selected");
      });
      colorRow.appendChild(btn);
    }
    topBar.appendChild(colorRow);

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "pdf-enhancer-popover-delete";
    delBtn.textContent = i18n.popoverDelete;
    delBtn.title = i18n.popoverDeleteTitle;
    delBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.hide();
      callbacks.onDelete(highlight.id);
    });
    topBar.appendChild(delBtn);
    container.appendChild(topBar);

    // Comment textarea
    const textarea = document.createElement("textarea");
    textarea.className = "pdf-enhancer-popover-textarea";
    textarea.placeholder = i18n.popoverPlaceholder;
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
    container.appendChild(textarea);

    // Footer actions
    const footer = document.createElement("div");
    footer.className = "pdf-enhancer-popover-footer";

    const pageBadge = document.createElement("span");
    pageBadge.className = "pdf-enhancer-popover-meta";
    pageBadge.textContent = `p.${highlight.page}`;
    footer.appendChild(pageBadge);

    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.className = "mod-cta pdf-enhancer-popover-save";
    saveBtn.textContent = i18n.popoverSave;
    saveBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      callbacks.onSaveComment(highlight.id, textarea.value.trim());
      this.hide();
    });
    footer.appendChild(saveBtn);
    container.appendChild(footer);

    this.mountAt(container, anchorRect);

    if (autoFocusComment) {
      requestAnimationFrame(() => {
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

    el.style.top = `${Math.round(top)}px`;
    el.style.left = `${Math.round(left)}px`;

    const onOutsideMouseDown = (evt: MouseEvent) => {
      if (this.el && !this.el.contains(evt.target as Node)) {
        this.hide();
      }
    };
    // Defer listener so the triggering click/mouseup doesn't immediately dismiss
    const timer = setTimeout(() => {
      document.addEventListener("mousedown", onOutsideMouseDown, true);
    }, 0);

    this.docClickCleanup = () => {
      clearTimeout(timer);
      document.removeEventListener("mousedown", onOutsideMouseDown, true);
    };
  }
}

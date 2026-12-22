import { Notice } from "obsidian";
import type PdfEnhancerPlugin from "../main";
import { PdfLeafController } from "../pdf/SelectionManager";
import { SelectionToolbar } from "../ui/SelectionToolbar";

/**
 * Manages PDF-scoped single-key shortcuts (1-5, H, C, Esc, Alt+1-5, Ctrl/Cmd+Z)
 * with strict input-focus guards, plus Obsidian native Command Palette commands.
 */
export class ShortcutManager {
  private boundKeyDown: (evt: KeyboardEvent) => void;

  constructor(
    private readonly plugin: PdfEnhancerPlugin,
    private readonly getActiveController: () => PdfLeafController | null,
    private readonly toolbar: SelectionToolbar,
    private readonly onPenStateChange: () => void
  ) {
    this.boundKeyDown = (evt: KeyboardEvent) => this.handleKeyDown(evt);
  }

  register(): void {
    // Capture-free window keydown; filtered strictly to active PDF view & non-editable targets
    this.plugin.registerDomEvent(window, "keydown", this.boundKeyDown);
    this.registerCommands();
  }

  private registerCommands(): void {
    this.plugin.addCommand({
      id: "highlight-selection-default",
      name: "Highlight selection with active pen color",
      checkCallback: (checking) => {
        const ctrl = this.getActiveController();
        if (!ctrl) return false;
        if (!checking) {
          ctrl.highlightCurrentSelection(this.plugin.penState.colorId, false);
        }
        return true;
      },
    });

    this.plugin.addCommand({
      id: "highlight-selection-and-comment",
      name: "Highlight selection and add comment",
      checkCallback: (checking) => {
        const ctrl = this.getActiveController();
        if (!ctrl) return false;
        if (!checking) {
          ctrl.highlightCurrentSelection(this.plugin.penState.colorId, true);
        }
        return true;
      },
    });

    this.plugin.addCommand({
      id: "undo-last-pdf-highlight",
      name: "Undo last highlight in active PDF",
      checkCallback: (checking) => {
        const ctrl = this.getActiveController();
        if (!ctrl) return false;
        if (!checking) {
          ctrl.undoLastHighlight();
        }
        return true;
      },
    });

    // Register quick pen-select commands for each configured color slot (1..5)
    this.plugin.settings.colors.forEach((color) => {
      this.plugin.addCommand({
        id: `toggle-pen-color-${color.id}`,
        name: `Toggle highlighter pen: ${color.name} (${color.shortcutKey})`,
        callback: () => {
          this.togglePenColor(color.id);
        },
      });
    });
  }

  private togglePenColor(colorId: string): void {
    const color = this.plugin.settings.colors.find((c) => c.id === colorId);
    const label = color ? color.name : colorId;

    if (this.plugin.penState.enabled && this.plugin.penState.colorId === colorId) {
      this.plugin.penState.enabled = false;
      new Notice("PDF Enhancer: Highlighter pen OFF");
    } else {
      this.plugin.penState.enabled = true;
      this.plugin.penState.colorId = colorId;
      new Notice(`PDF Enhancer: Pen [${label}] ON (select text to highlight, Esc to exit)`);
    }
    this.onPenStateChange();
  }

  private handleKeyDown(evt: KeyboardEvent): void {
    if (!this.plugin.settings.enableSingleKeyShortcuts) return;
    if (isEditableElement(evt.target)) return;

    const controller = this.getActiveController();
    if (!controller) return;

    // Ensure focus/interaction is within the active PDF leaf
    const activeEl = document.activeElement;
    if (
      activeEl &&
      activeEl !== document.body &&
      !controller.adapter.containerEl.contains(activeEl)
    ) {
      return;
    }

    // Esc: close floating toolbar or exit continuous highlighter pen mode
    if (evt.key === "Escape") {
      if (this.toolbar.isOpen()) {
        this.toolbar.hide();
        evt.preventDefault();
        return;
      }
      if (this.plugin.penState.enabled) {
        this.plugin.penState.enabled = false;
        this.onPenStateChange();
        new Notice("PDF Enhancer: Highlighter pen OFF");
        evt.preventDefault();
      }
      return;
    }

    // Ctrl/Cmd + Z: undo last highlight in active PDF
    if ((evt.ctrlKey || evt.metaKey) && !evt.shiftKey && !evt.altKey && evt.key.toLowerCase() === "z") {
      if (controller.undoLastHighlight()) {
        evt.preventDefault();
      }
      return;
    }

    // Alt + 1~5: toggle continuous highlighter pen for that color
    if (evt.altKey && !evt.ctrlKey && !evt.metaKey) {
      const color = this.plugin.settings.colors.find((c) => c.shortcutKey === evt.key);
      if (color) {
        evt.preventDefault();
        this.togglePenColor(color.id);
      }
      return;
    }

    // Plain single-key shortcuts (no modifier keys except Shift for C/H)
    if (evt.ctrlKey || evt.metaKey || evt.altKey) return;

    // 1~5: immediately highlight current selection with that color
    const matchedColor = this.plugin.settings.colors.find((c) => c.shortcutKey === evt.key);
    if (matchedColor) {
      if (controller.highlightCurrentSelection(matchedColor.id, false)) {
        this.plugin.penState.colorId = matchedColor.id;
        this.onPenStateChange();
        evt.preventDefault();
      }
      return;
    }

    const lower = evt.key.toLowerCase();

    // H: highlight selection with active/default pen color
    if (lower === "h" && !evt.shiftKey) {
      if (controller.highlightCurrentSelection(this.plugin.penState.colorId, false)) {
        evt.preventDefault();
      }
      return;
    }

    // C or Shift+H: highlight selection & open comment box immediately
    if (lower === "c" || (lower === "h" && evt.shiftKey)) {
      if (controller.highlightCurrentSelection(this.plugin.penState.colorId, true)) {
        evt.preventDefault();
      }
    }
  }
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  if (target.closest(".cm-editor") || target.closest(".modal-container")) return true;
  return false;
}

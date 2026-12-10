import { PIECE_IDS } from "../core/pieces";
import {
  DEFAULT_KEY_BINDINGS,
  INPUT_ACTIONS,
  swapKeyBinding,
  tryBindKey,
  type InputAction,
} from "../input/bindings";
import { formatKeyCode } from "../input/key-format";
import { t, type Locale, type MessageKey } from "../i18n";
import { resetStyleColors, settingsForStyle, type Settings } from "./model";
import { isVisualStyle } from "./styles";

const ACTION_LABELS: Readonly<Record<InputAction, MessageKey>> = {
  left: "settings.actionLeft",
  right: "settings.actionRight",
  softDrop: "settings.actionSoftDrop",
  hardDrop: "settings.actionHardDrop",
  rotateCounterclockwise: "settings.actionRotateCounterclockwise",
  rotateClockwise: "settings.actionRotateClockwise",
  hold: "settings.actionHold",
  pause: "settings.actionPause",
};

interface PendingConflict {
  readonly action: InputAction;
  readonly code: string;
}

function requiredElement<T extends HTMLElement>(
  document: Document,
  id: string,
): T {
  const element = document.getElementById(id);
  if (!(element instanceof HTMLElement)) {
    throw new Error(`Missing settings element: #${id}`);
  }
  return element as T;
}

export class SettingsPanel {
  private readonly dialog: HTMLDialogElement;
  private readonly colorControls: HTMLElement;
  private readonly keyBindings: HTMLElement;
  private readonly keyStatus: HTMLElement;
  private readonly keyConflict: HTMLElement;
  private readonly keyConflictMessage: HTMLElement;
  private readonly swapButton: HTMLButtonElement;
  private readonly cancelConflictButton: HTMLButtonElement;
  private readonly closeButton: HTMLButtonElement;
  private settings: Settings;
  private capturing: InputAction | null = null;
  private pendingConflict: PendingConflict | null = null;
  private statusKind: "capture" | "reserved" | null = null;

  constructor(
    settings: Settings,
    private readonly onChange: (settings: Settings) => void,
    private readonly onOpen: () => void,
    private readonly onClose: () => void,
    private readonly document: Document = window.document,
  ) {
    this.settings = settings;
    this.dialog = requiredElement<HTMLDialogElement>(
      document,
      "settings-dialog",
    );
    this.colorControls = requiredElement(document, "piece-color-controls");
    this.keyBindings = requiredElement(document, "key-bindings");
    this.keyStatus = requiredElement(document, "key-status");
    this.keyConflict = requiredElement(document, "key-conflict");
    this.keyConflictMessage = requiredElement(document, "key-conflict-message");
    this.swapButton = requiredElement<HTMLButtonElement>(document, "swap-keys");
    this.cancelConflictButton = requiredElement<HTMLButtonElement>(
      document,
      "cancel-key-conflict",
    );
    this.closeButton = requiredElement<HTMLButtonElement>(
      document,
      "settings-close",
    );

    this.createColorControls();
    this.bindEvents();
    this.render(settings);
  }

  open(): void {
    if (this.dialog.open) return;
    this.render(this.settings);
    this.onOpen();
    this.dialog.showModal();
  }

  render(settings: Settings): void {
    this.settings = settings;
    requiredElement<HTMLSelectElement>(this.document, "display-mode").value =
      settings.mode;
    requiredElement<HTMLSelectElement>(this.document, "visual-style").value =
      settings.style;
    requiredElement<HTMLSelectElement>(this.document, "locale").value =
      settings.locale;
    requiredElement<HTMLSelectElement>(
      this.document,
      "effect-intensity",
    ).value = settings.effectIntensity;
    requiredElement<HTMLElement>(this.document, "camera-control").hidden =
      settings.mode !== "3d";
    requiredElement<HTMLSelectElement>(this.document, "camera-preset").value =
      settings.camera;
    requiredElement<HTMLInputElement>(this.document, "background-color").value =
      settings.backgroundColor;
    requiredElement<HTMLInputElement>(this.document, "sound-muted").checked =
      settings.sound.muted;
    requiredElement<HTMLInputElement>(this.document, "sound-volume").value =
      String(settings.sound.volume);
    requiredElement<HTMLOutputElement>(
      this.document,
      "sound-volume-value",
    ).value = `${Math.round(settings.sound.volume * 100)}%`;
    requiredElement<HTMLInputElement>(this.document, "das-range").value =
      String(settings.dasMs);
    requiredElement<HTMLOutputElement>(this.document, "das-value").value =
      String(settings.dasMs);
    requiredElement<HTMLInputElement>(this.document, "arr-range").value =
      String(settings.arrMs);
    requiredElement<HTMLOutputElement>(this.document, "arr-value").value =
      String(settings.arrMs);

    for (const id of PIECE_IDS) {
      requiredElement<HTMLInputElement>(
        this.document,
        `piece-color-${id}`,
      ).value = settings.pieceColors[id];
    }
    this.renderBindings();
  }

  private createColorControls(): void {
    for (const id of PIECE_IDS) {
      const label = this.document.createElement("label");
      label.className = "color-picker";
      const name = this.document.createElement("span");
      name.textContent = id;
      const input = this.document.createElement("input");
      input.type = "color";
      input.id = `piece-color-${id}`;
      input.setAttribute(
        "aria-label",
        t(this.settings.locale, "settings.pieceColor", { id }),
      );
      input.addEventListener("input", () => {
        this.update({
          ...this.settings,
          pieceColors: {
            ...this.settings.pieceColors,
            [id]: input.value,
          },
        });
      });
      label.append(name, input);
      this.colorControls.append(label);
    }
  }

  private bindEvents(): void {
    requiredElement<HTMLButtonElement>(
      this.document,
      "settings-open",
    ).addEventListener("click", () => this.open());
    requiredElement<HTMLButtonElement>(
      this.document,
      "overlay-settings",
    ).addEventListener("click", () => this.open());
    this.closeButton.addEventListener("click", () => this.dialog.close());
    this.dialog.addEventListener("close", () => {
      this.capturing = null;
      this.pendingConflict = null;
      this.statusKind = null;
      this.keyConflict.hidden = true;
      this.showKeyStatus("");
      this.onClose();
    });
    this.dialog.addEventListener("cancel", (event) => {
      if (this.capturing) {
        event.preventDefault();
        this.capturing = null;
        this.statusKind = null;
        this.showKeyStatus("");
        this.renderBindings();
      }
    });
    this.document.addEventListener("keydown", (event) => {
      if (!this.dialog.open) return;
      if (!this.capturing) return;
      event.preventDefault();
      event.stopPropagation();
      this.captureKey(event.code);
    });

    requiredElement<HTMLSelectElement>(
      this.document,
      "display-mode",
    ).addEventListener("change", (event) => {
      const mode = (event.currentTarget as HTMLSelectElement).value;
      if (mode === "2d" || mode === "3d")
        this.update({ ...this.settings, mode });
    });
    requiredElement<HTMLSelectElement>(
      this.document,
      "camera-preset",
    ).addEventListener("change", (event) => {
      const camera = (event.currentTarget as HTMLSelectElement).value;
      if (camera === "front" || camera === "top" || camera === "tilted") {
        this.update({ ...this.settings, camera });
      }
    });
    requiredElement<HTMLSelectElement>(
      this.document,
      "visual-style",
    ).addEventListener("change", (event) => {
      const style = (event.currentTarget as HTMLSelectElement).value;
      if (isVisualStyle(style))
        this.update(settingsForStyle(this.settings, style));
    });
    requiredElement<HTMLSelectElement>(
      this.document,
      "locale",
    ).addEventListener("change", (event) => {
      const locale = (event.currentTarget as HTMLSelectElement).value;
      if (locale === "es" || locale === "en") {
        this.update({ ...this.settings, locale });
        this.renderTranslations(locale);
        this.renderConflictMessage();
      }
    });
    requiredElement<HTMLSelectElement>(
      this.document,
      "effect-intensity",
    ).addEventListener("change", (event) => {
      const intensity = (event.currentTarget as HTMLSelectElement)
        .value as Settings["effectIntensity"];
      this.update({ ...this.settings, effectIntensity: intensity });
    });
    requiredElement<HTMLInputElement>(
      this.document,
      "background-color",
    ).addEventListener("input", (event) => {
      this.update({
        ...this.settings,
        backgroundColor: (event.currentTarget as HTMLInputElement).value,
      });
    });
    requiredElement<HTMLButtonElement>(
      this.document,
      "reset-colors",
    ).addEventListener("click", () =>
      this.update(resetStyleColors(this.settings)),
    );
    requiredElement<HTMLInputElement>(
      this.document,
      "sound-muted",
    ).addEventListener("change", (event) => {
      this.update({
        ...this.settings,
        sound: {
          ...this.settings.sound,
          muted: (event.currentTarget as HTMLInputElement).checked,
        },
      });
    });
    requiredElement<HTMLInputElement>(
      this.document,
      "sound-volume",
    ).addEventListener("input", (event) => {
      this.update({
        ...this.settings,
        sound: {
          ...this.settings.sound,
          volume: Number((event.currentTarget as HTMLInputElement).value),
        },
      });
    });
    requiredElement<HTMLInputElement>(
      this.document,
      "das-range",
    ).addEventListener("input", (event) => {
      this.update({
        ...this.settings,
        dasMs: Number((event.currentTarget as HTMLInputElement).value),
      });
    });
    requiredElement<HTMLInputElement>(
      this.document,
      "arr-range",
    ).addEventListener("input", (event) => {
      this.update({
        ...this.settings,
        arrMs: Number((event.currentTarget as HTMLInputElement).value),
      });
    });

    this.swapButton.addEventListener("click", () => {
      const conflict = this.pendingConflict;
      if (!conflict) return;
      this.pendingConflict = null;
      this.update({
        ...this.settings,
        keyBindings: swapKeyBinding(
          this.settings.keyBindings,
          conflict.action,
          conflict.code,
        ),
      });
      this.statusKind = null;
      this.showKeyStatus("");
    });
    this.cancelConflictButton.addEventListener("click", () => {
      this.pendingConflict = null;
      this.statusKind = null;
      this.showKeyStatus("");
      this.renderBindings();
    });
    requiredElement<HTMLButtonElement>(
      this.document,
      "reset-keys",
    ).addEventListener("click", () => {
      this.pendingConflict = null;
      this.capturing = null;
      this.statusKind = null;
      this.update({
        ...this.settings,
        keyBindings: { ...DEFAULT_KEY_BINDINGS },
      });
      this.showKeyStatus("");
    });
  }

  private captureKey(code: string): void {
    if (!this.capturing) return;
    const action = this.capturing;
    const result = tryBindKey(this.settings.keyBindings, action, code);
    if (result.ok) {
      this.capturing = null;
      this.pendingConflict = null;
      this.statusKind = null;
      this.update({ ...this.settings, keyBindings: result.bindings });
      this.showKeyStatus("");
      return;
    }
    if (result.reason === "reserved") {
      this.statusKind = "reserved";
      this.showKeyStatus(t(this.settings.locale, "settings.reservedKey"));
      return;
    }

    const conflict = result.conflicts[0];
    if (!conflict) return;
    this.pendingConflict = { action, code };
    this.capturing = null;
    this.statusKind = null;
    this.showKeyStatus("");
    this.renderConflictMessage();
    this.keyConflict.hidden = false;
    this.swapButton.focus();
  }

  private update(settings: Settings): void {
    this.settings = settings;
    this.onChange(settings);
    this.render(settings);
  }

  private renderBindings(): void {
    this.keyBindings.replaceChildren();
    for (const action of INPUT_ACTIONS) {
      const row = this.document.createElement("div");
      row.className = "key-binding-row";
      const label = this.document.createElement("span");
      label.textContent = t(this.settings.locale, ACTION_LABELS[action]);
      const current = this.document.createElement("kbd");
      current.textContent = this.settings.keyBindings[action]
        .map((code) => formatKeyCode(code, this.settings.locale))
        .join(" / ");
      const button = this.document.createElement("button");
      button.type = "button";
      button.className = "secondary-button";
      button.textContent =
        this.capturing === action
          ? t(this.settings.locale, "settings.pressKey")
          : t(this.settings.locale, "settings.changeKey");
      button.setAttribute(
        "aria-label",
        `${t(this.settings.locale, "settings.changeKey")}: ${label.textContent}`,
      );
      button.addEventListener("click", () => {
        this.capturing = action;
        this.pendingConflict = null;
        this.statusKind = "capture";
        this.showKeyStatus(t(this.settings.locale, "settings.pressKey"));
        this.renderBindings();
        this.keyBindings
          .querySelectorAll<HTMLButtonElement>("button")
          .item(INPUT_ACTIONS.indexOf(action))
          ?.focus();
      });
      row.append(label, current, button);
      this.keyBindings.append(row);
    }
    this.keyConflict.hidden = this.pendingConflict === null;
  }

  private showKeyStatus(message: string): void {
    this.keyStatus.textContent = message;
    this.keyStatus.hidden = message.length === 0;
  }

  private renderConflictMessage(): void {
    const pending = this.pendingConflict;
    if (!pending) return;
    const action = this.settings.keyBindings;
    const conflict = INPUT_ACTIONS.find(
      (candidate) =>
        candidate !== pending.action &&
        action[candidate].includes(pending.code),
    );
    if (!conflict) return;
    this.keyConflictMessage.textContent = t(
      this.settings.locale,
      "settings.keyConflict",
      {
        key: formatKeyCode(pending.code, this.settings.locale),
        action: t(this.settings.locale, ACTION_LABELS[conflict]),
      },
    );
  }

  private renderTranslations(locale: Locale): void {
    this.document.documentElement.lang = locale;
    for (const element of this.document.querySelectorAll<HTMLElement>(
      "[data-i18n]",
    )) {
      const key = element.dataset.i18n as MessageKey;
      element.textContent = t(locale, key);
    }
    for (const element of this.document.querySelectorAll<HTMLElement>(
      "[data-i18n-aria]",
    )) {
      const key = element.dataset.i18nAria as MessageKey;
      element.setAttribute("aria-label", t(locale, key));
    }
    for (const id of PIECE_IDS) {
      requiredElement<HTMLInputElement>(
        this.document,
        `piece-color-${id}`,
      ).setAttribute("aria-label", t(locale, "settings.pieceColor", { id }));
    }
    if (this.statusKind === "capture") {
      this.showKeyStatus(t(locale, "settings.pressKey"));
    } else if (this.statusKind === "reserved") {
      this.showKeyStatus(t(locale, "settings.reservedKey"));
    }
  }
}

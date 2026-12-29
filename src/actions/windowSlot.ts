import streamDeck, {
  action,
  KeyDownEvent,
  SingletonAction,
  WillAppearEvent,
  WillDisappearEvent,
  type JsonObject,
} from "@elgato/streamdeck";
import { windowManager } from "../windowManager";

type SlotSettings = JsonObject & {
  slotIndex?: number;
};

function shortTitle(raw: string, maxLen = 14): string {
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxLen) return cleaned;
  return cleaned.slice(0, maxLen - 1) + "…";
}

function emptySvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72">
    <rect width="72" height="72" rx="10" fill="#18181b"/>
    <rect x="20" y="20" width="32" height="32" rx="6" fill="none" stroke="#3f3f46" stroke-width="2" stroke-dasharray="4 4"/>
  </svg>`;
  return `data:image/svg+xml;charset=utf8,${encodeURIComponent(svg)}`;
}

function fallbackIconSvg(label: string): string {
  const ch = (label.trim()[0] || "?").toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72">
    <rect width="72" height="72" rx="10" fill="#27272a"/>
    <circle cx="36" cy="30" r="18" fill="#3b82f6"/>
    <text x="36" y="37" font-family="Segoe UI, sans-serif" font-size="22" font-weight="bold" fill="#ffffff" text-anchor="middle">${ch}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf8,${encodeURIComponent(svg)}`;
}

function feedbackSvg(kind: "ok" | "alert"): string {
  if (kind === "ok") {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72">
      <rect width="72" height="72" rx="12" fill="#14532d"/>
      <polyline points="20,38 31,49 52,24" fill="none" stroke="#4ade80" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;
    return `data:image/svg+xml;charset=utf8,${encodeURIComponent(svg)}`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72">
    <rect width="72" height="72" rx="12" fill="#7c2d12"/>
    <polygon points="36,16 58,54 14,54" fill="none" stroke="#fbbf24" stroke-width="4" stroke-linejoin="round"/>
    <line x1="36" y1="30" x2="36" y2="42" stroke="#fbbf24" stroke-width="4" stroke-linecap="round"/>
    <circle cx="36" cy="48" r="2.5" fill="#fbbf24"/>
  </svg>`;
  return `data:image/svg+xml;charset=utf8,${encodeURIComponent(svg)}`;
}

function dividerSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72">
    <rect width="72" height="72" fill="#09090b"/>
    <line x1="36" y1="6" x2="36" y2="66" stroke="#27272a" stroke-width="4" stroke-linecap="round"/>
  </svg>`;
  return `data:image/svg+xml;charset=utf8,${encodeURIComponent(svg)}`;
}

@action({ UUID: "com.koszy.window-switcher.slot" })
export class WindowSlotAction extends SingletonAction<SlotSettings> {
  private activeActions = new Map<
    string,
    { slotIndex: number; col?: number; row?: number; action: WillAppearEvent<SlotSettings>["action"] }
  >();

  constructor() {
    super();
    windowManager.onChange(() => {
      void this.updateAll();
    });
  }

  private isDividerCell(col?: number): boolean {
    if (typeof col !== "number") return false;
    return windowManager.getDividerColumns().includes(col);
  }

  private getWindowForEntry(
    slotIndex: number,
    col?: number,
    row?: number
  ) {
    if (windowManager.getSplitByMonitor() && typeof col === "number" && typeof row === "number") {
      const divCols = windowManager.getDividerColumns();
      if (divCols.includes(col)) {
        return undefined;
      }
      if (divCols.length > 0) {
        const leftWidth = divCols[0];
        const rightStart = divCols[divCols.length - 1] + 1;
        const rightWidth = 8 - rightStart;
        if (col < leftWidth) {
          return windowManager.getWindowForMonitorSlot(1, row * leftWidth + col);
        }
        return windowManager.getWindowForMonitorSlot(2, row * rightWidth + (col - rightStart));
      }
      if (col < 4) {
        return windowManager.getWindowForMonitorSlot(1, row * 4 + col);
      }
      return windowManager.getWindowForMonitorSlot(2, row * 4 + (col - 4));
    }
    return windowManager.getWindowAtSlot(slotIndex);
  }

  private getSlotIndex(settings: SlotSettings, actionObj: WillAppearEvent<SlotSettings>["action"]): number {
    if (typeof settings.slotIndex === "number" && settings.slotIndex >= 0) {
      return settings.slotIndex;
    }
    // Auto-assign slot index based on registration order if not explicitly set
    let idx = 0;
    for (const key of this.activeActions.keys()) {
      if (key === actionObj.id) break;
      idx++;
    }
    return idx;
  }

  public override async onWillAppear(ev: WillAppearEvent<SlotSettings>): Promise<void> {
    const slotIndex =
      typeof ev.payload.settings.slotIndex === "number"
        ? ev.payload.settings.slotIndex
        : this.activeActions.size;
    const coords = "coordinates" in ev.payload ? ev.payload.coordinates : undefined;
    const col = coords?.column;
    const row = coords?.row;

    this.activeActions.set(ev.action.id, { slotIndex, col, row, action: ev.action });
    windowManager.onSlotVisible();
    await this.renderAction(ev.action, slotIndex, col, row);
  }

  public override onWillDisappear(ev: WillDisappearEvent<SlotSettings>): void {
    if (this.activeActions.delete(ev.action.id)) {
      windowManager.onSlotHidden();
    }
  }

  private async flashFeedback(
    act: WillAppearEvent<SlotSettings>["action"],
    slotIndex: number,
    kind: "ok" | "alert",
    col?: number,
    row?: number
  ): Promise<void> {
    await act.setImage(feedbackSvg(kind));
    setTimeout(() => {
      void this.renderAction(act, slotIndex, col, row);
    }, 500);
  }

  public override async onKeyDown(ev: KeyDownEvent<SlotSettings>): Promise<void> {
    const entry = this.activeActions.get(ev.action.id);
    const slotIndex = entry ? entry.slotIndex : this.getSlotIndex(ev.payload.settings, ev.action);
    const col = entry?.col;
    const row = entry?.row;
    if (this.isDividerCell(col)) {
      return;
    }

    const win = this.getWindowForEntry(slotIndex, col, row);

    if (!win) {
      await this.flashFeedback(ev.action, slotIndex, "alert", col, row);
      await windowManager.refresh();
      return;
    }

    const ok = await windowManager.focusWindow(win.hwnd);
    if (ok) {
      if (windowManager.getAutoClose()) {
        await streamDeck.profiles.switchToProfile(ev.action.device.id);
      } else {
        await this.flashFeedback(ev.action, slotIndex, "ok", col, row);
      }
    } else {
      await this.flashFeedback(ev.action, slotIndex, "alert", col, row);
      await windowManager.refresh();
    }
  }

  private async renderAction(
    act: WillAppearEvent<SlotSettings>["action"],
    slotIndex: number,
    col?: number,
    row?: number
  ): Promise<void> {
    if (this.isDividerCell(col)) {
      await act.setImage(dividerSvg());
      await act.setTitle("");
      return;
    }

    const win = this.getWindowForEntry(slotIndex, col, row);
    if (!win) {
      await act.setImage(emptySvg());
      await act.setTitle("");
      return;
    }

    const img = win.icon ?? fallbackIconSvg(win.processName || win.title);
    await act.setImage(img);
    await act.setTitle(shortTitle(win.processName || win.title));
  }

  public async updateAll(): Promise<void> {
    const entries = Array.from(this.activeActions.values());
    await Promise.all(entries.map((e) => this.renderAction(e.action, e.slotIndex, e.col, e.row)));
  }
}

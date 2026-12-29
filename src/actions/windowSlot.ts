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

@action({ UUID: "com.koszy.window-switcher.slot" })
export class WindowSlotAction extends SingletonAction<SlotSettings> {
  private activeActions = new Map<string, { slotIndex: number; action: WillAppearEvent<SlotSettings>["action"] }>();

  constructor() {
    super();
    windowManager.onChange(() => {
      void this.updateAll();
    });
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

    this.activeActions.set(ev.action.id, { slotIndex, action: ev.action });
    await this.renderAction(ev.action, slotIndex);
  }

  public override onWillDisappear(ev: WillDisappearEvent<SlotSettings>): void {
    this.activeActions.delete(ev.action.id);
  }

  private async flashFeedback(
    act: WillAppearEvent<SlotSettings>["action"],
    slotIndex: number,
    kind: "ok" | "alert"
  ): Promise<void> {
    await act.setImage(feedbackSvg(kind));
    setTimeout(() => {
      void this.renderAction(act, slotIndex);
    }, 500);
  }

  public override async onKeyDown(ev: KeyDownEvent<SlotSettings>): Promise<void> {
    const entry = this.activeActions.get(ev.action.id);
    const slotIndex = entry ? entry.slotIndex : this.getSlotIndex(ev.payload.settings, ev.action);
    const win = windowManager.getWindowAtSlot(slotIndex);

    if (!win) {
      await this.flashFeedback(ev.action, slotIndex, "alert");
      await windowManager.refresh();
      return;
    }

    const ok = await windowManager.focusWindow(win.hwnd);
    if (ok) {
      if (windowManager.getAutoClose()) {
        await streamDeck.profiles.switchToProfile(ev.action.device.id);
      } else {
        await this.flashFeedback(ev.action, slotIndex, "ok");
      }
    } else {
      await this.flashFeedback(ev.action, slotIndex, "alert");
      await windowManager.refresh();
    }
  }

  private async renderAction(
    act: WillAppearEvent<SlotSettings>["action"],
    slotIndex: number
  ): Promise<void> {
    const win = windowManager.getWindowAtSlot(slotIndex);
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
    await Promise.all(entries.map((e) => this.renderAction(e.action, e.slotIndex)));
  }
}

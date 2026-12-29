import streamDeck, {
  action,
  KeyDownEvent,
  SingletonAction,
  WillAppearEvent,
  WillDisappearEvent,
} from "@elgato/streamdeck";
import { windowManager, type OpenWindow } from "../windowManager";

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

function dividerSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72">
    <rect width="72" height="72" fill="#09090b"/>
    <line x1="36" y1="6" x2="36" y2="66" stroke="#27272a" stroke-width="4" stroke-linecap="round"/>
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

@action({ UUID: "com.koszy.window-switcher.monitor" })
export class MonitorFilterAction extends SingletonAction {
  private activeActions = new Map<string, { col: number; row: number; action: WillAppearEvent["action"] }>();

  constructor() {
    super();
    windowManager.onChange(() => {
      void this.updateAll();
    });
  }

  private isSlotMode(): boolean {
    return windowManager.getSplitByMonitor() && windowManager.getDividerColumns().length > 0;
  }

  private getSlotWindow(col: number, row: number): OpenWindow | undefined {
    const divCols = windowManager.getDividerColumns();
    if (divCols.includes(col)) return undefined;
    const leftWidth = divCols[0];
    const rightStart = divCols[divCols.length - 1] + 1;
    const rightWidth = 8 - rightStart;
    if (col < leftWidth) {
      return windowManager.getWindowForMonitorSlot(1, row * leftWidth + col);
    }
    return windowManager.getWindowForMonitorSlot(2, row * rightWidth + (col - rightStart));
  }

  private async renderAction(act: WillAppearEvent["action"], col: number, row: number): Promise<void> {
    if (this.isSlotMode()) {
      if (windowManager.getDividerColumns().includes(col)) {
        await act.setImage(dividerSvg());
        await act.setTitle("");
        return;
      }
      const win = this.getSlotWindow(col, row);
      if (!win) {
        await act.setImage(emptySvg());
        await act.setTitle("");
        return;
      }
      const img = win.icon ?? fallbackIconSvg(win.processName || win.title);
      await act.setImage(img);
      await act.setTitle(shortTitle(win.processName || win.title));
      return;
    }

    const selected = windowManager.getSelectedMonitor();
    const label = selected === 0 ? "ALL\nMON" : `MON ${selected}`;
    await act.setImage("imgs/actions/monitor");
    await act.setTitle(label);
  }

  private async updateAll(): Promise<void> {
    await Promise.all(
      Array.from(this.activeActions.values()).map((e) => this.renderAction(e.action, e.col, e.row))
    );
  }

  public override async onWillAppear(ev: WillAppearEvent): Promise<void> {
    const coords = "coordinates" in ev.payload ? ev.payload.coordinates : undefined;
    const col = coords?.column ?? 5;
    const row = coords?.row ?? 3;
    this.activeActions.set(ev.action.id, { col, row, action: ev.action });
    await this.renderAction(ev.action, col, row);
  }

  public override onWillDisappear(ev: WillDisappearEvent): void {
    this.activeActions.delete(ev.action.id);
  }

  public override async onKeyDown(ev: KeyDownEvent): Promise<void> {
    const entry = this.activeActions.get(ev.action.id);
    const col = entry?.col ?? 5;
    const row = entry?.row ?? 3;

    if (this.isSlotMode()) {
      if (windowManager.getDividerColumns().includes(col)) {
        return;
      }
      const win = this.getSlotWindow(col, row);
      if (!win) {
        await ev.action.setImage(feedbackSvg("alert"));
        setTimeout(() => void this.renderAction(ev.action, col, row), 500);
        await windowManager.refresh();
        return;
      }
      const ok = await windowManager.focusWindow(win.hwnd);
      if (ok) {
        if (windowManager.getAutoClose()) {
          await streamDeck.profiles.switchToProfile(ev.action.device.id);
        } else {
          await ev.action.setImage(feedbackSvg("ok"));
          setTimeout(() => void this.renderAction(ev.action, col, row), 500);
        }
      } else {
        await ev.action.setImage(feedbackSvg("alert"));
        setTimeout(() => void this.renderAction(ev.action, col, row), 500);
        await windowManager.refresh();
      }
      return;
    }

    windowManager.cycleMonitor();
    await this.renderAction(ev.action, col, row);
    await windowManager.refresh();
  }
}

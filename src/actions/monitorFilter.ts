import {
  action,
  KeyDownEvent,
  SingletonAction,
  WillAppearEvent,
  WillDisappearEvent,
} from "@elgato/streamdeck";
import { windowManager } from "../windowManager";

function blankSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72">
    <rect width="72" height="72" fill="#09090b"/>
  </svg>`;
  return `data:image/svg+xml;charset=utf8,${encodeURIComponent(svg)}`;
}

@action({ UUID: "com.koszy.window-switcher.monitor" })
export class MonitorFilterAction extends SingletonAction {
  private activeActions = new Map<string, WillAppearEvent["action"]>();

  constructor() {
    super();
    windowManager.onChange(() => {
      void this.updateAll();
    });
  }

  private isHidden(): boolean {
    return windowManager.getSplitByMonitor() && windowManager.getSplitDivider();
  }

  private async renderAction(act: WillAppearEvent["action"]): Promise<void> {
    if (this.isHidden()) {
      await act.setImage(blankSvg());
      await act.setTitle("");
      return;
    }
    const selected = windowManager.getSelectedMonitor();
    const label = selected === 0 ? "ALL\nMON" : `MON ${selected}`;
    await act.setImage("imgs/actions/monitor");
    await act.setTitle(label);
  }

  private async updateAll(): Promise<void> {
    await Promise.all(Array.from(this.activeActions.values()).map((a) => this.renderAction(a)));
  }

  public override async onWillAppear(ev: WillAppearEvent): Promise<void> {
    this.activeActions.set(ev.action.id, ev.action);
    await this.renderAction(ev.action);
  }

  public override onWillDisappear(ev: WillDisappearEvent): void {
    this.activeActions.delete(ev.action.id);
  }

  public override async onKeyDown(ev: KeyDownEvent): Promise<void> {
    if (this.isHidden()) {
      return;
    }
    windowManager.cycleMonitor();
    await this.renderAction(ev.action);
    await windowManager.refresh();
  }
}

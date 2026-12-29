import {
  action,
  KeyDownEvent,
  SingletonAction,
  WillAppearEvent,
} from "@elgato/streamdeck";
import { windowManager } from "../windowManager";

@action({ UUID: "com.koszy.window-switcher.monitor" })
export class MonitorFilterAction extends SingletonAction {
  private updateTitle(act: WillAppearEvent["action"]): Promise<void> {
    const selected = windowManager.getSelectedMonitor();
    const label = selected === 0 ? "ALL\nMON" : `MON ${selected}`;
    return act.setTitle(label);
  }

  public override async onWillAppear(ev: WillAppearEvent): Promise<void> {
    await this.updateTitle(ev.action);
  }

  public override async onKeyDown(ev: KeyDownEvent): Promise<void> {
    windowManager.cycleMonitor();
    await this.updateTitle(ev.action);
    await windowManager.refresh();
  }
}

import {
  action,
  KeyDownEvent,
  SingletonAction,
  WillAppearEvent,
} from "@elgato/streamdeck";
import { windowManager } from "../windowManager";

@action({ UUID: "com.koszy.window-switcher.refresh" })
export class RefreshAction extends SingletonAction {
  public override async onWillAppear(ev: WillAppearEvent): Promise<void> {
    await ev.action.setTitle("Refresh");
  }

  public override async onKeyDown(ev: KeyDownEvent): Promise<void> {
    await windowManager.refresh();
    await ev.action.showOk();
  }
}

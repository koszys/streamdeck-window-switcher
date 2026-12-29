import streamDeck, {
  action,
  KeyDownEvent,
  SingletonAction,
  WillAppearEvent,
} from "@elgato/streamdeck";
import { windowManager } from "../windowManager";

@action({ UUID: "com.koszy.window-switcher.open" })
export class OpenSwitcherAction extends SingletonAction {
  public override async onWillAppear(ev: WillAppearEvent): Promise<void> {
    await ev.action.setTitle("Windows");
  }

  public override async onKeyDown(ev: KeyDownEvent): Promise<void> {
    await windowManager.refresh();
    await streamDeck.profiles.switchToProfile(ev.action.device.id, "WindowSwitcher");
  }
}

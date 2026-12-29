import streamDeck, {
  action,
  KeyDownEvent,
  SingletonAction,
  WillAppearEvent,
} from "@elgato/streamdeck";

@action({ UUID: "com.koszy.window-switcher.close" })
export class CloseSwitcherAction extends SingletonAction {
  public override async onWillAppear(ev: WillAppearEvent): Promise<void> {
    await ev.action.setTitle("Close");
  }

  public override async onKeyDown(ev: KeyDownEvent): Promise<void> {
    await streamDeck.profiles.switchToProfile(ev.action.device.id);
  }
}

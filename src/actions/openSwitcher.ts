import streamDeck, {
  action,
  DidReceiveSettingsEvent,
  KeyDownEvent,
  SingletonAction,
  WillAppearEvent,
  type JsonObject,
} from "@elgato/streamdeck";
import { windowManager, type SortOrder } from "../windowManager";

type OpenSettings = JsonObject & {
  defaultMonitor?: number;
  sortOrder?: SortOrder;
  autoClose?: boolean;
  splitByMonitor?: boolean;
  splitDivider?: boolean;
};

@action({ UUID: "com.koszy.window-switcher.open" })
export class OpenSwitcherAction extends SingletonAction<OpenSettings> {
  private applySettings(settings: OpenSettings): void {
    if (typeof settings.defaultMonitor === "number") {
      windowManager.setSelectedMonitor(settings.defaultMonitor);
    }
    if (settings.sortOrder === "opened" || settings.sortOrder === "name" || settings.sortOrder === "recent") {
      windowManager.setSortOrder(settings.sortOrder);
    }
    if (typeof settings.autoClose === "boolean") {
      windowManager.setAutoClose(settings.autoClose);
    }
    if (typeof settings.splitByMonitor === "boolean") {
      windowManager.setSplitByMonitor(settings.splitByMonitor);
    }
    if (typeof settings.splitDivider === "boolean") {
      windowManager.setSplitDivider(settings.splitDivider);
    }
  }

  public override async onWillAppear(ev: WillAppearEvent<OpenSettings>): Promise<void> {
    this.applySettings(ev.payload.settings);
    await ev.action.setTitle("Windows");
  }

  public override onDidReceiveSettings(ev: DidReceiveSettingsEvent<OpenSettings>): void {
    this.applySettings(ev.payload.settings);
  }

  public override async onKeyDown(ev: KeyDownEvent<OpenSettings>): Promise<void> {
    this.applySettings(ev.payload.settings);
    await windowManager.refresh();
    await streamDeck.profiles.switchToProfile(ev.action.device.id, "WindowSwitcher");
  }
}

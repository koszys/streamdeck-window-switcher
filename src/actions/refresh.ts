import {
  action,
  KeyDownEvent,
  SingletonAction,
  WillAppearEvent,
} from "@elgato/streamdeck";
import { windowManager } from "../windowManager";

function okSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72">
    <rect width="72" height="72" rx="12" fill="#14532d"/>
    <polyline points="20,38 31,49 52,24" fill="none" stroke="#4ade80" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
  return `data:image/svg+xml;charset=utf8,${encodeURIComponent(svg)}`;
}

@action({ UUID: "com.koszy.window-switcher.refresh" })
export class RefreshAction extends SingletonAction {
  public override async onWillAppear(ev: WillAppearEvent): Promise<void> {
    await ev.action.setTitle("Refresh");
  }

  public override async onKeyDown(ev: KeyDownEvent): Promise<void> {
    await windowManager.refresh();
    await ev.action.setImage(okSvg());
    setTimeout(() => {
      void ev.action.setImage("imgs/actions/refresh");
    }, 500);
  }
}

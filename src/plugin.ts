import streamDeck from "@elgato/streamdeck";
import { OpenSwitcherAction } from "./actions/openSwitcher";
import { CloseSwitcherAction } from "./actions/closeSwitcher";
import { WindowSlotAction } from "./actions/windowSlot";
import { MonitorFilterAction } from "./actions/monitorFilter";
import { RefreshAction } from "./actions/refresh";
import { windowManager } from "./windowManager";

// Register actions
streamDeck.actions.registerAction(new OpenSwitcherAction());
streamDeck.actions.registerAction(new CloseSwitcherAction());
streamDeck.actions.registerAction(new WindowSlotAction());
streamDeck.actions.registerAction(new MonitorFilterAction());
streamDeck.actions.registerAction(new RefreshAction());

// Connect to Stream Deck (background polling only runs while WindowSwitcher is open)
streamDeck.connect().then(() => {
  void windowManager.refresh();
});

# Stream Deck Window Switcher

A custom **Elgato Stream Deck** plugin (built for **Stream Deck XL** on Windows) that gives you a **single button** to open a live window switcher profile showing your open apps, their icons, and monitor filtering.

## Features

- **Single-button launcher** (`Open Window Switcher`): Opens a pre-built 8×4 `WindowSwitcher` profile (29 window slots, Monitor Filter, Refresh, and a red **X** Close button).
- **Live app icons & titles**: Automatically extracts icons from running Windows apps and updates every 3 seconds.
- **Monitor filtering**: Filter by **All Monitors**, **Monitor 1** (primary), **Monitor 2**, etc.
- **Property Inspector preferences** (click the **Open Window Switcher** button in the Stream Deck app):
  - **Default Monitor**: All Monitors or a specific display.
  - **Sort Order**:
    - *Order Opened (fixed slots)* — newly opened windows are appended to the end.
    - *App Name (A–Z)* — alphabetical by process name and title.
    - *Most Recently Focused* — Z-order.
  - **Auto-close**: Optionally return to your previous profile immediately after picking a window.
- **Close (`X`) button**: Returns you directly to the previous profile.

## Requirements

- Windows 10 or 11
- Node.js 24+
- Elgato Stream Deck app (6.5+ / 7.x)
- Stream Deck XL (`20GAT9901`, `DeviceType: 2`) for the included pre-built profile

## Development

```powershell
# Install dependencies (local to this project)
npm install

# Typecheck & build
npm run typecheck
npm run build

# Copy the PowerShell helper into the plugin bundle (first time or after editing scripts/windows-helper.ps1)
Copy-Item scripts\windows-helper.ps1 com.koszy.window-switcher.sdPlugin\scripts\windows-helper.ps1 -Force

# Validate & restart the plugin using the local @elgato/cli
npx streamdeck validate com.koszy.window-switcher.sdPlugin
npx streamdeck restart com.koszy.window-switcher
```

## Project Structure

```
streamdeck-window-switcher/
├── src/
│   ├── plugin.ts                  # Entry point & action registration
│   ├── windowManager.ts           # Window list, monitor filter, sorting, focus
│   └── actions/
│       ├── openSwitcher.ts        # Opens the WindowSwitcher profile & applies settings
│       ├── closeSwitcher.ts       # Returns to the previous profile
│       ├── windowSlot.ts          # Displays an app icon/title & focuses it
│       ├── monitorFilter.ts       # Cycles monitor filter (All, Mon 1, Mon 2, ...)
│       └── refresh.ts             # Forces an immediate refresh
├── scripts/
│   └── windows-helper.ps1         # Win32 helper for listing windows, monitors, icons & focus
└── com.koszy.window-switcher.sdPlugin/
    ├── manifest.json              # Plugin manifest & actions
    ├── WindowSwitcher.streamDeckProfile
    ├── ui/open-pi.html            # Property Inspector preferences UI
    └── imgs/                      # Plugin & action icons
```

## License

MIT

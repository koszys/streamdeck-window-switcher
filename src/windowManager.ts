import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { fileURLToPath } from "node:url";

const execFileAsync = promisify(execFile);

export interface OpenWindow {
  hwnd: number;
  title: string;
  processName: string;
  monitor: number;
  isMinimized: boolean;
  icon: string | null;
}

export interface MonitorInfo {
  index: number;
  device: string;
  isPrimary: boolean;
  width: number;
  height: number;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// At runtime, compiled bundle lives in com.koszy.window-switcher.sdPlugin/bin/plugin.js
// The helper script is copied next to it in scripts/windows-helper.ps1
const helperScriptPath = path.resolve(__dirname, "..", "scripts", "windows-helper.ps1");

async function runHelper(args: string[]): Promise<string> {
  const { stdout } = await execFileAsync(
    "powershell.exe",
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", helperScriptPath, ...args],
    {
      windowsHide: true,
      maxBuffer: 10 * 1024 * 1024,
    }
  );
  return stdout.trim();
}

class WindowManager {
  private windows: OpenWindow[] = [];
  private monitors: MonitorInfo[] = [];
  private selectedMonitor: number = 0; // 0 = All monitors, 1..N = specific monitor
  private listeners: Array<() => void> = [];

  public onChange(listener: () => void): void {
    this.listeners.push(listener);
  }

  private emitChange(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  public getSelectedMonitor(): number {
    return this.selectedMonitor;
  }

  public setSelectedMonitor(monitor: number): void {
    this.selectedMonitor = monitor;
    this.emitChange();
  }

  public cycleMonitor(): number {
    const count = this.monitors.length || 1;
    this.selectedMonitor = (this.selectedMonitor + 1) % (count + 1);
    this.emitChange();
    return this.selectedMonitor;
  }

  public getFilteredWindows(): OpenWindow[] {
    if (this.selectedMonitor === 0) {
      return this.windows;
    }
    return this.windows.filter((w) => w.monitor === this.selectedMonitor);
  }

  public getWindowAtSlot(slotIndex: number): OpenWindow | undefined {
    const list = this.getFilteredWindows();
    return list[slotIndex];
  }

  public getMonitorCount(): number {
    return this.monitors.length;
  }

  public async refresh(): Promise<OpenWindow[]> {
    try {
      const [winOut, monOut] = await Promise.all([
        runHelper(["-Mode", "list"]),
        runHelper(["-Mode", "monitors"]),
      ]);

      const parsedWins = winOut ? JSON.parse(winOut) : [];
      const rawWins: OpenWindow[] = Array.isArray(parsedWins) ? parsedWins : [parsedWins];
      // Keep a stable order so windows don't jump around when Z-order changes on focus
      rawWins.sort((a, b) => {
        const procCmp = (a.processName || "").localeCompare(b.processName || "");
        if (procCmp !== 0) return procCmp;
        const titleCmp = (a.title || "").localeCompare(b.title || "");
        if (titleCmp !== 0) return titleCmp;
        return a.hwnd - b.hwnd;
      });
      this.windows = rawWins;

      const parsedMons = monOut ? JSON.parse(monOut) : [];
      this.monitors = Array.isArray(parsedMons) ? parsedMons : [parsedMons];

      if (this.selectedMonitor > this.monitors.length) {
        this.selectedMonitor = 0;
      }

      this.emitChange();
      return this.windows;
    } catch (err) {
      console.error("Failed to refresh windows:", err);
      return this.windows;
    }
  }

  public async focusWindow(hwnd: number): Promise<boolean> {
    try {
      const out = await runHelper(["-Mode", "focus", "-Hwnd", String(hwnd)]);
      const parsed = out ? JSON.parse(out) : { ok: false };
      return !!parsed.ok;
    } catch (err) {
      console.error("Failed to focus window:", err);
      return false;
    }
  }
}

export const windowManager = new WindowManager();

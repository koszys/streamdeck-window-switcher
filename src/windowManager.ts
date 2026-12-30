import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { fileURLToPath } from "node:url";

const execFileAsync = promisify(execFile);

export type SortOrder = "opened" | "name" | "recent";
export type DividerMode = "none" | "2col" | "col2" | "col3" | "col4" | "col5";
export type RefreshPreset = "eco" | "balanced" | "live";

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
  private sortOrder: SortOrder = "opened";
  private autoClose: boolean = false;
  private splitByMonitor: boolean = false;
  private dividerMode: DividerMode = "none";
  // Tracks first-seen order so newly opened windows always go to the end in "opened" mode
  private seenOrder = new Map<number, number>();
  private nextSeenId = 1;
  private listeners: Array<() => void> = [];
  private visibleSlotCount = 0;
  private pollTimer: NodeJS.Timeout | null = null;
  private refreshPreset: RefreshPreset = "balanced";

  private getPollIntervalMs(): number {
    if (this.refreshPreset === "eco") return 0;
    if (this.refreshPreset === "live") return 2000;
    return 5000;
  }

  private restartPollTimer(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    const ms = this.getPollIntervalMs();
    if (this.visibleSlotCount > 0 && ms > 0) {
      this.pollTimer = setInterval(() => {
        void this.refresh();
      }, ms);
    }
  }

  public setRefreshPreset(preset: RefreshPreset): void {
    this.refreshPreset = preset;
    this.restartPollTimer();
  }

  public getRefreshPreset(): RefreshPreset {
    return this.refreshPreset;
  }

  public onSlotVisible(): void {
    this.visibleSlotCount++;
    if (this.visibleSlotCount === 1) {
      this.restartPollTimer();
    }
  }

  public onSlotHidden(): void {
    this.visibleSlotCount = Math.max(0, this.visibleSlotCount - 1);
    if (this.visibleSlotCount === 0 && this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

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

  public setSortOrder(order: SortOrder): void {
    this.sortOrder = order;
    this.applySort();
    this.emitChange();
  }

  public getSortOrder(): SortOrder {
    return this.sortOrder;
  }

  public setAutoClose(enabled: boolean): void {
    this.autoClose = enabled;
  }

  public getAutoClose(): boolean {
    return this.autoClose;
  }

  public setSplitByMonitor(enabled: boolean): void {
    this.splitByMonitor = enabled;
    this.emitChange();
  }

  public getSplitByMonitor(): boolean {
    return this.splitByMonitor;
  }

  public setDividerMode(mode: DividerMode): void {
    this.dividerMode = mode;
    this.emitChange();
  }

  public getDividerMode(): DividerMode {
    return this.dividerMode;
  }

  public getDividerColumns(): number[] {
    if (!this.splitByMonitor) return [];
    switch (this.dividerMode) {
      case "2col":
        return [3, 4];
      case "col2":
        return [2];
      case "col3":
        return [3];
      case "col4":
        return [4];
      case "col5":
        return [5];
      default:
        return [];
    }
  }

  public getWindowForMonitorSlot(monitor: number, slotIndex: number): OpenWindow | undefined {
    const list = this.windows.filter((w) => w.monitor === monitor);
    return list[slotIndex];
  }

  public cycleMonitor(): number {
    const count = this.monitors.length || 1;
    this.selectedMonitor = (this.selectedMonitor + 1) % (count + 1);
    this.emitChange();
    return this.selectedMonitor;
  }

  private applySort(): void {
    if (this.sortOrder === "recent") {
      return; // Keep raw Z-order from EnumWindows
    }
    if (this.sortOrder === "name") {
      this.windows.sort((a, b) => {
        const procCmp = (a.processName || "").localeCompare(b.processName || "");
        if (procCmp !== 0) return procCmp;
        const titleCmp = (a.title || "").localeCompare(b.title || "");
        if (titleCmp !== 0) return titleCmp;
        return a.hwnd - b.hwnd;
      });
      return;
    }
    // "opened": sort strictly by when we first saw each hwnd
    this.windows.sort((a, b) => {
      const orderA = this.seenOrder.get(a.hwnd) ?? Number.MAX_SAFE_INTEGER;
      const orderB = this.seenOrder.get(b.hwnd) ?? Number.MAX_SAFE_INTEGER;
      return orderA - orderB;
    });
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

      // Register any newly seen windows at the end, prune closed ones
      const currentHwnds = new Set(rawWins.map((w) => w.hwnd));
      for (const hwnd of this.seenOrder.keys()) {
        if (!currentHwnds.has(hwnd)) {
          this.seenOrder.delete(hwnd);
        }
      }
      for (const w of rawWins) {
        if (!this.seenOrder.has(w.hwnd)) {
          this.seenOrder.set(w.hwnd, this.nextSeenId++);
        }
      }

      this.windows = rawWins;
      this.applySort();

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

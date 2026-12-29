param(
    [Parameter(Mandatory = $true)]
    [ValidateSet("list", "focus", "monitors")]
    [string]$Mode,

    [Parameter(Mandatory = $false)]
    [long]$Hwnd = 0
)

$ErrorActionPreference = "SilentlyContinue"

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public class WinApi {
    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")]
    public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll")]
    public static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool IsIconic(IntPtr hWnd);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

    [DllImport("user32.dll")]
    public static extern int GetWindowTextLength(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("user32.dll")]
    public static extern int GetWindowLong(IntPtr hWnd, int nIndex);

    [DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    public static extern bool SetForegroundWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool BringWindowToTop(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);

    [DllImport("kernel32.dll")]
    public static extern uint GetCurrentThreadId();

    [DllImport("user32.dll")]
    public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);

    public static bool ForceForeground(IntPtr hWnd) {
        if (IsIconic(hWnd)) {
            ShowWindow(hWnd, SW_RESTORE);
        }
        IntPtr fg = GetForegroundWindow();
        if (fg == hWnd) return true;

        uint fgPid = 0;
        uint fgThread = GetWindowThreadProcessId(fg, out fgPid);
        uint curThread = GetCurrentThreadId();

        bool attached = false;
        if (fgThread != 0 && fgThread != curThread) {
            attached = AttachThreadInput(curThread, fgThread, true);
        }

        // Brief ALT tap satisfies Windows' foreground lock check
        keybd_event(0x12, 0, 0, UIntPtr.Zero);
        keybd_event(0x12, 0, 2, UIntPtr.Zero);

        BringWindowToTop(hWnd);
        bool ok = SetForegroundWindow(hWnd);

        if (attached) {
            AttachThreadInput(curThread, fgThread, false);
        }
        return ok;
    }

    [DllImport("dwmapi.dll")]
    public static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out int pvAttribute, int cbAttribute);

    public const int GWL_EXSTYLE = -20;
    public const int WS_EX_TOOLWINDOW = 0x00000080;
    public const int DWMWA_CLOAKED = 14;
    public const int SW_RESTORE = 9;

    public static bool IsCloaked(IntPtr hWnd) {
        int cloaked = 0;
        int hr = DwmGetWindowAttribute(hWnd, DWMWA_CLOAKED, out cloaked, Marshal.SizeOf(typeof(int)));
        return hr == 0 && cloaked != 0;
    }

    public static List<IntPtr> GetVisibleWindows() {
        List<IntPtr> handles = new List<IntPtr>();
        EnumWindows((hWnd, lParam) => {
            if (!IsWindowVisible(hWnd)) return true;
            if (IsCloaked(hWnd)) return true;
            int exStyle = GetWindowLong(hWnd, GWL_EXSTYLE);
            if ((exStyle & WS_EX_TOOLWINDOW) != 0) return true;
            int len = GetWindowTextLength(hWnd);
            if (len == 0) return true;
            handles.Add(hWnd);
            return true;
        }, IntPtr.Zero);
        return handles;
    }
}
"@

function Get-IconDataUrl([string]$ExePath) {
    if ([string]::IsNullOrEmpty($ExePath) -or -not (Test-Path $ExePath)) {
        return $null
    }
    try {
        $icon = [System.Drawing.Icon]::ExtractAssociatedIcon($ExePath)
        if ($null -eq $icon) { return $null }
        $bmp = New-Object System.Drawing.Bitmap(72, 72)
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        $g.Clear([System.Drawing.Color]::Transparent)
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.DrawImage($icon.ToBitmap(), 12, 12, 48, 48)
        $g.Dispose()
        $ms = New-Object System.IO.MemoryStream
        $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
        $b64 = [Convert]::ToBase64String($ms.ToArray())
        $ms.Dispose()
        $bmp.Dispose()
        $icon.Dispose()
        return "data:image/png;base64,$b64"
    } catch {
        return $null
    }
}

$screens = [System.Windows.Forms.Screen]::AllScreens | Sort-Object -Property @{ Expression = { -not $_.Primary } }, DeviceName

if ($Mode -eq "monitors") {
    $monList = @()
    for ($i = 0; $i -lt $screens.Length; $i++) {
        $s = $screens[$i]
        $monList += [PSCustomObject]@{
            index     = $i + 1
            device    = $s.DeviceName
            isPrimary = $s.Primary
            width     = $s.Bounds.Width
            height    = $s.Bounds.Height
        }
    }
    $monList | ConvertTo-Json -Compress
    exit 0
}

if ($Mode -eq "focus") {
    if ($Hwnd -eq 0) {
        @{ ok = $false; error = "Missing Hwnd" } | ConvertTo-Json -Compress
        exit 1
    }
    $ptr = [IntPtr]$Hwnd
    $ok = [WinApi]::ForceForeground($ptr)
    @{ ok = $ok } | ConvertTo-Json -Compress
    exit 0
}

if ($Mode -eq "list") {
    $iconCache = @{}
    $handles = [WinApi]::GetVisibleWindows()
    $results = @()

    foreach ($h in $handles) {
        $len = [WinApi]::GetWindowTextLength($h)
        $sb = New-Object System.Text.StringBuilder ($len + 1)
        [void][WinApi]::GetWindowText($h, $sb, $sb.Capacity)
        $title = $sb.ToString().Trim()
        if ([string]::IsNullOrEmpty($title)) { continue }
        if ($title -eq "Program Manager") { continue }

        [uint32]$pidVal = 0
        [void][WinApi]::GetWindowThreadProcessId($h, [ref]$pidVal)

        $procName = ""
        $exePath = ""
        try {
            $proc = Get-Process -Id $pidVal -ErrorAction Stop
            $procName = $proc.ProcessName
            $exePath = $proc.MainModule.FileName
        } catch {
            # Some elevated/system processes deny MainModule access
        }

        $screen = [System.Windows.Forms.Screen]::FromHandle($h)
        $monIndex = 1
        for ($i = 0; $i -lt $screens.Length; $i++) {
            if ($screens[$i].DeviceName -eq $screen.DeviceName) {
                $monIndex = $i + 1
                break
            }
        }

        $iconUrl = $null
        if (-not [string]::IsNullOrEmpty($exePath)) {
            if ($iconCache.ContainsKey($exePath)) {
                $iconUrl = $iconCache[$exePath]
            } else {
                $iconUrl = Get-IconDataUrl $exePath
                $iconCache[$exePath] = $iconUrl
            }
        }

        $results += [PSCustomObject]@{
            hwnd        = $h.ToInt64()
            title       = $title
            processName = $procName
            monitor     = $monIndex
            isMinimized = [WinApi]::IsIconic($h)
            icon        = $iconUrl
        }
    }

    ConvertTo-Json -InputObject @($results) -Compress -Depth 3
    exit 0
}

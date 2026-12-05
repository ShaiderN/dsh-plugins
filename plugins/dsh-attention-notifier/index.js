/**
 * Host half of the notification bundle.
 *
 * The page can raise a toast, but two window actions belong to the OS:
 * foregrounding the window after a click and flashing the taskbar button while
 * a toast waits. `window.focus()` does neither. This half exposes two small
 * routes that the page calls, and drives the Desktop window through Win32 from
 * the Electron shell process (`process.ppid` is the Desktop shell).
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const FOCUS_ROUTE = '/attention-notifier/focus';
const FLASH_ROUTE = '/attention-notifier/flash';
const STATE_DIR = join(tmpdir(), 'dsh-attention-notifier');
const SCRIPT_PATH = join(STATE_DIR, 'window-action.ps1');

const POWERSHELL_SCRIPT = [
  "param(",
  "  [Parameter(Mandatory = $true)][int] $TargetPid,",
  "  [Parameter(Mandatory = $true)][ValidateSet('focus', 'flash')][string] $Action",
  ")",
  "$ErrorActionPreference = 'Stop'",
  "Add-Type -TypeDefinition @'",
  'using System;',
  'using System.Runtime.InteropServices;',
  'public static class DshAttentionWindow {',
  '  [StructLayout(LayoutKind.Sequential)]',
  '  private struct FLASHWINFO {',
  '    public uint cbSize;',
  '    public IntPtr hwnd;',
  '    public uint dwFlags;',
  '    public uint uCount;',
  '    public uint dwTimeout;',
  '  }',
  '  [DllImport("user32.dll")] private static extern bool FlashWindowEx(ref FLASHWINFO info);',
  '  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);',
  '  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);',
  '  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);',
  '  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);',
  '  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();',
  '  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);',
  '  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool attach);',
  '  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();',
  '  public static bool FlashUntilForeground(IntPtr hwnd) {',
  '    FLASHWINFO info = new FLASHWINFO();',
  '    info.cbSize = (uint)Marshal.SizeOf(typeof(FLASHWINFO));',
  '    info.hwnd = hwnd;',
  '    info.dwFlags = 3u | 12u; // FLASHW_ALL | FLASHW_TIMERNOFG: keep flashing until foreground',
  '    info.uCount = 0;',
  '    info.dwTimeout = 0;',
  '    return FlashWindowEx(ref info);',
  '  }',
  '}',
  "'@",
  '$target = Get-Process -Id $TargetPid -ErrorAction Stop',
  '$handle = $target.MainWindowHandle',
  'if ($handle -eq [IntPtr]::Zero) {',
  '  if ($Action -eq "focus") {',
  '    $shell = New-Object -ComObject WScript.Shell',
  "    if ($shell.AppActivate($TargetPid)) { Write-Output 'activated-by-appactivate'; exit 0 }",
  '  }',
  "  Write-Output 'no-window'; exit 2",
  '}',
  'if ($Action -eq "flash") {',
  '  if ([DshAttentionWindow]::FlashUntilForeground($handle)) { Write-Output \'flashing\'; exit 0 }',
  "  Write-Output 'flash-refused'; exit 4",
  '}',
  'if ([DshAttentionWindow]::IsIconic($handle)) { [void][DshAttentionWindow]::ShowWindow($handle, 9) }',
  '[void][DshAttentionWindow]::BringWindowToTop($handle)',
  '$foreground = [DshAttentionWindow]::GetForegroundWindow()',
  '$foregroundPid = [uint32]0',
  '$foregroundThread = [DshAttentionWindow]::GetWindowThreadProcessId($foreground, [ref]$foregroundPid)',
  '$currentThread = [DshAttentionWindow]::GetCurrentThreadId()',
  '$attached = $false',
  'if ($foregroundThread -ne 0 -and $foregroundThread -ne $currentThread) {',
  '  $attached = [DshAttentionWindow]::AttachThreadInput($currentThread, $foregroundThread, $true)',
  '}',
  'if ([DshAttentionWindow]::SetForegroundWindow($handle)) {',
  '  if ($attached) { [void][DshAttentionWindow]::AttachThreadInput($currentThread, $foregroundThread, $false) }',
  "  Write-Output 'activated'; exit 0",
  '}',
  'if ($attached) { [void][DshAttentionWindow]::AttachThreadInput($currentThread, $foregroundThread, $false) }',
  '$shell = New-Object -ComObject WScript.Shell',
  "if ($shell.AppActivate($TargetPid)) { Write-Output 'activated-by-appactivate'; exit 0 }",
  "Write-Output 'foreground-refused'; exit 3",
].join('\n');

const ensureScript = () => {
  mkdirSync(STATE_DIR, { recursive: true });
  writeFileSync(SCRIPT_PATH, POWERSHELL_SCRIPT, 'utf8');
  return SCRIPT_PATH;
};

/**
 * Drive the Desktop window through the PowerShell/Win32 helper.
 * @param action - foreground the window after a click, or flash its taskbar button.
 */
const runWindowAction = (action) => {
  if (process.platform !== 'win32') return;
  const shellPid = process.ppid;
  if (typeof shellPid !== 'number' || shellPid <= 0) return;
  let script;
  try {
    script = ensureScript();
  } catch (error) {
    return;
  }
  let child;
  try {
    child = spawn('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      script,
      '-TargetPid',
      String(shellPid),
      '-Action',
      action,
    ], { windowsHide: true, stdio: 'ignore' });
  } catch (error) {
    return;
  }
  child.on('error', () => {});
};

/**
 * Register the click and flash routes once the Web carrier exists.
 * @param ctx - Host plugin context.
 */
export function apply(ctx) {
  ctx.inject(['webServer'], (scope) => {
    for (const [route, action] of [[FOCUS_ROUTE, 'focus'], [FLASH_ROUTE, 'flash']]) {
      scope.effect(() => scope.webServer.register({
        kind: 'exact',
        path: route,
        handler: (req, res) => {
          if (req.method !== 'POST') {
            res.statusCode = 405;
            res.setHeader('allow', 'POST');
            res.end();
            return;
          }
          runWindowAction(action);
          res.statusCode = 204;
          res.end();
        },
      }), 'attention-notifier: ' + action + ' route');
    }
  });
}

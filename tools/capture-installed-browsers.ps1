Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class WinCap2 {
  [StructLayout(LayoutKind.Sequential)]
  public struct RECT { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr hWnd, int X, int Y, int nWidth, int nHeight, bool bRepaint);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr hWnd, IntPtr hdcBlt, uint nFlags);
}
"@

function Test-NonBlack($bmp) {
  $nonBlack = 0
  $stepX = [Math]::Max(1, [int]($bmp.Width / 20))
  $stepY = [Math]::Max(1, [int]($bmp.Height / 20))
  for ($x = $stepX; $x -lt $bmp.Width; $x += $stepX) {
    for ($y = $stepY; $y -lt $bmp.Height; $y += $stepY) {
      $c = $bmp.GetPixel($x, $y)
      if ($c.R -gt 8 -or $c.G -gt 8 -or $c.B -gt 8) { $nonBlack++ }
    }
  }
  return $nonBlack -gt 10
}

$outDir = "d:\браузер\visual-comparisons\live-refs"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
$tmpRoot = Join-Path $env:TEMP ("void-ref-cap2-" + [guid]::NewGuid().ToString("N").Substring(0,8))
New-Item -ItemType Directory -Force -Path $tmpRoot | Out-Null

$browsers = @(
  @{ id="chrome";   name="Google Chrome";   exe="C:\Program Files\Google\Chrome\Application\chrome.exe"; args=@("--disable-gpu","--disable-gpu-compositing","--no-first-run","--no-default-browser-check","--new-window"); dirFlag="--user-data-dir=" },
  @{ id="edge";     name="Microsoft Edge";  exe="C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"; args=@("--disable-gpu","--disable-gpu-compositing","--no-first-run","--no-default-browser-check","--new-window"); dirFlag="--user-data-dir=" },
  @{ id="firefox";  name="Mozilla Firefox"; exe="C:\Users\aneme\AppData\Local\Programs\Mozilla Firefox\firefox.exe"; args=@("-no-remote","-new-window"); dirFlag="-profile "; isGecko=$true },
  @{ id="opera";    name="Opera";           exe="C:\Users\aneme\AppData\Local\Programs\Opera\opera.exe"; args=@("--disable-gpu","--disable-gpu-compositing","--no-first-run","--new-window"); dirFlag="--user-data-dir=" },
  @{ id="opera-gx"; name="Opera GX";        exe="C:\Users\aneme\AppData\Local\Programs\Opera GX\opera.exe"; args=@("--disable-gpu","--disable-gpu-compositing","--no-first-run","--new-window"); dirFlag="--user-data-dir=" },
  @{ id="brave";    name="Brave";           exe="C:\Users\aneme\AppData\Local\BraveSoftware\Brave-Browser\Application\brave.exe"; args=@("--disable-gpu","--disable-gpu-compositing","--no-first-run","--no-default-browser-check","--new-window"); dirFlag="--user-data-dir=" },
  @{ id="vivaldi";  name="Vivaldi";         exe="C:\Users\aneme\AppData\Local\Vivaldi\Application\vivaldi.exe"; args=@("--disable-gpu","--disable-gpu-compositing","--no-first-run","--new-window"); dirFlag="--user-data-dir=" },
  @{ id="zen";      name="Zen Browser";     exe="C:\Program Files\Zen Browser\zen.exe"; args=@("-no-remote","-new-window"); dirFlag="-profile "; isGecko=$true }
)

$results = @()
foreach ($b in $browsers) {
  $ver = (Get-Item $b.exe).VersionInfo.ProductVersion
  $prof = Join-Path $tmpRoot $b.id
  New-Item -ItemType Directory -Force -Path $prof | Out-Null
  if ($b.isGecko) {
    Set-Content -Path (Join-Path $prof "user.js") -Value "user_pref(`"layers.acceleration.disabled`", true);`nuser_pref(`"gfx.webrender.software`", true);`nuser_pref(`"browser.shell.checkDefaultBrowser`", false);`nuser_pref(`"browser.startup.homepage_override.mstone`", `"ignore`");"
  }
  $procName = [System.IO.Path]::GetFileNameWithoutExtension($b.exe)
  $beforeIds = @(Get-Process -Name $procName -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Id)
  $argList = @()
  if ($b.dirFlag -eq "-profile ") { $argList += @("-profile", "`"$prof`"") } else { $argList += ($b.dirFlag + "`"$prof`"") }
  $argList += $b.args
  try {
    Start-Process -FilePath $b.exe -ArgumentList $argList | Out-Null
    $hwnd = [IntPtr]::Zero
    $title = ""
    for ($i = 0; $i -lt 30; $i++) {
      Start-Sleep -Milliseconds 400
      $hit = Get-Process -Name $procName -ErrorAction SilentlyContinue | Where-Object { ($beforeIds -notcontains $_.Id) -and $_.MainWindowHandle -ne 0 } | Select-Object -First 1
      if ($hit) { $hwnd = $hit.MainWindowHandle; $title = $hit.MainWindowTitle; break }
    }
    $captured = $false
    $method = "none"
    $pngPath = Join-Path $outDir ($b.id + ".png")
    if ($hwnd -ne [IntPtr]::Zero) {
      [WinCap2]::ShowWindow($hwnd, 9) | Out-Null
      [WinCap2]::MoveWindow($hwnd, 40, 30, 1280, 800, $true) | Out-Null
      [WinCap2]::SetForegroundWindow($hwnd) | Out-Null
      Start-Sleep -Milliseconds 3000
      $r = New-Object WinCap2+RECT
      [WinCap2]::GetWindowRect($hwnd, [ref]$r) | Out-Null
      $w = [Math]::Max(1, $r.Right - $r.Left)
      $h = [Math]::Max(1, $r.Bottom - $r.Top)
      $bmp = New-Object System.Drawing.Bitmap($w, $h)
      $g = [System.Drawing.Graphics]::FromImage($bmp)
      $hdc = $g.GetHdc()
      [WinCap2]::PrintWindow($hwnd, $hdc, 2) | Out-Null
      $g.ReleaseHdc($hdc)
      if (Test-NonBlack $bmp) {
        $method = "PrintWindow(2)"
        $captured = $true
      } else {
        $hdc = $g.GetHdc()
        [WinCap2]::PrintWindow($hwnd, $hdc, 0) | Out-Null
        $g.ReleaseHdc($hdc)
        if (Test-NonBlack $bmp) {
          $method = "PrintWindow(0)"
          $captured = $true
        } else {
          try {
            $g.CopyFromScreen($r.Left, $r.Top, 0, 0, (New-Object System.Drawing.Size($w, $h)))
            if (Test-NonBlack $bmp) { $method = "CopyFromScreen"; $captured = $true }
          } catch {}
        }
      }
      $g.Dispose()
      if ($captured) { $bmp.Save($pngPath, [System.Drawing.Imaging.ImageFormat]::Png) }
      $bmp.Dispose()
    }
    Get-Process -Name $procName -ErrorAction SilentlyContinue | Where-Object { $beforeIds -notcontains $_.Id } | Stop-Process -Force -ErrorAction SilentlyContinue
    $results += [PSCustomObject]@{ id=$b.id; name=$b.name; version=$ver; launched=($hwnd -ne [IntPtr]::Zero); captured=$captured; method=$method; title=$title }
  } catch {
    $results += [PSCustomObject]@{ id=$b.id; name=$b.name; version=$ver; launched=$false; captured=$false; method="err"; title=$_.Exception.Message }
  }
}

Remove-Item -Recurse -Force -Path $tmpRoot -ErrorAction SilentlyContinue
$results | ConvertTo-Json -Depth 4 | Set-Content -Path (Join-Path $outDir "manifest.json") -Encoding UTF8
$results | Format-Table -AutoSize

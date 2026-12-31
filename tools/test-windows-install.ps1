$ErrorActionPreference='Stop'
if($env:GITHUB_ACTIONS -ne 'true'){throw 'This installation test runs only on an ephemeral GitHub Actions runner.'}
$root=Join-Path $env:RUNNER_TEMP 'void-stage8'
$install=Join-Path $root 'install'
$evidence=Join-Path $PWD 'stage8-evidence'
New-Item -ItemType Directory -Force $root,$evidence | Out-Null
$meta=Get-Content package.json -Raw|ConvertFrom-Json
$setup=(Resolve-Path ('stage-assets/'+$meta.build.nsis.artifactName)).Path
function Invoke-TestProcess($exe,$arguments) {
 $p=Start-Process -FilePath $exe -ArgumentList $arguments -PassThru
 if(!$p.WaitForExit(180000)){try{$p.Kill()}catch{};throw 'Installer timeout'}
 if($p.ExitCode -ne 0){throw "Installer exit $($p.ExitCode)"}
}
function Save-ExeIcon($exe,$output){
 Add-Type -AssemblyName System.Drawing
 if(!('VoidIconExtract' -as [type])){
  Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class VoidIconExtract {
 [DllImport("shell32.dll",CharSet=CharSet.Unicode)] public static extern uint ExtractIconEx(string f,int i,IntPtr[] l,IntPtr[] s,uint n);
 [DllImport("user32.dll")] public static extern bool DestroyIcon(IntPtr h);
}
"@
 }
 $large=[IntPtr[]]@([IntPtr]::Zero);$small=[IntPtr[]]@([IntPtr]::Zero)
 if([VoidIconExtract]::ExtractIconEx($exe,0,$large,$small,1) -lt 1 -or $large[0] -eq [IntPtr]::Zero){throw 'No executable icon'}
 try{
  $icon=[System.Drawing.Icon]::FromHandle($large[0]);$bitmap=$icon.ToBitmap()
  try{$bitmap.Save($output,[System.Drawing.Imaging.ImageFormat]::Png)}finally{$bitmap.Dispose();$icon.Dispose()}
 }finally{[VoidIconExtract]::DestroyIcon($large[0])|Out-Null;if($small[0] -ne [IntPtr]::Zero){[VoidIconExtract]::DestroyIcon($small[0])|Out-Null}}
}
Invoke-TestProcess $setup "/S /D=$install"
$exe=Join-Path $install (($meta.build.win.executableName ?? $meta.productName)+'.exe')
if(!(Test-Path -LiteralPath $exe)){throw 'Installed executable missing'}
Save-ExeIcon $exe (Join-Path $evidence 'application-icon.png')
Save-ExeIcon $setup (Join-Path $evidence 'installer-icon.png')
$ws=New-Object -ComObject WScript.Shell
$dirs=@([Environment]::GetFolderPath('Desktop'),(Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'))
$links=@()
foreach($dir in $dirs){
 if(Test-Path -LiteralPath $dir){
  foreach($f in (Get-ChildItem -LiteralPath $dir -Filter '*.lnk' -Recurse -File)){
   $l=$ws.CreateShortcut($f.FullName)
   if([string]::Equals($l.TargetPath,$exe,[StringComparison]::OrdinalIgnoreCase)){
    $links+=@{name=$f.Name;target=$l.TargetPath;icon=$l.IconLocation}
   }
  }
 }
}
if($links.Count -lt 2){throw 'Desktop and Start Menu shortcuts missing'}
$links | ConvertTo-Json | Set-Content (Join-Path $evidence 'shortcuts.json') -Encoding utf8
$reg='HKCU:\Software\Clients\StartMenuInternet\space.void.browser'
if(!(Test-Path -LiteralPath $reg)){throw 'Browser registration missing'}
$profile=Join-Path $root 'profile'
New-Item -ItemType Directory -Force $profile|Out-Null
$sentinel=Join-Path $profile 'preserve.txt'
Set-Content -LiteralPath $sentinel 'test profile'
if($env:TEST_PACKAGED_UI -eq 'true'){
 & node tools/test-stage9-packaged.mjs $exe $profile
 if($LASTEXITCODE -ne 0){throw 'Packaged browser smoke test failed'}
}
$p=Start-Process -FilePath $exe -ArgumentList "--user-data-dir=$profile" -PassThru
try{
 Start-Sleep -Seconds 10
 if($p.HasExited){throw "Application exited early: $($p.ExitCode)"}
}finally{
 if(!$p.HasExited){$p.CloseMainWindow()|Out-Null;if(!$p.WaitForExit(15000)){$p.Kill();$p.WaitForExit()}}
}
Invoke-TestProcess $setup "--updated /S /D=$install"
if(!(Test-Path -LiteralPath $sentinel)){throw 'Profile sentinel lost on update'}
$uninstaller=Get-ChildItem -LiteralPath $install -Filter 'Uninstall*.exe' -File|Select-Object -First 1
if(!$uninstaller){throw 'Uninstaller missing'}
Invoke-TestProcess $uninstaller.FullName '/S'
if(!(Test-Path -LiteralPath $sentinel)){throw 'Profile sentinel lost on uninstall'}
Write-Output 'Stage 8 Windows install, launch, update, uninstall and profile preservation passed.'

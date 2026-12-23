const {execFile}=require("node:child_process");
const path=require("node:path");
// Only repair shortcuts that point to this exact installed executable.
const script=`
$ErrorActionPreference='Stop'
$exe=[IO.Path]::GetFullPath($env:VOID_BRAND_EXE)
$ws=New-Object -ComObject WScript.Shell
$dirs=@([Environment]::GetFolderPath('Desktop'),(Join-Path $env:APPDATA 'Microsoft\\Windows\\Start Menu\\Programs'),(Join-Path $env:APPDATA 'Microsoft\\Internet Explorer\\Quick Launch\\User Pinned\\TaskBar'))
$count=0
foreach($dir in ($dirs | Select-Object -Unique)){
 if(!(Test-Path -LiteralPath $dir)){continue}
 foreach($file in (Get-ChildItem -LiteralPath $dir -Filter '*.lnk' -Recurse -File -ErrorAction SilentlyContinue)){
  try {
   $link=$ws.CreateShortcut($file.FullName)
   if(!$link.TargetPath -or ![string]::Equals([IO.Path]::GetFullPath($link.TargetPath),$exe,[StringComparison]::OrdinalIgnoreCase)){continue}
   if($link.IconLocation -eq ($exe+',0')){continue}
   $link.IconLocation=$exe+',0';$link.Save();$count++
  } catch {}
 }
}
if($count -gt 0){
 Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public class VoidShellNotify { [DllImport("shell32.dll")] public static extern void SHChangeNotify(int e, uint f, IntPtr a, IntPtr b); }'
 [VoidShellNotify]::SHChangeNotify(0x08000000,0,[IntPtr]::Zero,[IntPtr]::Zero)
}
Write-Output $count
`;
exports.repairShortcuts=(exe)=>new Promise(resolve=>{
 if(process.platform!=="win32" || !path.isAbsolute(exe))return resolve({ok:false,count:0});
 execFile("powershell.exe",["-NoProfile","-NonInteractive","-Command",script],
  {env:{...process.env,VOID_BRAND_EXE:exe},windowsHide:true,timeout:20000},(error,stdout)=>{
   const count=Number(String(stdout).trim());
   resolve({ok:!error&&Number.isInteger(count),count:Number.isInteger(count)?count:0});
  });
});

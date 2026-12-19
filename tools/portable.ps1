param([string]$BuildRoot='release/Windows', [string]$Asar='.tools/dist/win-unpacked/resources/app.asar')
$ErrorActionPreference='Stop'
$dest=New-Item -ItemType Directory -Path (Join-Path '.tools' ('launch-'+[guid]::NewGuid().ToString()))
Copy-Item (Join-Path $BuildRoot 'VOID-Browser-Portable.exe') $dest.FullName
$launcher=Start-Process -FilePath "$dest\VOID-Browser-Portable.exe" -WindowStyle Hidden -PassThru
for($i=0;$i -lt 30;$i++){
 Start-Sleep -Seconds 2
 $child=Get-CimInstance Win32_Process -Filter "Name='VOID Browser.exe'" | Where-Object ParentProcessId -eq $launcher.Id
 if($child){
  $proc=Get-Process -Id $child.ProcessId
  if($proc.MainWindowTitle -eq 'VOID Browser'){
   $hash=(Get-FileHash (Join-Path (Split-Path $proc.Path) 'resources/app.asar')).Hash
   "Window $($proc.MainWindowTitle), app.asar $hash"
   $proc.CloseMainWindow()
   break
  }
 }
}
$launcher.WaitForExit(15000)
if(!(Test-Path "$dest\VOID Profile\state.json")){throw 'Profile missing'}
if($hash -ne (Get-FileHash -LiteralPath $Asar).Hash){throw 'Portable differs'}
"Portable profile and code OK"

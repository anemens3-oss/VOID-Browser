[CmdletBinding()]
param(
 [Parameter(Mandatory=$true)][string]$Executable,
 [string[]]$Arguments=@(),
 [ValidateSet('postboot-candidate','repeat','file-prewarmed')][string]$Scenario='repeat',
 [Parameter(Mandatory=$true)][string]$OutputDirectory,
 [int]$TimeoutSeconds=60
)
$ErrorActionPreference='Stop'
$exe=(Resolve-Path -LiteralPath $Executable).Path
$out=[IO.Path]::GetFullPath($OutputDirectory)
if(Test-Path -LiteralPath $out){throw 'Use a NEW evidence directory'}
New-Item -ItemType Directory -Path $out | Out-Null
$boot=(Get-CimInstance Win32_OperatingSystem).LastBootUpTime.ToUniversalTime().ToString('o')
$trace=Join-Path $out 'startup.json'
$oldTrace=$env:VOID_STARTUP_TRACE
try {
 $env:VOID_STARTUP_TRACE=$trace
 $clock=[Diagnostics.Stopwatch]::StartNew()
 $start=@{FilePath=$exe;PassThru=$true}
 if($Arguments.Count){$start.ArgumentList=$Arguments}
 $process=Start-Process @start
 while(!(Test-Path -LiteralPath $trace)){
  if($process.HasExited){throw "Browser exited before readiness ($($process.ExitCode))"}
  if($clock.Elapsed.TotalSeconds -gt $TimeoutSeconds){throw 'Readiness deadline exceeded; browser left running'}
  Start-Sleep -Milliseconds 20
 }
 $observed=$clock.Elapsed.TotalMilliseconds
 $startup=Get-Content -LiteralPath $trace -Raw | ConvertFrom-Json
 $report=@{
  schema=1;scenario=$Scenario;bootUtc=$boot;sampleUtc=[DateTime]::UtcNow.ToString('o')
  observedTraceMs=$observed;executable=$exe;launchPid=$process.Id;startup=$startup
  cacheState='UNVERIFIED';physicalDiskIO='Not measured; requires ETW'
  coldStartAccepted=$false;geckoReady=$false
  note='Postboot label is a candidate, not proof of cold file cache or first launch. Launcher uses existing browser profile unless isolated arguments are supplied.'
 }
 $report | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $out 'sample.json') -Encoding utf8
 Write-Output "Recorded $observed ms. Cold cache and Gecko readiness remain unverified."
}finally{
 $env:VOID_STARTUP_TRACE=$oldTrace
}

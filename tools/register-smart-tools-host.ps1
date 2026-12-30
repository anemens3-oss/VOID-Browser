[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$Executable,[Parameter(Mandatory=$true)][string]$OutputDirectory,[switch]$Register)
$ErrorActionPreference='Stop'
$exe=(Resolve-Path -LiteralPath $Executable).Path
$out=[IO.Path]::GetFullPath($OutputDirectory)
New-Item -ItemType Directory -Force -Path $out | Out-Null
$manifest=Join-Path $out 'space.void.smarttools.json'
if(Test-Path -LiteralPath $manifest){throw 'Manifest exists; choose a new output directory'}
@{name='space.void.smarttools';description='VOID local tools and container policy';path=$exe;type='stdio';allowed_extensions=@('smart-tools@voidbrowser.space','containers@voidbrowser.space')} | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $manifest -Encoding utf8NoBOM
if($Register){
 $key='HKCU:\Software\Mozilla\NativeMessagingHosts\space.void.smarttools'
 if(Test-Path -LiteralPath $key){throw 'Host already registered; existing registration preserved'}
 New-Item -Path $key -Force | Out-Null
 Set-Item -LiteralPath $key -Value $manifest
}
Get-FileHash -LiteralPath $exe -Algorithm SHA256
Write-Output "Manifest $manifest"

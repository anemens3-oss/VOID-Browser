# The approved Windows icon is maintained in src/branding/void-logo-1.ico.
$ErrorActionPreference = 'Stop'
Copy-Item -LiteralPath (Join-Path $PSScriptRoot '../src/branding/void-logo-1.ico') -Destination (Join-Path $PSScriptRoot '../src/void.ico')

[CmdletBinding()]
param([Parameter(Mandatory)][string]$OutputDirectory)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
$cache=Join-Path $root '.tools/ocr-source-5.5.6'
$output=[IO.Path]::GetFullPath($OutputDirectory)
if(Test-Path -LiteralPath $output){throw 'OCR output exists; choose a fresh directory. Existing files are preserved.'}
New-Item -ItemType Directory -Force $cache | Out-Null
function Verified($url,$name,$hash){
 $file=Join-Path $cache $name
 if(!(Test-Path -LiteralPath $file)){
  $part=Join-Path $cache ([guid]::NewGuid().ToString()+'.partial')
  Invoke-WebRequest $url -OutFile $part
  if((Get-FileHash -LiteralPath $part -Algorithm SHA256).Hash -ne $hash){throw 'OCR download checksum mismatch'}
  Move-Item -LiteralPath $part -Destination $file
 }
 if((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $hash){throw 'OCR cached file checksum mismatch; existing file preserved'}
 return $file
}
$installer=Verified 'https://github.com/tesseract-ocr/tesseract/releases/download/5.5.6/tesseract-ocr-w64-setup-5.5.6.20261219.exe' 'installer.exe' '094084a2c183be3b2d834ae5e15a942ebb85695ea164b1364e50d650c931d7e8'
$models=@{eng='7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2';rus='e16e5e036cce1d9ec2b00063cf8b54472625b9e14d893a169e2b0dedeb4df225';ukr='d59e53e2bded32f4445f124b4b00240fcac7e8044c003ab822ccb94f0b3db59b'}
$base='https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/88169441a5a6de8aa40939d709b3db1ab4270774'
foreach($language in $models.Keys){[void](Verified "$base/$language.traineddata" $language $models[$language])}
$license=Verified "$base/LICENSE" 'LICENSE' 'cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30'
$seven=Join-Path $env:ProgramFiles '7-Zip/7z.exe'
if(!(Test-Path -LiteralPath $seven)){$seven=(Get-Command 7z -ErrorAction Stop).Source}
$expanded=Join-Path $cache ('expanded-'+[guid]::NewGuid())
& $seven x $installer "-o$expanded" -y | Out-Null
if($LASTEXITCODE -ne 0){throw 'OCR extraction failed'}
if(!(Test-Path -LiteralPath (Join-Path $expanded 'tesseract.exe'))){throw 'OCR executable absent from verified installer'}
New-Item -ItemType Directory -Path $output | Out-Null
Copy-Item -LiteralPath (Join-Path $expanded 'tesseract.exe') -Destination $output
Get-ChildItem -LiteralPath $expanded -File -Filter '*.dll' | Copy-Item -Destination $output
Copy-Item -LiteralPath (Join-Path $expanded 'doc') -Destination (Join-Path $output 'doc') -Recurse
$data=Join-Path $output 'tessdata'
New-Item -ItemType Directory -Path $data | Out-Null
foreach($language in $models.Keys){Copy-Item -LiteralPath (Join-Path $cache $language) -Destination (Join-Path $data "$language.traineddata")}
Copy-Item -LiteralPath $license -Destination (Join-Path $data 'LICENSE')
@'
VOID OCR prototype runtime

Tesseract 5.5.6 unmodified executable and shared libraries extracted from the
official upstream Windows distribution. Its installer was NOT executed.
https://github.com/tesseract-ocr/tesseract/releases/tag/5.5.6
Source https://github.com/tesseract-ocr/tesseract/tree/5.5.6

Upstream AUTHORS, LICENSE, README and dependency SBOM are retained in doc/.
Dependency source identifiers and licenses are listed in doc/sbom.spdx.json.
Three tessdata_fast language models and their Apache-2.0 LICENSE are retained.
https://github.com/tesseract-ocr/tessdata_fast/tree/88169441a5a6de8aa40939d709b3db1ab4270774

This is a test artifact, not a production release. Production redistribution
requires review of all dependency notices and source distribution obligations.
'@ | Set-Content (Join-Path $output 'SOURCE-NOTICE.txt') -Encoding utf8
@{runtime='Tesseract 5.5.6';source='https://github.com/tesseract-ocr/tesseract/releases/tag/5.5.6';installerSha256='094084a2c183be3b2d834ae5e15a942ebb85695ea164b1364e50d650c931d7e8';modelsCommit='88169441a5a6de8aa40939d709b3db1ab4270774';modelsSha256=$models} | ConvertTo-Json -Depth 4 | Set-Content (Join-Path $output 'provenance.json') -Encoding utf8
& (Join-Path $output 'tesseract.exe') --tessdata-dir $data --list-langs
if($LASTEXITCODE -ne 0){throw 'Bundled OCR runtime did not start'}
Write-Output 'Verified OCR runtime extracted without running its installer. No registry or PATH changes.'

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$cache = Join-Path $root '.tools/void-speech'
$runtime = Join-Path $cache 'runtime'
New-Item -ItemType Directory -Force $cache,$runtime | Out-Null
function Get-VerifiedSpeechFile($url, $file, $sha) {
    if (!(Test-Path -LiteralPath $file) -or (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $sha) {
        Invoke-WebRequest $url -OutFile $file
    }
    if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $sha) { throw 'Speech download checksum mismatch' }
}
$zip = Join-Path $cache 'whisper.zip'
$model = Join-Path $cache 'ggml-base.bin'
Get-VerifiedSpeechFile 'https://github.com/ggml-org/whisper.cpp/releases/download/v1.7.6/whisper-bin-x64.zip' $zip '0d2eca299c248f965bd0341bcb219db4b433c7f0c0ce2200d4df85765e8156a9'
Get-VerifiedSpeechFile 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin' $model '60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe'
$expanded = Join-Path $cache 'verified-v1.7.6'
    Expand-Archive -LiteralPath $zip -DestinationPath $expanded -Force
    $cli = Get-ChildItem $expanded -Recurse -Filter 'whisper-cli.exe' | Select-Object -First 1
    if (!$cli) { throw 'Whisper CLI missing' }
    Get-ChildItem $cli.DirectoryName -File | Where-Object { $_.Name -eq 'whisper-cli.exe' -or $_.Extension -eq '.dll' } |
        Copy-Item -Destination $runtime -Force
    Copy-Item -LiteralPath $model -Destination $runtime -Force
    Copy-Item -LiteralPath (Join-Path $root 'tools/whisper-LICENSE.txt') -Destination $runtime -Force


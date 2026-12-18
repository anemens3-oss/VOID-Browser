$selection=@{
mountains='3 2 8 13 14 16 18 20 22 24 25 29'
architecture='2 4 6 8 10 11 13 16 18 25 27 28'
forests='4 5 7 8 11 16 17 25 27 29'
cityscapes='0 2 3 5 9 13 21 25 26 28'
landscapes='1 6 7 10 12 26'
astronomy='0 1 10 13 14 17'
}
$dir=New-Item .tools/photos -ItemType Directory -Force
$items=foreach($cat in $selection.Keys){
 $arr=Get-Content ".tools/Featured pictures of $cat.json" -Raw | ConvertFrom-Json
 foreach($i in $selection[$cat].Split(' ')){
 $entry=$arr[[int]$i]
 $a=$entry.imageinfo[0]
 $m=$a.extmetadata
 $lic=$m.LicenseShortName.value
 $artist=[Net.WebUtility]::HtmlDecode(($m.Artist.value -replace '<[^>]*>','').Trim())
 if($lic -notmatch '^CC (BY|BY-SA) [0-9.]+' -or !$m.LicenseUrl.value -or !$artist){continue}
 [pscustomobject]@{file="$cat$i.jpg";title=$entry.title.Substring(5);author=$artist;original=$a.descriptionurl;url=$a.thumburl;source='Wikimedia Commons';license=$lic;terms=$m.LicenseUrl.value;checked='2026-12-16';size="$($a.width)x$($a.height)";tags=$cat}
 }}
$items | ConvertTo-Json | Set-Content .tools/photos.json
$items | ForEach-Object -ThrottleLimit 3 -Parallel {
 $target=Join-Path $using:dir $_.file
 try{Invoke-WebRequest -UserAgent 'VoidBrowserResearch/0.4 (local desktop build)' -Uri $_.url -TimeoutSec 35 -OutFile $target -ErrorAction Stop
 $_.file}catch{$_.Exception.Message}
 Start-Sleep -Milliseconds 650
}

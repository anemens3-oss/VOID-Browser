$all=Get-Content .tools/photos.json -Raw | ConvertFrom-Json | Sort-Object file
$null=New-Item -ItemType Directory -Force assets/wallpapers,src/photos,android/app/src/main/assets
$groups=[ordered]@{Nature='42 49 43 26 27 28 31 34 36 41 47';Architecture='2 3 5 8 19 25';Space='10 11 12 13 14 15';Urban='16 17 18 20 21 22 23 24';Minimal='9 29 39 40 44 45';Texture='1 48';Monochrome='7 30';Film='0 37 38'}
$names='Альмзе|Хунань|Луиз|Арденны|Клифф|Лесная аллея|Утро|Пиренеи|Лофотены|Отлив|Голубое озеро|Башня|Шефшауэн|Валенсия|Атомиум|Дунай|Париж|Горизонт|Маяк|Комета|Персеида|NEOWISE|Телескоп|Росинья|Галата|Тайбэй|Зальцбург|Нюхавн|Вена|Толедо|Гонконг|Пирс|Фанал|Сумерки|Аликуди|Приют|Зима|Дерево|Ледник|Антверпен|Люсекиль|Остановка|Дорога|Виадук'.Split('|')
$id=0
$items=foreach($cat in $groups.Keys){foreach($n in $groups[$cat].Split(' ')){
 $o=$all[[int]$n]
 $src=".tools/photos/"+$o.file
 if(!(Test-Path $src)){continue}
 $color=if($n -in '7','30','48','2','29'){'Серый'}elseif($n -in '49','26','27','42','37','38'){'Зелёный'}elseif($n -in '1','9','10','18','20','23','28','31','39','44','45'){'Тёплый'}else{'Синий'}
 Copy-Item $src src/photos/
 if($id -in 0,1,6){Copy-Item $src "android/app/src/main/assets/bg$id.jpg"}
 $o | Select-Object *,@{n='id';e={$id}},@{n='name';e={$names[$id]}},@{n='cat';e={$cat}},@{n='color';e={$color}}
 $id++
}}
$items | ConvertTo-Json | Set-Content assets/wallpapers/wallpapers.json
'const catalog='+($items | ConvertTo-Json -Compress) | Set-Content src/catalog.js
$items | ForEach-Object {"- [$($_.title)]($($_.original)) — $($_.author), [$($_.license)]($($_.terms)), $($_.file)"} | Set-Content assets/wallpapers/LICENSES.md
Copy-Item assets/wallpapers/LICENSES.md src/photos/
Copy-Item assets/wallpapers/LICENSES.md android/app/src/main/assets/
$items.Count

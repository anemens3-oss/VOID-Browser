$env:PATH="$PWD\.tools;$env:PATH"
$env:JAVA_HOME='C:\Program Files\Android\Android Studio\jbr'
$env:ANDROID_HOME='D:\Android\sdk'
$ErrorActionPreference='Stop'

$env:PATH="$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:PATH"
function Invoke-VoidNpm { node 'C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js' @args }

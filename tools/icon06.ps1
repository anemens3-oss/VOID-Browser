Add-Type -AssemblyName System.Drawing
$source = 'assets\brand\VOID-original.png'
$image = [System.Drawing.Image]::FromFile((Join-Path $PWD $source))
$frames = [System.Collections.Generic.List[object]]::new()
try {
  foreach ($size in @(16, 32, 48, 256)) {
    $bitmap = [System.Drawing.Bitmap]::new($size, $size)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    try {
      $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
      $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
      $graphics.Clear([System.Drawing.Color]::Transparent)
      $brush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(255, 7, 8, 10))
      try { $graphics.FillEllipse($brush, 0, 0, $size - 1, $size - 1) } finally { $brush.Dispose() }
      $target = [System.Drawing.Rectangle]::new([int]($size * .14), [int]($size * .35), [int]($size * .72), [int]($size * .30))
      $crop = [System.Drawing.Rectangle]::new(560, 295, 560, 245)
      $graphics.DrawImage($image, $target, $crop, [System.Drawing.GraphicsUnit]::Pixel)
      $stream = [System.IO.MemoryStream]::new()
      try { $bitmap.Save($stream, [System.Drawing.Imaging.ImageFormat]::Png); $frames.Add(@($size, $stream.ToArray())) } finally { $stream.Dispose() }
    } finally { $graphics.Dispose(); $bitmap.Dispose() }
  }
} finally { $image.Dispose() }
$file = [System.IO.File]::Create((Join-Path $PWD 'src\void.ico'))
$writer = [System.IO.BinaryWriter]::new($file)
try {
  $writer.Write([UInt16]0); $writer.Write([UInt16]1); $writer.Write([UInt16]$frames.Count)
  $offset = 6 + 16 * $frames.Count
  foreach ($frame in $frames) {
    $size = [int]$frame[0]; $bytes = [byte[]]$frame[1]
    $writer.Write([byte]($size % 256)); $writer.Write([byte]($size % 256))
    $writer.Write([byte]0); $writer.Write([byte]0)
    $writer.Write([UInt16]1); $writer.Write([UInt16]32)
    $writer.Write([UInt32]$bytes.Length); $writer.Write([UInt32]$offset)
    $offset += $bytes.Length
  }
  foreach ($frame in $frames) { $writer.Write([byte[]]$frame[1]) }
} finally { $writer.Dispose(); $file.Dispose() }

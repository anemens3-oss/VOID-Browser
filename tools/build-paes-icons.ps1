$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$output=Join-Path $PSScriptRoot '../src/branding'
$images=@()
foreach($size in 16,24,32,48,64,128,256){
 $bitmap=[Drawing.Bitmap]::new($size,$size);$g=[Drawing.Graphics]::FromImage($bitmap)
 $g.SmoothingMode=[Drawing.Drawing2D.SmoothingMode]::AntiAlias
 $g.ScaleTransform($size/128.0,$size/128.0)
 $bg=[Drawing.Drawing2D.GraphicsPath]::new();$p=[Drawing.Drawing2D.GraphicsPath]::new()
 $dark=[Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml('#171a1c'));$ink=[Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml('#eee9df'));$pen=[Drawing.Pen]::new([Drawing.ColorTranslator]::FromHtml('#baac92'),4)
 $stream=[IO.MemoryStream]::new()
 try{
  $bg.AddArc(4,4,56,56,180,90);$bg.AddArc(68,4,56,56,270,90);$bg.AddArc(68,68,56,56,0,90);$bg.AddArc(4,68,56,56,90,90);$bg.CloseFigure();$g.FillPath($dark,$bg)
  $p.AddLine(39,92,39,36);$p.AddLine(39,36,67,36);$p.AddBezier(67,36,85,36,94,45,94,59);$p.AddBezier(94,59,94,73,85,82,67,82);$p.AddLine(67,82,53,82);$p.AddLine(53,82,53,68);$p.AddLine(53,68,67,68);$p.AddBezier(67,68,76,68,80,65,80,59);$p.AddBezier(80,59,80,53,76,50,67,50);$p.AddLine(67,50,53,50);$p.AddLine(53,50,53,92);$p.CloseFigure();$g.FillPath($ink,$p);$g.DrawLine($pen,79,91,94,91)
  $bitmap.Save($stream,[Drawing.Imaging.ImageFormat]::Png);$bytes=$stream.ToArray();$images+=,@{size=$size;bytes=$bytes}
  if($size -eq 256){[IO.File]::WriteAllBytes((Join-Path $output 'paes-mark.png'),$bytes)}
 }finally{$g.Dispose();$bitmap.Dispose();$bg.Dispose();$p.Dispose();$dark.Dispose();$ink.Dispose();$pen.Dispose();$stream.Dispose()}
}
$ico=[IO.MemoryStream]::new();$writer=[IO.BinaryWriter]::new($ico)
try{
 $writer.Write([uint16]0);$writer.Write([uint16]1);$writer.Write([uint16]$images.Count);$offset=6+16*$images.Count
 foreach($image in $images){$n=if($image.size -eq 256){0}else{$image.size};$writer.Write([byte]$n);$writer.Write([byte]$n);$writer.Write([uint16]0);$writer.Write([uint16]1);$writer.Write([uint16]32);$writer.Write([uint32]$image.bytes.Length);$writer.Write([uint32]$offset);$offset+=$image.bytes.Length}
 foreach($image in $images){$writer.Write([byte[]]$image.bytes)}
 [IO.File]::WriteAllBytes((Join-Path $output 'paes-mark.ico'),$ico.ToArray())
}finally{$writer.Dispose();$ico.Dispose()}

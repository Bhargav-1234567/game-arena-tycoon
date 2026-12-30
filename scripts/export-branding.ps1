# Export platform sizes from the supplied transparent PNG masters on Windows.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent $PSScriptRoot
$web = Join-Path $root 'public/assets/startup/branding'
$res = Join-Path $root 'android/app/src/main/res'
$navy = [Drawing.ColorTranslator]::FromHtml('#070E25')

function Export-BrandPng([Drawing.Image]$source, [string]$path, [int]$width, [int]$height,
    [double]$scale = 1, [string]$backing = 'transparent') {
  $bitmap = [Drawing.Bitmap]::new($width, $height)
  $graphics = [Drawing.Graphics]::FromImage($bitmap)
  try {
    $graphics.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graphics.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $graphics.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
    if ($backing -eq 'solid') { $graphics.Clear($navy) }
    if ($backing -eq 'round') {
      $brush = [Drawing.SolidBrush]::new($navy)
      try { $graphics.FillEllipse($brush, 0, 0, $width, $height) } finally { $brush.Dispose() }
    }
    $w = [int]($width * $scale)
    $h = [int]($height * $scale)
    $graphics.DrawImage($source, [Drawing.Rectangle]::new(($width - $w) / 2, ($height - $h) / 2, $w, $h))
    [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($path)) | Out-Null
    $bitmap.Save($path, [Drawing.Imaging.ImageFormat]::Png)
  } finally {
    $graphics.Dispose()
    $bitmap.Dispose()
  }
}

$icon = [Drawing.Bitmap]::new((Join-Path $root 'source-assets/branding/game-icon.png'))
$logo = [Drawing.Bitmap]::new((Join-Path $root 'source-assets/branding/game-logo.png'))
try {
  Export-BrandPng $logo "$web/game-logo.png" 960 640
  foreach ($size in 16, 32, 48, 192, 512) {
    Export-BrandPng $icon "$web/app-icon-$size.png" $size $size
  }
  Export-BrandPng $icon "$web/apple-touch-icon.png" 180 180 1 solid
  Export-BrandPng $icon "$web/app-maskable-512.png" 512 512 .68 solid

  # Legacy round and adaptive masks need extra space around the title.
  foreach ($density in @{mdpi=1; hdpi=1.5; xhdpi=2; xxhdpi=3; xxxhdpi=4}.GetEnumerator()) {
    $folder = "$res/mipmap-$($density.Key)"
    $size = 48 * $density.Value
    $adaptive = 108 * $density.Value
    Export-BrandPng $icon "$folder/ic_launcher.png" $size $size
    Export-BrandPng $icon "$folder/ic_launcher_round.png" $size $size .79 round
    Export-BrandPng $icon "$folder/ic_launcher_foreground.png" $adaptive $adaptive .53
  }
  Export-BrandPng $logo "$res/drawable-xhdpi/game_logo.png" 480 320
} finally {
  $icon.Dispose()
  $logo.Dispose()
}

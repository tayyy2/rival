param($out,$w,$cols,[string[]]$f)
Add-Type -A System.Drawing
$im=$f|%{[Drawing.Image]::FromFile($_)}; $h=[int]($w*$im[0].Height/$im[0].Width); $rows=[math]::Ceiling($im.Count/$cols)
$b=New-Object Drawing.Bitmap ($w*$cols),($h*$rows); $g=[Drawing.Graphics]::FromImage($b);$g.InterpolationMode='HighQualityBicubic'
for($i=0;$i -lt $im.Count;$i++){$g.DrawImage($im[$i],($i%$cols)*$w,[math]::Floor($i/$cols)*$h,$w,$h)}
$b.Save($out,[Drawing.Imaging.ImageFormat]::Jpeg); "$($im[0].Width)x$($im[0].Height) h=$h"

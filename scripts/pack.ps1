# Đóng gói thư mục plugin thành file .ccx (thực chất là file zip) trong thư mục dist.
# Chạy:  powershell -ExecutionPolicy Bypass -File scripts\pack.ps1
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
$plugin = Join-Path $root "plugin"
$manifest = Get-Content (Join-Path $plugin "manifest.json") -Raw -Encoding UTF8 | ConvertFrom-Json
$dist = Join-Path $root "dist"
New-Item -ItemType Directory -Force $dist | Out-Null
$ccx = Join-Path $dist ("ZuriEmoji-v{0}.ccx" -f $manifest.version)
if (Test-Path $ccx) { Remove-Item $ccx -Force -Confirm:$false }

# Dùng ZipArchive để đường dẫn trong file zip có dấu "/" (Compress-Archive của PowerShell 5 ghi "\").
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$stream = [System.IO.File]::Open($ccx, [System.IO.FileMode]::Create)
$zip = New-Object System.IO.Compression.ZipArchive($stream, [System.IO.Compression.ZipArchiveMode]::Create)
try {
    Get-ChildItem $plugin -Recurse -File | ForEach-Object {
        $rel = $_.FullName.Substring($plugin.Length + 1).Replace('\', '/')
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $_.FullName, $rel) | Out-Null
    }
} finally {
    $zip.Dispose()
    $stream.Dispose()
}
Write-Output "Created $ccx"

<#
  Paidscripts Posts: Windows set-up (no admin rights needed).
  (A copy of Funscript Topics' installer. Its entries have their own names, so
  Funscript Topics' own shortcut and right-click entries are left alone.)

    install.ps1              add the Start menu shortcut and the right-click entry
    install.ps1 -Uninstall   remove them again
    install.ps1 -DryRun      only show what it would do

  Adds:
    * "Paidscripts Posts" in the Start menu (and on the Desktop with -Desktop)
    * "Create Paidscripts post" when you right-click a video file, which
      opens Paidscripts Posts with that video loaded (if it's already open, the
      video goes into the open window)
    * "Create Paidscripts batch post" when you right-click videos and/or
      funscripts (any number selected), a folder, or the empty space in a
      folder: one post with a compact row per video
    * with -WithCheck, also "Check for an EroScripts post" (Funscript Topics
      already adds that one, so it's off by default to avoid two of them)

  Everything goes into your own part of the registry (HKEY_CURRENT_USER).
  On Windows 11 the right-click entry is under "Show more options"
  (or Shift + right-click). Run it again if you move the app folder.
  Your logins and settings are not touched (they live in
  %APPDATA%\Paidscripts Posts).
#>
param([switch]$Uninstall, [switch]$DryRun, [switch]$Desktop, [switch]$WithCheck)

$ErrorActionPreference = 'Stop'
$AppDir   = Split-Path -Parent $PSScriptRoot
$AppName  = 'Paidscripts Posts'
$VerbKey  = 'PaidscriptsPosts'
$VerbText = 'Create Paidscripts post'
$CheckKey = 'PaidscriptsPostsCheck'
$CheckText = 'Check for an EroScripts post'
$BatchKey = 'PaidscriptsPostsBatch'
$BatchText = 'Create Paidscripts batch post'
$Icon     = Join-Path $AppDir 'src\renderer\assets\paidscripts-posts.ico'
$Electron = Join-Path $AppDir 'node_modules\electron\dist\electron.exe'
$Exts     = '.mp4', '.mkv', '.mov', '.avi', '.webm', '.m4v', '.wmv'

# the app was called "Paidscripts Post Tool" before: its old shortcuts and right-click entries go away
if (-not $DryRun) {
  foreach ($place in 'Programs', 'Desktop') {
    $old = Join-Path ([Environment]::GetFolderPath($place)) 'Paidscripts Post Tool.lnk'
    if (Test-Path -LiteralPath $old) { Remove-Item -LiteralPath $old; Write-Host "  removed old shortcut: $old" }
  }
  foreach ($k in 'PaidscriptsPostTool', 'PaidscriptsPostToolCheck', 'PaidscriptsPostToolBatch') {
    $paths = @(($Exts + '.funscript') | ForEach-Object { "HKCU:\Software\Classes\SystemFileAssociations\$_\shell\$k" })
    $paths += "HKCU:\Software\Classes\Directory\shell\$k", "HKCU:\Software\Classes\Directory\Background\shell\$k"
    foreach ($p in $paths) { if (Test-Path $p) { Remove-Item -Path $p -Recurse -Force } }
  }
}

Write-Host ("{0} {1}{2}" -f ($(if ($Uninstall) { 'Uninstalling' } else { 'Installing' })), $AppName, $(if ($DryRun) { ' (dry run)' } else { '' }))
Write-Host "  app folder: $AppDir"

if (-not $Uninstall -and -not (Test-Path -LiteralPath $Electron)) {
  Write-Host "  Electron isn't downloaded yet; running npm install first..."
  if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw 'Node.js is not installed. Get the LTS version from https://nodejs.org and run this again.' }
  if (-not $DryRun) { Push-Location $AppDir; try { npm install --no-audit --no-fund | Out-Host } finally { Pop-Location } }
  if (-not $DryRun -and -not (Test-Path -LiteralPath $Electron)) { throw "Electron still missing at $Electron" }
}

# ---- shortcuts (Start menu, optionally Desktop)
$places = @('Programs')
if ($Desktop -or $Uninstall) { $places += 'Desktop' }
foreach ($place in $places) {
  $lnk = Join-Path ([Environment]::GetFolderPath($place)) "$AppName.lnk"
  if ($Uninstall) {
    if (Test-Path -LiteralPath $lnk) { if (-not $DryRun) { Remove-Item -LiteralPath $lnk }; Write-Host "  removed shortcut: $lnk" }
    continue
  }
  if ($DryRun) { Write-Host "  create shortcut: $lnk"; continue }
  $s = (New-Object -ComObject WScript.Shell).CreateShortcut($lnk)
  $s.TargetPath = $Electron
  $s.Arguments = '"' + $AppDir + '"'
  $s.WorkingDirectory = $AppDir
  $s.IconLocation = "$Icon,0"
  $s.Description = 'Post one script release to Paidscripts.fun, EroScripts, Patreon and other sites'
  $s.Save()
  Write-Host "  created shortcut: $lnk"
}

# ---- right-click entries on video files: make a post, and check whether it's on EroScripts yet
# (Create Batch Collection: on funscripts too, and shown for any number of selected files. Windows runs it
# once per file; the app gathers them into one batch.)
$verbs = @(
  @{ Key = $VerbKey;  Text = $VerbText;  Cmd = '"' + $Electron + '" "' + $AppDir + '" "%1"'; Exts = $Exts },
  @{ Key = $CheckKey; Text = $CheckText; Cmd = '"' + $Electron + '" "' + $AppDir + '" --check "%1"'; Exts = $Exts; Optional = $true },
  @{ Key = $BatchKey; Text = $BatchText; Cmd = '"' + $Electron + '" "' + $AppDir + '" --batch "%1"'; Exts = ($Exts + '.funscript'); Multi = 'Player' }
)
foreach ($v in $verbs) {
  foreach ($ext in $v.Exts) {
    $key = "HKCU:\Software\Classes\SystemFileAssociations\$ext\shell\" + $v.Key
    if ($v.Optional -and -not $WithCheck -and -not $Uninstall) { continue }
    if ($Uninstall) {
      if (Test-Path $key) { if (-not $DryRun) { Remove-Item -Path $key -Recurse -Force }; Write-Host ("  removed right-click entry '{0}' for {1}" -f $v.Text, $ext) }
      continue
    }
    if ($DryRun) { Write-Host ("  {0}  -> {1}" -f $key, $v.Cmd); continue }
    New-Item -Path "$key\command" -Force | Out-Null
    Set-ItemProperty -Path $key -Name '(default)' -Value $v.Text
    Set-ItemProperty -Path $key -Name 'MUIVerb' -Value $v.Text
    Set-ItemProperty -Path $key -Name 'Icon' -Value $Icon
    if ($v.Multi) { Set-ItemProperty -Path $key -Name 'MultiSelectModel' -Value $v.Multi }
    Set-ItemProperty -Path "$key\command" -Name '(default)' -Value $v.Cmd
  }
}
# ---- right-click a folder, or the empty space inside one: a batch from every video and funscript in it
$folderVerbs = @(
  @{ Key = "HKCU:\Software\Classes\Directory\shell\$BatchKey"; Text = $BatchText; Cmd = '"' + $Electron + '" "' + $AppDir + '" --batch-dir "%1"' },
  @{ Key = "HKCU:\Software\Classes\Directory\Background\shell\$BatchKey"; Text = "$BatchText from this folder"; Cmd = '"' + $Electron + '" "' + $AppDir + '" --batch-dir "%V"' }
)
foreach ($v in $folderVerbs) {
  if ($Uninstall) {
    if (Test-Path $v.Key) { if (-not $DryRun) { Remove-Item -Path $v.Key -Recurse -Force }; Write-Host ("  removed right-click entry '{0}'" -f $v.Text) }
    continue
  }
  if ($DryRun) { Write-Host ("  {0}  -> {1}" -f $v.Key, $v.Cmd); continue }
  New-Item -Path ($v.Key + '\command') -Force | Out-Null
  Set-ItemProperty -Path $v.Key -Name '(default)' -Value $v.Text
  Set-ItemProperty -Path $v.Key -Name 'MUIVerb' -Value $v.Text
  Set-ItemProperty -Path $v.Key -Name 'Icon' -Value $Icon
  Set-ItemProperty -Path ($v.Key + '\command') -Name '(default)' -Value $v.Cmd
}
if (-not $Uninstall -and -not $DryRun) { Write-Host ("  added '{0}'{1} for {2}, '{3}' for those and .funscript, and '{3}' on folders" -f $VerbText, $(if ($WithCheck) { " and '$CheckText'" } else { '' }), ($Exts -join ', '), $BatchText) }

# tell Explorer the right-click menu changed
if (-not $DryRun) {
  Add-Type -Namespace Win32 -Name Shell -MemberDefinition '[DllImport("shell32.dll")] public static extern void SHChangeNotify(int e, int f, System.IntPtr a, System.IntPtr b);' -ErrorAction SilentlyContinue
  try { [Win32.Shell]::SHChangeNotify(0x08000000, 0, [IntPtr]::Zero, [IntPtr]::Zero) } catch { }
}

if ($Uninstall) { Write-Host "`nRemoved." }
else {
  Write-Host "`nDone. Start it from the Start menu, or right-click a video and pick '$VerbText'"
  Write-Host "(on Windows 11 it's under 'Show more options'). If you move this folder, run the installer again."
}

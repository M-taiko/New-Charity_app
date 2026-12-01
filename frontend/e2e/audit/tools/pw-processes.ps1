# Lists (and with -Stop, stops) ONLY the processes this audit started:
#  - browsers launched by Playwright (their profile folder is named "playwright_<browser>profile-…"), and
#  - node processes running the audit's own runner (command line names e2e/audit/playwright.config.ts).
# The user's own browser windows and other node programs never match and are never touched.
param([switch]$Stop)
$mine = Get-CimInstance Win32_Process | Where-Object {
  ($_.Name -match '^(msedge|chrome|chromium)\.exe$' -and $_.CommandLine -match 'playwright_(msedge|chromium|chrome)_profile') -or
  ($_.Name -eq 'node.exe' -and $_.CommandLine -match 'e2e[\\/]audit[\\/]playwright\.config')
}
if (-not $mine -or @($mine).Count -eq 0) { 'no audit browser/node processes running'; exit 0 }
$byName = @($mine) | Group-Object Name | ForEach-Object { '{0}: {1}' -f $_.Name, $_.Count }
'audit processes: ' + ($byName -join ', ')
if ($Stop) {
  @($mine) | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  'stopped'
}

# One line: how many core-equivalents each program used over the last N seconds. Read-only; used to tell in the report
# when the machine was busy with something other than the audit.
param([int]$Seconds = 10)
$before = @{}
Get-Process | ForEach-Object { $before[$_.Id] = $_.CPU }
Start-Sleep -Seconds $Seconds
$byName = @{}
Get-Process | ForEach-Object {
  if ($before.ContainsKey($_.Id) -and $null -ne $_.CPU) {
    $d = [math]::Max(0, $_.CPU - $before[$_.Id]) / $Seconds
    if ($byName.ContainsKey($_.ProcessName)) { $byName[$_.ProcessName] += $d } else { $byName[$_.ProcessName] = $d }
  }
}
$top = $byName.GetEnumerator() | Sort-Object Value -Descending | Select-Object -First 4
$parts = @($top | ForEach-Object { '{0}={1:N1}' -f $_.Key, $_.Value })
$audit = ($byName.GetEnumerator() | Where-Object { $_.Key -match '^(msedge|node|php)$' } | Measure-Object Value -Sum).Sum
'{0}  audit(browser+runner+server)={1:N1}  top: {2}' -f (Get-Date -Format 'HH:mm:ss'), $audit, ($parts -join '  ')

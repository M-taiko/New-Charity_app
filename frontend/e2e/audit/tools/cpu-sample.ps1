# Samples which processes use the CPU (core-equivalents over N seconds). Read-only.
param([int]$Seconds = 6, [int]$Top = 16)
$before = @{}
Get-Process | ForEach-Object { $before[$_.Id] = $_.CPU }
Start-Sleep -Seconds $Seconds
$rows = @()
$byName = @{}
Get-Process | ForEach-Object {
  if ($before.ContainsKey($_.Id) -and $null -ne $_.CPU) {
    $delta = [math]::Max(0, $_.CPU - $before[$_.Id])
    $cores = [math]::Round($delta / $Seconds, 2)
    if (-not $byName.ContainsKey($_.ProcessName)) { $byName[$_.ProcessName] = 0.0 }
    $byName[$_.ProcessName] += $cores
    $rows += [pscustomobject]@{ Name = $_.ProcessName; Id = $_.Id; Cores = $cores; MB = [math]::Round($_.WorkingSet64 / 1MB) }
  }
}
$rows | Sort-Object Cores -Descending | Select-Object -First $Top | Format-Table -AutoSize | Out-String -Width 120
'--- by program (core-equivalents):'
$byName.GetEnumerator() | Sort-Object Value -Descending | Select-Object -First 10 | ForEach-Object { '{0,-22} {1,6:N2}' -f $_.Key, $_.Value }

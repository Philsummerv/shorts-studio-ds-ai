# Registers the two Windows scheduled tasks for the shorts pipeline (same pattern as "the sibling project daily post").
#   "Shorts morning research"  8:00 am daily: research, fact check
#   "Shorts post"              10:00, 13:00, 16:00, 19:00 and a 20:30 catch-up: upload the next due short
#   "Shorts weekly analytics"  Sundays 11:00: numbers, similar creators (every 2nd week), researcher + analyst agents
# Run:     powershell -ExecutionPolicy Bypass -File tools\install_tasks.ps1
# Remove:  powershell -ExecutionPolicy Bypass -File tools\install_tasks.ps1 -Remove
param([switch]$Remove)

$tools = $PSScriptRoot
$names = "Shorts morning research", "Shorts post", "Shorts weekly analytics"
if ($Remove) {
    foreach ($n in $names) { Unregister-ScheduledTask -TaskName $n -Confirm:$false -ErrorAction SilentlyContinue }
    "Removed."
    return
}

function New-Hidden($cmd) {
    New-ScheduledTaskAction -Execute "wscript.exe" -Argument "`"$tools\run_hidden.vbs`" `"$tools\$cmd`""
}
# The laptop wakes for the run, and a run missed while it was off starts when it is next on.
$settings = New-ScheduledTaskSettingsSet -WakeToRun -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -ExecutionTimeLimit (New-TimeSpan -Hours 16) -MultipleInstances IgnoreNew

Register-ScheduledTask -TaskName $names[0] -Force -Settings $settings `
    -Action (New-Hidden "morning_task.cmd") `
    -Trigger (New-ScheduledTaskTrigger -Daily -At "08:00") `
    -Description "Researches 4 educational shorts, and fact-checks them." | Out-Null

$times = (Get-Content "$tools\..\config.json" -Raw | ConvertFrom-Json).post_times + "20:30"
Register-ScheduledTask -TaskName $names[1] -Force -Settings $settings `
    -Action (New-Hidden "post_task.cmd") `
    -Trigger ($times | ForEach-Object { New-ScheduledTaskTrigger -Daily -At $_ }) `
    -Description "Uploads the next approved, built short that is due to the personal YouTube channel." | Out-Null

Register-ScheduledTask -TaskName $names[2] -Force -Settings $settings `
    -Action (New-Hidden "analytics_task.cmd") `
    -Trigger (New-ScheduledTaskTrigger -Weekly -DaysOfWeek Sunday -At "11:00") `
    -Description "Pulls the shorts' numbers and similar creators' outliers; the agents write insights\brief.md and hook proposals." | Out-Null

Get-ScheduledTask -TaskName $names | Select-Object TaskName, State | Format-Table -AutoSize

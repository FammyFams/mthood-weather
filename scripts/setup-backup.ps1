# Run once from PowerShell. No keys go into the repository or command history.
[CmdletBinding()]
param([switch]$Preview)
$ErrorActionPreference = 'Stop'
$endpoint = 'https://api.github.com/repos/FammyFams/mthood-weather/actions/workflows/collect-and-deploy.yml/dispatches'
$service = 'https://api.cron-job.org/jobs'
$job = @{
    title = 'Mt Hood Weather backup'
    url = $endpoint
    enabled = $true
    saveResponses = $false
    requestMethod = 1
    schedule = @{
        timezone = 'UTC'
        expiresAt = 0
        hours = @(-1)
        mdays = @(-1)
        minutes = @(0,15,30,45)
        months = @(-1)
        wdays = @(-1)
    }
    extendedData = @{
        headers = @{ 'Content-Type' = 'application/json'; Accept = 'application/vnd.github+json' }
        body = '{"ref":"main","inputs":{"backup":"true"}}'
    }
}
if ($Preview) { $job | ConvertTo-Json -Depth 8; return }

function Read-PrivateKey([string]$Prompt) {
    $secret = Read-Host $Prompt -AsSecureString
    if (!$secret.Length) { throw 'Empty key. Setup cancelled.' }
    return [System.Net.NetworkCredential]::new('', $secret).Password
}

Write-Host 'cron-job.org will store the GitHub token and request a backup check every 15 minutes.'
Write-Host 'Use a fine-grained token for FammyFams/mthood-weather only, with Actions read and write.'
Write-Host 'Renew it before expiry by running this command again.'
$headers = @{ Authorization = 'Bearer ' + (Read-PrivateKey 'cron-job.org API key') }
$existing = @((Invoke-RestMethod -Uri $service -Headers $headers).jobs |
    Where-Object { $_.url -eq $endpoint -and $_.title -eq $job.title })
if ($existing.Count -gt 1) { throw 'Multiple matching jobs. Check the cron-job.org console.' }
$token = Read-PrivateKey 'Fine-grained GitHub token to store at cron-job.org'
if ($token -notmatch '^github_pat_[a-zA-Z0-9_]+$') { throw 'Expected a fine-grained GitHub token.' }
$job.extendedData.headers.Authorization = "Bearer $token"
# Verify the trigger before scheduling it. Fresh weather skips collection.
Invoke-RestMethod -Uri $endpoint -Method Post -Headers @{ Authorization = "Bearer $token" } -ContentType 'application/json' -Body $job.extendedData.body | Out-Null
$payload = @{ job = $job } | ConvertTo-Json -Depth 8 -Compress
if ($existing.Count) {
    $id = [int]$existing[0].jobId
    Invoke-RestMethod -Uri "$service/$id" -Method Patch -Headers $headers -ContentType 'application/json' -Body $payload | Out-Null
} else {
    $id = (Invoke-RestMethod -Uri $service -Method Put -Headers $headers -ContentType 'application/json' -Body $payload).jobId
}
$saved = (Invoke-RestMethod -Uri "$service/$id" -Headers $headers).job
if (!$saved.enabled -or $saved.url -ne $endpoint -or ($saved.schedule.minutes -join ',') -ne '0,15,30,45') {
    throw 'Could not confirm the schedule. Check the cron-job.org console.'
}
Write-Host "Verified Mt Hood Weather backup job $id. Check GitHub Actions after the next quarter hour."

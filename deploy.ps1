param(
  [string]$ServerHost = $env:BUMPAI_SERVER_HOST,
  [string]$ServerUser = $(if ($env:BUMPAI_SERVER_USER) { $env:BUMPAI_SERVER_USER } else { "root" }),
  [string]$RemoteDir = $(if ($env:BUMPAI_REMOTE_DIR) { $env:BUMPAI_REMOTE_DIR } else { "/www/wwwroot/bumpai" }),
  [string]$KeyPath = $env:BUMPAI_SSH_KEY
)

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$localCfg = Join-Path $PSScriptRoot ".deploy.local.json"
if (Test-Path $localCfg) {
  $cfg = Get-Content $localCfg -Raw -Encoding UTF8 | ConvertFrom-Json
  if (-not $ServerHost) { $ServerHost = $cfg.ServerHost }
  if (-not $ServerUser) { $ServerUser = $cfg.ServerUser }
  if (-not $RemoteDir) { $RemoteDir = $cfg.RemoteDir }
  if (-not $KeyPath) { $KeyPath = $cfg.KeyPath }
}

if (-not $ServerHost -or -not $KeyPath) {
  throw "Set BUMPAI_SERVER_HOST & BUMPAI_SSH_KEY env vars or create a gitignored .deploy.local.json file."
}

$tarName = "bumpai-deploy.tar.gz"
Write-Host "[1/4] Packing BumpAI source ($tarName)..." -ForegroundColor Cyan
tar -czf $tarName package.json package-lock.json Dockerfile docker-compose.yml index.html vite.config.js public skills server src
if ($LASTEXITCODE -ne 0) { throw "tar failed" }

$sshOpts = @(
  "-i", $KeyPath,
  "-o", "StrictHostKeyChecking=accept-new",
  "-o", "BatchMode=yes",
  "-o", "ConnectTimeout=15"
)

Write-Host "[2/4] Uploading to ${ServerUser}@${ServerHost}:${RemoteDir}..." -ForegroundColor Cyan
& ssh @sshOpts "${ServerUser}@${ServerHost}" "mkdir -p $RemoteDir"
& scp @sshOpts $tarName "${ServerUser}@${ServerHost}:${RemoteDir}/${tarName}"
if ($LASTEXITCODE -ne 0) { throw "scp failed" }

Write-Host "[3/4] Extracting and building Docker container..." -ForegroundColor Cyan
$remoteCmd = "cd $RemoteDir && tar -xzf $tarName && rm -f $tarName && docker compose up -d --build"
& ssh @sshOpts "${ServerUser}@${ServerHost}" $remoteCmd
if ($LASTEXITCODE -ne 0) { throw "remote rebuild failed" }

Remove-Item -Force $tarName -ErrorAction SilentlyContinue

Write-Host "[4/4] Verifying live container health..." -ForegroundColor Cyan
& ssh @sshOpts "${ServerUser}@${ServerHost}" "sleep 2 && curl -fsS http://127.0.0.1:3001/api/health"
Write-Host "`nDeploy OK!" -ForegroundColor Green

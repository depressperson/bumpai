param(
  [string]$ServerHost = "43.133.226.56",
  [string]$ServerUser = "root",
  [string]$RemoteDir = "/www/wwwroot/bumpai",
  [string]$KeyPath = "C:\Users\25436\Desktop\ai\哈基米\申购每日更新\.deploy\jitui_deploy_ed25519"
)

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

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

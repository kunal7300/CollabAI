# Run from any directory. Secrets are entered into masked prompts.
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).Path
function Set-LocalSetting([string] $relative, [string] $name, [string] $value) {
  if ([string]::IsNullOrWhiteSpace($value)) { return }
  $path = Join-Path $root $relative
  if (!(Test-Path -LiteralPath $path)) { Copy-Item -LiteralPath (Join-Path (Split-Path $path) '.env.example') -Destination $path }
  $lines = @([IO.File]::ReadAllLines($path) | Where-Object { $_ -notmatch "^$name=" })
  [IO.File]::WriteAllLines($path, [string[]]($lines + "$name=$($value.Trim())"), [Text.UTF8Encoding]::new($false))
}
function Read-Secret([string] $label) {
  $secure = Read-Host $label -AsSecureString
  try { return [Net.NetworkCredential]::new('', $secure).Password } finally { $secure.Dispose() }
}
Write-Host 'Press Enter to keep an existing setting. Secret entry is masked.'
$publishable = Read-Host 'Clerk publishable key'
$secret = Read-Secret 'Clerk secret key'
$gemini = Read-Secret 'Gemini API key'
$model = Read-Host 'Gemini generation model ID'
$embeddingModel = Read-Host 'Gemini embedding model ID (for document search)'
Set-LocalSetting 'frontend/.env.local' 'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY' $publishable
Set-LocalSetting 'frontend/.env.local' 'CLERK_SECRET_KEY' $secret
Set-LocalSetting 'backend/.env' 'CLERK_SECRET_KEY' $secret
Set-LocalSetting 'backend/.env' 'GEMINI_API_KEY' $gemini
Set-LocalSetting 'backend/.env' 'GEMINI_MODEL' $model
Set-LocalSetting 'backend/.env' 'GEMINI_EMBEDDING_MODEL' $embeddingModel
Write-Host 'Local settings saved. Restart CollabAI to apply them.'

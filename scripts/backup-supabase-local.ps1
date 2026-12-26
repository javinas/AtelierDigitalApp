# ==============================================================================
# ATELIER DIGITAL — SCRIPT DE RESPALDO NATIVO COMPLETO (pg_dump / Supabase CLI)
# Archivo: scripts/backup-supabase-local.ps1
# ==============================================================================
# Genera en disco local (carpeta .\backups\YYYYMMDD_HHmmss\) un respaldo completo
# para recuperación ante desastres (roles + esquema RLS/triggers + datos).
#
# Uso en Windows PowerShell:
#   .\scripts\backup-supabase-local.ps1
# ==============================================================================

$ErrorActionPreference = 'Stop'

$timestamp = Get-Date -Format 'yyyyMMdd_HHmmss'
$backupDir = Join-Path (Get-Location) "backups\supabase_backup_$timestamp"
New-Item -ItemType Directory -Force -Path $backupDir | Out-Null

Write-Host "=== BY KATHERINE CARROLL · RESPALDO NATIVO SUPABASE ===" -ForegroundColor Yellow
Write-Host "Carpeta destino: $backupDir" -ForegroundColor Cyan

Write-Host "`n[1/3] Exportando roles..." -ForegroundColor White
cmd /c "npx supabase db dump --linked --role-only -f `"$backupDir\01_roles.sql`""
if ($LASTEXITCODE -ne 0) { throw "Error exportando roles (exit $LASTEXITCODE)" }

Write-Host "`n[2/3] Exportando esquema completo (tablas, RLS, funciones, triggers)..." -ForegroundColor White
cmd /c "npx supabase db dump --linked -f `"$backupDir\02_schema.sql`""
if ($LASTEXITCODE -ne 0) { throw "Error exportando esquema (exit $LASTEXITCODE)" }

Write-Host "`n[3/3] Exportando datos de tablas..." -ForegroundColor White
cmd /c "npx supabase db dump --linked --data-only -f `"$backupDir\03_data.sql`""
if ($LASTEXITCODE -ne 0) { throw "Error exportando datos (exit $LASTEXITCODE)" }

$zipPath = "$backupDir.zip"
Compress-Archive -Path "$backupDir\*" -DestinationPath $zipPath -Force

Write-Host "`n✓ Respaldo completo generado exitosamente:" -ForegroundColor Green
Write-Host "  Carpeta: $backupDir" -ForegroundColor Green
Write-Host "  ZIP:     $zipPath" -ForegroundColor Green

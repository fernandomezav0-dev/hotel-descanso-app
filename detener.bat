@echo off
setlocal EnableExtensions
title Hotel El Descanso Eterno - Detener Servicios

set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"
set "MYSQL_ADMIN=%ROOT%\runtime\mysql\bin\mysqladmin.exe"

echo ====================================================================
echo   Deteniendo servicios de Hotel El Descanso Eterno...
echo ====================================================================

echo [1/2] Cerrando servidores web y APIs (puertos 3001, 3002, 4173, 4200)...
powershell -NoProfile -Command "foreach($p in @(3001,3002,4173,4200)){ Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue; Write-Host ('    -> Proceso detenido en puerto '+$p+' (PID '+$_+')') } }"

echo [2/2] Apagando MySQL 8.4 portable limpiamente (puerto 3306)...
if exist "%MYSQL_ADMIN%" (
  "%MYSQL_ADMIN%" -h 127.0.0.1 -P 3306 -u root shutdown >nul 2>&1
  ping -n 3 127.0.0.1 >nul
)
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 3306 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }"

echo.
echo [OK] Todos los servicios fueron detenidos correctamente.
ping -n 2 127.0.0.1 >nul

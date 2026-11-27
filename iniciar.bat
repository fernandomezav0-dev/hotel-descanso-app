@echo off
setlocal EnableExtensions
title Hotel El Descanso Eterno - Lanzador Portable (MySQL 8.4 + React + Angular)

set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"
set "MYSQL_DIR=%ROOT%\runtime\mysql"
set "MYSQL_INI=%MYSQL_DIR%\my.ini"
set "MYSQL_UNIX=%MYSQL_DIR:\=/%"

echo ====================================================================
echo   HOTEL EL DESCANSO ETERNO (APF2) - MODO PORTABLE COMPLETO
echo   MySQL 8.4 Portable + 2 Backends Independientes + React y Angular
echo ====================================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js no esta instalado en esta PC.
  echo         Descargalo desde https://nodejs.org y vuelve a abrir iniciar.bat
  pause
  exit /b 1
)

if not exist "%MYSQL_DIR%\bin\mysqld.exe" (
  echo [ERROR] No se encontro MySQL portable en "%MYSQL_DIR%\bin\mysqld.exe"
  pause
  exit /b 1
)

echo [1/5] Generando configuracion portable de MySQL 8.4...
(
  echo [mysqld]
  echo basedir=%MYSQL_UNIX%
  echo datadir=%MYSQL_UNIX%/data
  echo port=3306
  echo bind-address=127.0.0.1
  echo character-set-server=utf8mb4
  echo collation-server=utf8mb4_unicode_ci
  echo innodb_redo_log_capacity=16777216
  echo skip-log-bin
) > "%MYSQL_INI%"

echo [2/5] Iniciando MySQL 8.4 portable (127.0.0.1:3306)...
powershell -NoProfile -Command "$c = New-Object Net.Sockets.TcpClient; try { $c.Connect('127.0.0.1', 3306); $c.Close(); exit 0 } catch { exit 1 }"
if errorlevel 1 (
  start "HotelDescanso-MySQL84" /min "%MYSQL_DIR%\bin\mysqld.exe" --defaults-file="%MYSQL_INI%" --console
  powershell -NoProfile -Command "for($i=0;$i -lt 45;$i++){ try { $c=New-Object Net.Sockets.TcpClient; $c.Connect('127.0.0.1',3306); $c.Close(); Write-Host '    -> MySQL 8.4 listo en puerto 3306.'; exit 0 } catch { Start-Sleep -Milliseconds 500 } }; Write-Host '[ERROR] MySQL tardo demasiado en iniciar.'; exit 1"
  if errorlevel 1 (
    pause
    exit /b 1
  )
) else (
  echo     -^> Puerto 3306 ya estaba activo.
)

echo [3/5] Iniciando Backend React (3001 -^> hotel_descanso_react) y Backend Angular (3002 -^> hotel_descanso_angular)...
start "HotelDescanso-API-React" /min cmd /c "cd /d "%ROOT%\HotelDescansoReact\server" && node server.js"
start "HotelDescanso-API-Angular" /min cmd /c "cd /d "%ROOT%\hotel-descanso-angular\server" && node server.js"

powershell -NoProfile -Command "foreach($p in @(3001,3002)){ $ok=$false; for($i=0;$i -lt 30;$i++){ try { $r=Invoke-WebRequest -UseBasicParsing -Uri ('http://127.0.0.1:'+$p+'/api/health') -TimeoutSec 2; if($r.StatusCode -eq 200){ Write-Host ('    -> API puerto '+$p+' OK: '+$r.Content); $ok=$true; break } } catch { Start-Sleep -Milliseconds 400 } }; if(-not $ok){ Write-Host ('[ERROR] API puerto '+$p+' no respondio.'); exit 1 } }"
if errorlevel 1 (
  pause
  exit /b 1
)

echo [4/5] Iniciando servidores web React 19 (4173) y Angular 22 (4200)...
start "HotelDescanso-WebApps" /min cmd /c "node "%ROOT%\runtime\serve.mjs""

powershell -NoProfile -Command "foreach($p in @(4173,4200)){ $ok=$false; for($i=0;$i -lt 25;$i++){ try { $r=Invoke-WebRequest -UseBasicParsing -Uri ('http://127.0.0.1:'+$p) -TimeoutSec 2; if($r.StatusCode -eq 200){ Write-Host ('    -> Web puerto '+$p+' lista.'); $ok=$true; break } } catch { Start-Sleep -Milliseconds 300 } }; if(-not $ok){ Write-Host ('[ERROR] Web puerto '+$p+' no respondio.'); exit 1 } }"
if errorlevel 1 (
  pause
  exit /b 1
)

echo [5/5] Abriendo ambas aplicaciones en tu navegador predeterminado...
start "" "http://127.0.0.1:4173"
ping -n 2 127.0.0.1 >nul
start "" "http://127.0.0.1:4200"

echo.
echo ====================================================================
echo   TODO LISTO Y EN EJECUCION
echo   - React 19:         http://127.0.0.1:4173  (BD: hotel_descanso_react)
echo   - Angular 22:       http://127.0.0.1:4200  (BD: hotel_descanso_angular)
echo   - MySQL Workbench:  127.0.0.1 : 3306  ^|  Usuario: root  ^|  Sin clave
echo   - Login recepcion:  admin / admin123
echo   - Para cerrar todo: ejecuta detener.bat
echo ====================================================================
echo.
pause

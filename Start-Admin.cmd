@echo off
setlocal EnableExtensions DisableDelayedExpansion
cd /d "%~dp0" || goto :error
title Ke Chen - Homepage Admin
set "NODE_EXE="
for /d %%D in ("%~dp0..\tools\node-v24.*-win-x64") do if exist "%%~fD\node.exe" set "NODE_EXE=%%~fD\node.exe"
if not defined NODE_EXE for %%N in (node.exe) do set "NODE_EXE=%%~$PATH:N"
if not defined NODE_EXE goto :missing
"%NODE_EXE%" -e "if(Number(process.versions.node.split('.')[0])<24)process.exit(1)"
if errorlevel 1 goto :missing
if not defined ADMIN_PORT set "ADMIN_PORT=4181"
"%NODE_EXE%" -e "const p=Number(process.env.ADMIN_PORT);if(String(p)!==process.env.ADMIN_PORT || !(p>=1 && p<=65535 && Number.isInteger(p)))process.exit(1)"
if errorlevel 1 goto :error
"%NODE_EXE%" -e "fetch('http://127.0.0.1:'+process.env.ADMIN_PORT+'/',{signal:AbortSignal.timeout(1200)}).then(async r=>process.exit(r.ok && (await r.text()).includes('id=\"signin\"')?0:1)).catch(()=>process.exit(1))"
if not errorlevel 1 goto :running
echo Starting homepage admin at http://127.0.0.1:%ADMIN_PORT%/
echo Keep this window open while using the homepage admin.
"%NODE_EXE%" "%~dp0admin\server.mjs" --open
if errorlevel 1 goto :error
exit /b 0
:running
start "" "http://127.0.0.1:%ADMIN_PORT%/"
exit /b 0
:missing
echo Cannot find Node.js 24. Install Node.js 24 or place its Windows distribution in the adjacent tools directory.
:error
echo The homepage admin could not start. See the message above.
pause
exit /b 1

@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 24 LTS first. & pause & exit /b 1)
if not defined ADMIN_PORT set ADMIN_PORT=4181
node admin/server.mjs --open
if errorlevel 1 pause

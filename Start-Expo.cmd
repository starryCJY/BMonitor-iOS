@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul || goto noNode
if not exist node_modules\.bin\expo.cmd (
  call npm ci
  if errorlevel 1 goto failed
)
if not exist src\chartBundle.json (
  node scripts\chart.cjs
  if errorlevel 1 goto failed
)
echo Sign in to the same Expo account on your iPhone and PC.
call node_modules\.bin\expo.cmd whoami
if errorlevel 1 (
  call node_modules\.bin\expo.cmd login
  if errorlevel 1 goto failed
)
call node_modules\.bin\expo.cmd start --go --lan
if errorlevel 1 goto failed
exit /b 0
:noNode
echo Install Node.js 24 LTS and npm before running this script.
:failed
pause
exit /b 1

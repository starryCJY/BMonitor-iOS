@echo off
cd /d "%~dp0"
if not exist node_modules\.bin\expo.cmd call npm ci
if not exist node_modules\.bin\expo.cmd exit /b 1
call npx expo whoami
if errorlevel 1 call npx expo login
call npx expo start --go --lan
pause

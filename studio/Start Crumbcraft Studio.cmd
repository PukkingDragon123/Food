@echo off
rem Double-click to run the studio from this folder. The first start sets it up; after that it opens at once.
rem Most people want the installer instead: see README.md.
setlocal
cd /d "%~dp0"
title Crumbcraft Studio
where node >nul 2>nul
if errorlevel 1 goto nonode
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)"
if errorlevel 1 goto oldnode

node scripts\fresh.mjs
if errorlevel 2 goto build
if errorlevel 1 goto packages
goto electron

:packages
echo Setting up. The first time takes a few minutes and about 1 GB of disk space.
call npm ci --no-audit --no-fund
if errorlevel 1 goto failed

:build
echo Building the studio.
call npm run build --silent
if errorlevel 1 goto failed

:electron
if not exist "node_modules\electron\dist\electron.exe" (
  echo Fetching the window it opens in.
  node node_modules\electron\install.js
  if errorlevel 1 goto failed
)
if not exist "node_modules\electron\dist\electron.exe" goto failed
start "" "node_modules\electron\dist\electron.exe" "%~dp0dist\app"
exit /b 0

:nonode
echo Node.js is not installed yet. It is free, and the studio needs it to run from this folder.
choice /c YN /m "Install it now with Windows' own installer"
if errorlevel 2 (start "" https://nodejs.org & goto end)
winget install --id OpenJS.NodeJS.LTS -e --source winget
echo.
echo When that has finished, close this window and double-click the studio again.
goto end

:oldnode
echo The Node.js on this computer is too old. The studio needs version 22.13 or newer.
echo Get it from https://nodejs.org and double-click the studio again.
start "" https://nodejs.org
goto end

:failed
echo.
echo That did not work. The lines above say why. Check the internet connection and try again.

:end
pause

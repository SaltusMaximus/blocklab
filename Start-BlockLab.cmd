@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
 echo BlockLab needs Node.js 20.19+ or 22.12+ to run its local server.
 echo Alternatively serve the dist folder with an existing local HTTP server.
 pause
 exit /b 1
)
echo Open http://127.0.0.1:5175 in your browser.
node scripts\serve.mjs
pause

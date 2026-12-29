@echo off
cd /d "%~dp0"
echo Installing project dependencies (if needed)...
npm install
if errorlevel 1 (echo Dependency installation failed. Check your internet connection and Node.js version. & pause & exit /b 1)
npm start

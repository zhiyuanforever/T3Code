@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"
if /I "%~1"=="--check" (
  echo [OK] 01-启动控制面板.bat 就绪 ^(127.0.0.1:4170^)
  exit /b 0
)
echo [AI-3D-Studio] 正在启动本地中文控制面板 ^(http://127.0.0.1:4170^)...
node "scripts\run-dashboard.mjs" --open %*
set "EC=%ERRORLEVEL%"
if not "%AI3D_NONINTERACTIVE%"=="1" if /I not "%~1"=="--no-pause" pause
exit /b %EC%

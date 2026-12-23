@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"
if /I "%~1"=="--check" (
  echo [OK] 06-快速预览渲染.bat 就绪
  exit /b 0
)
echo [AI-3D-Studio] 正在执行 540P 24FPS 快速预览视频渲染...
node "scripts\preview.mjs" %*
set "EC=%ERRORLEVEL%"
if not "%AI3D_NONINTERACTIVE%"=="1" if /I not "%~1"=="--no-pause" pause
exit /b %EC%

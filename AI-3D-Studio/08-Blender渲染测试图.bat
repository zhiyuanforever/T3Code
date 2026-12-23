@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"
if /I "%~1"=="--check" (
  echo [OK] 08-Blender渲染测试图.bat 就绪
  exit /b 0
)
echo [AI-3D-Studio] 正在调用 Blender Cycles GPU 渲染 .blend 测试静图...
node "scripts\blender-run.mjs" --mode render --project "Planet-Laboratory" --engine CYCLES --samples 32 --frame-start 1 --frame-end 1 %*
set "EC=%ERRORLEVEL%"
if not "%AI3D_NONINTERACTIVE%"=="1" if /I not "%~1"=="--no-pause" pause
exit /b %EC%

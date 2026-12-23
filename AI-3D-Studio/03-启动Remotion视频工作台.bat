@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"
if /I "%~1"=="--check" (
  echo [OK] 03-启动Remotion视频工作台.bat 就绪 ^(127.0.0.1:4175^)
  exit /b 0
)
echo [AI-3D-Studio] 正在启动 Remotion 视频工作台 ^(http://127.0.0.1:4175^)...
node "scripts\run-remotion-studio.mjs" --port 4175 %*
set "EC=%ERRORLEVEL%"
if not "%AI3D_NONINTERACTIVE%"=="1" if /I not "%~1"=="--no-pause" pause
exit /b %EC%

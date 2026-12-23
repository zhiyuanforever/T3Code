@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"
if /I "%~1"=="--check" (
  echo [OK] 04-启动星球实验室网页.bat 就绪 ^(127.0.0.1:4176^)
  exit /b 0
)
echo [AI-3D-Studio] 正在启动基准作品「星球实验室」实时网页 ^(http://127.0.0.1:4176^)...
node "scripts\dev.mjs" --project "Planet-Laboratory" --port 4176 %*
set "EC=%ERRORLEVEL%"
if not "%AI3D_NONINTERACTIVE%"=="1" if /I not "%~1"=="--no-pause" pause
exit /b %EC%

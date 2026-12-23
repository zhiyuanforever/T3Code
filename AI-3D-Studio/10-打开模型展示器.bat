@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"
if /I "%~1"=="--check" (
  echo [OK] 10-打开模型展示器.bat 就绪 ^(127.0.0.1:4173/?view=model-viewer^)
  exit /b 0
)
echo [AI-3D-Studio] 正在启动通用 GLB/GLTF 三维模型展示器 ^(http://127.0.0.1:4173^)...
node "scripts\dev.mjs" --port 4173 %*
set "EC=%ERRORLEVEL%"
if not "%AI3D_NONINTERACTIVE%"=="1" if /I not "%~1"=="--no-pause" pause
exit /b %EC%

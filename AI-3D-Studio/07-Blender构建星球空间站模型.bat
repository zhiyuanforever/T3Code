@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"
if /I "%~1"=="--check" (
  echo [OK] 07-Blender构建星球空间站模型.bat 就绪
  exit /b 0
)
echo [AI-3D-Studio] 正在调用 Blender 后台程序化建模「轨道空间站」并导出 GLB + Cycles 预览图...
node "scripts\blender-run.mjs" --mode model --project "Planet-Laboratory" -- --samples 48 %*
set "EC=%ERRORLEVEL%"
if not "%AI3D_NONINTERACTIVE%"=="1" if /I not "%~1"=="--no-pause" pause
exit /b %EC%

@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"
if /I "%~1"=="--check" (
  echo [OK] 05-渲染星球实验室1080P视频.bat 就绪
  exit /b 0
)
echo [AI-3D-Studio] 正在渲染「星球实验室」10秒 1080P 30FPS 视频...
node "scripts\render-video.mjs" --composition "PlanetLaboratory-1080p" --preset "standard-1080p" --project "Planet-Laboratory" --output "videos\planet-laboratory-1080p.mp4" %*
set "EC=%ERRORLEVEL%"
if not "%AI3D_NONINTERACTIVE%"=="1" if /I not "%~1"=="--no-pause" pause
exit /b %EC%

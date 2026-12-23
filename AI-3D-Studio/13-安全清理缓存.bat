@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"
if /I "%~1"=="--check" (
  echo [OK] 13-安全清理缓存.bat 就绪
  exit /b 0
)
echo [AI-3D-Studio] 仅安全清理 cache/ 与临时打包文件，绝不删除项目或成品视频...
node "scripts\clean-cache.mjs" %*
set "EC=%ERRORLEVEL%"
if not "%AI3D_NONINTERACTIVE%"=="1" if /I not "%~1"=="--no-pause" pause
exit /b %EC%

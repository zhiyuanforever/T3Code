@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"
if /I "%~1"=="--check" (
  echo [OK] 09-新建三维项目向导.bat 就绪
  exit /b 0
)
where node >nul 2>nul
if errorlevel 1 (
  echo [错误] 未检测到 Node.js，请先安装 Node.js 20.19+ ^(https://nodejs.org/^) 后重试。
  if not "%AI3D_NONINTERACTIVE%"=="1" pause
  exit /b 1
)
if "%AI3D_NONINTERACTIVE%"=="1" (
  node "scripts\create-project.mjs" --list
  exit /b %ERRORLEVEL%
)
echo ======================================================
echo   AI-3D-Studio 新建三维项目向导 (复用根依赖，无需重复安装)
echo ======================================================
node "scripts\create-project.mjs" --list
echo.
set /p "PROJ_NAME=请输入新项目目录名 (例如 SolarDemo): "
if "%PROJ_NAME%"=="" (
  echo [提示] 未输入项目名，已取消。
  pause
  exit /b 0
)
set /p "PROJ_DISPLAY=请输入中文展示名称 (留空默认同目录名): "
set /p "PROJ_TPL=请输入模板 ID (默认 three-basic): "
if "%PROJ_TPL%"=="" set "PROJ_TPL=three-basic"
if "%PROJ_DISPLAY%"=="" set "PROJ_DISPLAY=%PROJ_NAME%"
node "scripts\create-project.mjs" --name "%PROJ_NAME%" --display-name "%PROJ_DISPLAY%" --template "%PROJ_TPL%"
set "EC=%ERRORLEVEL%"
if not "%AI3D_NONINTERACTIVE%"=="1" if /I not "%~1"=="--no-pause" pause
exit /b %EC%

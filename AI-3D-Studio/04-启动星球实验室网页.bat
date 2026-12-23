@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"
if /I "%~1"=="--check" (
  echo [OK] 04-启动星球实验室网页.bat 就绪 ^(127.0.0.1:4176^)
  exit /b 0
)
where node >nul 2>nul
if errorlevel 1 (
  echo [错误] 未检测到 Node.js，请先安装 Node.js 20.19+ ^(https://nodejs.org/^) 后重试。
  if not "%AI3D_NONINTERACTIVE%"=="1" pause
  exit /b 1
)
if not exist "node_modules" (
  echo [AI-3D-Studio] 检测到首次运行，正在自动安装共享依赖 ^(npm install^)...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo [错误] 依赖安装失败，请先双击运行 00-首次运行一键初始化.bat。
    if not "%AI3D_NONINTERACTIVE%"=="1" pause
    exit /b 1
  )
)
echo [AI-3D-Studio] 正在启动基准作品「星球实验室」实时网页 ^(http://127.0.0.1:4176^)...
node "scripts\dev.mjs" --project "Planet-Laboratory" --port 4176 %*
set "EC=%ERRORLEVEL%"
if not "%AI3D_NONINTERACTIVE%"=="1" if /I not "%~1"=="--no-pause" pause
exit /b %EC%

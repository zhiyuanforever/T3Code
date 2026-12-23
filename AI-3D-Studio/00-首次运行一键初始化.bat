@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"
if /I "%~1"=="--check" (
  echo [OK] 00-首次运行一键初始化.bat 就绪
  exit /b 0
)

echo ==============================================================
echo   AI-3D-Studio 新电脑首次运行一键初始化向导
echo ==============================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [错误] 当前电脑未检测到 Node.js！
  echo 请先安装 Node.js 20.19+ 或 22 LTS：https://nodejs.org/
  echo 安装完成后重新双击本脚本即可。
  if not "%AI3D_NONINTERACTIVE%"=="1" pause
  exit /b 1
)

for /f "tokens=*" %%v in ('node -v') do echo [1/4] 已检测到 Node.js: %%v

if not exist "node_modules" (
  echo [2/4] 首次运行：正在安装工作室共享依赖 ^(npm install^)...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo [错误] npm install 失败。若网络代理异常，可尝试关闭代理后重试。
    if not "%AI3D_NONINTERACTIVE%"=="1" pause
    exit /b 1
  )
) else (
  echo [2/4] 共享依赖 node_modules 已存在，跳过安装。
)

if not exist "apps\dashboard\dist\index.html" (
  echo [3/4] 正在构建本地中文控制面板与三维工作台前端...
  node "scripts\build-all.mjs"
  if errorlevel 1 (
    echo [错误] 前端构建失败，请查看 logs\build\ 日志。
    if not "%AI3D_NONINTERACTIVE%"=="1" pause
    exit /b 1
  )
) else (
  echo [3/4] 前端构建产物已就绪。
)

echo [4/4] 正在检测 Blender 与系统硬件环境...
node -e "const { getBlenderInfo } = await import('./scripts/lib/blender.mjs'); process.exit(getBlenderInfo().installed ? 0 : 2);"
if errorlevel 2 (
  echo [提示] 本机未检测到 Blender，正在自动下载官方便携版至 tools\blender\ ...
  node "scripts\setup-blender.mjs"
)

node "scripts\doctor.mjs"

echo.
echo ==============================================================
echo   初始化完成！现在可以双击 01-启动控制面板.bat 开始使用！
echo ==============================================================
if not "%AI3D_NONINTERACTIVE%"=="1" if /I not "%~1"=="--no-pause" pause
exit /b 0

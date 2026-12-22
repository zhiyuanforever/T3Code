@echo off
chcp 65001 >nul
title MeasureLab 测控技术与仪器虚拟实验室
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [错误] 未检测到 Node.js，请先安装 Node.js 18 或更高版本：https://nodejs.org/zh-cn
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [1/2] 首次运行，正在安装依赖，请稍候...
  call npm install
  if errorlevel 1 (
    echo [错误] 依赖安装失败，请检查网络后重试。
    pause
    exit /b 1
  )
)

echo [2/2] 正在启动 MeasureLab，浏览器将自动打开 http://127.0.0.1:5173/
echo 关闭此窗口即可停止服务。
call npx vite --port 5173 --open
pause

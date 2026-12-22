#!/usr/bin/env bash
# MeasureLab 一键启动脚本（macOS / Linux）
set -e
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "[错误] 未检测到 Node.js，请先安装 Node.js 18 或更高版本：https://nodejs.org/zh-cn"
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "[1/2] 首次运行，正在安装依赖..."
  npm install
fi

echo "[2/2] 正在启动 MeasureLab：http://127.0.0.1:5173/  (Ctrl+C 停止)"
npx vite --port 5173 --open

# AI-3D-Studio 硬件与开发环境检测报告

> 检测时间：`2026-12-23T15:28:49.152Z`
> 配置文件：`config/environment.json`（由 `scripts/doctor.mjs` 自动生成，未采集任何账号、密钥或敏感信息）

## 1. 工作区状态

| 项目 | 检测结果 |
| :--- | :--- |
| 工作室根目录 | `C:\Users\练轩成\T3Code\AI-3D-Studio` |
| 包含中文路径 | 是（全链路已按 UTF-8 与参数数组安全处理） |
| 目录读写权限 | 可读可写（正常） |

## 2. 硬件与系统规格

| 项目 | 规格详情 |
| :--- | :--- |
| 操作系统 | Microsoft Windows 11 家庭中文版 |
| 系统版本与构建号 | 10.0.22631 (Build 22631) / 64 位 |
| CPU 型号 | AMD Ryzen 9 7940HS w/ Radeon 780M Graphics |
| CPU 核心数 | 8 物理核心 / 16 逻辑线程 |
| 独立显卡与显存 | NVIDIA GeForce RTX 4060 Laptop GPU（显存 8188 MiB，驱动 621.47） |
| 集成显卡 | Radeon 780M (集成于 CPU，当前系统以独显/直连输出为主)（CPU 内置（当前设备管理器未启用或由独显直连）） |
| 系统内存 | 总计 31.81 GB（检测时可用 6.1 GB） |

### 磁盘剩余空间

| 盘符 | 总容量 | 已用空间 | 剩余空间 |
| :--- | :---: | :---: | :---: |
| C:\ | 953.56 GB | 814.5 GB | 139.06 GB |

## 3. 核心开发工具检测

| 工具 | 状态 | 版本 | 路径 |
| :--- | :---: | :--- | :--- |
| Node.js | 已就绪 | `v22.22.0` | `C:\Program Files\nodejs\node.exe` |
| npm | 已就绪 | `10.9.4` | `C:\Program Files\nodejs\npm.ps1` |
| Git | 已就绪 | `git version 2.51.2.windows.1` | `C:\Program Files\Git\cmd\git.exe` |
| Python | 已就绪 | `Python 3.13.5` | `C:\ProgramData\anaconda3\python.exe` |
| FFmpeg | 已就绪 | `ffmpeg version 8.1.1-full_build-www.gyan.dev Copyright (c) 2` | `C:\Users\练轩成\AppData\Local\Microsoft\WinGet\Links\ffmpeg.exe` |
| FFprobe | 已就绪 | `ffprobe version 8.1.1-full_build-www.gyan.dev Copyright (c) ` | `C:\Users\练轩成\AppData\Local\Microsoft\WinGet\Links\ffprobe.exe` |
| Blender | 已就绪 (studio-portable) | `4.5.0` | `C:\Users\练轩成\T3Code\AI-3D-Studio\tools\blender\blender-4.5.0-windows-x64\blender.exe` |
| Chrome | 已就绪 | `159.0.8154.113` | `C:\Program Files\Google\Chrome\Application\chrome.exe` |
| Edge | 已就绪 | `159.0.4402.55` | `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe` |
| Playwright 缓存 | 已就绪 | `chromium-1148, chromium-1234, chromium-1243, chromium_headless_shell-1148, chromium_headless_shell-1234` | `C:\Users\练轩成\AppData\Local\ms-playwright` |
| Codex CLI | 已就绪 | `codex-cli 0.180.0` | `C:\Users\练轩成\AppData\Roaming\npm\codex.ps1` |

## 4. Blender 渲染后端检测

- **OPTIX**: 支持 (NVIDIA GeForce RTX 4060 Laptop GPU)
- **CUDA**: 支持 (NVIDIA GeForce RTX 4060 Laptop GPU)
- **HIP**: 不可用
- **ONEAPI**: 不可用
- **CPU**: 支持 (CPU)

## 5. Antigravity 可用开发能力

- 文件系统读写与搜索
- PowerShell 终端命令执行
- Node.js / Python / Blender 自动化调用
- Playwright 浏览器自动化与截图
- 多模态图像理解与视觉质量检查
- 项目级 Rules (.agents/rules/) 与 Skills (.agents/skills/)

## 6. 已安装项目核心 npm 依赖

| 包名 | 已安装版本 |
| :--- | :--- |
| `@eslint/js` | `10.0.1` |
| `@react-three/drei` | `10.7.9` |
| `@react-three/fiber` | `9.8.2` |
| `@react-three/postprocessing` | `3.2.2` |
| `@remotion/bundler` | `4.0.551` |
| `@remotion/cli` | `4.0.551` |
| `@remotion/media-utils` | `4.0.551` |
| `@remotion/renderer` | `4.0.551` |
| `@remotion/three` | `4.0.551` |
| `@remotion/transitions` | `4.0.551` |
| `@types/node` | `22.20.8` |
| `@types/react` | `19.3.4` |
| `@types/react-dom` | `19.3.0` |
| `@types/three` | `0.187.0` |
| `@vitejs/plugin-react` | `6.4.0` |
| `eslint` | `10.17.0` |
| `globals` | `16.5.0` |
| `lucide-react` | `1.96.0` |
| `playwright` | `1.66.1` |
| `postprocessing` | `6.39.6` |
| `prettier` | `3.10.3` |
| `react` | `19.3.1` |
| `react-dom` | `19.3.1` |
| `remotion` | `4.0.551` |
| `three` | `0.187.0` |
| `typescript` | `5.9.3` |
| `typescript-eslint` | `8.77.0` |
| `vite` | `8.4.5` |

## 7. 缺失或待处理依赖

- 无，全部核心依赖已就绪。

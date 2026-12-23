# 16 个 Windows 一键批处理脚本与 CLI 命令参考

所有 `.bat` 脚本均采用 `chcp 65001` UTF-8 编码、`cd /d "%~dp0"` 定位根目录，完全兼容中文路径与空格路径，支持资源管理器双击、终端传参，并支持 `--check` / `AI3D_NONINTERACTIVE=1` 非交互自动化测试。

## 16 个一键批处理脚本一览

| 序号 | 批处理文件 | 对应 npm / Node 命令 | 功能说明 |
| :---: | :--- | :--- | :--- |
| 01 | `01-启动控制面板.bat` | `npm run dashboard` | 启动本地中文控制面板 (`127.0.0.1:4170`) |
| 02 | `02-启动Three实时预览.bat` | `npm run dev` | 启动 Three.js 实时预览工作台 (`4173`) |
| 03 | `03-启动Remotion视频工作台.bat` | `npm run studio` | 启动 Remotion Studio 时间轴编辑器 (`4175`) |
| 04 | `04-启动星球实验室网页.bat` | `npm run dev -- --project Planet-Laboratory` | 启动基准作品「星球实验室」实时网页 (`4176`) |
| 05 | `05-渲染星球实验室1080P视频.bat` | `npm run render` | 渲染 10 秒 1920×1080 30FPS 成品 MP4 |
| 06 | `06-快速预览渲染.bat` | `npm run preview` | 渲染 540P 24FPS 快速预览片段 |
| 07 | `07-Blender构建星球空间站模型.bat` | `npm run blender:model` | Blender 后台建模空间站、导出 GLB 与 Cycles 图 |
| 08 | `08-Blender渲染测试图.bat` | `npm run blender:render` | Blender Cycles GPU 渲染 `.blend` 静态测试图 |
| 09 | `09-新建三维项目向导.bat` | `npm run create-project` | 中文交互式从 7 套模板新建项目 |
| 10 | `10-打开模型展示器.bat` | `npm run dev` | 打开通用 GLB/GLTF 交互模型展示器 |
| 11 | `11-环境诊断Doctor.bat` | `npm run doctor` | 重新探测硬件/工具/Blender GPU 并刷新报告 |
| 12 | `12-磁盘占用统计.bat` | `npm run disk-usage` | 统计工作室各目录磁盘空间占用 |
| 13 | `13-安全清理缓存.bat` | `npm run clean-cache` | 仅安全清理 `cache/` 与临时打包缓存 |
| 14 | `14-打开最新输出成果.bat` | `npm run open-latest` | 在资源管理器中定位最新成品视频或渲染图 |
| 15 | `15-构建检查Build.bat` | `npm run build` | 执行 TypeScript 类型检查与全部 Vite 构建 |
| 16 | `16-运行全量验收测试.bat` | `npm test` | 运行 28 项端到端自动化验收测试 |

## 常用 CLI 进阶参数

```powershell
# 查看代码规范检查与格式化检查
npm run typecheck
npm run lint
npm run format:check

# 仅演练评估可清理缓存大小（不删除）
node scripts/clean-cache.mjs --dry-run

# 无头打印最新输出路径（不弹窗）
node scripts/open-latest.mjs --print-only
```

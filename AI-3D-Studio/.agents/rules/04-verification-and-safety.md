# Rule 04: 自动化验收与本地安全边界规范

1. 本地控制面板与预览服务器只能绑定 `127.0.0.1`，绝不可暴露至局域网或公网接口。
2. 所有 API 文件访问、媒体流读取、日志浏览与打开资源管理器操作必须通过 `assertInsideStudio()` 与显式目录白名单校验，拦截任何 `..` 路径穿越请求。
3. `scripts/clean-cache.mjs` 只清理 `cache/` 和 `.vite` 临时缓存；`projects/`、`videos/`、`renders/`、`exports/`、`previews/`、`assets/`、`tools/blender/` 为永久保护区。
4. 重要交付前必须运行：`npm run build`、`npm test`、FFprobe 视频流校验与实际渲染图像的多模态视觉审查。

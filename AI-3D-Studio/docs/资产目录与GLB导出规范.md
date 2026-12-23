# 资产目录与 GLB 导出规范

## 1. 中央共享资产库目录 (`assets/`)

| 子目录 | 存放内容 | 规范要求 |
| :--- | :--- | :--- |
| `assets/models/` | 跨项目复用 `.glb` / `.gltf` 模型 | 必须 Y-up、米制单位、原点合理、无冗余灯光相机 |
| `assets/shaders/` | 公共 GLSL 着色器模块 (`.ts`) | 通过 `@ai3d/three-components` 统一 re-export |
| `assets/textures/` | PBR 贴图（Albedo/Normal/Roughness） | 优先 1K/2K 幂次尺寸，Web 资产推荐 WebP/PNG |
| `assets/hdri/` | 本地环境贴图（可选） | 默认已使用程序化离线 PMREM，避免依赖外网 CDN |
| `assets/fonts/` | 本地字体文件（可选） | 视频与界面默认内置微软雅黑/思源黑体字体栈 |
| `assets/audio/` | 配音、音效与背景音乐 (`.mp3`/`.wav`) | Remotion 音画同步素材 |
| `assets/images/` | UI 徽标、贴花与参考图 | 清晰英文或规范中文命名 |

## 2. Blender → Three.js GLB 导出标准参数

`blender/scripts/common_utils.py` 中的 `export_glb()` 已固化以下最佳实践：
- `export_format="GLB"`：单文件二进制封装，网格、法线、UV、材质与关键帧动画一体化。
- `export_yup=True`：自动将 Blender Z-up 坐标系转换为 Three.js Y-up 坐标系。
- `export_apply=True`：导出时自动应用 `BEVEL`、`EDGE_SPLIT`、`SUBSURF` 等修改器，确保 Three.js 看到与 Blender 一致的硬表面折痕。
- `export_lights=False, export_cameras=False`：避免把 Blender 摄影棚灯光相机带入 Three.js 干扰场景布光。
- **材质兼容性**：只使用标准 `Principled BSDF` 的 Base Color / Metallic / Roughness / Emission / Coat 参数，禁止使用仅 Cycles 支持的复杂程序纹理节点直接导出而不烘焙。

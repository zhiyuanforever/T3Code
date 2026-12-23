---
name: blender-procedural-modeling
description: 使用 Python bpy 与 Cycles OptiX GPU 在后台程序化构建高精度 3D 模型并输出工程和渲染图
---

# Skill: Blender 程序化建模与 Cycles GPU 渲染

## 适用场景
需要用代码精确生成机械结构、空间站、建筑、工业产品模型，并在无界面后台通过 RTX 4060 OptiX 渲染高清静图时使用。

## 标准步骤
1. 在脚本开头将 `AI-3D-Studio/blender/{scripts,materials,templates}` 加入 `sys.path`，直接复用 `common_utils`、`pbr_library` 与 `studio_lighting`。
2. 调用 `clear_scene()` 初始化米制单位与 AgX 色彩管理，建立根空物体作为模型父级，按模块清晰命名每个子部件。
3. 硬表面机械圆柱/圆环结合 `set_smooth_shading()` 与 `EDGE_SPLIT`/`BEVEL` 修改器，保证金属高光边缘锐利无阴影断层。
4. 所有材质通过 `make_pbr_material()` 配置标准 Principled BSDF 参数，确保同时兼容 Cycles 光追与 glTF/Three.js 导入。
5. 调用 `save_blend()` 保存可编辑 `.blend` 工程，调用 `configure_render_engine(scene, engine="CYCLES", samples=48, prefer_gpu=True)` 启用 OptiX 渲染预览图。
6. 通过 `node scripts/blender-run.mjs --script <脚本路径>` 执行，确保零 Traceback 并审查渲染图。

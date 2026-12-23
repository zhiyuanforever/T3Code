---
name: glb-asset-pipeline
description: 标准化执行 Blender -> GLB/OBJ/STL 模型导出、坐标系转换、资产库同步与 Three.js 加载验证
---

# Skill: GLB 资产导出与跨引擎同步管线

## 适用场景
需要在 Blender、Three.js 实时网页、模型展示器和 Remotion 视频之间传递三维模型资产时使用。

## 标准步骤
1. 导出前确保模型原点居中或贴地合理、缩放为 `1.0`、无相机/灯光混入网格层级。
2. 使用 `common_utils.export_glb()`（内置 `export_yup=True`、`export_apply=True`、`export_materials="EXPORT"`），自动完成 Blender Z-up 到 Three.js Y-up 转换。
3. 导出成品同时同步到三处：
   - 项目静态目录：`projects/<Name>/public/models/<asset>.glb`
   - 中央共享资产库：`assets/models/<asset>.glb`
   - 交付导出目录：`exports/<project-id>/<asset>.glb`
4. 需要其他三维软件互操作时，调用 `blender/tools/convert_model.py` 批量输出 `.obj` / `.stl` / `.gltf`。
5. 在 `apps/three-studio` 模型展示器中加载验证网格数量、法线方向、材质金属度/粗糙度和包围盒比例。

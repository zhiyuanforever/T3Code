# Blender 自动化建模与后台渲染指南

## 1. 便携式零侵入部署

本工作室通过 `scripts/setup-blender.mjs` 将 **Blender 4.5.0 LTS** 官方便携版部署至 `tools/blender/blender-4.5.0-windows-x64/blender.exe`。
`scripts/lib/blender.mjs` 自动按优先级探测：`BLENDER_EXECUTABLE` 环境变量 → 系统 `PATH` → 常见安装目录 → 工作室内便携目录。

## 2. RTX 4060 OptiX/CUDA 自动加速

`blender/scripts/common_utils.py` 中的 `configure_render_engine()` 会按以下顺序自动检测并启用硬件加速：
1. **OPTIX**（RTX 4060 首选，本机已实测通过，1920×1080 48 采样仅需约 7~8 秒）
2. **CUDA**（NVIDIA 通用备选）
3. **HIP / ONEAPI**（AMD/Intel 独显备选）
4. **CPU**（无兼容独显时自动平滑回退，永不崩溃）

同时默认启用 `AgX` 色彩管理与 `OpenImageDenoise` 降噪器。

## 3. 统一调用方式

```powershell
# 运行指定项目的程序化建模与导出脚本
npm run blender:model -- --project Planet-Laboratory

# 使用 Cycles GPU 后台渲染指定 .blend 文件
npm run blender:render -- --project Planet-Laboratory --engine CYCLES --samples 48 --frame-start 1 --frame-end 1

# 运行任意自定义 Python bpy 脚本
node scripts/blender-run.mjs --script blender/scripts/smoke_render_test.py -- --samples 24

# 通用模型格式转换（.blend / .obj / .stl / .fbx -> .glb / .gltf / .obj / .stl）
node scripts/blender-run.mjs --script blender/tools/convert_model.py -- --input input.blend --output output.glb
```

## 4. 公共 Python 模块库

- `blender/scripts/common_utils.py`：场景重置、渲染引擎/GPU 配置、相机创建与朝向、GLB/GLTF/OBJ/STL 标准化导出、工程保存与静图渲染。
- `blender/materials/pbr_library.py`：面向 glTF/Three.js 100% 兼容的 Principled BSDF 材质库（钛合金、深色装甲、桁架钢、热控金箔、硅晶太阳帆板、自发光舷窗/青色导引环/红色航标灯）。
- `blender/templates/studio_lighting.py`：三点太空硬科幻布光（太阳主光 + 地球蓝色反照率软箱 + 冷白轮廓光）与影棚产品展示布光模板。

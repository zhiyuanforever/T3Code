export type VideoPresetId =
  | 'quick-preview'
  | 'standard-1080p'
  | 'cinema-24fps'
  | 'high-fps-60'
  | 'qhd-2k'
  | 'uhd-4k'
  | 'vertical-9x16'
  | 'square-1x1';

export interface VideoPreset {
  id: VideoPresetId;
  label: string;
  description: string;
  width: number;
  height: number;
  fps: number;
  codec: 'h264' | 'h265' | 'vp8' | 'prores';
  crf: number;
  pixelFormat: string;
}

export const VIDEO_PRESETS: Record<VideoPresetId, VideoPreset> = {
  'quick-preview': {
    id: 'quick-preview',
    label: '快速预览',
    description: '960×540，24FPS，快速验证构图与节奏',
    width: 960,
    height: 540,
    fps: 24,
    codec: 'h264',
    crf: 23,
    pixelFormat: 'yuv420p',
  },
  'standard-1080p': {
    id: 'standard-1080p',
    label: '标准视频 (1080P)',
    description: '1920×1080，30FPS（默认推荐）',
    width: 1920,
    height: 1080,
    fps: 30,
    codec: 'h264',
    crf: 18,
    pixelFormat: 'yuv420p',
  },
  'cinema-24fps': {
    id: 'cinema-24fps',
    label: '电影视频 (24FPS)',
    description: '1920×1080，24FPS，电影级观感',
    width: 1920,
    height: 1080,
    fps: 24,
    codec: 'h264',
    crf: 17,
    pixelFormat: 'yuv420p',
  },
  'high-fps-60': {
    id: 'high-fps-60',
    label: '高帧率视频 (60FPS)',
    description: '1920×1080，60FPS，仅在明确需要高流畅度时选用',
    width: 1920,
    height: 1080,
    fps: 60,
    codec: 'h264',
    crf: 18,
    pixelFormat: 'yuv420p',
  },
  'qhd-2k': {
    id: 'qhd-2k',
    label: '2K 视频 (1440P)',
    description: '2560×1440，30FPS',
    width: 2560,
    height: 1440,
    fps: 30,
    codec: 'h264',
    crf: 17,
    pixelFormat: 'yuv420p',
  },
  'uhd-4k': {
    id: 'uhd-4k',
    label: '4K 视频 (2160P)',
    description: '3840×2160，30FPS（仅明确需要时选用）',
    width: 3840,
    height: 2160,
    fps: 30,
    codec: 'h264',
    crf: 16,
    pixelFormat: 'yuv420p',
  },
  'vertical-9x16': {
    id: 'vertical-9x16',
    label: '竖屏视频 (9:16)',
    description: '1080×1920，30FPS，移动端短视频',
    width: 1080,
    height: 1920,
    fps: 30,
    codec: 'h264',
    crf: 18,
    pixelFormat: 'yuv420p',
  },
  'square-1x1': {
    id: 'square-1x1',
    label: '方形视频 (1:1)',
    description: '1080×1080，30FPS，社交媒体展示',
    width: 1080,
    height: 1080,
    fps: 30,
    codec: 'h264',
    crf: 18,
    pixelFormat: 'yuv420p',
  },
};

export const DEFAULT_VIDEO_PRESET: VideoPresetId = 'standard-1080p';

export type WorkflowMode =
  | 'three-realtime'
  | 'remotion-video'
  | 'three-remotion'
  | 'blender-standalone'
  | 'blender-three'
  | 'full-pipeline';

export type TemplateId =
  | 'three-basic'
  | 'remotion-basic'
  | 'three-remotion'
  | 'model-viewer'
  | 'blender-basic'
  | 'three-interactive'
  | 'full-pipeline';

export interface TemplateDescriptor {
  id: TemplateId;
  code: string;
  name: string;
  workflowMode: WorkflowMode;
  description: string;
  tags: string[];
}

export const STUDIO_TEMPLATES: TemplateDescriptor[] = [
  {
    id: 'three-basic',
    code: '01',
    name: 'Three.js 基础实时交互模板',
    workflowMode: 'three-realtime',
    description: 'WebGL2 PBR 场景、OrbitControls 交互、动态灯光、FPS 与高清截图。',
    tags: ['Three.js', 'WebGL2', '实时交互'],
  },
  {
    id: 'remotion-basic',
    code: '02',
    name: 'Remotion 动画视频模板',
    workflowMode: 'remotion-video',
    description: '确定性时间轴、中文字幕、动态标题、数据图表与转场编排。',
    tags: ['Remotion', '字幕', 'MP4'],
  },
  {
    id: 'three-remotion',
    code: '03',
    name: 'Three.js + Remotion 联合视频模板',
    workflowMode: 'three-remotion',
    description: '通过 @remotion/three 与确定性相机轨道逐帧渲染三维视频。',
    tags: ['Three.js', 'Remotion', '3D视频'],
  },
  {
    id: 'model-viewer',
    code: '04',
    name: '三维模型展示模板',
    workflowMode: 'blender-three',
    description: 'GLB/GLTF 加载、自动旋转、背景切换、灯光与材质参数调节、动画播放与截图。',
    tags: ['GLB', '模型展示', 'PBR'],
  },
  {
    id: 'blender-basic',
    code: '05',
    name: 'Blender 程序化建模模板',
    workflowMode: 'blender-standalone',
    description: 'Python bpy 精确参数化建模、Cycles GPU/CPU 渲染与多格式导出。',
    tags: ['Blender', 'Python bpy', 'Cycles'],
  },
  {
    id: 'three-interactive',
    code: '06',
    name: 'Blender + Three.js 交互模板',
    workflowMode: 'blender-three',
    description: 'Blender 建模导出 GLB 后自动导入 Three.js 场景进行实时交互。',
    tags: ['Blender', 'Three.js', 'GLB'],
  },
  {
    id: 'full-pipeline',
    code: '07',
    name: '完整三维创作工作流模板',
    workflowMode: 'full-pipeline',
    description: '打通 Blender 建模 → GLB → Three.js 实时场景 → Remotion 视频 → FFmpeg 交付全链路。',
    tags: ['Blender', 'Three.js', 'Remotion', 'FFmpeg'],
  },
];

export type GpuRendererCategory =
  | 'discrete-hardware'
  | 'integrated-hardware'
  | 'software'
  | 'unknown';

export interface RendererCapabilityReport {
  webgl2Supported: boolean;
  webgpuSupported: boolean;
  vendor: string;
  renderer: string;
  category: GpuRendererCategory;
  categoryLabel: string;
  maxTextureSize: number;
}

export interface StudioProjectMeta {
  id: string;
  name: string;
  displayName: string;
  template: TemplateId;
  workflowMode: WorkflowMode;
  createdAt: string;
  updatedAt: string;
  description?: string;
  hasWebApp: boolean;
  hasRemotion: boolean;
  hasBlender: boolean;
  path: string;
}

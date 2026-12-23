import type { GpuRendererCategory, RendererCapabilityReport } from '@ai3d/shared';

/**
 * 检测真实浏览器 WebGL 2 与 WebGPU 渲染器能力
 * 严格区分：独立显卡硬件渲染 / 集成显卡硬件渲染 / 软件渲染 / 无法确定
 */
export function detectRendererCapability(
  gl?: WebGLRenderingContext | WebGL2RenderingContext | null,
): RendererCapabilityReport {
  let ctx: WebGL2RenderingContext | WebGLRenderingContext | null = gl ?? null;
  let tempCanvas: HTMLCanvasElement | null = null;

  if (!ctx && typeof document !== 'undefined') {
    tempCanvas = document.createElement('canvas');
    ctx =
      (tempCanvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (tempCanvas.getContext('webgl') as WebGLRenderingContext | null);
  }

  const webgl2Supported =
    typeof WebGL2RenderingContext !== 'undefined' && ctx instanceof WebGL2RenderingContext;
  const webgpuSupported = typeof navigator !== 'undefined' && 'gpu' in navigator;

  let vendor = '未知';
  let renderer = '未知';
  let maxTextureSize = 0;

  if (ctx) {
    try {
      const debugInfo = ctx.getExtension('WEBGL_debug_renderer_info');
      if (debugInfo) {
        vendor = String(ctx.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) || '未知');
        renderer = String(ctx.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '未知');
      } else {
        vendor = String(ctx.getParameter(ctx.VENDOR) || '未知');
        renderer = String(ctx.getParameter(ctx.RENDERER) || '未知');
      }
      maxTextureSize = Number(ctx.getParameter(ctx.MAX_TEXTURE_SIZE) || 0);
    } catch {
      // ignore
    }
  }

  if (tempCanvas) {
    const lose = ctx?.getExtension('WEBGL_lose_context');
    lose?.loseContext();
  }

  const { category, categoryLabel } = classifyRenderer(vendor, renderer);

  return {
    webgl2Supported,
    webgpuSupported,
    vendor,
    renderer,
    category,
    categoryLabel,
    maxTextureSize,
  };
}

export function classifyRenderer(
  vendor: string,
  renderer: string,
): { category: GpuRendererCategory; categoryLabel: string } {
  const combined = `${vendor} ${renderer}`.toLowerCase();

  if (
    /swiftshader|llvmpipe|softpipe|microsoft basic render|warp|software|mesa offscreen|angle \(google, vulkan.*swiftshader/i.test(
      combined,
    )
  ) {
    return { category: 'software', categoryLabel: '软件渲染 (CPU 模拟)' };
  }

  if (/nvidia|geforce|rtx|gtx|quadro|radeon rx|radeon pro|arc a\d/i.test(combined)) {
    return { category: 'discrete-hardware', categoryLabel: '独立显卡硬件渲染' };
  }

  if (/radeon\(tm\)|780m|680m|vega|intel\(r\)|uhd graphics|iris|apple m\d/i.test(combined)) {
    return { category: 'integrated-hardware', categoryLabel: '集成显卡硬件渲染' };
  }

  return { category: 'unknown', categoryLabel: '无法确定' };
}

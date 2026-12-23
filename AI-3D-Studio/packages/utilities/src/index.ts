import { SeededRandom } from '@ai3d/animation-engine';

export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function remap(
  val: number,
  inMin: number,
  inMax: number,
  outMin: number,
  outMax: number,
): number {
  if (inMax === inMin) return outMin;
  const t = (val - inMin) / (inMax - inMin);
  return outMin + t * (outMax - outMin);
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, seconds);
  const mins = Math.floor(s / 60);
  const secs = (s % 60).toFixed(1).padStart(4, '0');
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let idx = 0;
  let value = bytes;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${value.toFixed(idx === 0 ? 0 : 2)} ${units[idx]}`;
}

export interface StarfieldData {
  positions: Float32Array;
  colors: Float32Array;
  sizes: Float32Array;
}

/**
 * 确定性深空星空粒子数据生成（按真实恒星色温分布：蓝白/纯白/暖黄/橙红）
 */
export function generateDeterministicStarfield(
  count: number,
  minRadius: number,
  maxRadius: number,
  seed = 1024,
): StarfieldData {
  const rng = new SeededRandom(seed);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);

  const palette: [number, number, number][] = [
    [0.72, 0.85, 1.0],
    [0.92, 0.96, 1.0],
    [1.0, 0.96, 0.88],
    [1.0, 0.84, 0.66],
    [0.82, 0.90, 1.0],
  ];

  for (let i = 0; i < count; i += 1) {
    const [x, y, z] = rng.vec3InShell(minRadius, maxRadius);
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    const c = palette[rng.int(0, palette.length - 1)];
    const brightness = rng.range(0.45, 1.0);
    colors[i * 3] = c[0] * brightness;
    colors[i * 3 + 1] = c[1] * brightness;
    colors[i * 3 + 2] = c[2] * brightness;

    sizes[i] = rng.range(0.6, 2.2) * (rng.next() > 0.94 ? 1.8 : 1.0);
  }

  return { positions, colors, sizes };
}

/**
 * 浏览器端 Canvas 高清 PNG 截图下载
 */
export function downloadCanvasScreenshot(
  canvas: HTMLCanvasElement,
  filename = `ai-3d-studio-${Date.now()}.png`,
): string {
  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return dataUrl;
}

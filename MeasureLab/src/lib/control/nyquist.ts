/**
 * 奈奎斯特（Nyquist）图与奈奎斯特稳定性判据
 * 计算正/负频率分支、(-1, j0) 包围圈数 N（逆时针为正）、开环 RHP 极点数 P、闭环 RHP 极点数 Z = P - N。
 */
import { type LoopSystem, evalLoop, closedLoopTF, originMultiplicity } from './tf';
import { autoFreqRange } from './bode';
import { roots } from '@/lib/math/poly';
import { cx, cabs } from '@/lib/math/complex';

export interface NyquistResult {
  /** ω > 0 分支 [re, im]（经过显示限幅，保留完整形状） */
  posBranch: [number, number][];
  /** ω < 0 镜像分支 [re, im] */
  negBranch: [number, number][];
  /** 原始频率数组（对应 posBranch） */
  freqs: number[];
  /** 显示裁切半径（用于坐标轴等比范围） */
  clipRadius: number;
  /** 开环右半平面极点数 P */
  P: number;
  /** 逆时针包围 (-1, j0) 的净圈数 N（按 Z = P - N 约定） */
  N: number;
  /** 闭环右半平面极点数 Z */
  Z: number;
  /** 是否存在虚轴/原点开环极点 */
  hasJwOpenPole: boolean;
  /** 稳定性结论 */
  stable: boolean;
  /** 判据文字说明 */
  conclusion: string;
}

/** 统计多项式右半平面根个数（Re > tol） */
function countRhpRoots(poly: number[]): { rhp: number; jw: number } {
  const rs = roots(poly);
  let rhp = 0;
  let jw = 0;
  for (const r of rs) {
    const tol = 1e-5 * Math.max(1, cabs(r));
    if (r.re > tol) rhp++;
    else if (Math.abs(r.re) <= tol) jw++;
  }
  return { rhp, jw };
}

/**
 * 计算奈奎斯特曲线与判据结论。
 * @param padeOrder 纯滞后闭环校验用的 Padé 阶次
 */
export function computeNyquist(sys: LoopSystem, padeOrder = 3): NyquistResult {
  const [wMin0, wMax0] = autoFreqRange(sys);
  const wMin = Math.min(wMin0, 1e-2);
  const wMax = Math.max(wMax0, 200);
  const numPts = 520;
  const logMin = Math.log10(wMin);
  const logMax = Math.log10(wMax);

  const rawPos: [number, number][] = [];
  const freqs: number[] = [];

  for (let i = 0; i < numPts; i++) {
    const w = Math.pow(10, logMin + ((logMax - logMin) * i) / (numPts - 1));
    const v = evalLoop(sys, cx(0, w));
    if (Number.isFinite(v.re) && Number.isFinite(v.im)) {
      rawPos.push([v.re, v.im]);
      freqs.push(w);
    }
  }

  // 决定合理的显示裁切半径，确保 (-1, j0) 和单位圆始终清晰可见
  const mags = rawPos.map(([re, im]) => Math.hypot(re, im)).filter((m) => Number.isFinite(m));
  const sortedMags = [...mags].sort((a, b) => a - b);
  const p75 = sortedMags[Math.floor(sortedMags.length * 0.75)] ?? 2;
  const clipRadius = Math.max(2.5, Math.min(5.5, Math.max(p75 * 1.35, 2.5)));

  const posBranch: [number, number][] = [];
  const negBranch: [number, number][] = [];
  for (let i = 0; i < rawPos.length; i++) {
    const [re, im] = rawPos[i];
    const r = Math.hypot(re, im);
    if (r <= clipRadius) {
      posBranch.push([re, im]);
      negBranch.push([re, -im]);
    }
  }

  // 开环极点分析
  const openStats = countRhpRoots(sys.den);
  const P = openStats.rhp;
  const hasJwOpenPole = openStats.jw > 0 || originMultiplicity(sys.den) > 0;

  // 闭环极点分析（含 Padé 近似）用于确定精确 Z 与 N = P - Z
  const cl = closedLoopTF(sys, padeOrder);
  const clStats = countRhpRoots(cl.den);
  const Z = clStats.rhp;
  const N = P - Z;
  const stable = Z === 0 && clStats.jw === 0;

  let conclusion: string;
  if (stable) {
    conclusion = `闭环稳定：开环 RHP 极点 P = ${P}，逆时针包围 (−1, j0) 圈数 N = ${N}，满足 Z = P − N = 0`;
  } else if (Z === 0 && clStats.jw > 0) {
    conclusion = `临界稳定：奈奎斯特曲线经过 (−1, j0) 点，闭环存在 ${clStats.jw} 个虚轴极点`;
  } else {
    conclusion = `闭环不稳定：P = ${P}，N = ${N}，闭环右半平面极点数 Z = P − N = ${Z} > 0`;
  }

  return {
    posBranch,
    negBranch,
    freqs,
    clipRadius,
    P,
    N,
    Z,
    hasJwOpenPole,
    stable,
    conclusion,
  };
}

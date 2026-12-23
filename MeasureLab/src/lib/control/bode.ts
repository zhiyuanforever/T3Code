/**
 * 伯德图（Bode Plot）与频域稳定裕度计算
 * 支持精确纯滞后 e^{-jωτ}，自动频率范围、连续相位展开、二分精修穿越频率。
 */
import { type LoopSystem, evalLoop, originMultiplicity } from './tf';
import { trim, polyval, roots } from '@/lib/math/poly';
import { cx, cabs, carg, cdiv, cadd, ONE } from '@/lib/math/complex';

export interface BodePoint {
  w: number;
  mag: number;
  magDb: number;
  phaseDeg: number;
}

export interface StabilityMargins {
  /** 增益裕度（线性倍数，无相位穿越时为 Infinity） */
  gmLinear: number;
  /** 增益裕度（dB，无相位穿越时为 Infinity） */
  gmDb: number;
  /** 相位穿越频率 ωg (rad/s)，无穿越时为 NaN */
  wg: number;
  /** 相位裕度 PM (deg)，无增益穿越时为 Infinity */
  pmDeg: number;
  /** 增益穿越频率 ωc (rad/s)，无穿越时为 NaN */
  wc: number;
  /** 闭环谐振峰值 Mr (dB) */
  mrDb: number;
  /** 闭环谐振频率 ωr (rad/s) */
  wr: number;
  /** 闭环 -3 dB 带宽 ωb (rad/s) */
  bandwidth: number;
}

export interface BodeResult {
  points: BodePoint[];
  margins: StabilityMargins;
  wMin: number;
  wMax: number;
}

/** 自动估算合适的频率扫描范围 [wMin, wMax] */
export function autoFreqRange(sys: LoopSystem): [number, number] {
  const zs = roots(sys.num);
  const ps = roots(sys.den);
  const corners: number[] = [];
  for (const r of [...zs, ...ps]) {
    const m = cabs(r);
    if (m > 1e-4 && m < 1e5) corners.push(m);
  }
  if (sys.tau > 0) {
    corners.push(1 / sys.tau);
    corners.push(Math.PI / sys.tau);
  }
  const minC = corners.length ? Math.min(...corners) : 1;
  const maxC = corners.length ? Math.max(...corners) : 1;
  const decMin = Math.floor(Math.log10(minC)) - 2;
  const decMax = Math.ceil(Math.log10(maxC)) + 2;
  const wMin = Math.pow(10, Math.max(-3, Math.min(-1, decMin)));
  const wMax = Math.pow(10, Math.max(2, Math.min(4, decMax)));
  return [wMin, Math.max(wMax, wMin * 1000)];
}

/** 计算 ω→0⁺ 处的参考相位（弧度），用于锚定连续展开起点 */
function anchorPhaseRad(sys: LoopSystem, w0: number): number {
  const num = trim(sys.num);
  const den = trim(sys.den);
  const nz = originMultiplicity(num);
  const pz = originMultiplicity(den);
  const type = pz - nz;
  const N1 = num.slice(0, num.length - nz);
  const D1 = den.slice(0, den.length - pz);
  const g0 = (sys.K * polyval(N1, 0)) / polyval(D1, 0);
  // 极低频渐近相位：-type * π/2 + (g0 < 0 ? -π : 0) - w0 * tau
  const asymp = -type * (Math.PI / 2) + (g0 < 0 ? -Math.PI : 0) - w0 * sys.tau;
  const raw = carg(evalLoop(sys, cx(0, w0)));
  // 将 raw 平移 2π 的整数倍使其最接近 asymp
  const k = Math.round((asymp - raw) / (2 * Math.PI));
  return raw + k * 2 * Math.PI;
}

/** 二分求根：在 [a, b] 上找 f(x) = 0 */
function bisect(f: (w: number) => number, a: number, b: number, iters = 36): number {
  let lo = a;
  let hi = b;
  let flo = f(lo);
  for (let i = 0; i < iters; i++) {
    const mid = Math.sqrt(lo * hi); // 对数中点
    const fm = f(mid);
    if (fm === 0) return mid;
    if ((flo > 0 && fm > 0) || (flo < 0 && fm < 0)) {
      lo = mid;
      flo = fm;
    } else {
      hi = mid;
    }
  }
  return Math.sqrt(lo * hi);
}

/** 计算伯德图数据与频域稳定裕度 */
export function computeBode(
  sys: LoopSystem,
  opts: { wMin?: number; wMax?: number; numPoints?: number } = {},
): BodeResult {
  const [autoMin, autoMax] = autoFreqRange(sys);
  const wMin = opts.wMin ?? autoMin;
  const wMax = opts.wMax ?? autoMax;
  const N = opts.numPoints ?? 420;

  const logMin = Math.log10(wMin);
  const logMax = Math.log10(wMax);

  const points: BodePoint[] = new Array(N);
  let prevPhase = anchorPhaseRad(sys, wMin);

  // 闭环直流增益（用于带宽）
  const L0 = evalLoop(sys, cx(0, wMin));
  const T0Mag = cabs(cdiv(L0, cadd(ONE, L0)));
  const T0Db = 20 * Math.log10(Math.max(T0Mag, 1e-15));
  let mrDb = -Infinity;
  let wr = NaN;
  let bandwidth = NaN;
  let prevClDb = T0Db;

  const gainCrossings: { w: number; pm: number }[] = [];
  const phaseCrossings: { w: number; gmDb: number; gmLinear: number }[] = [];

  for (let i = 0; i < N; i++) {
    const w = Math.pow(10, logMin + ((logMax - logMin) * i) / (N - 1));
    const L = evalLoop(sys, cx(0, w));
    const mag = cabs(L);
    const magDb = 20 * Math.log10(Math.max(mag, 1e-15));
    const rawPh = carg(L);

    let ph = prevPhase;
    if (i > 0) {
      // 考虑纯滞后的显式相位增量避免大 τ 时欠采样跳变
      const dw = w - points[i - 1].w;
      const predicted = prevPhase - dw * sys.tau;
      let diff = rawPh - predicted;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      ph = predicted + diff;
      prevPhase = ph;
    }

    const phaseDeg = (ph * 180) / Math.PI;
    points[i] = { w, mag, magDb, phaseDeg };

    // 闭环频响
    const T = cdiv(L, cadd(ONE, L));
    const clDb = 20 * Math.log10(Math.max(cabs(T), 1e-15));
    if (clDb > mrDb) {
      mrDb = clDb;
      wr = w;
    }
    if (i > 0 && Number.isNaN(bandwidth) && prevClDb >= T0Db - 3 && clDb < T0Db - 3) {
      const prevW = points[i - 1].w;
      const frac = (prevClDb - (T0Db - 3)) / (prevClDb - clDb);
      bandwidth = prevW * Math.pow(w / prevW, frac);
    }
    prevClDb = clDb;

    if (i > 0) {
      const p0 = points[i - 1];
      const p1 = points[i];

      // 检测增益穿越（magDb = 0）
      if ((p0.magDb >= 0 && p1.magDb < 0) || (p0.magDb <= 0 && p1.magDb > 0)) {
        const wc = bisect((ww) => 20 * Math.log10(Math.max(cabs(evalLoop(sys, cx(0, ww))), 1e-15)), p0.w, p1.w);
        const Lc = evalLoop(sys, cx(0, wc));
        // 计算精确相位裕度：将相位归约到 (-360, 0] 或 (-180, 180]
        const rawDeg = (carg(Lc) * 180) / Math.PI;
        let pm = ((rawDeg + 180) % 360 + 360) % 360;
        if (pm > 180) pm -= 360;
        gainCrossings.push({ w: wc, pm });
      }

      // 检测相位穿越（相位跨过 -180° + 360°*k）
      const k0 = Math.floor((p0.phaseDeg + 180) / 360);
      const k1 = Math.floor((p1.phaseDeg + 180) / 360);
      if (k0 !== k1) {
        const targetDeg = (Math.max(k0, k1)) * 360 - 180;
        // 在 [p0.w, p1.w] 上用 Im(L(jω)) 过零且 Re(L(jω)) < 0 二分
        const wg = bisect((ww) => {
          const v = evalLoop(sys, cx(0, ww));
          // 符号与相位偏离 targetDeg 一致：在 -180° 附近 Im(L) 从负变正或正变负
          return v.im;
        }, p0.w, p1.w);
        const Lg = evalLoop(sys, cx(0, wg));
        if (Lg.re < 0 && Math.abs(targetDeg) > 0) {
          const m = cabs(Lg);
          const gmLinear = 1 / Math.max(m, 1e-15);
          const gmDb = -20 * Math.log10(Math.max(m, 1e-15));
          phaseCrossings.push({ w: wg, gmDb, gmLinear });
        }
      }
    }
  }

  // 选取最保守的穿越点（最小 PM / 最小 GM）
  let wc = NaN;
  let pmDeg = Infinity;
  if (gainCrossings.length > 0) {
    gainCrossings.sort((a, b) => a.pm - b.pm);
    wc = gainCrossings[0].w;
    pmDeg = gainCrossings[0].pm;
  }

  let wg = NaN;
  let gmDb = Infinity;
  let gmLinear = Infinity;
  if (phaseCrossings.length > 0) {
    phaseCrossings.sort((a, b) => a.gmDb - b.gmDb);
    wg = phaseCrossings[0].w;
    gmDb = phaseCrossings[0].gmDb;
    gmLinear = phaseCrossings[0].gmLinear;
  }

  return {
    points,
    margins: { gmLinear, gmDb, wg, pmDeg, wc, mrDb, wr, bandwidth },
    wMin,
    wMax,
  };
}

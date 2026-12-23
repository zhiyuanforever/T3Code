/**
 * 根轨迹（Root Locus）计算内核
 * 特征方程：D(s) + K·N(s) = 0 (K ≥ 0)
 * 计算连续匹配的根轨迹分支、渐近线、分离/会合点、虚轴交点 (Kc, ωc) 及当前 K 闭环极点。
 */
import { type LoopSystem, rationalLoop } from './tf';
import { type Poly, trim, polyAdd, polyMul, polyScale, polyDeriv, polyvalC, roots } from '@/lib/math/poly';
import { type Complex, cx, cabs, cdiv, cadd, cscale } from '@/lib/math/complex';

export interface AsymptoteInfo {
  /** 相对阶次 n - m */
  excess: number;
  /** 渐近线与实轴交点 σa */
  centroid: number;
  /** 渐近线倾角（弧度） */
  anglesRad: number[];
}

export interface BreakawayPoint {
  s: Complex;
  K: number;
}

export interface JwCrossing {
  /** 临界增益 Kc */
  Kc: number;
  /** 临界振荡频率 ωc (rad/s) */
  omega: number;
}

export interface RootLocusResult {
  /** 开环零点 */
  zeros: Complex[];
  /** 开环极点 */
  poles: Complex[];
  /** 当前增益 K 对应的闭环极点 */
  currentPoles: Complex[];
  /** 连续匹配的分支数组，每条分支为 [re, im, K][] */
  branches: [number, number, number][][];
  /** 渐近线信息（当 n > m 时有效） */
  asymptotes: AsymptoteInfo | null;
  /** 分离点 / 会合点 */
  breakawayPoints: BreakawayPoint[];
  /** 虚轴交点 (Kc, ωc) */
  jwCrossings: JwCrossing[];
  /** 推荐坐标显示范围 */
  bounds: { xMin: number; xMax: number; yMin: number; yMax: number };
}

/** 将 P(jω) 拆分为关于 ω 的实部多项式 P_R(ω) 和虚部多项式 P_I(ω)（均按降幂排列） */
function splitJOmega(p: Poly): { rePoly: Poly; imPoly: Poly } {
  const t = trim(p);
  const n = t.length - 1;
  const re = new Array<number>(n + 1).fill(0);
  const im = new Array<number>(n + 1).fill(0);
  for (let i = 0; i <= n; i++) {
    const pow = n - i;
    const c = t[i];
    if (pow % 2 === 0) {
      const sign = (pow / 2) % 2 === 0 ? 1 : -1;
      re[i] = sign * c;
    } else {
      const sign = ((pow - 1) / 2) % 2 === 0 ? 1 : -1;
      im[i] = sign * c;
    }
  }
  return { rePoly: trim(re), imPoly: trim(im) };
}

/** 计算虚轴交点 D(jω) + K·N(jω) = 0 (ω > 0, K > 0) */
function findJwCrossings(num: Poly, den: Poly): JwCrossing[] {
  const { rePoly: nR, imPoly: nI } = splitJOmega(num);
  const { rePoly: dR, imPoly: dI } = splitJOmega(den);
  // D_R(ω)N_I(ω) - D_I(ω)N_R(ω) = 0
  const eq = polyAdd(polyMul(dR, nI), polyScale(polyMul(dI, nR), -1));
  if (eq.length <= 1) return [];
  const ws = roots(eq);
  const out: JwCrossing[] = [];
  for (const r of ws) {
    if (Math.abs(r.im) > 1e-4 * Math.max(1, Math.abs(r.re))) continue;
    if (r.re <= 1e-6) continue;
    const w = r.re;
    const s = cx(0, w);
    const nv = polyvalC(num, s);
    if (cabs(nv) < 1e-10) continue;
    const dv = polyvalC(den, s);
    const kC = cdiv(cscale(dv, -1), nv);
    if (kC.re > 1e-7 && Math.abs(kC.im) < 1e-3 * Math.max(1, kC.re)) {
      // 验证残差
      const res = cadd(dv, cscale(nv, kC.re));
      if (cabs(res) < 1e-3 * Math.max(1, cabs(dv))) {
        if (!out.some((x) => Math.abs(x.omega - w) < 1e-3)) {
          out.push({ Kc: kC.re, omega: w });
        }
      }
    }
  }
  return out.sort((a, b) => a.Kc - b.Kc);
}

/** 计算分离/会合点：N'(s)D(s) - N(s)D'(s) = 0 且 K = -D(s)/N(s) > 0 */
function findBreakawayPoints(num: Poly, den: Poly): BreakawayPoint[] {
  const eq = polyAdd(polyMul(polyDeriv(num), den), polyScale(polyMul(num, polyDeriv(den)), -1));
  if (eq.length <= 1) return [];
  const rs = roots(eq);
  const out: BreakawayPoint[] = [];
  for (const s of rs) {
    const nv = polyvalC(num, s);
    if (cabs(nv) < 1e-10) continue;
    const dv = polyvalC(den, s);
    const kC = cdiv(cscale(dv, -1), nv);
    if (kC.re > 1e-7 && Math.abs(kC.im) < 1e-3 * Math.max(1, kC.re)) {
      out.push({ s, K: kC.re });
    }
  }
  return out.sort((a, b) => a.K - b.K);
}

/** 最小总距离匹配：将 curr 排列使其与 prev 一一对应（贪心 + 2-opt 局部最优） */
function matchRoots(prev: Complex[], curr: Complex[]): Complex[] {
  const n = prev.length;
  if (curr.length !== n) return curr;
  const dist2 = (a: Complex, b: Complex) => {
    const dr = a.re - b.re;
    const di = a.im - b.im;
    return dr * dr + di * di;
  };

  // 贪心初始化
  const used = new Array<boolean>(n).fill(false);
  const assign = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    let bestJ = -1;
    let bestD = Infinity;
    for (let j = 0; j < n; j++) {
      if (used[j]) continue;
      const d = dist2(prev[i], curr[j]);
      if (d < bestD) {
        bestD = d;
        bestJ = j;
      }
    }
    assign[i] = bestJ;
    used[bestJ] = true;
  }

  // 2-opt 交换直至无法改进
  let improved = true;
  let guard = 0;
  while (improved && guard++ < 50) {
    improved = false;
    for (let i = 0; i < n; i++) {
      for (let k = i + 1; k < n; k++) {
        const before = dist2(prev[i], curr[assign[i]]) + dist2(prev[k], curr[assign[k]]);
        const after = dist2(prev[i], curr[assign[k]]) + dist2(prev[k], curr[assign[i]]);
        if (after + 1e-14 < before) {
          const tmp = assign[i];
          assign[i] = assign[k];
          assign[k] = tmp;
          improved = true;
        }
      }
    }
  }

  return assign.map((j) => curr[j]);
}

/**
 * 计算根轨迹完整数据。
 * @param padeOrder 纯滞后系统的 Padé 阶次
 */
export function computeRootLocus(sys: LoopSystem, padeOrder = 2): RootLocusResult {
  // 去掉 K 因子构造单位增益开环 N0/D0
  const baseSys: LoopSystem = { ...sys, K: 1 };
  const { num: N0, den: D0 } = rationalLoop(baseSys, padeOrder);
  const num = trim(N0);
  const den = trim(D0);

  const zeros = roots(num);
  const poles = roots(den);
  const n = poles.length;
  const m = zeros.length;

  const currentPoles = roots(polyAdd(den, polyScale(num, sys.K)));

  // 渐近线
  let asymptotes: AsymptoteInfo | null = null;
  if (n > m) {
    const excess = n - m;
    const sumP = poles.reduce((acc, p) => acc + p.re, 0);
    const sumZ = zeros.reduce((acc, z) => acc + z.re, 0);
    const centroid = (sumP - sumZ) / excess;
    const anglesRad: number[] = [];
    for (let k = 0; k < excess; k++) {
      anglesRad.push(((2 * k + 1) * Math.PI) / excess);
    }
    asymptotes = { excess, centroid, anglesRad };
  }

  const breakawayPoints = findBreakawayPoints(num, den);
  const jwCrossings = findJwCrossings(num, den);

  // 构造自适应 K 采样网格
  const kRefs = [
    sys.K,
    ...breakawayPoints.map((b) => b.K),
    ...jwCrossings.map((c) => c.Kc),
  ].filter((k) => Number.isFinite(k) && k > 0);
  const kMaxRef = kRefs.length ? Math.max(...kRefs) : 10;
  const kMinRef = kRefs.length ? Math.min(...kRefs) : 0.1;
  const kMin = Math.min(1e-3, kMinRef * 0.05);
  const kMax = Math.max(kMaxRef * 8, 50);

  const kSet = new Set<number>([0]);
  const numLog = 180;
  const logLo = Math.log10(kMin);
  const logHi = Math.log10(kMax);
  for (let i = 0; i < numLog; i++) {
    kSet.add(Math.pow(10, logLo + ((logHi - logLo) * i) / (numLog - 1)));
  }
  // 在分离点与虚轴交点附近加密采样
  for (const kr of [...breakawayPoints.map((b) => b.K), ...jwCrossings.map((c) => c.Kc), sys.K]) {
    if (kr > 0 && Number.isFinite(kr)) {
      for (const f of [0.92, 0.97, 0.995, 1, 1.005, 1.03, 1.08]) {
        kSet.add(kr * f);
      }
    }
  }
  const kGrid = Array.from(kSet).sort((a, b) => a - b);

  // 逐点求根并连续匹配分支
  const branches: [number, number, number][][] = Array.from({ length: n }, () => []);
  if (n > 0) {
    let prev = poles;
    for (let b = 0; b < n; b++) {
      branches[b].push([prev[b].re, prev[b].im, 0]);
    }
    for (let i = 1; i < kGrid.length; i++) {
      const k = kGrid[i];
      const rs = roots(polyAdd(den, polyScale(num, k)));
      if (rs.length !== n) continue;
      const matched = matchRoots(prev, rs);
      for (let b = 0; b < n; b++) {
        branches[b].push([matched[b].re, matched[b].im, k]);
      }
      prev = matched;
    }
  }

  // 计算合理的坐标轴显示范围（以零极点、分离点、虚轴交点、当前极点为核心）
  const keyPts: Complex[] = [
    ...poles,
    ...zeros,
    ...currentPoles,
    ...breakawayPoints.map((b) => b.s),
    ...jwCrossings.map((c) => cx(0, c.omega)),
    ...jwCrossings.map((c) => cx(0, -c.omega)),
  ];
  let xMin = -3;
  let xMax = 1.5;
  let yMax = 2.5;
  for (const pt of keyPts) {
    if (!Number.isFinite(pt.re) || !Number.isFinite(pt.im)) continue;
    xMin = Math.min(xMin, pt.re);
    xMax = Math.max(xMax, pt.re);
    yMax = Math.max(yMax, Math.abs(pt.im));
  }
  const spanX = Math.max(2, xMax - xMin);
  const padX = spanX * 0.35 + 0.8;
  const padY = Math.max(1.5, yMax * 0.4 + 0.8);
  const bounds = {
    xMin: xMin - padX,
    xMax: Math.max(1, xMax + padX * 0.7),
    yMin: -(yMax + padY),
    yMax: yMax + padY,
  };

  return {
    zeros,
    poles,
    currentPoles,
    branches,
    asymptotes,
    breakawayPoints,
    jwCrossings,
    bounds,
  };
}

/**
 * 传感器静态特性：特性曲线分析、虚拟标定与静态指标计算
 *   灵敏度 S = Δy/Δx（最小二乘直线斜率）
 *   线性度 δL = ΔL_max / Y_FS × 100%（端基法 / 最小二乘法）
 *   迟滞   δH = ΔH_max / Y_FS × 100%（正反行程平均值的最大差）
 *   重复性 δR = c·σ_max / Y_FS × 100%（c = 3 或 t 分布因子）
 *   分辨力 Δx_min = q / |S|（q 为输出最小可分辨变化量）
 *   零点漂移 D0 = max|y0,j − y0,1| / Y_FS × 100%
 */
import { gaussian, linearFit, mean, seededRandom, std } from '@/lib/math/stats';
import { tQuantile } from './uncertainty';

export type RefLine = 'endpoint' | 'ls';

export interface CurveAnalysis {
  x: number[];
  y: number[];
  /** 灵敏度 dy/dx */
  dy: number[];
  /** 参考直线 */
  ref: number[];
  slope: number;
  intercept: number;
  /** 满量程输出 Y_FS = |slope|·(xmax − xmin) */
  yFS: number;
  /** 非线性误差 y − y_ref */
  err: number[];
  /** 非线性误差 %FS */
  errPct: number[];
  /** 最大非线性误差 %FS（即线性度） */
  linearity: number;
  /** 最大误差所在输入 */
  xAtMax: number;
}

/** 数值求导（中心差分） */
export function derivative(f: (x: number) => number, x: number, h: number): number {
  return (f(x + h) - f(x - h)) / (2 * h);
}

/** 连续特性曲线的灵敏度与非线性误差分析 */
export function analyzeCurve(f: (x: number) => number, xmin: number, xmax: number, method: RefLine, n = 401): CurveAnalysis {
  const x: number[] = [];
  const y: number[] = [];
  const dy: number[] = [];
  const h = Math.abs(xmax - xmin) * 1e-6 || 1e-9;
  for (let i = 0; i < n; i++) {
    const xi = xmin + ((xmax - xmin) * i) / (n - 1);
    x.push(xi);
    y.push(f(xi));
    dy.push(derivative(f, xi, h));
  }
  let slope: number;
  let intercept: number;
  if (method === 'endpoint') {
    slope = (y[n - 1] - y[0]) / (xmax - xmin);
    intercept = y[0] - slope * xmin;
  } else {
    const fit = linearFit(x, y);
    slope = fit.slope;
    intercept = fit.intercept;
  }
  const yFS = Math.abs(slope * (xmax - xmin));
  const ref = x.map((xi) => slope * xi + intercept);
  const err = y.map((yi, i) => yi - ref[i]);
  const errPct = err.map((e) => (yFS > 0 ? (e / yFS) * 100 : 0));
  let linearity = 0;
  let xAtMax = x[0];
  errPct.forEach((e, i) => {
    if (Math.abs(e) > linearity) {
      linearity = Math.abs(e);
      xAtMax = x[i];
    }
  });
  return { x, y, dy, ref, slope, intercept, yFS, err, errPct, linearity, xAtMax };
}

/* ------------------------------ 虚拟标定 ------------------------------ */

export interface CalibrationData {
  /** 标定点输入值 */
  x: number[];
  /** up[j][i]：第 j 次循环正行程在 x[i] 处的输出 */
  up: number[][];
  /** down[j][i]：第 j 次循环反行程在 x[i] 处的输出（已按 x 升序排列） */
  down: number[][];
}

export interface CalibOptions {
  xmin: number;
  xmax: number;
  /** 标定点数 */
  points: number;
  /** 循环次数 */
  cycles: number;
  /** 随机噪声标准差 %FS */
  noisePct: number;
  /** 迟滞量（正反行程最大差）%FS */
  hystPct: number;
  /** 附加非线性（相对端点直线的最大偏差）%FS，可正可负 */
  nonlinPct: number;
  /** 零点漂移 %FS / 循环 */
  driftPct: number;
  /** 输出量化步长（分辨力）%FS，0 表示不量化 */
  quantPct: number;
  seed: number;
}

export interface CalibrationResult extends CalibrationData {
  /** 被标定传感器“真值”特性（无噪声、无迟滞，含附加非线性） */
  truth: number[];
  /** 输出量程 f(xmax) − f(xmin)（带符号） */
  span: number;
  /** 量化步长（输出单位） */
  q: number;
}

/** 模拟多次正/反行程标定（seededRandom 可复现） */
export function simulateCalibration(f: (x: number) => number, o: CalibOptions): CalibrationResult {
  const m = Math.max(2, Math.round(o.points));
  const nc = Math.max(1, Math.round(o.cycles));
  const rand = seededRandom(o.seed);
  const x = Array.from({ length: m }, (_, i) => o.xmin + ((o.xmax - o.xmin) * i) / (m - 1));
  const span = f(o.xmax) - f(o.xmin);
  const S = Math.abs(span);
  const sigma = (o.noisePct / 100) * S;
  const q = (o.quantPct / 100) * S;
  const bow = (u: number) => 4 * u * (1 - u);
  const truth = x.map((xi) => f(xi) + (o.nonlinPct / 100) * span * bow((xi - o.xmin) / (o.xmax - o.xmin)));
  const quant = (v: number) => (q > 0 ? Math.round(v / q) * q : v);
  const up: number[][] = [];
  const down: number[][] = [];
  let tIdx = 0;
  const perCycle = 2 * m;
  const reading = (i: number, dir: 1 | -1) => {
    const u = (x[i] - o.xmin) / (o.xmax - o.xmin);
    const hyst = dir * (-(o.hystPct / 100) / 2) * span * bow(u);
    const drift = (o.driftPct / 100) * S * (tIdx / perCycle);
    tIdx++;
    return quant(truth[i] + hyst + drift + sigma * gaussian(rand));
  };
  for (let j = 0; j < nc; j++) {
    const u: number[] = [];
    for (let i = 0; i < m; i++) u.push(reading(i, 1));
    const d: number[] = new Array(m);
    for (let i = m - 1; i >= 0; i--) d[i] = reading(i, -1);
    up.push(u);
    down.push(d);
  }
  return { x, up, down, truth, span, q };
}

/* ------------------------------ 静态指标 ------------------------------ */

export interface StaticIndices {
  meanUp: number[];
  meanDown: number[];
  /** 正反行程总平均 */
  mean: number[];
  /** 最小二乘直线 */
  sensitivity: number;
  intercept: number;
  r2: number;
  /** 端基直线 */
  epSlope: number;
  epIntercept: number;
  /** 满量程输出 Y_FS = |S|·(xmax − xmin) */
  yFS: number;
  linearityEndpoint: number;
  linearityLS: number;
  /** 平均特性相对最小二乘直线的残差 */
  residualLS: number[];
  hysteresis: number;
  /** 各点各行程实验标准差中的最大值 */
  sigmaMax: number;
  /** 合并标准差 √(Σs²/2m) */
  sigmaPooled: number;
  /** 重复性系数 c */
  coef: number;
  repeatability: number;
  /** 分辨力（输入量单位）与 %FS */
  resolution: number;
  resolutionPct: number;
  /** 零点漂移 %FS 与绝对值 */
  zeroDrift: number;
  zeroDriftAbs: number;
  /** 综合误差 √(δL² + δH² + δR²) */
  accuracy: number;
  sUp: number[];
  sDown: number[];
}

export function staticIndices(d: CalibrationData, o: { method: '3sigma' | 't'; q: number }): StaticIndices {
  const m = d.x.length;
  const nc = d.up.length;
  const col = (rows: number[][], i: number) => rows.map((r) => r[i]);
  const meanUp = d.x.map((_, i) => mean(col(d.up, i)));
  const meanDown = d.x.map((_, i) => mean(col(d.down, i)));
  const avg = meanUp.map((u, i) => (u + meanDown[i]) / 2);
  const fit = linearFit(d.x, avg);
  const xr = d.x[m - 1] - d.x[0];
  const yFS = Math.abs(fit.slope * xr);
  const epSlope = (avg[m - 1] - avg[0]) / xr;
  const epIntercept = avg[0] - epSlope * d.x[0];
  const pct = (v: number) => (yFS > 0 ? (v / yFS) * 100 : 0);
  let dEP = 0;
  let dLS = 0;
  let dH = 0;
  for (let i = 0; i < m; i++) {
    dEP = Math.max(dEP, Math.abs(avg[i] - (epSlope * d.x[i] + epIntercept)));
    dLS = Math.max(dLS, Math.abs(fit.residuals[i]));
    dH = Math.max(dH, Math.abs(meanUp[i] - meanDown[i]));
  }
  const sUp = d.x.map((_, i) => std(col(d.up, i)));
  const sDown = d.x.map((_, i) => std(col(d.down, i)));
  const all = [...sUp, ...sDown];
  const sigmaMax = Math.max(...all);
  const sigmaPooled = Math.sqrt(all.reduce((s, v) => s + v * v, 0) / all.length);
  const coef = o.method === '3sigma' ? 3 : nc > 1 ? tQuantile(0.975, nc - 1) : NaN;
  const repeatability = nc > 1 ? pct(coef * sigmaMax) : 0;
  const S = Math.abs(fit.slope);
  const resolution = o.q > 0 && S > 0 ? o.q / S : 0;
  const zeros = d.up.map((r) => r[0]);
  const zeroDriftAbs = Math.max(...zeros.map((z) => Math.abs(z - zeros[0])));
  const linearityLS = pct(dLS);
  const hysteresis = pct(dH);
  return {
    meanUp,
    meanDown,
    mean: avg,
    sensitivity: fit.slope,
    intercept: fit.intercept,
    r2: fit.r2,
    epSlope,
    epIntercept,
    yFS,
    linearityEndpoint: pct(dEP),
    linearityLS,
    residualLS: fit.residuals,
    hysteresis,
    sigmaMax,
    sigmaPooled,
    coef,
    repeatability,
    resolution,
    resolutionPct: pct(o.q),
    zeroDrift: pct(zeroDriftAbs),
    zeroDriftAbs,
    accuracy: Math.sqrt(linearityLS ** 2 + hysteresis ** 2 + repeatability ** 2),
    sUp,
    sDown,
  };
}

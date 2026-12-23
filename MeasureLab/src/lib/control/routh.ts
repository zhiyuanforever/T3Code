/**
 * 劳斯-赫尔维茨（Routh–Hurwitz）稳定性判据
 * 支持第一列出现零元（以小正数 ε 替代）和全零行（辅助多项式求导替代）。
 */
import { type Poly, trim, roots } from '@/lib/math/poly';
import { type Complex } from '@/lib/math/complex';

export interface RouthRow {
  /** 行次幂标签，例如 "s^3" */
  power: number;
  label: string;
  /** 数值（用于计算） */
  values: number[];
  /** 显示字符串（若第一列为 ε 替代则显示 "ε"） */
  display: string[];
  /** 是否由辅助多项式求导生成 */
  fromAuxiliary?: boolean;
  /** 第一列是否使用了 ε 替代 */
  epsilonReplaced?: boolean;
}

export type StabilityStatus = 'stable' | 'marginal' | 'unstable';

export interface RouthResult {
  rows: RouthRow[];
  /** 第一列数值 */
  firstColumn: number[];
  /** 第一列符号变化次数 */
  signChanges: number;
  /** 闭环极点列表 */
  poles: Complex[];
  /** 右半平面极点数（Re > 0） */
  rhpCount: number;
  /** 虚轴极点数（Re ≈ 0） */
  jwCount: number;
  /** 左半平面极点数（Re < 0） */
  lhpCount: number;
  /** 稳定性结论 */
  status: StabilityStatus;
  /** 是否触发第一列零元 ε 替代 */
  hasEpsilon: boolean;
  /** 是否触发全零行辅助多项式 */
  hasAuxiliaryRow: boolean;
  /** 简要结论说明 */
  summary: string;
}

function fmtCell(v: number): string {
  if (!Number.isFinite(v)) return '—';
  if (Math.abs(v) < 1e-12) return '0';
  const a = Math.abs(v);
  if (a >= 1e5 || a < 1e-3) return v.toExponential(2);
  return String(Number(v.toPrecision(4)));
}

/**
 * 构造特征多项式 poly 的劳斯表并判定稳定性。
 */
export function routhArray(polyIn: Poly): RouthResult {
  let p = trim(polyIn);
  const n = p.length - 1;
  if (n <= 0) {
    return {
      rows: [{ power: 0, label: 's^0', values: [p[0] ?? 0], display: [fmtCell(p[0] ?? 0)] }],
      firstColumn: [p[0] ?? 0],
      signChanges: 0,
      poles: [],
      rhpCount: 0,
      jwCount: 0,
      lhpCount: 0,
      status: 'stable',
      hasEpsilon: false,
      hasAuxiliaryRow: false,
      summary: '零阶特征方程（无动态极点）',
    };
  }

  // 规范化首项系数为正
  if (p[0] < 0) p = p.map((c) => -c);

  const cols = Math.ceil((n + 1) / 2);
  const scale = Math.max(...p.map(Math.abs), 1);
  const zeroTol = 1e-11 * scale;

  const row0: number[] = new Array(cols).fill(0);
  const row1: number[] = new Array(cols).fill(0);
  for (let i = 0; i <= n; i++) {
    if (i % 2 === 0) row0[i >> 1] = p[i];
    else row1[i >> 1] = p[i];
  }

  const rows: RouthRow[] = [
    { power: n, label: `s^${n}`, values: row0, display: row0.map(fmtCell) },
    { power: n - 1, label: `s^${n - 1}`, values: row1, display: row1.map(fmtCell) },
  ];

  let hasEpsilon = false;
  let hasAuxiliaryRow = false;

  for (let i = 2; i <= n; i++) {
    const prev2 = rows[i - 2];
    const prev1 = rows[i - 1];
    const pow = n - i;

    const prev1Max = Math.max(...prev1.values.map(Math.abs));
    // 情况 2：上一行全为零 → 对 prev2 对应的辅助多项式求导
    if (prev1Max <= zeroTol) {
      hasAuxiliaryRow = true;
      const auxPow = prev2.power;
      const deriv: number[] = new Array(cols).fill(0);
      for (let j = 0; j < cols; j++) {
        const exp = auxPow - 2 * j;
        deriv[j] = exp > 0 ? prev2.values[j] * exp : 0;
      }
      prev1.values = deriv;
      prev1.display = deriv.map(fmtCell);
      prev1.fromAuxiliary = true;
    }

    // 情况 1：上一行第一列为零但不全为零 → 用小正数 ε 替代
    let pivot = prev1.values[0];
    if (Math.abs(pivot) <= zeroTol) {
      hasEpsilon = true;
      pivot = 1e-6 * Math.max(prev1Max, scale);
      prev1.values[0] = pivot;
      prev1.display[0] = 'ε';
      prev1.epsilonReplaced = true;
    }

    const cur: number[] = new Array(cols).fill(0);
    for (let j = 0; j < cols - 1; j++) {
      cur[j] = (pivot * prev2.values[j + 1] - prev2.values[0] * prev1.values[j + 1]) / pivot;
      if (Math.abs(cur[j]) < 1e-13 * scale) cur[j] = 0;
    }

    rows.push({
      power: pow,
      label: `s^${pow}`,
      values: cur,
      display: cur.map(fmtCell),
    });
  }

  // 检查最后一行若为全零（例如原点有重根）
  const firstColumn = rows.map((r) => r.values[0]);
  let signChanges = 0;
  let prevSign = 0;
  for (const v of firstColumn) {
    const s = Math.abs(v) <= 1e-13 * scale ? 0 : v > 0 ? 1 : -1;
    if (s !== 0) {
      if (prevSign !== 0 && s !== prevSign) signChanges++;
      prevSign = s;
    }
  }

  // 结合闭环极点做精确分类
  const poles = roots(p);
  let rhpCount = 0;
  let jwCount = 0;
  let lhpCount = 0;
  const jwPoles: Complex[] = [];
  for (const r of poles) {
    const tol = 1e-5 * Math.max(1, Math.hypot(r.re, r.im));
    if (r.re > tol) rhpCount++;
    else if (r.re < -tol) lhpCount++;
    else {
      jwCount++;
      jwPoles.push(r);
    }
  }

  // 检查虚轴上是否存在重极点（虚轴重极点导致不稳定）
  let repeatedJw = false;
  for (let i = 0; i < jwPoles.length; i++) {
    for (let j = i + 1; j < jwPoles.length; j++) {
      if (Math.hypot(jwPoles[i].re - jwPoles[j].re, jwPoles[i].im - jwPoles[j].im) < 1e-3) {
        repeatedJw = true;
      }
    }
  }

  let status: StabilityStatus;
  let summary: string;
  if (rhpCount > 0 || repeatedJw) {
    status = 'unstable';
    summary = repeatedJw && rhpCount === 0
      ? `闭环不稳定：虚轴存在重极点（共 ${jwCount} 个虚轴极点）`
      : `闭环不稳定：存在 ${rhpCount} 个右半平面极点（劳斯表首列变号 ${signChanges} 次）`;
  } else if (jwCount > 0) {
    status = 'marginal';
    summary = `临界稳定：无右半平面极点，虚轴存在 ${jwCount} 个单极点`;
  } else {
    status = 'stable';
    summary = `闭环稳定：全部 ${lhpCount} 个极点位于左半平面（劳斯表首列变号 0 次）`;
  }

  return {
    rows,
    firstColumn,
    signChanges,
    poles,
    rhpCount,
    jwCount,
    lhpCount,
    status,
    hasEpsilon,
    hasAuxiliaryRow,
    summary,
  };
}

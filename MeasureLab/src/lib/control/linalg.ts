/** 小规模稠密矩阵运算：矩阵乘法、平衡（Parlett–Reinsch）与矩阵指数（缩放–平方 + Taylor） */
export type Mat = number[][];

export const zerosMat = (n: number, m = n): Mat => Array.from({ length: n }, () => new Array<number>(m).fill(0));

export function eye(n: number): Mat {
  const I = zerosMat(n);
  for (let i = 0; i < n; i++) I[i][i] = 1;
  return I;
}

export function matMul(A: Mat, B: Mat): Mat {
  const n = A.length;
  const m = B[0]?.length ?? 0;
  const k = B.length;
  const C = zerosMat(n, m);
  for (let i = 0; i < n; i++) {
    const Ai = A[i];
    const Ci = C[i];
    for (let p = 0; p < k; p++) {
      const a = Ai[p];
      if (a === 0) continue;
      const Bp = B[p];
      for (let j = 0; j < m; j++) Ci[j] += a * Bp[j];
    }
  }
  return C;
}

export function matVec(A: Mat, x: ArrayLike<number>): number[] {
  const out = new Array<number>(A.length).fill(0);
  for (let i = 0; i < A.length; i++) {
    let s = 0;
    const Ai = A[i];
    for (let j = 0; j < Ai.length; j++) s += Ai[j] * x[j];
    out[i] = s;
  }
  return out;
}

/** 1-范数（最大列绝对值和） */
export function norm1(A: Mat): number {
  const n = A.length;
  let best = 0;
  for (let j = 0; j < (A[0]?.length ?? 0); j++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += Math.abs(A[i][j]);
    best = Math.max(best, s);
  }
  return best;
}

/**
 * 对角相似平衡：返回 B = D⁻¹ A D 及对角元 d。
 * 能显著改善伴随矩阵（可控标准型）等系数跨度大的矩阵的数值条件。
 */
export function balance(Ain: Mat): { B: Mat; d: number[] } {
  const n = Ain.length;
  const A = Ain.map((r) => r.slice());
  const d = new Array<number>(n).fill(1);
  let converged = false;
  for (let iter = 0; iter < 100 && !converged; iter++) {
    converged = true;
    for (let i = 0; i < n; i++) {
      let c = 0;
      let r = 0;
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        c += Math.abs(A[j][i]);
        r += Math.abs(A[i][j]);
      }
      if (c === 0 || r === 0) continue;
      const s = c + r;
      let f = 1;
      let g = r / 2;
      while (c < g) {
        f *= 2;
        c *= 4;
      }
      g = r * 2;
      while (c > g) {
        f /= 2;
        c /= 4;
      }
      if ((c + r) / f < 0.95 * s) {
        converged = false;
        d[i] *= f;
        for (let j = 0; j < n; j++) A[i][j] /= f;
        for (let j = 0; j < n; j++) A[j][i] *= f;
      }
    }
  }
  return { B: A, d };
}

/** 矩阵指数 e^A：平衡 → 缩放至 ‖A‖₁ ≤ 0.5 → 18 阶 Taylor → 反复平方 */
export function expm(A: Mat): Mat {
  const n = A.length;
  if (n === 0) return [];
  const { B, d } = balance(A);
  const nrm = norm1(B);
  const s = nrm > 0.5 ? Math.ceil(Math.log2(nrm / 0.5)) : 0;
  const scale = Math.pow(2, -s);
  const X = B.map((r) => r.map((v) => v * scale));
  let E = eye(n);
  let term = eye(n);
  for (let k = 1; k <= 18; k++) {
    term = matMul(term, X).map((r) => r.map((v) => v / k));
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) E[i][j] += term[i][j];
  }
  for (let i = 0; i < s; i++) E = matMul(E, E);
  // 还原平衡变换：e^A = D e^B D⁻¹
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) E[i][j] *= d[i] / d[j];
  return E;
}

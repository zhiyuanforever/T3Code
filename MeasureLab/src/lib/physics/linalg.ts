/**
 * 小规模稠密矩阵工具（行主序 number[][]），用于状态空间建模、LQR 与特征值计算。
 */
import { roots } from '@/lib/math/poly';
import type { Complex } from '@/lib/math/complex';

export type Mat = number[][];

export const zeros = (r: number, c: number): Mat => Array.from({ length: r }, () => new Array<number>(c).fill(0));

export function eye(n: number): Mat {
  const I = zeros(n, n);
  for (let i = 0; i < n; i++) I[i][i] = 1;
  return I;
}

export const clone = (A: Mat): Mat => A.map((r) => r.slice());

export function transpose(A: Mat): Mat {
  const r = A.length;
  const c = A[0].length;
  const T = zeros(c, r);
  for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) T[j][i] = A[i][j];
  return T;
}

export function matMul(A: Mat, B: Mat): Mat {
  const r = A.length;
  const k = B.length;
  const c = B[0].length;
  const C = zeros(r, c);
  for (let i = 0; i < r; i++)
    for (let p = 0; p < k; p++) {
      const a = A[i][p];
      if (a === 0) continue;
      for (let j = 0; j < c; j++) C[i][j] += a * B[p][j];
    }
  return C;
}

export const matAdd = (A: Mat, B: Mat): Mat => A.map((r, i) => r.map((v, j) => v + B[i][j]));
export const matSub = (A: Mat, B: Mat): Mat => A.map((r, i) => r.map((v, j) => v - B[i][j]));
export const matScale = (A: Mat, k: number): Mat => A.map((r) => r.map((v) => v * k));

export function matVec(A: Mat, x: number[]): number[] {
  return A.map((r) => r.reduce((s, v, j) => s + v * x[j], 0));
}

export function frob(A: Mat): number {
  let s = 0;
  for (const r of A) for (const v of r) s += v * v;
  return Math.sqrt(s);
}

export function trace(A: Mat): number {
  let s = 0;
  for (let i = 0; i < A.length; i++) s += A[i][i];
  return s;
}

/** 对称化 (A + Aᵀ)/2 */
export const symmetrize = (A: Mat): Mat => A.map((r, i) => r.map((v, j) => 0.5 * (v + A[j][i])));

/** LU 分解求行列式（部分主元） */
export function det(Ain: Mat): number {
  const A = clone(Ain);
  const n = A.length;
  let d = 1;
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(A[i][k]) > Math.abs(A[p][k])) p = i;
    if (A[p][k] === 0) return 0;
    if (p !== k) {
      [A[p], A[k]] = [A[k], A[p]];
      d = -d;
    }
    d *= A[k][k];
    for (let i = k + 1; i < n; i++) {
      const f = A[i][k] / A[k][k];
      for (let j = k; j < n; j++) A[i][j] -= f * A[k][j];
    }
  }
  return d;
}

/** 求解 A X = B（B 可为多列），高斯消元 + 部分主元 */
export function solve(Ain: Mat, Bin: Mat): Mat {
  const n = Ain.length;
  const m = Bin[0].length;
  const A = clone(Ain);
  const B = clone(Bin);
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(A[i][k]) > Math.abs(A[p][k])) p = i;
    if (Math.abs(A[p][k]) < 1e-300) throw new Error('矩阵奇异');
    if (p !== k) {
      [A[p], A[k]] = [A[k], A[p]];
      [B[p], B[k]] = [B[k], B[p]];
    }
    const piv = A[k][k];
    for (let i = k + 1; i < n; i++) {
      const f = A[i][k] / piv;
      if (f === 0) continue;
      for (let j = k; j < n; j++) A[i][j] -= f * A[k][j];
      for (let j = 0; j < m; j++) B[i][j] -= f * B[k][j];
    }
  }
  const X = zeros(n, m);
  for (let i = n - 1; i >= 0; i--)
    for (let j = 0; j < m; j++) {
      let s = B[i][j];
      for (let k = i + 1; k < n; k++) s -= A[i][k] * X[k][j];
      X[i][j] = s / A[i][i];
    }
  return X;
}

export const inv = (A: Mat): Mat => solve(A, eye(A.length));

/**
 * Faddeev–LeVerrier 算法求特征多项式 det(sI − A) 的系数（降幂，首项为 1）。
 * M₀ = 0, c_n = 1;  M_k = A M_{k−1} + c_{n−k+1} I,  c_{n−k} = −tr(A M_k)/k
 */
export function charPoly(A: Mat): number[] {
  const n = A.length;
  const coeffs = [1];
  let Mk = zeros(n, n);
  let cPrev = 1;
  const I = eye(n);
  for (let k = 1; k <= n; k++) {
    Mk = matAdd(matMul(A, Mk), matScale(I, cPrev));
    const c = -trace(matMul(A, Mk)) / k;
    coeffs.push(c);
    cPrev = c;
  }
  return coeffs;
}

/** 特征值 = 特征多项式的根 */
export function eigvals(A: Mat): Complex[] {
  return roots(charPoly(A));
}

/**
 * 连续 Lyapunov 方程 Aᵀ X + X A + W = 0，Kronecker 展开后直接求解（n ≤ 8 时足够快）。
 */
export function lyap(A: Mat, W: Mat): Mat {
  const n = A.length;
  const N = n * n;
  const K = zeros(N, N);
  const rhs = zeros(N, 1);
  const idx = (i: number, j: number) => i * n + j;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const r = idx(i, j);
      rhs[r][0] = -W[i][j];
      for (let k = 0; k < n; k++) {
        K[r][idx(k, j)] += A[k][i]; // (Aᵀ X)_ij = Σ A_ki X_kj
        K[r][idx(i, k)] += A[k][j]; // (X A)_ij = Σ X_ik A_kj
      }
    }
  const x = solve(K, rhs);
  const X = zeros(n, n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) X[i][j] = x[idx(i, j)][0];
  return symmetrize(X);
}

/**
 * 连续时间 LQR：求解代数 Riccati 方程（CARE）
 *   Aᵀ P + P A − P B R⁻¹ Bᵀ P + Q = 0,   K = R⁻¹ Bᵀ P,   u = −K x
 *
 * 算法：
 *  1. 矩阵符号函数迭代（Hamilton 矩阵 H 的 sign，带行列式缩放）得到稳定初解 P₀；
 *  2. Kleinman（Newton）迭代精修：
 *       K_k = R⁻¹ Bᵀ P_k,  (A − B K_k)ᵀ P_{k+1} + P_{k+1}(A − B K_k) + Q + K_kᵀ R K_k = 0
 *     该迭代从任一稳定增益出发单调二次收敛到唯一稳定解。
 */
import { type Mat, det, frob, inv, lyap, matAdd, matMul, matScale, matSub, solve, symmetrize, transpose, zeros, eigvals } from './linalg';

export interface CareResult {
  P: Mat;
  K: Mat;
  /** 符号函数迭代次数 */
  signIters: number;
  /** Kleinman 迭代次数 */
  newtonIters: number;
  /** 相对残差 ‖AᵀP+PA−PBR⁻¹BᵀP+Q‖_F / max(1,‖Q‖_F) */
  residual: number;
}

export function careResidual(A: Mat, B: Mat, Q: Mat, R: Mat, P: Mat): number {
  const At = transpose(A);
  const S = matMul(matMul(B, inv(R)), transpose(B));
  const Res = matAdd(matSub(matAdd(matMul(At, P), matMul(P, A)), matMul(matMul(P, S), P)), Q);
  return frob(Res) / Math.max(1, frob(Q));
}

/** 矩阵符号函数（牛顿迭代 Z ← (cZ + (cZ)⁻¹)/2，c = |det Z|^(−1/n)） */
export function matSign(H: Mat, maxIter = 100, tol = 1e-13): { S: Mat; iters: number } {
  const n = H.length;
  let Z = H.map((r) => r.slice());
  let iters = 0;
  for (; iters < maxIter; iters++) {
    const d = Math.abs(det(Z));
    const c = d > 0 && Number.isFinite(d) ? Math.pow(d, -1 / n) : 1;
    const Zi = inv(Z);
    const Zn = matScale(matAdd(matScale(Z, c), matScale(Zi, 1 / c)), 0.5);
    const diff = frob(matSub(Zn, Z));
    Z = Zn;
    if (diff <= tol * frob(Zn)) {
      iters++;
      break;
    }
  }
  return { S: Z, iters };
}

export function care(A: Mat, B: Mat, Q: Mat, R: Mat): CareResult {
  const n = A.length;
  const Ri = inv(R);
  const Bt = transpose(B);
  const S = matMul(matMul(B, Ri), Bt);
  // Hamilton 矩阵 H = [[A, −S], [−Q, −Aᵀ]]
  const H = zeros(2 * n, 2 * n);
  const At = transpose(A);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      H[i][j] = A[i][j];
      H[i][j + n] = -S[i][j];
      H[i + n][j] = -Q[i][j];
      H[i + n][j + n] = -At[i][j];
    }
  const { S: W, iters: signIters } = matSign(H);
  // [W12; W22 + I] P = −[W11 + I; W21]，最小二乘（法方程）
  const Mtop = zeros(2 * n, n);
  const Nrhs = zeros(2 * n, n);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      Mtop[i][j] = W[i][j + n];
      Mtop[i + n][j] = W[i + n][j + n] + (i === j ? 1 : 0);
      Nrhs[i][j] = -(W[i][j] + (i === j ? 1 : 0));
      Nrhs[i + n][j] = -W[i + n][j];
    }
  const Mt = transpose(Mtop);
  let P = symmetrize(solve(matMul(Mt, Mtop), matMul(Mt, Nrhs)));
  if (!P.every((r) => r.every(Number.isFinite))) throw new Error('Riccati 求解失败（系统可能不可镇定）');

  // Kleinman 迭代精修
  let newtonIters = 0;
  for (let k = 0; k < 30; k++) {
    const K = matMul(matMul(Ri, Bt), P);
    const Acl = matSub(A, matMul(B, K));
    if (eigvals(Acl).some((z) => z.re >= 0)) break; // 失去稳定性则停止精修
    const Wl = matAdd(Q, matMul(matMul(transpose(K), R), K));
    const Pn = lyap(Acl, Wl);
    const d = frob(matSub(Pn, P));
    P = Pn;
    newtonIters++;
    if (d <= 1e-13 * Math.max(1, frob(Pn))) break;
  }
  const K = matMul(matMul(Ri, Bt), P);
  return { P, K, signIters, newtonIters, residual: careResidual(A, B, Q, R, P) };
}

/** 便捷函数：对角权重 Q = diag(q)，标量 R = r */
export function lqrDiag(A: Mat, B: Mat, q: number[], r: number): CareResult {
  const Q = zeros(q.length, q.length);
  q.forEach((v, i) => (Q[i][i] = v));
  return care(A, B, Q, [[r]]);
}


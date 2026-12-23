/**
 * 控制系统频域与时域综合分析统一入口
 */
import { type LoopSystem, closedLoopTF, errorConstants, type ErrorConstants } from './tf';
import { routhArray, type RouthResult } from './routh';
import { computeBode, type BodeResult } from './bode';
import { computeNyquist, type NyquistResult } from './nyquist';
import { computeRootLocus, type RootLocusResult } from './rlocus';
import { computeTimeDomain, type TimeDomainResult } from './timedomain';

export * from './tf';
export * from './routh';
export * from './bode';
export * from './nyquist';
export * from './rlocus';
export * from './timedomain';
export * from './presets';

export interface FullAnalysisResult {
  bode: BodeResult;
  nyquist: NyquistResult;
  rlocus: RootLocusResult;
  time: TimeDomainResult;
  routh: RouthResult;
  errConst: ErrorConstants;
}

export function analyzeSystem(
  sys: LoopSystem,
  opts: { padeOrder?: number; tEnd?: number } = {},
): FullAnalysisResult {
  const padeOrder = opts.padeOrder ?? 3;
  const cl = closedLoopTF(sys, padeOrder);
  return {
    bode: computeBode(sys),
    nyquist: computeNyquist(sys, padeOrder),
    rlocus: computeRootLocus(sys, Math.min(padeOrder, 2)),
    time: computeTimeDomain(sys, { padeOrder, tEnd: opts.tEnd }),
    routh: routhArray(cl.den),
    errConst: errorConstants(sys),
  };
}

/** 六种传感器的统一描述：参数 → 输入/输出特性函数 */
import { ptResistance } from './pt100';
import { kEmf } from './thermocouple';
import { ntcBetaR, ntcTrueCoef, shR } from './ntc';
import { strainBridgeOutput, type BridgeType } from './strain';
import { capDifferential, capSingle } from './capacitive';
import { diffFieldB, hallVoltage, magnetAxialB } from './hall';

export type SensorId = 'pt100' | 'tc' | 'ntc' | 'strain' | 'cap' | 'hall';

export interface SensorParams {
  pt100: { r0: number; tmin: number; tmax: number; t0: number };
  tc: { tmin: number; tmax: number; t0: number; tcj: number };
  ntc: {
    /** 特性曲线采用的模型：sh 为器件真实特性（SH 方程），beta 为 B 值方程近似 */
    model: 'sh' | 'beta';
    /** kΩ */
    r25: number;
    beta: number;
    tmin: number;
    tmax: number;
    t0: number;
    /** 三点标定温度 ℃ */
    t1: number;
    t2: number;
    t3: number;
    /** 恒温槽温度误差标准差 mK */
    bathNoise: number;
    seed: number;
  };
  strain: {
    bridge: BridgeType;
    K: number;
    Rg: number;
    U: number;
    /** με */
    epsMax: number;
    eps0: number;
    /** ℃ */
    dT: number;
    /** 电阻温度系数 ppm/℃ */
    alphaR: number;
    /** β_s − β_g，ppm/℃ */
    dBeta: number;
  };
  cap: {
    mode: 'single' | 'diff' | 'ratio';
    /** 方形极板边长 mm */
    side: number;
    /** 初始极距 mm */
    d0: number;
    er: number;
    /** 位移量程 ±mm */
    range: number;
    x0: number;
    /** 激励电压 V（比率式电路） */
    U: number;
  };
  hall: {
    mode: 'single' | 'diff';
    /** 霍尔灵敏度 mV/(mA·T) */
    KH: number;
    /** 控制电流 mA */
    I: number;
    Br: number;
    /** 磁体半径、长度 mm */
    R: number;
    L: number;
    /** 差动磁路两磁铁间距 mm */
    gap: number;
    /** 单磁铁模式的距离范围 mm */
    xmin: number;
    xmax: number;
    /** 差动模式位移量程 ±mm */
    range: number;
    x0: number;
  };
}

export const DEFAULT_PARAMS: SensorParams = {
  pt100: { r0: 100, tmin: 0, tmax: 200, t0: 100 },
  tc: { tmin: 0, tmax: 1000, t0: 500, tcj: 25 },
  ntc: { model: 'sh', r25: 10, beta: 3950, tmin: 0, tmax: 100, t0: 25, t1: 0, t2: 50, t3: 100, bathNoise: 0, seed: 1 },
  strain: { bridge: 'quarter', K: 2.0, Rg: 120, U: 5, epsMax: 2000, eps0: 1000, dT: 0, alphaR: 20, dBeta: 1 },
  cap: { mode: 'single', side: 20, d0: 1, er: 1.0006, range: 0.5, x0: 0.2, U: 5 },
  hall: { mode: 'single', KH: 200, I: 5, Br: 1.2, R: 5, L: 10, gap: 20, xmin: 1, xmax: 12, range: 5, x0: 4 },
};

export interface Quantity {
  name: string;
  sym: string;
  unit: string;
}

export interface SensorSpec {
  id: SensorId;
  name: string;
  f: (x: number) => number;
  xmin: number;
  xmax: number;
  x0: number;
  input: Quantity;
  output: Quantity;
}

export const SENSOR_LIST: { id: SensorId; name: string; short: string; desc: string }[] = [
  { id: 'pt100', name: 'Pt100 热电阻', short: 'RTD', desc: 'IEC 60751 CVD 方程' },
  { id: 'tc', name: 'K 型热电偶', short: 'TC-K', desc: 'NIST ITS-90 多项式' },
  { id: 'ntc', name: 'NTC 热敏电阻', short: 'NTC', desc: 'B 值 / Steinhart–Hart' },
  { id: 'strain', name: '应变片电桥', short: 'SG', desc: '1/4 · 半桥 · 全桥' },
  { id: 'cap', name: '电容位移', short: 'CAP', desc: '变极距 / 差动' },
  { id: 'hall', name: '霍尔位移', short: 'HALL', desc: '磁钢 + 霍尔元件' },
];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function buildSensor(id: SensorId, P: SensorParams): SensorSpec {
  const name = SENSOR_LIST.find((s) => s.id === id)!.name;
  switch (id) {
    case 'pt100': {
      const p = P.pt100;
      return {
        id, name,
        f: (t) => ptResistance(t, p.r0),
        xmin: p.tmin, xmax: p.tmax, x0: clamp(p.t0, p.tmin, p.tmax),
        input: { name: '温度', sym: 'T', unit: '℃' },
        output: { name: '电阻', sym: 'R', unit: 'Ω' },
      };
    }
    case 'tc': {
      const p = P.tc;
      return {
        id, name,
        f: kEmf,
        xmin: p.tmin, xmax: p.tmax, x0: clamp(p.t0, p.tmin, p.tmax),
        input: { name: '温度', sym: 'T', unit: '℃' },
        output: { name: '热电势', sym: 'E', unit: 'mV' },
      };
    }
    case 'ntc': {
      const p = P.ntc;
      const coef = ntcTrueCoef(p.r25 * 1000, p.beta);
      const f = p.model === 'sh' ? (t: number) => shR(t, coef) / 1000 : (t: number) => ntcBetaR(t, p.r25 * 1000, p.beta) / 1000;
      return {
        id, name, f,
        xmin: p.tmin, xmax: p.tmax, x0: clamp(p.t0, p.tmin, p.tmax),
        input: { name: '温度', sym: 'T', unit: '℃' },
        output: { name: '电阻', sym: 'R_T', unit: 'kΩ' },
      };
    }
    case 'strain': {
      const p = P.strain;
      return {
        id, name,
        f: (e) =>
          strainBridgeOutput({ bridge: p.bridge, K: p.K, eps: e * 1e-6, U: p.U, Rg: p.Rg, dT: p.dT, alphaR: p.alphaR * 1e-6, dBeta: p.dBeta * 1e-6 }) * 1000,
        xmin: -p.epsMax, xmax: p.epsMax, x0: clamp(p.eps0, -p.epsMax, p.epsMax),
        input: { name: '应变', sym: '\\varepsilon', unit: 'με' },
        output: { name: '电桥输出', sym: 'U_o', unit: 'mV' },
      };
    }
    case 'cap': {
      const p = P.cap;
      const cp = { er: p.er, area: (p.side * 1e-3) ** 2, d0: p.d0 * 1e-3 };
      const f =
        p.mode === 'single'
          ? (x: number) => capSingle(x * 1e-3, cp) * 1e12
          : p.mode === 'diff'
            ? (x: number) => capDifferential(x * 1e-3, cp).dC * 1e12
            : (x: number) => p.U * capDifferential(x * 1e-3, cp).ratio;
      const range = Math.min(p.range, p.d0 * 0.95);
      return {
        id, name, f,
        xmin: -range, xmax: range, x0: clamp(p.x0, -range, range),
        input: { name: '位移', sym: 'x', unit: 'mm' },
        output:
          p.mode === 'single'
            ? { name: '电容', sym: 'C', unit: 'pF' }
            : p.mode === 'diff'
              ? { name: '差动电容', sym: '\\Delta C', unit: 'pF' }
              : { name: '比率电路输出', sym: 'U_o', unit: 'V' },
      };
    }
    case 'hall': {
      const p = P.hall;
      const mag = { Br: p.Br, R: p.R * 1e-3, L: p.L * 1e-3 };
      // K_H [mV/(mA·T)] = [V/(A·T)]；U_H[V] = K_H·I[A]·B[T]，输出 mV
      const k = (B: number) => hallVoltage(p.KH, p.I * 1e-3, B) * 1000;
      if (p.mode === 'single') {
        return {
          id, name,
          f: (x) => k(magnetAxialB(x * 1e-3, mag)),
          xmin: p.xmin, xmax: p.xmax, x0: clamp(p.x0, p.xmin, p.xmax),
          input: { name: '距离', sym: 'x', unit: 'mm' },
          output: { name: '霍尔电压', sym: 'U_H', unit: 'mV' },
        };
      }
      const range = Math.min(p.range, p.gap / 2 - 0.5);
      return {
        id, name,
        f: (x) => k(diffFieldB(x * 1e-3, p.gap * 1e-3, mag)),
        xmin: -range, xmax: range, x0: clamp(p.x0, -range, range),
        input: { name: '位移', sym: 'x', unit: 'mm' },
        output: { name: '霍尔电压', sym: 'U_H', unit: 'mV' },
      };
    }
  }
}

/** 用于结果表达式的纯文本符号 */
export function plainSym(sym: string): string {
  return sym.replace('\\varepsilon', 'ε').replace('\\Delta ', 'Δ').replace('_T', 'T').replace('_o', 'o').replace('_H', 'H');
}

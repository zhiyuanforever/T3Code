import { Genome, NI, NO } from './genome';

/**
 * 编译后的神经网络：将 NEAT 基因组编译成扁平的类型化数组，便于高速求值。
 * - 前向连接按拓扑序在同一 tick 内传播；
 * - 构成环路的连接（循环连接）读取上一 tick 的激活值，形成内部记忆。
 */
export class Brain {
  readonly n: number;           // 节点数
  readonly ids: Int32Array;     // 索引 -> 节点 id
  readonly order: Int32Array;   // 非输入节点的求值顺序（索引）
  readonly cStart: Int32Array;  // 每个 order 位置的连接起始
  readonly cSrc: Int32Array;
  readonly cW: Float32Array;
  readonly cRec: Uint8Array;
  readonly bias: Float32Array;
  readonly act: Uint8Array;
  readonly val: Float32Array;   // 当前激活
  readonly prev: Float32Array;  // 上一 tick 激活
  readonly outIdx: Int32Array;  // 输出 o -> 节点索引
  readonly hidden: number;
  readonly enabledConns: number;
  readonly recurrentConns: number;

  constructor(g: Genome) {
    const nodes = g.nodes;
    this.n = nodes.length;
    this.ids = new Int32Array(this.n);
    const idx = new Map<number, number>();
    nodes.forEach((nd, i) => { this.ids[i] = nd.id; idx.set(nd.id, i); });
    this.bias = new Float32Array(this.n);
    this.act = new Uint8Array(this.n);
    nodes.forEach((nd, i) => { this.bias[i] = nd.bias; this.act[i] = nd.act; });
    this.val = new Float32Array(this.n);
    this.prev = new Float32Array(this.n);
    this.outIdx = new Int32Array(NO);
    for (let o = 0; o < NO; o++) this.outIdx[o] = idx.get(NI + o) ?? -1;
    let hidden = 0;
    for (const nd of nodes) if (nd.type === 2) hidden++;
    this.hidden = hidden;

    // 入边表
    const incoming: { src: number; w: number }[][] = nodes.map(() => []);
    const outAdj: number[][] = nodes.map(() => []);
    let enabled = 0;
    for (const c of g.conns) {
      if (!c.en) continue;
      const s = idx.get(c.from), d = idx.get(c.to);
      if (s === undefined || d === undefined) continue;
      if (nodes[d].type === 0) continue;
      incoming[d].push({ src: s, w: c.w });
      outAdj[s].push(d);
      enabled++;
    }
    this.enabledConns = enabled;

    // DFS 找出反向边（循环连接），得到拓扑序
    const state = new Uint8Array(this.n); // 0 未访问 1 栈中 2 完成
    const post: number[] = [];
    const backEdge = new Set<number>(); // key = src*65536+dst
    const visit = (start: number) => {
      // 迭代 DFS
      const stack: [number, number][] = [[start, 0]];
      state[start] = 1;
      while (stack.length) {
        const top = stack[stack.length - 1];
        const u = top[0];
        const adj = outAdj[u];
        if (top[1] < adj.length) {
          const v = adj[top[1]++];
          if (state[v] === 0) { state[v] = 1; stack.push([v, 0]); }
          else if (state[v] === 1) backEdge.add(u * 65536 + v);
        } else { state[u] = 2; post.push(u); stack.pop(); }
      }
    };
    // 按 id 顺序访问保证确定性：先输入，再其他
    for (let i = 0; i < this.n; i++) if (nodes[i].type === 0 && state[i] === 0) visit(i);
    for (let i = 0; i < this.n; i++) if (state[i] === 0) visit(i);
    post.reverse();
    const order: number[] = [];
    for (const u of post) if (nodes[u].type !== 0) order.push(u);
    this.order = Int32Array.from(order);

    let total = 0;
    for (const u of order) total += incoming[u].length;
    this.cStart = new Int32Array(order.length + 1);
    this.cSrc = new Int32Array(total);
    this.cW = new Float32Array(total);
    this.cRec = new Uint8Array(total);
    let k = 0, rec = 0;
    for (let oi = 0; oi < order.length; oi++) {
      const u = order[oi];
      this.cStart[oi] = k;
      for (const e of incoming[u]) {
        this.cSrc[k] = e.src;
        this.cW[k] = e.w;
        const isRec = backEdge.has(e.src * 65536 + u) || e.src === u;
        this.cRec[k] = isRec ? 1 : 0;
        if (isRec) rec++;
        k++;
      }
    }
    this.cStart[order.length] = k;
    this.recurrentConns = rec;
  }

  /** inputs 长度为 NI；结果写入 out（长度 NO，范围约 [-1,1]） */
  evaluate(inputs: Float32Array, out: Float32Array): void {
    const val = this.val, prev = this.prev;
    prev.set(val);
    for (let i = 0; i < NI; i++) val[i] = inputs[i]; // 输入节点索引 = id（基因组中输入节点在最前面）
    const order = this.order, cs = this.cStart, src = this.cSrc, w = this.cW, rec = this.cRec, bias = this.bias, act = this.act;
    for (let oi = 0; oi < order.length; oi++) {
      const u = order[oi];
      let s = bias[u];
      for (let k = cs[oi], e = cs[oi + 1]; k < e; k++) s += w[k] * (rec[k] ? prev[src[k]] : val[src[k]]);
      val[u] = activate(act[u], s);
    }
    for (let o = 0; o < NO; o++) {
      const i = this.outIdx[o];
      out[o] = i >= 0 ? val[i] : 0;
    }
  }

  /** 复杂度（用于思考成本与统计） */
  complexity(): number { return this.hidden + this.enabledConns * 0.25; }
}

export function activate(a: number, x: number): number {
  switch (a) {
    case 0: return Math.tanh(x);
    case 1: return 2 / (1 + Math.exp(-x)) - 1;
    case 2: return x < 0 ? 0 : x > 1 ? 1 : x;
    case 3: return Math.sin(x);
    case 4: return Math.exp(-x * x) * 2 - 1;
    case 5: return x < -1 ? -1 : x > 1 ? 1 : x;
    case 6: return x > 0 ? 1 : -1;
    case 7: { const v = Math.abs(x); return v > 1 ? 1 : v; }
    default: return Math.tanh(x);
  }
}

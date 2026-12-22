/**
 * 基于计数排序的均匀空间网格（每 tick 重建，零分配）。
 * 用于邻域查询，避免 O(n²) 全量比较。
 */
export class SpatialGrid {
  readonly cellSize: number;
  readonly inv: number;
  readonly cols: number;
  readonly rows: number;
  cellStart: Int32Array;
  items: Int32Array;
  private cellOf: Int32Array;
  private fill: Int32Array;
  count = 0;

  constructor(width: number, height: number, cellSize: number, capacity: number) {
    this.cellSize = cellSize;
    this.inv = 1 / cellSize;
    this.cols = Math.max(1, Math.ceil(width / cellSize));
    this.rows = Math.max(1, Math.ceil(height / cellSize));
    this.cellStart = new Int32Array(this.cols * this.rows + 1);
    this.fill = new Int32Array(this.cols * this.rows);
    this.items = new Int32Array(capacity);
    this.cellOf = new Int32Array(capacity);
  }

  cellX(x: number): number { let c = (x * this.inv) | 0; return c < 0 ? 0 : c >= this.cols ? this.cols - 1 : c; }
  cellY(y: number): number { let c = (y * this.inv) | 0; return c < 0 ? 0 : c >= this.rows ? this.rows - 1 : c; }

  build(n: number, xs: ArrayLike<number>, ys: ArrayLike<number>): void {
    if (n > this.items.length) {
      const cap = Math.ceil(n * 1.5);
      this.items = new Int32Array(cap);
      this.cellOf = new Int32Array(cap);
    }
    this.count = n;
    const cs = this.cellStart;
    cs.fill(0);
    for (let i = 0; i < n; i++) {
      const c = this.cellY(ys[i]) * this.cols + this.cellX(xs[i]);
      this.cellOf[i] = c;
      cs[c + 1]++;
    }
    for (let c = 0; c < this.cols * this.rows; c++) cs[c + 1] += cs[c];
    this.fill.set(cs.subarray(0, this.cols * this.rows));
    for (let i = 0; i < n; i++) this.items[this.fill[this.cellOf[i]]++] = i;
  }

  countInCell(cx: number, cy: number): number {
    const c = cy * this.cols + cx;
    return this.cellStart[c + 1] - this.cellStart[c];
  }
}

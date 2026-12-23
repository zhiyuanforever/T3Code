import { beforeEach, describe, expect, it } from 'vitest';
import { generateReportHTML, niceTicks, seriesToSvg, defaultReportMeta, escapeHtml, localDate } from './report';
import { sanitizeFilename } from './csv';
import { saveRecord, loadRecords, deleteRecord, decimateSeries, clearRecords, __resetRecordCache, importRecords } from './store';

// 内存版 localStorage
class MemStorage {
  m = new Map<string, string>();
  getItem(k: string) {
    return this.m.has(k) ? this.m.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
}

beforeEach(() => {
  (globalThis as unknown as { localStorage: MemStorage }).localStorage = new MemStorage();
  __resetRecordCache();
});

const series = { name: '阶跃响应', columns: ['t (s)', 'y'], rows: Array.from({ length: 101 }, (_, i) => [i * 0.01, 1 - Math.exp(-i * 0.05)]) };

describe('实验记录存储', () => {
  it('保存、读取、删除', () => {
    const rec = saveRecord({ experimentId: 'pid', experimentTitle: 'PID', snapshot: { params: { Kp: 2 }, metrics: { 超调: 12.5 }, series: [series] } });
    expect(loadRecords()).toHaveLength(1);
    expect(rec.name).toBe('PID #1');
    __resetRecordCache();
    expect(loadRecords()[0].params.Kp).toBe(2);
    deleteRecord(rec.id);
    expect(loadRecords()).toHaveLength(0);
  });

  it('过长序列被等间隔抽取', () => {
    const big = { name: 'x', columns: ['a', 'b'], rows: Array.from({ length: 10000 }, (_, i) => [i, i]) };
    const d = decimateSeries(big, 1000);
    expect(d.rows).toHaveLength(1000);
    expect(d.rows[0][0]).toBe(0);
  });

  it('导入去重', () => {
    const rec = saveRecord({ experimentId: 'a', experimentTitle: 'A', snapshot: { params: {}, metrics: {}, series: [] } });
    importRecords([rec, { ...rec, id: 'other' }]);
    expect(loadRecords()).toHaveLength(2);
    clearRecords();
    expect(loadRecords()).toHaveLength(0);
  });
});

describe('报告生成', () => {
  it('niceTicks 生成 1-2-5 刻度并覆盖数据范围', () => {
    const t = niceTicks(0.13, 9.7, 5);
    expect(t[0]).toBeLessThanOrEqual(0.13);
    expect(t[t.length - 1]).toBeGreaterThanOrEqual(9.7);
    expect(t).toEqual([0, 2, 4, 6, 8, 10]);
  });

  it('SVG 曲线包含折线', () => {
    const svg = seriesToSvg(series);
    expect(svg).toContain('<polyline');
    expect(svg).toContain('t (s)');
  });

  it('HTML 报告包含参数、指标并转义特殊字符', () => {
    const rec = saveRecord({ experimentId: 'pid', experimentTitle: 'PID', name: '<b>测试</b>', snapshot: { params: { Kp: 2 }, metrics: { 超调: 12.5 }, series: [series] } });
    const html = generateReportHTML([rec], { ...defaultReportMeta(), author: '张三', conclusion: '系统稳定' });
    expect(html).toContain('张三');
    expect(html).toContain('超调');
    expect(html).toContain('12.5');
    expect(html).toContain('系统稳定');
    expect(html).not.toContain('<b>测试</b>');
    expect(html).toContain(escapeHtml('<b>测试</b>'));
  });

  it('文件名清理与本地日期格式化', () => {
    expect(sanitizeFilename('RLC/串联:测试*?.csv')).toBe('RLC_串联_测试_.csv');
    expect(sanitizeFilename('...hidden')).toBe('_hidden');
    expect(localDate(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});

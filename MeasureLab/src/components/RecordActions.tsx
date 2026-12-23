/** 实验页面右上角的“保存记录 / 导出 CSV”操作 */
import { useState } from 'react';
import { saveRecord, type DataSeries, type RecordSnapshot } from '@/lib/data/store';
import { downloadCSV, timestampForFile } from '@/lib/data/csv';
import { getExperiment } from '@/experiments/registry';
import { Icon } from './icons';
import { toast } from './ui';

export function RecordActions({
  experimentId,
  getSnapshot,
}: {
  experimentId: string;
  /** 返回当前参数、测量值与数据序列（在点击时调用，保证数据为最新） */
  getSnapshot: () => RecordSnapshot;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const title = getExperiment(experimentId)?.title ?? experimentId;

  const doSave = () => {
    try {
      const rec = saveRecord({ experimentId, experimentTitle: title, name, notes, snapshot: getSnapshot() });
      toast(`已保存记录「${rec.name}」`);
      setOpen(false);
      setName('');
      setNotes('');
    } catch (e) {
      toast((e as Error).message, 'danger');
    }
  };

  const doExport = () => {
    const snap = getSnapshot();
    if (!snap.series.length) {
      toast('当前没有可导出的数据', 'warn');
      return;
    }
    snap.series.forEach((s: DataSeries, i) => {
      const suffix = snap.series.length > 1 ? `-${i + 1}-${s.name}` : '';
      downloadCSV(`MeasureLab-${experimentId}${suffix}-${timestampForFile()}.csv`, s.columns, s.rows);
    });
    toast(`已导出 ${snap.series.length} 个 CSV 文件`);
  };

  return (
    <div className="record-actions">
      <button type="button" className="btn btn-default" onClick={doExport} data-testid="export-csv">
        <Icon name="download" size={15} />
        <span>导出 CSV</span>
      </button>
      <button type="button" className="btn btn-primary" onClick={() => setOpen((o) => !o)} data-testid="save-record">
        <Icon name="save" size={15} />
        <span>保存记录</span>
      </button>
      {open && (
        <div
          className="popover"
          role="dialog"
          aria-label="保存实验记录"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false);
          }}
        >
          <div className="popover-title">保存实验记录</div>
          <label className="field">
            <span>记录名称</span>
            <input autoFocus value={name} placeholder={`${title} #`} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && doSave()} data-testid="record-name" />
          </label>
          <label className="field">
            <span>备注</span>
            <textarea rows={2} value={notes} placeholder="实验现象、结论等（可选）" onChange={(e) => setNotes(e.target.value)} />
          </label>
          <div className="popover-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
              取消
            </button>
            <button type="button" className="btn btn-primary" onClick={doSave} data-testid="confirm-save">
              <Icon name="check" size={15} />
              <span>保存</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

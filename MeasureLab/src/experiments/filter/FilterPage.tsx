import { LabPage } from '@/components/LabPage';

export default function FilterPage() {
  return (
    <LabPage id="filter" doc={{ objective: [], principle: [], formulas: [], steps: [], params: [] }}>
      <div className="panel"><div className="panel-body">模块开发中</div></div>
    </LabPage>
  );
}

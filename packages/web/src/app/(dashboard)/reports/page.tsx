'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Gstr1Report, Gstr3bReport, type ReportProps } from '@/components/report-gst';
import { OverviewReport, ProfitReport } from '@/components/report-profit';
import { StockReport } from '@/components/report-stock';
import { NotYourRole, PageHeader } from '@/components/shared';
import { Card, Tabs } from '@/components/ui';
import { useUrlState } from '@/lib/hooks';
import { periodFor } from '@/lib/period';
import { useCan } from '@/lib/permissions';
import { REPORTS, type ReportName } from '@/lib/reports';

const TABS: Array<{ value: ReportName; label: string; Report: (props: ReportProps) => JSX.Element }> = [
  { value: 'overview', label: 'Overview', Report: OverviewReport },
  { value: 'gstr1', label: 'GSTR-1', Report: Gstr1Report },
  { value: 'gstr3b', label: 'GSTR-3B', Report: Gstr3bReport },
  { value: 'stock', label: 'Stock', Report: StockReport },
  { value: 'profit', label: 'Profit & Loss', Report: ProfitReport },
];

export default function ReportsPage() {
  const can = useCan();
  const queryClient = useQueryClient();
  const [{ tab, from, to }, setState] = useUrlState({ tab: 'overview', ...periodFor('month') });
  const period = { from, to };
  const { value, Report } = TABS.find((option) => option.value === tab) || TABS[0];
  const header = <PageHeader title="Reports & GST" description="Sales, tax, stock and profit for any dates." />;
  // The overview shares its figures with everybody's dashboard, so the API does not refuse it.
  if (!can.finance) {
    return (
      <>
        {header}
        <Card>
          <NotYourRole />
        </Card>
      </>
    );
  }
  return (
    <>
      {header}
      <Tabs
        label="Report"
        className="mb-5"
        items={TABS}
        value={value}
        onChange={(next) => setState({ tab: next })}
        onPrefetch={(next) => void queryClient.prefetchQuery(REPORTS[next as ReportName](period) as Parameters<typeof queryClient.prefetchQuery>[0])}
      />
      <Report period={period} onPeriod={setState} />
    </>
  );
}

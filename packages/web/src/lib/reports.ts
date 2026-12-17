import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { dashboardService, reportService } from './services';
import type { Period } from './period';

/** The report tabs. Each can be fetched ahead, so it is often there before it is opened. */
export const REPORTS = {
  overview: (period: Period) =>
    queryOptions({ queryKey: ['reports', 'overview', period], queryFn: () => dashboardService.get(period), placeholderData: keepPreviousData }),
  gstr1: (period: Period) => queryOptions({ queryKey: ['reports', 'gstr1', period], queryFn: () => reportService.gstr1(period), placeholderData: keepPreviousData }),
  gstr3b: (period: Period) => queryOptions({ queryKey: ['reports', 'gstr3b', period], queryFn: () => reportService.gstr3b(period), placeholderData: keepPreviousData }),
  stock: (period: Period) => queryOptions({ queryKey: ['reports', 'stock', period], queryFn: () => reportService.stock(period), placeholderData: keepPreviousData }),
  profit: (period: Period) => queryOptions({ queryKey: ['reports', 'profit', period], queryFn: () => reportService.profitLoss(period), placeholderData: keepPreviousData }),
};
export type ReportName = keyof typeof REPORTS;

/** "cash-book-2026-04-01-to-2026-12-17" */
export const reportFilename = (name: string, { from, to }: Period) => [name, from, from !== to && from && to ? `to-${to}` : from ? '' : to].filter(Boolean).join('-');

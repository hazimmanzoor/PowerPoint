'use client';

import { useRouter } from 'next/navigation';
import { useQueries } from '@tanstack/react-query';
import { ClipboardList, Plus } from 'lucide-react';
import { RecordList, useRecordList } from './record-list';
import { PageHeader, PeriodPicker, RecordLink, StatusBadge } from './shared';
import { ButtonLink, type TableColumn } from './ui';
import { orderService, type BusinessOrder, type BusinessOrderStatus, type OrderMode } from '@/lib/orders';
import { useCan } from '@/lib/permissions';
import { cn, formatCurrency, shortDate, toDateInput, today } from '@/lib/utils';

const TABS: Array<{ value: string; label: string; status?: BusinessOrderStatus }> = [
  { value: 'all', label: 'All' },
  { value: 'drafts', label: 'Drafts', status: 'DRAFT' },
  { value: 'confirmed', label: 'Confirmed', status: 'CONFIRMED' },
  { value: 'part', label: 'Part fulfilled', status: 'PARTIALLY_FULFILLED' },
  { value: 'fulfilled', label: 'Fulfilled', status: 'FULFILLED' },
  { value: 'cancelled', label: 'Cancelled', status: 'CANCELLED' },
];
/** The tabs that still need work show how many orders are waiting. */
const OPEN: BusinessOrderStatus[] = ['DRAFT', 'CONFIRMED', 'PARTIALLY_FULFILLED'];

export function OrderList({ mode }: { mode: OrderMode }) {
  const isSale = mode === 'sale';
  const basePath = isSale ? '/sales-orders' : '/purchase-orders';
  const word = isSale ? 'sales order' : 'purchase order';
  const router = useRouter();
  const can = useCan();
  const canWrite = isSale ? can.sell : can.buy;
  const list = useRecordList<BusinessOrder, { tab: string; from: string; to: string }>({
    name: basePath,
    load: (params) => orderService.list(mode, params),
    filters: { tab: 'all', from: '', to: '' },
    toParams: ({ tab, from, to }) => ({ status: TABS.find((option) => option.value === tab)?.status, from: from || undefined, to: to || undefined }),
  });
  const { state, filter } = list;
  const counts = useQueries({
    queries: OPEN.map((status) => ({ queryKey: [basePath, 'count', status], queryFn: () => orderService.list(mode, { status, limit: 1 }) })),
  });
  const countFor = (status?: BusinessOrderStatus) => counts[OPEN.indexOf(status as BusinessOrderStatus)]?.data?.total || undefined;
  const partyName = (order: BusinessOrder) => (isSale ? order.customer?.name || 'Walk-in customer' : order.supplier?.name || '—');

  const columns: TableColumn<BusinessOrder>[] = [
    {
      key: 'order',
      header: 'Order',
      cell: (order) => (
        <RecordLink
          href={`${basePath}/${order.id}`}
          detail={
            <span className="md:hidden">
              {partyName(order)} · {shortDate(order.orderDate)}
            </span>
          }
        >
          {order.orderNumber}
        </RecordLink>
      ),
    },
    { key: 'party', header: isSale ? 'Customer' : 'Supplier', fill: true, mobile: 'hidden', cell: partyName },
    { key: 'date', header: 'Ordered', hideBelow: 'lg', mobile: 'hidden', cell: (order) => <span className="whitespace-nowrap text-ink-2">{shortDate(order.orderDate)}</span> },
    {
      key: 'expected',
      header: 'Expected',
      cell: (order) => {
        const late = !!order.expectedDate && OPEN.includes(order.status) && toDateInput(order.expectedDate) < today();
        return (
          <span className={cn('whitespace-nowrap', late ? 'font-medium text-danger' : 'text-ink-2')}>
            {order.expectedDate ? shortDate(order.expectedDate) : '—'}
            {late && ' · late'}
          </span>
        );
      },
    },
    { key: 'status', header: 'Status', mobile: 'hidden', cell: (order) => <StatusBadge status={order.status} /> },
    {
      key: 'total',
      header: 'Total',
      align: 'right',
      mobile: 'value',
      cell: (order) => (
        <>
          <span className="font-medium">{formatCurrency(order.grandTotal)}</span>
          <span className="mt-1.5 block md:hidden">
            <StatusBadge status={order.status} />
          </span>
        </>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={isSale ? 'Sales orders' : 'Purchase orders'}
        description={
          isSale
            ? 'Quotations and orders from customers. Stock changes only when an order becomes a sale.'
            : 'Orders placed with suppliers. Stock changes only when the goods arrive and the order becomes a purchase.'
        }
        actions={
          canWrite && (
            <ButtonLink href={`${basePath}/new`} leftIcon={<Plus className="h-4 w-4" />}>
              New {word}
            </ButtonLink>
          )
        }
      />
      <RecordList
        list={list}
        caption={isSale ? 'Sales orders' : 'Purchase orders'}
        columns={columns}
        onOpen={(order) => router.push(`${basePath}/${order.id}`)}
        tabs={{ items: TABS.map((tab) => ({ ...tab, count: countFor(tab.status) })), value: state.tab, onChange: (tab) => filter({ tab }) }}
        search={`Order number, ${isSale ? 'customer' : 'supplier'} or item`}
        filters={<PeriodPicker allowAll value={{ from: state.from, to: state.to }} onChange={({ from, to }) => filter({ from, to })} />}
        noMatch="No matching orders"
        empty={{
          icon: <ClipboardList />,
          title: `No ${word}s yet`,
          description: isSale ? 'Write down what a customer wants now, and turn it into a bill when they collect it.' : 'List what you need from a supplier, then turn it into a purchase when it arrives.',
          action: canWrite && <ButtonLink href={`${basePath}/new`}>New {word}</ButtonLink>,
        }}
      />
    </>
  );
}

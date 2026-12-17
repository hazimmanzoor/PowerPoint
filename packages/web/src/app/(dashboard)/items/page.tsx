'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Archive, ArchiveRestore, MoreHorizontal, Package, Pencil, Plus, ScanBarcode, Tag } from 'lucide-react';
import { QuickEdit } from '@/components/quick-edit';
import { RecordList, SetActive, useRecordList } from '@/components/record-list';
import { PageHeader, RecordLink } from '@/components/shared';
import { Button, ButtonLink, DropdownMenu, FilterPopover, Select, type TableColumn } from '@/components/ui';
import { useCan } from '@/lib/permissions';
import { itemService } from '@/lib/services';
import { asNumber, cn, formatCurrency, formatNumber, getId, round } from '@/lib/utils';
import type { Item, ListParams } from '@/lib/types';

const TABS: Array<{ value: string; label: string; params: ListParams }> = [
  { value: 'active', label: 'Active', params: { status: 'ACTIVE' } },
  { value: 'low', label: 'Low stock', params: { status: 'ACTIVE', lowStock: true } },
  { value: 'out', label: 'Out of stock', params: { status: 'ACTIVE', outOfStock: true } },
  { value: 'inactive', label: 'Inactive', params: { status: 'INACTIVE' } },
];

/** "18.5% margin" under a selling price. Below cost it says so instead. */
function Margin({ item }: { item: Item }) {
  if (!item.sellingPrice) return null;
  const margin = round(((item.sellingPrice - item.purchasePrice) / item.sellingPrice) * 100, 1);
  return margin < 0 ? <span className="block text-xs text-danger">Below cost</span> : <span className="block text-xs text-ink-3">{formatNumber(margin, 1)}% margin</span>;
}
function Stock({ item }: { item: Item }) {
  const warnAt = asNumber(item.minStock);
  const low = item.stock <= warnAt;
  return (
    <>
      <span className={cn('font-medium', item.stock <= 0 ? 'text-danger' : low && 'text-warning')}>
        {formatNumber(item.stock)} <span className="font-normal text-ink-3">{item.unit}</span>
      </span>
      {item.status === 'ACTIVE' && low && <span className="block text-xs text-ink-3">{item.stock <= 0 ? 'Out of stock' : `Low, warns at ${formatNumber(warnAt)}`}</span>}
    </>
  );
}

export default function ItemsPage() {
  const router = useRouter();
  const can = useCan();
  const [quick, setQuick] = useState<{ open: boolean; item: Item | null }>({ open: false, item: null });
  const [changing, setChanging] = useState<Item[]>([]);
  const list = useRecordList<Item, { tab: string; category: string }>({
    name: 'items',
    load: itemService.list,
    filters: { tab: 'active', category: '' },
    toParams: ({ tab, category }) => ({ ...(TABS.find((option) => option.value === tab) || TABS[0]).params, category: category || undefined }),
  });
  const { state, filter } = list;
  const inactive = state.tab === 'inactive';
  const categories = useQuery({ queryKey: ['items', 'categories'], queryFn: itemService.categories, staleTime: 60_000 });
  const edit = (item: Item) => router.push(`/items/${getId(item)}/edit`);

  const columns: TableColumn<Item>[] = [
    {
      key: 'item',
      header: 'Item',
      fill: true,
      cell: (item) => {
        const codes = [item.sku, item.hsnCode && `HSN ${item.hsnCode}`, item.brand].filter(Boolean).join(' · ');
        return can.manage ? (
          <RecordLink href={`/items/${getId(item)}/edit`} detail={codes}>
            {item.name}
          </RecordLink>
        ) : (
          <>
            <p className="truncate font-medium">{item.name}</p>
            <p className="truncate text-13 text-ink-3">{codes}</p>
          </>
        );
      },
    },
    { key: 'category', header: 'Category', hideBelow: 'xl', mobile: 'hidden', cell: (item) => <span className="whitespace-nowrap text-ink-2">{item.category || '—'}</span> },
    { key: 'purchase', header: 'Purchase', align: 'right', hideBelow: 'lg', mobile: 'hidden', cell: (item) => <span className="text-ink-2">{formatCurrency(item.purchasePrice)}</span> },
    {
      key: 'selling',
      header: 'Selling',
      align: 'right',
      mobile: 'value',
      cell: (item) => (
        <>
          <span className="font-medium">{formatCurrency(item.sellingPrice)}</span>
          <Margin item={item} />
        </>
      ),
    },
    { key: 'gst', header: 'GST', align: 'right', cell: (item) => <span className="text-ink-2">{item.gstRate}%</span> },
    { key: 'stock', header: 'Stock', align: 'right', cell: (item) => <Stock item={item} /> },
    {
      key: 'menu',
      header: '',
      cell: (item) =>
        can.manage && (
          <DropdownMenu
            label={`Actions for ${item.name}`}
            trigger={<MoreHorizontal className="h-4 w-4" />}
            items={[
              { label: 'Change price or stock', icon: <Tag />, onClick: () => setQuick({ open: true, item }) },
              { label: 'Edit all details', icon: <Pencil />, onClick: () => edit(item) },
              item.status === 'ACTIVE'
                ? { label: 'Make inactive', icon: <Archive />, onClick: () => setChanging([item]) }
                : { label: 'Make active', icon: <ArchiveRestore />, onClick: () => setChanging([item]) },
            ]}
          />
        ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Items"
        description="Everything you sell, with prices, GST and what is on the shelf."
        actions={
          can.manage && (
            <>
              <Button variant="secondary" onClick={() => setQuick({ open: true, item: null })} leftIcon={<ScanBarcode className="h-4 w-4" />}>
                Scan to edit
              </Button>
              <ButtonLink href="/items/new" leftIcon={<Plus className="h-4 w-4" />}>
                Add item
              </ButtonLink>
            </>
          )
        }
      />
      <RecordList
        list={list}
        caption="Items"
        columns={columns}
        onOpen={can.manage ? edit : undefined}
        tabs={{ items: TABS, value: state.tab, onChange: (tab) => filter({ tab }) }}
        search="Name, SKU, barcode, HSN, brand or price"
        filters={
          <FilterPopover activeCount={Number(!!state.category)} onReset={() => filter({ category: '' })}>
            <Select label="Category" value={state.category} onChange={(event) => filter({ category: event.target.value })}>
              <option value="">Any</option>
              {categories.data?.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </Select>
          </FilterPopover>
        }
        selectable={can.manage}
        rowLabel={(item) => item.name}
        bulkActions={
          <Button size="sm" variant="outline" onClick={() => setChanging(list.selected)} leftIcon={inactive ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}>
            {inactive ? 'Make active' : 'Make inactive'}
          </Button>
        }
        noMatch={{ low: 'Nothing is running low', out: 'Nothing is out of stock' }[state.tab] || 'No matching items'}
        empty={{
          icon: <Package />,
          title: 'No items yet',
          description: 'Add what you sell with its price and GST rate, and it is ready for billing.',
          action: can.manage && <ButtonLink href="/items/new">Add your first item</ButtonLink>,
        }}
      />
      <QuickEdit open={quick.open} item={quick.item} onClose={() => setQuick((current) => ({ ...current, open: false }))} />
      <SetActive
        targets={changing}
        active={changing[0]?.status === 'INACTIVE'}
        noun="item"
        effect="It can no longer be added to bills or orders. Past bills stay as they are, and you can make it active again at any time."
        run={itemService.update}
        onClose={() => setChanging([])}
        onDone={() => list.setSelectedIds([])}
      />
    </>
  );
}

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Archive, ArchiveRestore, Download, MessageCircle, MoreHorizontal, Pencil, Plus, ReceiptText, Truck, Users, WalletCards } from 'lucide-react';
import { PartyForm } from './party-form';
import { PaymentFormModal } from './payment-form';
import { RecordList, SetActive, useRecordList } from './record-list';
import { Reminders } from './reminders';
import { PageHeader, RecordLink } from './shared';
import { Button, DropdownMenu, FilterPopover, Select, type TableColumn } from './ui';
import { useNewParam } from '@/lib/hooks';
import { balanceOf, canRemind, PARTY, statementPdf, type Party } from '@/lib/parties';
import { useCan } from '@/lib/permissions';
import { customerService, statementService, supplierService } from '@/lib/services';
import { useStore } from '@/lib/store';
import { usePdf } from '@/lib/use-pdf';
import { asNumber, cn, formatCurrency, getId, shortDate } from '@/lib/utils';
import type { Customer, ListParams, Paginated, PartyKind, Supplier } from '@/lib/types';

const TABS: Array<{ value: string; label: string; params: ListParams }> = [
  { value: 'active', label: 'Active', params: { status: 'ACTIVE' } },
  { value: 'due', label: 'With a balance', params: { hasBalance: true } },
  { value: 'inactive', label: 'Inactive', params: { status: 'INACTIVE' } },
];

/** The customers page and the suppliers page. Only the words and a few actions differ. */
export function PartyList({ kind, description }: { kind: PartyKind; description: string }) {
  const isCustomer = kind === 'customer';
  const words = PARTY[kind];
  const service = isCustomer ? customerService : supplierService;
  const router = useRouter();
  const can = useCan();
  const canEdit = isCustomer ? can.sell : can.finance;
  const shop = useStore((state) => state.shop);
  const pdf = usePdf();
  const [form, setForm] = useState<{ open: boolean; party: Party | null }>({ open: false, party: null });
  const [paying, setPaying] = useState<{ open: boolean; party?: Party }>({ open: false });
  const [reminding, setReminding] = useState<Customer[]>([]);
  const [changing, setChanging] = useState<Party[]>([]);
  const openForm = (party: Party | null = null) => canEdit && setForm({ open: true, party });
  useNewParam(openForm);

  const list = useRecordList<Party, { tab: string; sort: string }>({
    name: `${kind}s`,
    load: service.list as (params: ListParams) => Promise<Paginated<Party>>,
    filters: { tab: 'active', sort: 'desc' },
    toParams: ({ tab, sort }) => ({ ...(TABS.find((option) => option.value === tab) || TABS[0]).params, sortOrder: sort }),
  });
  const { state, filter } = list;
  const href = (party: Party) => `${words.list}/${getId(party)}`;

  const columns: TableColumn<Party>[] = [
    {
      key: 'name',
      header: isCustomer ? 'Customer' : 'Supplier',
      fill: true,
      cell: (party) => (
        <RecordLink href={href(party)} detail={[(party as Supplier).contactPerson, party.phone, party.city].filter(Boolean).join(' · ')}>
          {party.name}
        </RecordLink>
      ),
    },
    { key: 'gstin', header: 'GSTIN', hideBelow: 'lg', mobile: 'hidden', cell: (party) => <span className="whitespace-nowrap text-ink-2">{party.gstin || '—'}</span> },
    {
      key: 'added',
      header: 'Added',
      hideBelow: 'xl',
      mobile: 'hidden',
      cell: (party) => <span className="whitespace-nowrap text-ink-2">{party.createdAt ? shortDate(party.createdAt) : '—'}</span>,
    },
    ...(isCustomer
      ? [
          {
            key: 'limit',
            header: 'Credit limit',
            align: 'right' as const,
            hideBelow: 'xl' as const,
            mobile: 'hidden' as const,
            cell: (party: Party) => <span className="text-ink-2">{asNumber((party as Customer).creditLimit) ? formatCurrency((party as Customer).creditLimit) : 'No limit'}</span>,
          },
        ]
      : []),
    {
      key: 'balance',
      header: words.owing,
      align: 'right',
      mobile: 'value',
      cell: (party) => {
        const balance = balanceOf(party);
        const limit = isCustomer ? asNumber((party as Customer).creditLimit) : 0;
        const note = balance < 0 ? 'In advance' : limit && balance > limit ? 'Over the limit' : '';
        return (
          <>
            <span className={cn(balance ? 'font-medium' : 'text-ink-3')}>{formatCurrency(Math.abs(balance))}</span>
            {note && <span className={cn('block text-xs', balance < 0 ? 'text-ink-3' : 'text-danger')}>{note}</span>}
          </>
        );
      },
    },
    {
      key: 'menu',
      header: '',
      cell: (party) => (
        <DropdownMenu
          label={`Actions for ${party.name}`}
          trigger={<MoreHorizontal className="h-4 w-4" />}
          items={[
            { label: words.newBill, icon: <ReceiptText />, hidden: !(isCustomer ? can.sell : can.buy) || party.status === 'INACTIVE', onClick: () => router.push(words.newBillHref(getId(party))) },
            { label: words.pay, icon: <WalletCards />, hidden: !can.finance, onClick: () => setPaying({ open: true, party }) },
            { label: 'Send a reminder', icon: <MessageCircle />, hidden: !isCustomer || !canRemind(party as Customer), onClick: () => setReminding([party as Customer]) },
            {
              label: 'Download statement',
              icon: <Download />,
              onClick: () => void pdf.download(statementPdf(kind, party, shop, { from: '', to: '' }, () => statementService.get(kind, getId(party)))),
            },
            { label: 'Edit', icon: <Pencil />, hidden: !canEdit, onClick: () => openForm(party) },
            party.status === 'INACTIVE'
              ? { label: 'Make active', icon: <ArchiveRestore />, hidden: !can.manage, onClick: () => setChanging([party]) }
              : { label: 'Make inactive', icon: <Archive />, hidden: !can.manage, onClick: () => setChanging([party]) },
          ]}
        />
      ),
    },
  ];
  const allInactive = list.selected.length > 0 && list.selected.every((party) => party.status === 'INACTIVE');

  return (
    <>
      <PageHeader
        title={words.plural}
        description={description}
        actions={
          canEdit && (
            <Button onClick={() => openForm()} leftIcon={<Plus className="h-4 w-4" />}>
              Add {kind}
            </Button>
          )
        }
      />
      <RecordList
        list={list}
        caption={words.plural}
        columns={columns}
        onOpen={(party) => router.push(href(party))}
        tabs={{ items: TABS, value: state.tab, onChange: (tab) => filter({ tab }) }}
        search="Name, phone, email, GSTIN or address"
        filters={
          <FilterPopover activeCount={Number(state.sort !== 'desc')} onReset={() => filter({ sort: 'desc' })}>
            <Select
              label="Order"
              value={state.sort}
              onChange={(event) => filter({ sort: event.target.value })}
              options={[
                { value: 'desc', label: 'Newest first' },
                { value: 'asc', label: 'Oldest first' },
              ]}
            />
          </FilterPopover>
        }
        selectable={can.manage || isCustomer}
        rowLabel={(party) => party.name}
        bulkActions={
          <>
            {isCustomer && (
              <Button size="sm" variant="outline" onClick={() => setReminding(list.selected as Customer[])} leftIcon={<MessageCircle className="h-3.5 w-3.5" />}>
                Send reminders
              </Button>
            )}
            {can.manage && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setChanging(list.selected.filter((party) => allInactive || party.status !== 'INACTIVE'))}
                leftIcon={allInactive ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
              >
                {allInactive ? 'Make active' : 'Make inactive'}
              </Button>
            )}
          </>
        }
        noMatch={state.tab === 'due' && !list.text ? 'Every account is settled' : `No matching ${kind}s`}
        empty={{
          icon: isCustomer ? <Users /> : <Truck />,
          title: `No ${kind}s yet`,
          description: isCustomer ? 'Add the people who buy on credit, or just type their name while billing.' : 'Add the businesses you buy from, and see what you owe each of them.',
          action: canEdit && <Button onClick={() => openForm()}>Add {kind}</Button>,
        }}
      />
      <PartyForm kind={kind} open={form.open} onClose={() => setForm((current) => ({ ...current, open: false }))} party={form.party} />
      <PaymentFormModal
        open={paying.open}
        onClose={() => setPaying((current) => ({ ...current, open: false }))}
        fixedType={isCustomer ? 'RECEIVED' : 'PAID'}
        {...(isCustomer ? { customer: paying.party as Customer } : { supplier: paying.party as Supplier })}
      />
      <Reminders customers={reminding} onClose={() => setReminding([])} />
      <SetActive
        targets={changing}
        active={changing[0]?.status === 'INACTIVE'}
        noun={kind}
        effect={`${changing.length === 1 ? 'They' : 'These accounts'} can no longer be chosen on new ${isCustomer ? 'sales' : 'purchases'}. Past bills and balances stay, and you can undo this at any time.`}
        run={service.update}
        onClose={() => setChanging([])}
        onDone={() => list.setSelectedIds([])}
      />
    </>
  );
}

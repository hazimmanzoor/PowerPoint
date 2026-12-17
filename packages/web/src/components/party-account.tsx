'use client';

import { useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Archive, ArchiveRestore, FileSpreadsheet, FileText, Mail, MessageCircle, MoreHorizontal, Pencil, Plus, Scale, WalletCards } from 'lucide-react';
import { AdjustBalance } from './adjust-balance';
import { PartyForm } from './party-form';
import { PaymentFormModal } from './payment-form';
import { SetActive } from './record-list';
import { Reminders } from './reminders';
import { ExportButton, ReportBar } from './report-parts';
import { BillTotal, PageHeader, PeriodPicker, QueryError, RecordLink, StatusBadge } from './shared';
import {
  Button,
  ButtonLink,
  buttonClass,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Detail,
  DropdownMenu,
  EmptyState,
  Pagination,
  Skeleton,
  Stat,
  StatGrid,
  Table,
  Tabs,
  type TableColumn,
} from './ui';
import { billStatus, paymentKind, purchaseNumber } from '@/lib/bills';
import { paymentModeLabel } from '@/lib/constants';
import { downloadCsv } from '@/lib/csv';
import { useUrlState } from '@/lib/hooks';
import { balanceOf, canRemind, entryText, PARTY, statementMessage, statementPdf, statementRows, type Party } from '@/lib/parties';
import { periodFor, type Period } from '@/lib/period';
import { useCan } from '@/lib/permissions';
import { customerService, paymentService, purchaseService, saleService, statementService, supplierService } from '@/lib/services';
import { useStore } from '@/lib/store';
import { usePdf } from '@/lib/use-pdf';
import { asNumber, cn, formatCurrency, getId, paymentNumber, round, shortDate } from '@/lib/utils';
import type { Customer, ListParams, Paginated, PartyKind, Payment, Purchase, Sale, Statement, Supplier } from '@/lib/types';

type Bill = Sale | Purchase;
type Entry = Statement['entries'][number];

const PAGE_SIZE = 20;
const serviceFor = (kind: PartyKind) => (kind === 'customer' ? customerService : supplierService);
const billsOf = (kind: PartyKind, id: string, params: ListParams): Promise<Paginated<Bill>> =>
  kind === 'customer' ? saleService.list({ customerId: id, ...params }) : purchaseService.list({ supplierId: id, ...params });

/** Everything about one customer or supplier: what is owed, the running statement, their bills and payments. */
export function PartyAccount({ kind, id }: { kind: PartyKind; id: string }) {
  const isCustomer = kind === 'customer';
  const words = PARTY[kind];
  const can = useCan();
  const [state, setState] = useUrlState({ tab: 'statement', page: '1', ...periodFor('year') });
  const [dialog, setDialog] = useState<'edit' | 'payment' | 'adjust' | null>(null);
  const [reminding, setReminding] = useState<Customer[]>([]);
  const [changing, setChanging] = useState<Party[]>([]);
  const close = () => setDialog(null);
  const page = Math.max(1, Number(state.page) || 1);
  const setPage = (next: number) => setState({ page: String(next) });

  const account = useQuery<Party>({ queryKey: [`${kind}s`, id], queryFn: () => serviceFor(kind).get(id) });
  const unpaid = useQuery({ queryKey: [words.bills, 'unpaid', id], queryFn: () => billsOf(kind, id, { hasBalance: true, sortOrder: 'asc', limit: 1 }) });

  const back = { href: words.list, label: words.plural };
  if (account.error) {
    return (
      <>
        <PageHeader back={back} title={isCustomer ? 'Customer' : 'Supplier'} />
        <Card>
          <QueryError error={account.error} onRetry={() => account.refetch()} title={`This ${kind} could not be opened`} />
        </Card>
      </>
    );
  }
  if (!account.data) {
    return (
      <div role="status" aria-label="Loading" className="space-y-6">
        <Skeleton className="h-14 w-64" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  const party = account.data;
  const active = party.status !== 'INACTIVE';
  const balance = balanceOf(party);
  const limit = isCustomer ? asNumber((party as Customer).creditLimit) : 0;
  const available = round(limit - balance);
  const contactPerson = (party as Supplier).contactPerson;
  const details = (
    [
      ['Contact person', contactPerson],
      [
        'Phone',
        party.phone && (
          <a href={`tel:${party.phone.replace(/[^\d+]/g, '')}`} className="text-link">
            {party.phone}
          </a>
        ),
      ],
      [
        'Email',
        party.email && (
          <a href={`mailto:${party.email}`} className="break-all text-link">
            {party.email}
          </a>
        ),
      ],
      ['GSTIN', party.gstin],
      ['PAN', party.pan],
      ['Address', [party.address, party.city, [party.state, party.pincode].filter(Boolean).join(' ')].filter(Boolean).join(', ')],
      ['Notes', party.notes && <span className="whitespace-pre-wrap">{party.notes}</span>],
    ] as Array<[string, ReactNode]>
  ).filter(([, value]) => value);

  return (
    <>
      <PageHeader
        back={back}
        title={party.name}
        badge={!active && <StatusBadge status="INACTIVE" />}
        description={[contactPerson, party.phone, party.city].filter(Boolean).join(' · ') || undefined}
        actions={
          <>
            {active && (isCustomer ? can.sell : can.buy) && (
              <ButtonLink href={words.newBillHref(id)} leftIcon={<Plus className="h-4 w-4" />}>
                {words.newBill}
              </ButtonLink>
            )}
            {can.finance && (
              <Button variant="secondary" onClick={() => setDialog('payment')} leftIcon={<WalletCards className="h-4 w-4" />}>
                {words.pay}
              </Button>
            )}
            {(isCustomer ? can.sell : can.finance) && (
              <Button variant="secondary" onClick={() => setDialog('edit')} leftIcon={<Pencil className="h-4 w-4" />}>
                Edit
              </Button>
            )}
            <DropdownMenu
              label="More actions"
              trigger={<MoreHorizontal className="h-4 w-4" />}
              triggerClassName={buttonClass('secondary', 'icon')}
              items={[
                { label: 'Send a reminder', icon: <MessageCircle />, hidden: !isCustomer || !canRemind(party as Customer), onClick: () => setReminding([party as Customer]) },
                { label: 'Adjust balance', icon: <Scale />, hidden: !can.manage, onClick: () => setDialog('adjust') },
                { label: active ? 'Make inactive' : 'Make active', icon: active ? <Archive /> : <ArchiveRestore />, hidden: !can.manage, onClick: () => setChanging([party]) },
              ]}
            />
          </>
        }
      />

      <StatGrid columns={isCustomer ? 3 : 2} className="mb-5 sm:mb-6">
        <Stat label={balance < 0 ? 'Paid in advance' : words.owing} value={formatCurrency(Math.abs(balance))} caption={balance ? undefined : 'All settled'} />
        <Stat
          label="Unpaid bills"
          value={unpaid.data?.total ?? '—'}
          loading={unpaid.isLoading}
          caption={unpaid.data?.items[0] && `Oldest from ${shortDate(unpaid.data.items[0].invoiceDate)}`}
        />
        {isCustomer && (
          <Stat
            label="Credit limit"
            value={limit ? formatCurrency(limit) : 'No limit'}
            caption={limit > 0 && (available < 0 ? <span className="text-danger">{formatCurrency(-available)} over the limit</span> : `${formatCurrency(available)} still available`)}
          />
        )}
      </StatGrid>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <Card className="min-w-0 overflow-hidden">
          <Tabs
            label={party.name}
            className="px-4 sm:px-5"
            value={state.tab}
            onChange={(tab) => setState({ tab, page: '1' })}
            items={[
              { value: 'statement', label: 'Statement' },
              { value: 'bills', label: words.bills },
              { value: 'payments', label: 'Payments' },
            ]}
          />
          {state.tab === 'bills' && <BillList kind={kind} id={id} page={page} onPage={setPage} />}
          {state.tab === 'payments' && <PaymentList kind={kind} id={id} page={page} onPage={setPage} />}
          {state.tab === 'statement' && <StatementView kind={kind} party={party} period={{ from: state.from, to: state.to }} onPeriod={setState} />}
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent>
            {details.length ? (
              <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
                {details.map(([label, value]) => (
                  <Detail key={label} label={label}>
                    {value}
                  </Detail>
                ))}
              </dl>
            ) : (
              <p className="text-sm leading-6 text-ink-2">No phone, address or GSTIN saved yet.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <PartyForm kind={kind} open={dialog === 'edit'} onClose={close} party={party} />
      <PaymentFormModal
        open={dialog === 'payment'}
        onClose={close}
        fixedType={isCustomer ? 'RECEIVED' : 'PAID'}
        {...(isCustomer ? { customer: party as Customer } : { supplier: party as Supplier })}
      />
      <AdjustBalance kind={kind} party={party} open={dialog === 'adjust'} onClose={close} />
      <Reminders customers={reminding} onClose={() => setReminding([])} />
      <SetActive
        targets={changing}
        active={!active}
        noun={kind}
        effect={`${party.name} can no longer be chosen on new ${isCustomer ? 'sales' : 'purchases'}. Past bills and the balance stay, and you can undo this at any time.`}
        run={serviceFor(kind).update}
        onClose={() => setChanging([])}
      />
    </>
  );
}

const signed = (amount: number) => (amount < 0 ? `−${formatCurrency(-amount)}` : formatCurrency(amount));

function StatementView({ kind, party, period, onPeriod }: { kind: PartyKind; party: Party; period: Period; onPeriod: (period: Period) => void }) {
  const words = PARTY[kind];
  const id = getId(party);
  const pdf = usePdf();
  const shop = useStore((state) => state.shop);
  const load = () => statementService.get(kind, id, { from: period.from || undefined, to: period.to || undefined });
  const query = useQuery({ queryKey: [`${kind}s`, id, 'statement', period], queryFn: load, placeholderData: keepPreviousData });
  const statement = query.data;
  const source = statementPdf(kind, party, shop, period, load);
  const message = statementMessage(party, shop);

  const columns: TableColumn<Entry>[] = [
    {
      key: 'entry',
      header: 'Particulars',
      fill: true,
      cell: (entry) => (
        <RecordLink
          href={`${entry.type === 'SALE' ? '/sales' : entry.type === 'PURCHASE' ? '/purchases' : '/payments'}/${entry.id}`}
          detail={
            <>
              <span className="md:hidden">{shortDate(entry.date)} · </span>
              {entryText(kind, entry)}
            </>
          }
        >
          {entry.reference}
        </RecordLink>
      ),
    },
    { key: 'date', header: 'Date', mobile: 'hidden', cell: (entry) => <span className="whitespace-nowrap text-ink-2">{shortDate(entry.date)}</span> },
    { key: 'debit', header: 'Billed', align: 'right', mobile: 'hidden', cell: (entry) => (entry.debit ? formatCurrency(entry.debit) : '') },
    { key: 'credit', header: words.paid, align: 'right', mobile: 'hidden', cell: (entry) => (entry.credit ? formatCurrency(entry.credit) : '') },
    {
      key: 'balance',
      header: 'Balance',
      align: 'right',
      mobile: 'value',
      cell: (entry) => (
        <>
          <span className="block font-medium md:hidden">{entry.debit ? `+${formatCurrency(entry.debit)}` : signed(-entry.credit)}</span>
          <span className="text-xs text-ink-3 md:text-sm md:font-medium md:text-ink">{signed(entry.balance)}</span>
        </>
      ),
    },
  ];

  return (
    <>
      <ReportBar
        className="border-b border-line p-3 sm:px-5 sm:py-3.5"
        action={
          <ExportButton
            loading={!!pdf.busy}
            items={[
              { label: 'PDF', icon: <FileText />, onClick: () => void pdf.download(source) },
              { label: 'Send on WhatsApp', icon: <MessageCircle />, onClick: () => void pdf.whatsapp(source, { ...message, missing: `${party.name} has no phone number yet.` }) },
              { label: 'Email', icon: <Mail />, onClick: () => void pdf.email(source, { ...message, missing: `${party.name} has no email address yet.` }) },
              {
                label: 'Spreadsheet (CSV)',
                icon: <FileSpreadsheet />,
                disabled: !statement,
                onClick: () => statement && downloadCsv(`${party.name} statement`, statementRows(kind, statement)),
              },
            ]}
          />
        }
      >
        <PeriodPicker allowAll value={period} onChange={onPeriod} />
      </ReportBar>
      {query.error ? (
        <QueryError error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <>
          {statement && (
            <dl className={cn('grid grid-cols-2 gap-px border-b border-line bg-line transition-opacity sm:grid-cols-4', query.isPlaceholderData && 'opacity-60')}>
              {(
                [
                  ['Opening balance', statement.openingBalance],
                  ['Billed', statement.totalDebit],
                  [words.paid, statement.totalCredit],
                  ['Closing balance', statement.closingBalance],
                ] as const
              ).map(([label, amount]) => (
                <div key={label} className="bg-surface px-4 py-3 sm:px-5">
                  <dt className="text-xs text-ink-3">{label}</dt>
                  <dd className="mt-0.5 text-sm font-semibold tabular-nums">{signed(amount)}</dd>
                </div>
              ))}
            </dl>
          )}
          <Table
            caption="Statement"
            columns={columns}
            // Newest first on screen. The PDF and spreadsheet start from the oldest, like a paper ledger.
            data={statement ? [...statement.entries].reverse() : []}
            keyExtractor={(entry) => entry.id}
            loading={query.isLoading}
            refreshing={query.isPlaceholderData}
            empty={<EmptyState compact title="Nothing in this period" description="Bills and payments appear here as they are saved." />}
          />
        </>
      )}
    </>
  );
}

function BillList({ kind, id, page, onPage }: { kind: PartyKind; id: string; page: number; onPage: (page: number) => void }) {
  const isCustomer = kind === 'customer';
  const router = useRouter();
  const query = useQuery({
    queryKey: [PARTY[kind].bills, 'party', id, page],
    queryFn: () => billsOf(kind, id, { page, limit: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });
  const href = (bill: Bill) => `${isCustomer ? '/sales' : '/purchases'}/${getId(bill)}`;
  const columns: TableColumn<Bill>[] = [
    {
      key: 'bill',
      header: isCustomer ? 'Invoice' : 'Bill',
      fill: true,
      cell: (bill) => (
        <RecordLink href={href(bill)} detail={<span className="md:hidden">{shortDate(bill.invoiceDate)}</span>}>
          {isCustomer ? (bill as Sale).invoiceNumber : purchaseNumber(bill as Purchase)}
        </RecordLink>
      ),
    },
    { key: 'date', header: 'Date', mobile: 'hidden', cell: (bill) => <span className="whitespace-nowrap text-ink-2">{shortDate(bill.invoiceDate)}</span> },
    { key: 'status', header: 'Status', mobile: 'hidden', cell: (bill) => <StatusBadge status={billStatus(bill)} /> },
    { key: 'total', header: 'Total', align: 'right', mobile: 'value', cell: (bill) => <BillTotal bill={bill} /> },
  ];
  if (query.error) return <QueryError error={query.error} onRetry={() => query.refetch()} />;
  return (
    <>
      <Table
        caption={PARTY[kind].bills}
        columns={columns}
        data={query.data?.items || []}
        keyExtractor={getId}
        loading={query.isLoading}
        refreshing={query.isPlaceholderData}
        onRowClick={(bill) => router.push(href(bill))}
        empty={<EmptyState compact title={isCustomer ? 'No sales yet' : 'No purchases yet'} description={isCustomer ? 'Invoices for this customer appear here.' : 'Bills from this supplier appear here.'} />}
      />
      <Pagination page={page} totalPages={query.data?.totalPages || 1} total={query.data?.total || 0} onPageChange={onPage} />
    </>
  );
}

function PaymentList({ kind, id, page, onPage }: { kind: PartyKind; id: string; page: number; onPage: (page: number) => void }) {
  const router = useRouter();
  const query = useQuery({
    queryKey: ['payments', 'party', id, page],
    queryFn: () => paymentService.list({ [`${kind}Id`]: id, page, limit: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });
  const columns: TableColumn<Payment>[] = [
    {
      key: 'payment',
      header: 'Payment',
      fill: true,
      cell: (payment) => (
        <RecordLink
          href={`/payments/${getId(payment)}`}
          detail={
            <>
              <span className="md:hidden">{shortDate(payment.paymentDate)} · </span>
              {payment.sale?.invoiceNumber || payment.purchase?.billNumber || payment.notes || 'On account'}
            </>
          }
        >
          {paymentNumber(payment)}
        </RecordLink>
      ),
    },
    { key: 'date', header: 'Date', mobile: 'hidden', cell: (payment) => <span className="whitespace-nowrap text-ink-2">{shortDate(payment.paymentDate)}</span> },
    { key: 'mode', header: 'Mode', mobile: 'hidden', cell: (payment) => <span className="whitespace-nowrap text-ink-2">{paymentModeLabel(payment.paymentMode)}</span> },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      mobile: 'value',
      cell: (payment) => (
        <>
          <span className="font-medium">{formatCurrency(payment.amount)}</span>
          <span className="block text-xs text-ink-3">{paymentKind(payment)}</span>
        </>
      ),
    },
  ];
  if (query.error) return <QueryError error={query.error} onRetry={() => query.refetch()} />;
  return (
    <>
      <Table
        caption="Payments"
        columns={columns}
        data={query.data?.items || []}
        keyExtractor={getId}
        loading={query.isLoading}
        refreshing={query.isPlaceholderData}
        onRowClick={(payment) => router.push(`/payments/${getId(payment)}`)}
        empty={<EmptyState compact title="No payments yet" description={kind === 'customer' ? 'Money received from this customer appears here.' : 'Money paid to this supplier appears here.'} />}
      />
      <Pagination page={page} totalPages={query.data?.totalPages || 1} total={query.data?.total || 0} onPageChange={onPage} />
    </>
  );
}

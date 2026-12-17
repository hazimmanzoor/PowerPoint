'use client';

import { useState } from 'react';
import { MoreHorizontal, Pencil, Plus, Trash2, Wallet } from 'lucide-react';
import { ExpenseFormModal } from '@/components/expense-form';
import { ConfirmRecords, RecordList, useRecordList } from '@/components/record-list';
import { PageHeader, PeriodPicker } from '@/components/shared';
import { Button, DropdownMenu, FilterPopover, Select, type TableColumn } from '@/components/ui';
import { EXPENSE_CATEGORIES, expenseCategoryLabel, PAYMENT_MODES, paymentModeLabel } from '@/lib/constants';
import { useNewParam } from '@/lib/hooks';
import { useCan } from '@/lib/permissions';
import { expenseService } from '@/lib/services';
import { formatCurrency, getId, plural, shortDate } from '@/lib/utils';
import type { Expense } from '@/lib/types';

export default function ExpensesPage() {
  const can = useCan();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState<Expense[]>([]);
  const openForm = (expense: Expense | null = null) => {
    if (!can.finance) return;
    setEditing(expense);
    setFormOpen(true);
  };
  useNewParam(openForm);

  const list = useRecordList<Expense, { category: string; mode: string; from: string; to: string }>({
    name: 'expenses',
    load: (params) => expenseService.list(params),
    filters: { category: '', mode: '', from: '', to: '' },
    toParams: ({ category, mode, from, to }) => ({ category: category || undefined, paymentMode: mode || undefined, from: from || undefined, to: to || undefined }),
  });
  const { state, filter } = list;

  const columns: TableColumn<Expense>[] = [
    {
      key: 'expense',
      header: 'Expense',
      fill: true,
      cell: (expense) => (
        <>
          {can.finance ? (
            <button type="button" onClick={() => openForm(expense)} className="max-w-full truncate text-left font-medium underline-offset-4 hover:underline">
              {expense.title}
            </button>
          ) : (
            <p className="truncate font-medium">{expense.title}</p>
          )}
          <p className="truncate text-13 text-ink-3">
            <span className="md:hidden">
              {expenseCategoryLabel(expense.category)} · {shortDate(expense.expenseDate)}
              {(expense.vendor || expense.reference) && ' · '}
            </span>
            {[expense.vendor, expense.reference].filter(Boolean).join(' · ')}
          </p>
        </>
      ),
    },
    { key: 'category', header: 'Category', mobile: 'hidden', cell: (expense) => <span className="whitespace-nowrap text-ink-2">{expenseCategoryLabel(expense.category)}</span> },
    { key: 'date', header: 'Date', mobile: 'hidden', cell: (expense) => <span className="whitespace-nowrap text-ink-2">{shortDate(expense.expenseDate)}</span> },
    { key: 'mode', header: 'Paid by', hideBelow: 'lg', mobile: 'hidden', cell: (expense) => <span className="whitespace-nowrap text-ink-2">{paymentModeLabel(expense.paymentMode)}</span> },
    { key: 'amount', header: 'Amount', align: 'right', mobile: 'value', cell: (expense) => <span className="font-medium">{formatCurrency(expense.amount)}</span> },
    {
      key: 'menu',
      header: '',
      cell: (expense) =>
        can.finance && (
          <DropdownMenu
            label={`Actions for ${expense.title}`}
            trigger={<MoreHorizontal className="h-4 w-4" />}
            items={[
              { label: 'Edit', icon: <Pencil />, onClick: () => openForm(expense) },
              { label: 'Delete', icon: <Trash2 />, danger: true, onClick: () => setDeleting([expense]) },
            ]}
          />
        ),
    },
  ];
  const one = deleting.length === 1 ? deleting[0] : undefined;

  return (
    <>
      <PageHeader
        title="Expenses"
        description="Rent, salaries and other running costs. They come off your profit and out of the cash book."
        actions={
          can.finance && (
            <Button onClick={() => openForm()} leftIcon={<Plus className="h-4 w-4" />}>
              Record expense
            </Button>
          )
        }
      />
      <RecordList
        list={list}
        caption="Expenses"
        columns={columns}
        onOpen={can.finance ? openForm : undefined}
        search="Description, vendor, reference or amount"
        filters={
          <>
            <PeriodPicker allowAll value={{ from: state.from, to: state.to }} onChange={({ from, to }) => filter({ from, to })} />
            <FilterPopover activeCount={Number(!!state.category) + Number(!!state.mode)} onReset={() => filter({ category: '', mode: '' })}>
              <Select label="Category" value={state.category} onChange={(event) => filter({ category: event.target.value })} options={[{ value: '', label: 'Any' }, ...EXPENSE_CATEGORIES]} />
              <Select label="Paid by" value={state.mode} onChange={(event) => filter({ mode: event.target.value })} options={[{ value: '', label: 'Any' }, ...PAYMENT_MODES]} />
            </FilterPopover>
          </>
        }
        selectable={can.finance}
        rowLabel={(expense) => expense.title}
        bulkActions={
          <Button size="sm" variant="outline" onClick={() => setDeleting(list.selected)} leftIcon={<Trash2 className="h-3.5 w-3.5" />}>
            Delete {plural(list.selected.length, 'expense')}
          </Button>
        }
        noMatch="No matching expenses"
        empty={{
          icon: <Wallet />,
          title: 'No expenses yet',
          description: 'Record rent, salaries and bills as you pay them, and your profit report stays honest.',
          action: can.finance && <Button onClick={() => openForm()}>Record expense</Button>,
        }}
      />
      <ExpenseFormModal open={formOpen} onClose={() => setFormOpen(false)} expense={editing} />
      <ConfirmRecords
        targets={deleting}
        onClose={() => setDeleting([])}
        run={(expense) => expenseService.remove(getId(expense))}
        onDone={() => list.setSelectedIds([])}
        title={one ? `Delete “${one.title}”?` : `Delete ${deleting.length} expenses?`}
        description={`${one ? `${formatCurrency(one.amount)} is` : `${formatCurrency(deleting.reduce((sum, expense) => sum + expense.amount, 0))} in all is`} taken out of your cash book and profit report. This cannot be undone.`}
        confirmLabel={one ? 'Delete expense' : 'Delete expenses'}
        success={(count) => (count === 1 ? 'Expense deleted' : `${count} expenses deleted`)}
        failure="Some expenses were not deleted"
      />
    </>
  );
}

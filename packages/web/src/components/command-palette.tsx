'use client';

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { CornerDownLeft, Loader2, Package, Plus, ReceiptText, Search, ShoppingBag, Truck, Users, Wallet, WalletCards } from 'lucide-react';
import { Modal } from './ui';
import { allowedGroups, SETTINGS_NAV } from './navigation';
import { useDebouncedValue } from '@/lib/hooks';
import { useCan, type Permission } from '@/lib/permissions';
import { customerService, expenseService, itemService, paymentService, purchaseService, saleService, supplierService } from '@/lib/services';
import { cn, formatCurrency, formatDate, formatNumber, getId, matchesSearch } from '@/lib/utils';
import type { ListParams } from '@/lib/types';

interface Result {
  id: string;
  group: string;
  title: string;
  detail?: string;
  href: string;
  icon: ReactNode;
}

const ACTIONS: Array<{ title: string; href: string; permission: Permission }> = [
  { title: 'New sale', href: '/sales/new', permission: 'sell' },
  { title: 'New sales order', href: '/sales-orders/new', permission: 'sell' },
  { title: 'New purchase', href: '/purchases/new', permission: 'buy' },
  { title: 'New purchase order', href: '/purchase-orders/new', permission: 'buy' },
  { title: 'Add item', href: '/items/new', permission: 'manage' },
];

/** Searches the kinds of records this person can open. One slow or refused list doesn't hide the others. */
async function searchRecords(search: string, can: Record<Permission, boolean>): Promise<Result[]> {
  const params: ListParams = { page: 1, limit: 4, search };
  const sources: Array<Promise<Result[]> | false> = [
    itemService.list(params).then(({ items }) =>
      items.map((item) => ({
        id: `item-${getId(item)}`,
        group: 'Items',
        title: item.name,
        detail: [item.sku, `${formatNumber(item.stock)} ${item.unit} in stock`, formatCurrency(item.sellingPrice)].filter(Boolean).join(' · '),
        href: can.manage ? `/items/${getId(item)}/edit` : `/items?search=${encodeURIComponent(item.name)}`,
        icon: <Package />,
      })),
    ),
    customerService.list(params).then(({ items }) =>
      items.map((customer) => ({
        id: `customer-${getId(customer)}`,
        group: 'Customers',
        title: customer.name,
        detail: customer.phone || customer.email,
        href: `/customers/${getId(customer)}`,
        icon: <Users />,
      })),
    ),
    can.sell &&
      saleService.list(params).then(({ items }) =>
        items.map((sale) => ({
          id: `sale-${getId(sale)}`,
          group: 'Sales',
          title: sale.invoiceNumber,
          detail: `${sale.customer?.name || sale.customerName || 'Walk-in customer'} · ${formatCurrency(sale.grandTotal)} · ${formatDate(sale.invoiceDate)}`,
          href: `/sales/${getId(sale)}`,
          icon: <ReceiptText />,
        })),
      ),
    can.buy &&
      purchaseService.list(params).then(({ items }) =>
        items.map((purchase) => ({
          id: `purchase-${getId(purchase)}`,
          group: 'Purchases',
          title: purchase.supplierInvoiceNumber || purchase.billNumber,
          detail: `${purchase.supplier?.name || 'Supplier'} · ${formatCurrency(purchase.grandTotal)} · ${formatDate(purchase.invoiceDate)}`,
          href: `/purchases/${getId(purchase)}`,
          icon: <ShoppingBag />,
        })),
      ),
    can.finance &&
      supplierService.list(params).then(({ items }) =>
        items.map((supplier) => ({
          id: `supplier-${getId(supplier)}`,
          group: 'Suppliers',
          title: supplier.name,
          detail: supplier.phone || supplier.email,
          href: `/suppliers/${getId(supplier)}`,
          icon: <Truck />,
        })),
      ),
    can.finance &&
      paymentService.list(params).then(({ items }) =>
        items.map((payment) => ({
          id: `payment-${getId(payment)}`,
          group: 'Payments',
          title: payment.paymentNumber || 'Payment',
          detail: `${payment.customer?.name || payment.supplier?.name || 'Payment'} · ${formatCurrency(payment.amount)}`,
          href: `/payments/${getId(payment)}`,
          icon: <WalletCards />,
        })),
      ),
    can.finance &&
      expenseService.list(params).then(({ items }) =>
        items.map((expense) => ({
          id: `expense-${getId(expense)}`,
          group: 'Expenses',
          title: expense.title,
          detail: `${formatCurrency(expense.amount)} · ${formatDate(expense.expenseDate)}`,
          href: `/expenses?search=${encodeURIComponent(expense.title)}`,
          icon: <Wallet />,
        })),
      ),
  ];
  const settled = await Promise.allSettled(sources.filter((source): source is Promise<Result[]> => !!source));
  const found = settled.filter((result) => result.status === 'fulfilled');
  if (!found.length) throw (settled[0] as PromiseRejectedResult).reason;
  return found.flatMap((result) => result.value);
}

/** Records, pages and common actions in one place. Opens with Ctrl K or ⌘ K. */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Search" hideHeader align="top" size="md">
      <PaletteBody onClose={onClose} />
    </Modal>
  );
}

function PaletteBody({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const can = useCan();
  const listId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const [text, setText] = useState('');
  const [activeId, setActiveId] = useState('');
  const term = text.trim();
  const search = useDebouncedValue(term, 220);
  const records = useQuery({
    queryKey: ['search', search],
    queryFn: () => searchRecords(search, can),
    enabled: search.length >= 2,
    staleTime: 15_000,
  });

  const results = useMemo(() => {
    const actions: Result[] = ACTIONS.filter((action) => can[action.permission] && matchesSearch([action.title], term)).map((action) => ({
      id: action.href,
      group: 'Create',
      title: action.title,
      href: action.href,
      icon: <Plus />,
    }));
    const pages: Result[] = [...allowedGroups(can).flatMap((group) => group.items), ...(can[SETTINGS_NAV.permission] ? [SETTINGS_NAV] : [])]
      .filter((item) => matchesSearch([`${item.label} ${item.hint}`], term))
      .map((item) => ({ id: item.href, group: 'Go to', title: item.label, detail: item.hint, href: item.href, icon: <item.icon /> }));
    const found = term.length >= 2 ? records.data || [] : [];
    return term ? [...found, ...actions, ...pages] : [...actions, ...pages];
  }, [can, records.data, term]);

  const searching = term.length >= 2 && (search !== term || records.isFetching);
  const activeIndex = Math.max(0, results.findIndex((result) => result.id === activeId));
  const active = results[activeIndex];

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active?.id]);

  const open = (result?: Result) => {
    if (!result) return;
    onClose();
    router.push(result.href);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      open(active);
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && results.length) {
      event.preventDefault();
      setActiveId(results[(activeIndex + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length].id);
    }
  };

  return (
    <div className="flex max-h-[70dvh] flex-col">
      <div className="flex shrink-0 items-center gap-3 border-b border-line px-4 sm:px-5">
        {searching ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-ink-3" aria-hidden="true" />
        ) : (
          <Search className="h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
        )}
        <input
          autoFocus
          type="text"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setActiveId('');
          }}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={active ? `${listId}-${active.id}` : undefined}
          aria-label="Search bills, items, customers and pages"
          placeholder="Search bills, items, customers…"
          autoComplete="off"
          spellCheck={false}
          className="h-14 min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-3 focus-visible:outline-none"
        />
        <kbd className="hidden rounded-sm border border-line-strong px-1.5 py-0.5 font-sans text-2xs text-ink-3 sm:block">Esc</kbd>
        <button type="button" onClick={onClose} className="rounded px-1 py-2 text-13 font-medium text-ink-2 sm:hidden">
          Cancel
        </button>
      </div>
      <div ref={listRef} id={listId} role="listbox" aria-label="Results" className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
        {records.isError && term.length >= 2 && <p className="px-3 py-2 text-13 text-danger">Records could not be searched. Check your connection.</p>}
        {results.map((result, index) => {
          const selected = result.id === active?.id;
          return (
            <div key={result.id}>
              {result.group !== results[index - 1]?.group && (
                <p className="eyebrow px-3 pb-1.5 pt-3" aria-hidden="true">
                  {result.group}
                </p>
              )}
              <div
                id={`${listId}-${result.id}`}
                role="option"
                aria-selected={selected}
                onPointerMove={() => !selected && setActiveId(result.id)}
                onClick={() => open(result)}
                className={cn(
                  'flex cursor-pointer items-center gap-3 rounded px-3 py-2.5 [&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0 [&>svg]:text-ink-3',
                  selected && 'bg-hover',
                )}
              >
                {result.icon}
                <span className="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-3">
                  <span className="block truncate text-sm font-medium text-ink sm:shrink-0">{result.title}</span>
                  {result.detail && <span className="block truncate text-13 text-ink-3">{result.detail}</span>}
                </span>
                {selected && <CornerDownLeft className="hidden sm:block" aria-hidden="true" />}
              </div>
            </div>
          );
        })}
        {!results.length && <p className="px-3 py-10 text-center text-sm text-ink-3">{searching ? 'Searching…' : `Nothing matches “${term}”.`}</p>}
      </div>
    </div>
  );
}

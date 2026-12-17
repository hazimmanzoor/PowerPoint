'use client';

import { ReactNode, useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { ConfirmDialog, QueryError, SearchInput, Toolbar } from './shared';
import { BulkActionBar, Button, Card, EmptyState, Pagination, Table, Tabs, type TableColumn } from './ui';
import { getErrorMessage } from '@/lib/errors';
import { useRefreshData, useSearchText, useUrlState } from '@/lib/hooks';
import { useStore } from '@/lib/store';
import { getId, plural } from '@/lib/utils';
import type { Entity, EntityStatus, ListParams, Paginated } from '@/lib/types';

const PAGE_SIZE = 20;
type ListState<F> = F & { search: string; page: string };

/**
 * Search, filters, paging and selection for a list of records. All of it except the selection lives in the
 * address bar, so Back, refresh and shared links land on the same rows.
 */
export function useRecordList<T extends Entity, F extends Record<string, string>>({
  name,
  load,
  filters,
  toParams,
}: {
  name: string;
  load: (params: ListParams) => Promise<Paginated<T>>;
  /** Every filter with its default value. */
  filters: F;
  toParams: (filters: ListState<F>) => ListParams;
}) {
  const [state, setState] = useUrlState({ search: '', page: '1', ...filters } as ListState<F>);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  /** A changed filter starts again at page one, with nothing selected. */
  const filter = (patch: Partial<F>) => {
    setState({ page: '1', ...patch } as Partial<ListState<F>>);
    setSelectedIds([]);
  };
  const [text, setText] = useSearchText(state.search, (search) => filter({ search } as unknown as Partial<F>));

  const page = Math.max(1, Math.floor(Number(state.page)) || 1);
  const params: ListParams = { page, limit: PAGE_SIZE, search: state.search || undefined, ...toParams(state) };
  const query = useQuery({ queryKey: [name, params], queryFn: () => load(params), placeholderData: keepPreviousData });
  const rows = query.data?.items || [];
  const totalPages = query.data?.totalPages || 1;

  const setPage = (next: number) => {
    setState({ page: String(next) } as Partial<ListState<F>>);
    setSelectedIds([]);
    window.scrollTo({ top: 0 });
  };
  // Removing the last record on the last page would otherwise leave an empty page behind.
  const pastEnd = !!query.data && !query.isPlaceholderData && page > totalPages;
  useEffect(() => {
    if (pastEnd) setState({ page: String(totalPages) } as Partial<ListState<F>>);
  }, [pastEnd, totalPages, setState]);

  return {
    state,
    filter,
    text,
    setText,
    page,
    setPage,
    query,
    rows,
    total: query.data?.total || 0,
    totalPages,
    selectedIds,
    setSelectedIds,
    selected: rows.filter((row) => selectedIds.includes(getId(row))),
    isFiltered: !!state.search || Object.entries(filters).some(([key, value]) => (state as Record<string, string>)[key] !== value),
    clear: () => filter({ search: '', ...filters } as unknown as Partial<F>),
  };
}
type RecordListState<T extends Entity> = Omit<ReturnType<typeof useRecordList<T, Record<string, string>>>, 'filter' | 'state'>;

/** The card around every list: tabs, search, filters, rows and pages. */
export function RecordList<T extends Entity>({
  list,
  caption,
  columns,
  onOpen,
  tabs,
  search,
  filters,
  selectable = false,
  rowLabel,
  bulkActions,
  empty,
  noMatch,
}: {
  list: RecordListState<T>;
  caption: string;
  columns: TableColumn<T>[];
  onOpen?: (row: T) => void;
  tabs?: { items: Array<{ value: string; label: string; count?: number }>; value: string; onChange: (value: string) => void };
  /** What the search box looks through. */
  search: string;
  filters?: ReactNode;
  selectable?: boolean;
  rowLabel?: (row: T) => string;
  bulkActions?: ReactNode;
  /** Shown when there is nothing to list at all. */
  empty: { icon?: ReactNode; title: string; description: ReactNode; action?: ReactNode };
  /** Title when the search or filters leave nothing. */
  noMatch: string;
}) {
  const { query } = list;
  return (
    <Card className="overflow-hidden">
      {tabs && <Tabs {...tabs} label={caption} className="px-4 sm:px-5" />}
      <Toolbar>
        <SearchInput value={list.text} onChange={list.setText} placeholder={search} className="min-w-0 flex-1 basis-40 sm:max-w-md" />
        {filters && <div className="flex min-w-0 flex-wrap items-center gap-2 sm:ml-auto">{filters}</div>}
      </Toolbar>
      <BulkActionBar count={selectable ? list.selectedIds.length : 0} onClear={() => list.setSelectedIds([])}>
        {bulkActions}
      </BulkActionBar>
      {query.error ? (
        <QueryError error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <>
          <Table
            caption={caption}
            columns={columns}
            data={list.rows}
            keyExtractor={getId}
            loading={query.isLoading}
            refreshing={query.isPlaceholderData}
            onRowClick={onOpen}
            rowLabel={rowLabel}
            selectedKeys={selectable ? list.selectedIds : undefined}
            onSelectionChange={selectable ? list.setSelectedIds : undefined}
            empty={
              list.isFiltered ? (
                <EmptyState
                  title={noMatch}
                  description={list.text && 'Try other words, or clear the search.'}
                  action={
                    <Button size="sm" variant="secondary" onClick={list.clear}>
                      Show all
                    </Button>
                  }
                />
              ) : (
                <EmptyState {...empty} />
              )
            }
          />
          <Pagination page={list.page} totalPages={list.totalPages} total={list.total} limit={PAGE_SIZE} onPageChange={list.setPage} />
        </>
      )}
    </Card>
  );
}

/** Asks first, then acts on one record or many, and says how many worked. Open while `targets` has records. */
export function ConfirmRecords<T extends Entity>({
  targets,
  onClose,
  run,
  onDone,
  title,
  description,
  confirmLabel,
  success,
  failure,
  danger = true,
}: {
  targets: T[];
  onClose: () => void;
  run: (record: T) => Promise<unknown>;
  onDone?: () => void;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  /** What happened, for example "Invoice cancelled". */
  success: (count: number) => string;
  failure: string;
  danger?: boolean;
}) {
  const notify = useStore((state) => state.notify);
  const refresh = useRefreshData();
  const action = useMutation({
    mutationFn: async (records: T[]) => {
      const errors: unknown[] = [];
      // One at a time: these records often share a customer or an item, and parallel changes would collide.
      for (const record of records) {
        try {
          await run(record);
        } catch (error) {
          errors.push(error);
        }
      }
      return { done: records.length - errors.length, errors };
    },
    onSuccess: ({ done, errors }) => {
      if (!errors.length) notify({ title: success(done), type: 'success' });
      else {
        const reason = getErrorMessage(errors[0]);
        notify({ title: failure, message: done ? `${done} done, ${errors.length} not. ${reason}` : reason, type: done ? 'warning' : 'error' });
      }
      onClose();
      onDone?.();
      void refresh();
    },
  });
  // The dialog fades out after closing. Keep its words until then.
  const [shown, setShown] = useState({ title, description, confirmLabel });
  useEffect(() => {
    if (targets.length) setShown({ title, description, confirmLabel });
    // Only a new set of records changes the wording.
  }, [targets]);
  const words = targets.length ? { title, description, confirmLabel } : shown;
  return <ConfirmDialog open={targets.length > 0} onClose={onClose} onConfirm={() => action.mutate(targets)} loading={action.isPending} danger={danger} {...words} />;
}

/** Items, customers and suppliers are never deleted, because old bills need them. They are set aside, and can come back. */
export function SetActive<T extends Entity & { name: string }>({
  targets,
  active,
  noun,
  effect,
  run,
  onClose,
  onDone,
}: {
  targets: T[];
  active: boolean;
  noun: string;
  /** What setting it aside means for the shop. */
  effect: string;
  run: (id: string, change: { status: EntityStatus }) => Promise<unknown>;
  onClose: () => void;
  onDone?: () => void;
}) {
  const word = active ? 'active' : 'inactive';
  const one = targets.length === 1;
  return (
    <ConfirmRecords
      danger={false}
      targets={targets}
      onClose={onClose}
      onDone={onDone}
      run={(record) => run(getId(record), { status: active ? 'ACTIVE' : 'INACTIVE' })}
      title={`Make ${one ? targets[0].name : plural(targets.length, noun)} ${word}?`}
      description={active ? `${one ? 'It' : 'They'} can be used on new bills again.` : effect}
      confirmLabel={`Make ${word}`}
      success={(count) => `${count === 1 && one ? targets[0].name : plural(count, noun)} ${count === 1 ? 'is' : 'are'} now ${word}`}
      failure={`Some ${noun}s were not changed`}
    />
  );
}

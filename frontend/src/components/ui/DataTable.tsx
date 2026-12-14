import {
  Cell,
  ColumnDef,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  SortingState,
  useReactTable,
} from '@tanstack/react-table';
import { ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';

// flexRender treats render functions as component types, so inline column definitions (new
// function identity each render) remount cell DOM and break focus in cell inputs.
function renderCell<T extends object>(cell: Cell<T, unknown>): ReactNode {
  const Comp = cell.column.columnDef.cell;
  if (typeof Comp === 'function') {
    return Comp(cell.getContext());
  }
  return flexRender(Comp, cell.getContext());
}

export interface DataTableProps<T extends object> {
  data: T[];
  columns: ColumnDef<T, unknown>[];
  total: number;
  page: number;
  pageSize: number;
  loading?: boolean;
  onPageChange: (page: number) => void;
  onRowClick?: (row: T) => void;
}

export function DataTable<T extends object>({
  data,
  columns,
  total,
  page,
  pageSize,
  loading = false,
  onPageChange,
  onRowClick,
}: DataTableProps<T>) {
  const { t } = useTranslation();
  const [sorting, setSorting] = useState<SortingState>([]);

  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    manualPagination: true,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  });

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  if (loading) {
    return (
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 space-y-2 shadow-[var(--shadow-sm)]">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-10 rounded-xl kf-skeleton"
            style={{ animationDelay: `${i * 90}ms` }}
          />
        ))}
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--line-strong)] bg-[var(--surface)] p-12 text-center text-sm text-[var(--sumi-soft)] kf-fade-in">
        {t('common.empty')}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] overflow-hidden shadow-[var(--shadow-sm)]">
      {/* Desktop Table */}
      <div className="hidden sm:block overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="border-b border-[var(--line)] bg-[var(--washi)]/70">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((header) => (
                  <th key={header.id} className="px-4 py-3.5 font-bold text-[11px] uppercase tracking-wider text-[var(--sumi-soft)]">
                    {header.isPlaceholder ? null : (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 hover:text-[var(--ai)] transition-colors cursor-pointer"
                        onClick={header.column.getToggleSortingHandler()}
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {header.column.getCanSort() && <ArrowUpDown className="w-3.5 h-3.5 opacity-50" />}
                      </button>
                    )}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-[var(--line)]">
            {table.getRowModel().rows.map((row, rowIndex) => (
              <tr
                key={row.id}
                onClick={() => onRowClick?.(row.original)}
                style={{ animationDelay: `${Math.min(rowIndex * 30, 300)}ms` }}
                className={`kf-row-in transition-colors ${
                  onRowClick ? 'cursor-pointer hover:bg-[var(--ai-tint)]/60' : 'hover:bg-[var(--surface-soft)]'
                }`}
              >
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id} className="px-4 py-3.5 whitespace-nowrap">
                    {renderCell(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Card List (<640px) */}
      <div className="sm:hidden divide-y divide-[var(--line)]">
        {table.getRowModel().rows.map((row, rowIndex) => (
          <div
            key={row.id}
            onClick={() => onRowClick?.(row.original)}
            style={{ animationDelay: `${Math.min(rowIndex * 30, 300)}ms` }}
            className="kf-row-in p-4 space-y-1.5"
          >
            {row.getVisibleCells().map((cell) => (
              <div key={cell.id} className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[var(--sumi-soft)] font-semibold">
                  {typeof cell.column.columnDef.header === 'string' ? cell.column.columnDef.header : cell.column.id}
                </span>
                <span className="font-medium text-right">
                  {renderCell(cell)}
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>

      {/* Pagination Footer */}
      <div className="flex items-center justify-between px-4 py-3 border-t border-[var(--line)] bg-[var(--surface-soft)] text-xs">
        <span className="text-[var(--sumi-soft)] font-semibold tabular-nums">
          {t('common.pageOf', { page, totalPages, total })}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            aria-label={t('common.previousPage')}
            className="p-1.5 rounded-lg border border-[var(--line)] text-[var(--sumi-soft)] hover:text-[var(--ai)] hover:border-[var(--ai)]/40 hover:scale-105 active:scale-95 disabled:opacity-35 disabled:hover:scale-100 transition-all cursor-pointer disabled:cursor-default"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            aria-label={t('common.nextPage')}
            className="p-1.5 rounded-lg border border-[var(--line)] text-[var(--sumi-soft)] hover:text-[var(--ai)] hover:border-[var(--ai)]/40 hover:scale-105 active:scale-95 disabled:opacity-35 disabled:hover:scale-100 transition-all cursor-pointer disabled:cursor-default"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

import React, { Fragment, isValidElement, useMemo } from 'react';
import { SortableHeader, type SortDirection } from '../../../features/shared/SortableHeader';
export type { SortDirection };
import { Pagination } from '../../../features/shared/Pagination';
import { EmptyState, InlineError } from '../../../features/shared/FeatureStates';
import { TableSkeleton } from '../skeleton';
import { cn } from '../../../lib/utils';

export interface ColumnDef<T> {
  key: string;
  header: React.ReactNode;
  /**
   * Tailwind width class for colgroup (e.g., 'w-[4%]', 'w-[24%]', 'w-16', 'w-32')
   */
  width?: string;
  align?: 'left' | 'center' | 'right';
  sortable?: boolean;
  sortKey?: string;
  cell: (item: T, index: number, startIndex: number) => React.ReactNode;
  headerClassName?: string;
  cellClassName?: string;
}

export interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T>[];
  keyExtractor: (item: T, index: number) => string | number;

  // Sorting
  sortKey?: string;
  sortDirection?: SortDirection;
  onSort?: (field: string) => void;

  // Pagination
  page?: number;
  pageSize?: number;
  total?: number;
  onPageChange?: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  pageSizeOptions?: number[];
  paginationLabel?: string;

  // State Overlays
  isLoading?: boolean;
  skeletonRows?: number;
  error?: string | null;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: { label: string; onClick: () => void };

  // Row Interactions & Styling
  onRowClick?: (item: T, index: number) => void;
  rowClassName?: string | ((item: T, index: number) => string);
  showSrNo?: boolean;
  srNoHeader?: string;
  srNoWidth?: string;
  minWidth?: string;
  scrollWrapperClassName?: string;
  className?: string;
  tableClassName?: string;
  caption?: string;
  footer?: React.ReactNode;
  containerFooter?: React.ReactNode;
  verticalAlign?: 'top' | 'middle';
  /**
   * Layout presentation on mobile screens (< sm breakpoint).
   * 'scroll' (default): renders standard table with horizontal overflow scrolling.
   * 'cards': renders fluid, accessible cards with clear field-value pairs and dedicated action bar.
   */
  mobileLayout?: 'cards' | 'scroll';
}

export function DataTable<T>({
  data,
  columns,
  keyExtractor,
  sortKey,
  sortDirection = 'asc',
  onSort,
  page = 1,
  pageSize = 10,
  total,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50],
  paginationLabel = 'records',
  isLoading = false,
  skeletonRows,
  error = null,
  onRetry,
  emptyTitle = 'No records found',
  emptyDescription,
  emptyAction,
  onRowClick,
  rowClassName,
  showSrNo = true,
  srNoHeader = 'Sr. No',
  srNoWidth = 'w-16',
  minWidth = 'min-w-[1000px]',
  scrollWrapperClassName,
  className,
  tableClassName,
  caption,
  footer,
  containerFooter,
  verticalAlign = 'middle',
  mobileLayout = 'scroll',
}: DataTableProps<T>) {
  const safePageSize = Math.max(1, pageSize || 10);
  const safePage = Math.max(1, page || 1);
  const startIndex = (safePage - 1) * safePageSize;
  const resolvedTotal = total !== undefined ? total : data.length;

  // Separate sortable columns for mobile sort selector
  const sortableColumns = useMemo(
    () => columns.filter((col) => col.sortable),
    [columns]
  );

  // Guarantee that every table has a safe minimum width so columns never squish or overlap horizontally on mobile.
  const resolvedMinWidth = useMemo(() => {
    const trimmed = (minWidth || '').trim();
    if (!trimmed || trimmed === 'w-full') {
      return 'w-full min-w-[950px]';
    }
    const hasBaseMinWidth = /(?:^|\s)min-w-\[?[a-zA-Z0-9]+\]?/.test(trimmed);
    if (!hasBaseMinWidth) {
      return cn('w-full min-w-[950px]', trimmed);
    }
    if (!trimmed.includes('w-full')) {
      return cn('w-full', trimmed);
    }
    return trimmed;
  }, [minWidth]);

  const parsedMinWidth = useMemo(() => {
    if (!minWidth) return '950px';
    const match = minWidth.match(/min-w-\[(\d+px)\]/);
    if (match) return match[1];
    if (minWidth.includes('px')) {
      const numMatch = minWidth.match(/\d+px/);
      if (numMatch) return numMatch[0];
    }
    return '950px';
  }, [minWidth]);

  // Group action columns vs standard content columns for card view
  const { contentColumns, actionColumns } = useMemo(() => {
    const content: ColumnDef<T>[] = [];
    const action: ColumnDef<T>[] = [];
    for (const col of columns) {
      const keyLower = col.key.toLowerCase();
      const headerStr = typeof col.header === 'string' ? col.header.toLowerCase() : '';
      if (keyLower === 'action' || keyLower === 'actions' || headerStr.includes('action')) {
        action.push(col);
      } else {
        content.push(col);
      }
    }
    return { contentColumns: content, actionColumns: action };
  }, [columns]);

  // Check whether footer should be rendered inside <tfoot> (as <tr> elements)
  // or outside <table> as a container-level footer (e.g. action buttons, summary cards).
  // HTML strictly requires direct children of <tfoot> to be <tr> elements.
  const isTableRowFooter = useMemo(() => {
    if (!footer) return false;

    const checkIsRowLike = (node: React.ReactNode): boolean => {
      if (!node) return false;
      const elements = React.Children.toArray(node);
      if (elements.length === 0) return false;

      return elements.every((child) => {
        if (!isValidElement(child)) return false;
        const type = child.type;
        if (typeof type === 'string') {
          const t = type.toLowerCase();
          return t === 'tr' || t === 'tfoot';
        }
        if (
          type === Fragment ||
          type === React.Fragment ||
          (typeof type === 'symbol' && String(type).includes('react.fragment'))
        ) {
          const innerChildren = (child.props as { children?: React.ReactNode })?.children;
          return checkIsRowLike(innerChildren);
        }
        return false;
      });
    };

    return checkIsRowLike(footer);
  }, [footer]);

  if (isLoading) {
    const colsCount = columns.length + (showSrNo ? 1 : 0);
    const rowsCount = skeletonRows || Math.min(safePageSize, 8);
    return (
      <div className={cn("overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm", className)}>
        <TableSkeleton rows={rowsCount} cols={colsCount} />
      </div>
    );
  }

  if (error) {
    return (
      <div className={cn("rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm", className)}>
        <InlineError message={error} onRetry={onRetry} />
      </div>
    );
  }

  if (!data || data.length === 0) {
    return (
      <div className={cn("rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden", className)}>
        <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm",
        className
      )}
    >
      {/* 1. Mobile Card View (< sm screens, when mobileLayout === 'cards') */}
      {mobileLayout === 'cards' && (
        <div className="block sm:hidden divide-y divide-slate-100 bg-white">
          {/* Mobile Sort Selector Toolbar */}
          {sortableColumns.length > 0 && onSort && (
            <div className="flex items-center justify-between px-3.5 py-2.5 bg-slate-50/90 border-b border-slate-200 text-xs">
              <label htmlFor="mobile-table-sort" className="font-extrabold text-[10px] uppercase tracking-wider text-slate-700">
                Sort by:
              </label>
              <div className="flex items-center gap-2">
                <select
                  id="mobile-table-sort"
                  value={sortKey || ''}
                  onChange={(e) => onSort(e.target.value)}
                  className="h-9 min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 outline-none focus:border-[#12335f] focus:ring-1 focus:ring-[#12335f]"
                >
                  {sortableColumns.map((col) => (
                    <option key={col.sortKey || col.key} value={col.sortKey || col.key}>
                      {typeof col.header === 'string' ? col.header : col.key}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => sortKey && onSort(sortKey)}
                  className="h-10 w-10 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 transition active:scale-95"
                  title="Toggle sort direction"
                  aria-label={`Sorted ${sortDirection === 'asc' ? 'ascending' : 'descending'}. Toggle sort direction.`}
                >
                  <span className="text-sm font-black">{sortDirection === 'asc' ? '↑' : '↓'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Cards List */}
          <div className="divide-y divide-slate-100">
            {data.map((item, index) => {
              const rowIndex = startIndex + index + 1;
              const rowKey = keyExtractor(item, index);
              const customRowClass =
                typeof rowClassName === 'function'
                  ? rowClassName(item, index)
                  : rowClassName;

              return (
                <div
                  key={rowKey}
                  onClick={() => onRowClick?.(item, index)}
                  onKeyDown={(e) => {
                    if (onRowClick && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      onRowClick(item, index);
                    }
                  }}
                  tabIndex={onRowClick ? 0 : undefined}
                  role={onRowClick ? 'button' : undefined}
                  className={cn(
                    "p-4 transition-colors hover:bg-slate-50/75 active:bg-slate-100/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f] focus-visible:ring-inset space-y-2.5",
                    onRowClick && "cursor-pointer",
                    customRowClass
                  )}
                >
                  {/* Top Bar with Row Index / Sr No */}
                  {showSrNo && (
                    <div className="flex items-center justify-between pb-1.5 border-b border-slate-100/80">
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-600">
                        {srNoHeader}
                      </span>
                      <span className="font-mono text-xs font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                        #{String(rowIndex).padStart(2, '0')}
                      </span>
                    </div>
                  )}

                  {/* Field-Value Rows */}
                  <div className="space-y-2">
                    {contentColumns.map((col) => {
                      const headerText = typeof col.header === 'string' ? col.header : col.key;
                      return (
                        <div key={col.key} className="flex items-start justify-between gap-3 text-xs">
                          <span className="font-black text-[10px] uppercase tracking-wider text-slate-600 shrink-0 mt-0.5 max-w-[42%] break-words">
                            {headerText}
                          </span>
                          <div
                            className={cn(
                              "flex-1 min-w-0 text-right font-semibold text-slate-800 break-words flex flex-col items-end justify-start",
                              col.cellClassName
                            )}
                          >
                            {col.cell(item, index, startIndex)}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Actions Row (if any action column exists) */}
                  {actionColumns.length > 0 && (
                    <div className="pt-2.5 mt-1 border-t border-slate-100 flex items-center justify-end gap-3">
                      {actionColumns.map((col) => (
                        <div key={col.key} className="w-full flex items-center justify-end">
                          {col.cell(item, index, startIndex)}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Mobile Horizontal Scroll Indicator Prompt */}
      {mobileLayout === 'scroll' && (
        <div className="sm:hidden flex items-center justify-between px-3.5 py-1.5 bg-slate-50/95 border-b border-slate-200/80 text-[10px] font-black uppercase tracking-wider text-slate-700 select-none">
          <span className="truncate max-w-[55%]">{caption || (resolvedTotal ? `${resolvedTotal} ${paginationLabel}` : paginationLabel)}</span>
          <span className="flex items-center gap-1 text-[#12335f] shrink-0 font-extrabold">
            <span>Scroll table</span>
            <span aria-hidden="true" className="text-xs">↔</span>
          </span>
        </div>
      )}

      {/* 2. Desktop Table View (>= sm screens or when mobileLayout === 'scroll') */}
      <div
        tabIndex={0}
        role="region"
        aria-label={caption || `${paginationLabel} table, horizontally scrollable`}
        className={cn(
          "w-full max-w-full overflow-x-auto overscroll-x-contain touch-pan-x focus:outline-none focus:ring-1 focus:ring-[#12335f]/20",
          mobileLayout === 'cards' ? "hidden sm:block" : "block",
          scrollWrapperClassName
        )}
      >
        <table
          style={{ minWidth: parsedMinWidth }}
          className={cn(
            "w-full border-collapse text-left text-xs table-fixed",
            resolvedMinWidth,
            tableClassName
          )}
        >
          {caption && <caption className="sr-only">{caption}</caption>}
          {/* Colgroup enforces fixed percentage proportions across headers and rows */}
          <colgroup>
            {showSrNo && <col className={srNoWidth} />}
            {columns.map((col) => (
              <col key={col.key} className={col.width || ''} />
            ))}
          </colgroup>

          {/* Table Header */}
          <thead>
            <tr className="border-b border-slate-200/90 bg-slate-100/90 shadow-3xs">
              {showSrNo && (
                <th
                  scope="col"
                  className={cn(
                    "py-3 px-3 align-middle text-[11px] font-black uppercase tracking-wider text-slate-800 whitespace-nowrap min-w-[56px] select-none",
                    srNoWidth
                  )}
                >
                  <span className="inline-flex min-h-[28px] items-center">{srNoHeader}</span>
                </th>
              )}
              {columns.map((col) => {
                const headerContent = typeof col.header === 'string' ? (
                  col.sortable && onSort ? (
                    <SortableHeader
                      label={col.header}
                      field={col.sortKey || col.key}
                      activeField={sortKey}
                      direction={sortDirection}
                      onSort={onSort}
                      align={col.align || 'left'}
                    />
                  ) : (
                    <span className="inline-flex min-h-[28px] items-center">{col.header}</span>
                  )
                ) : (
                  col.header
                );

                return (
                  <th
                    key={col.key}
                    scope="col"
                    className={cn(
                      "py-3 px-3 align-middle text-[11px] font-black uppercase tracking-wider text-slate-800 whitespace-nowrap select-none",
                      col.width,
                      col.align === 'right' && 'text-right',
                      col.align === 'center' && 'text-center',
                      col.headerClassName
                    )}
                  >
                    {headerContent}
                  </th>
                );
              })}
            </tr>
          </thead>

          {/* Table Body */}
          <tbody className="divide-y divide-slate-100 font-semibold text-slate-700">
            {data.map((item, index) => {
              const rowIndex = startIndex + index + 1;
              const rowKey = keyExtractor(item, index);
              const customRowClass =
                typeof rowClassName === 'function'
                  ? rowClassName(item, index)
                  : rowClassName;

              return (
                <tr
                  key={rowKey}
                  onClick={() => onRowClick?.(item, index)}
                  onKeyDown={(e) => {
                    if (onRowClick && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      onRowClick(item, index);
                    }
                  }}
                  tabIndex={onRowClick ? 0 : undefined}
                  role={onRowClick ? 'button' : undefined}
                  className={cn(
                    "group hover:bg-slate-50/50 transition focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#12335f] focus-visible:ring-inset",
                    onRowClick && "cursor-pointer",
                    customRowClass
                  )}
                >
                  {showSrNo && (
                    <td className={cn(
                      "py-3 px-2 sm:px-2.5 font-mono text-xs text-slate-500",
                      verticalAlign === 'top' ? 'align-top pt-3.5' : 'align-middle',
                      srNoWidth
                    )}>
                      {String(rowIndex).padStart(2, '0')}
                    </td>
                  )}
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={cn(
                        "py-3 px-2 sm:px-2.5",
                        verticalAlign === 'top' ? 'align-top' : 'align-middle',
                        col.width,
                        col.align === 'right' && 'text-right',
                        col.align === 'center' && 'text-center',
                        col.cellClassName
                      )}
                    >
                      {col.cell(item, index, startIndex)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
          {isTableRowFooter && (
            <tfoot className="border-t-2 border-slate-200 bg-slate-50/80 font-bold">
              {footer}
            </tfoot>
          )}
        </table>
      </div>

      {/* Non-table-row footer or container footer (e.g. action buttons, summary cards) */}
      {((!isTableRowFooter && footer) || containerFooter) && (
        <div className="w-full">
          {!isTableRowFooter && footer}
          {containerFooter}
        </div>
      )}

      {/* Integrated Responsive Pagination Bar */}
      {onPageChange && resolvedTotal > 0 && (
        <Pagination
          page={safePage}
          pageSize={safePageSize}
          total={resolvedTotal}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
          pageSizeOptions={pageSizeOptions}
          label={paginationLabel}
        />
      )}
    </div>
  );
}

export default DataTable;

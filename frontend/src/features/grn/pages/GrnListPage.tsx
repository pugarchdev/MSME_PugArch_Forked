/**
 * GrnListPage — list of all GRNs in the user's organisation.
 *
 * Route: /grn
 */
import { useMemo, useState } from 'react';
import { CheckCircle2, ClipboardList, Clock, FileCheck2, Plus, RefreshCw, Search, XCircle, X, Calendar } from 'lucide-react';
import { Loader2 } from '@/components/ui/loader';
import { useRouter } from 'next/navigation';
import { Button } from '../../../components/ui/button';
import { DateTimePicker } from '../../../components/ui/DateTimePicker';
import { Card, CardContent } from '../../../components/ui/card';
import { cn } from '../../../lib/utils';
import { useAuth } from '../../../hooks/useAuth';
import { usePermissions } from '../../../hooks/useOrgRole';
import { EntityIdLink } from '../../shared/EntityIdLink';
import { EmptyState, InlineError } from '../../shared/FeatureStates';
import { formatDateTime, formatRelative } from '../../shared/format';
import { KpiCard } from '../../shared/KpiCard';
import { Skeleton } from '../../../components/ui/skeleton';
import { Pagination } from '../../shared/Pagination';
import { usePagination, useResponsiveViewMode } from '../../shared/hooks';
import { SortableHeader, type SortDirection } from '../../shared/SortableHeader';
import { ViewModeToggle } from '../../shared/ViewModeToggle';
import { ResponsiveFilterBar } from '../../../components/ui/ResponsiveFilterBar';
import { DataTable, type ColumnDef } from '@/components/ui/data-table';
import { useGrns } from '../hooks';
import type { GrnDto, GrnStatus } from '../api';
import { GrnCreateModal } from '../components/GrnCreateModal';

import { useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';

function DateFilterPopover({ 
    receivedFrom, setReceivedFrom, 
    receivedTo, setReceivedTo, 
    updatedFrom, setUpdatedFrom, 
    updatedTo, setUpdatedTo,
    activeCount, clearDates
}: any) {
    const [isOpen, setIsOpen] = useState(false);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const [position, setPosition] = useState({ top: 0, left: 0 });

    const openPopover = () => {
        if (buttonRef.current) {
            const rect = buttonRef.current.getBoundingClientRect();
            let left = rect.left;
            if (left + 280 > window.innerWidth) {
                left = window.innerWidth - 290;
            }
            setPosition({ top: rect.bottom + 8, left });
        }
        setIsOpen(true);
    };

    const closePopover = () => setIsOpen(false);

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (isOpen && buttonRef.current && !buttonRef.current.contains(e.target as Node)) {
                const portal = document.getElementById('date-popover-portal');
                if (portal && !portal.contains(e.target as Node)) {
                    closePopover();
                }
            }
        };
        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
            window.addEventListener('resize', closePopover);
            window.addEventListener('scroll', closePopover, true);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            window.removeEventListener('resize', closePopover);
            window.removeEventListener('scroll', closePopover, true);
        };
    }, [isOpen]);

    return (
        <>
            <Button
                type="button"
                ref={buttonRef}
                variant="outline"
                className={cn("h-10 shrink-0 whitespace-nowrap rounded-xl text-xs font-semibold transition-colors w-full px-3 shadow-2xs outline-none", 
                    activeCount > 0 
                        ? "border-[#12335f] bg-[#12335f]/5 text-[#12335f] hover:bg-[#12335f]/10" 
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 focus:border-[#12335f] focus:ring-2 focus:ring-[#12335f]/10"
                )}
                onClick={() => isOpen ? closePopover() : openPopover()}
            >
                <Calendar className="mr-1.5 h-3.5 w-3.5" /> Date Filters
                {activeCount > 0 && <span className="ml-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#12335f] text-[9px] font-black text-white">{activeCount}</span>}
            </Button>
            
            {isOpen && typeof document !== 'undefined' && createPortal(
                <div 
                    id="date-popover-portal" 
                    role="dialog"
                    aria-modal="true"
                    aria-label="Date Filters"
                    className="fixed z-[100] w-[min(340px,calc(100vw-24px))] rounded-xl border border-slate-200 bg-white shadow-xl flex flex-col overflow-hidden text-left" 
                    style={{ top: position.top, left: position.left }}
                >
                    <div className="bg-slate-50 px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                        <span className="text-xs font-black text-[#12335f] uppercase tracking-widest">Date Filters</span>
                        <button type="button" onClick={closePopover} aria-label="Close date filters" className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4"/></button>
                    </div>
                    <div className="p-4 space-y-4">
                        <div className="space-y-1">
                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">Received</label>
                            <div className="grid grid-cols-2 gap-1.5">
                                <DateTimePicker mode="date" size="sm" placeholder="From" value={receivedFrom} onChange={val => setReceivedFrom(val)} />
                                <DateTimePicker mode="date" size="sm" placeholder="To" min={receivedFrom} value={receivedTo} onChange={val => setReceivedTo(val)} />
                            </div>
                        </div>
                        <div className="space-y-1">
                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">Updated</label>
                            <div className="grid grid-cols-2 gap-1.5">
                                <DateTimePicker mode="date" size="sm" placeholder="From" value={updatedFrom} onChange={val => setUpdatedFrom(val)} />
                                <DateTimePicker mode="date" size="sm" placeholder="To" min={updatedFrom} value={updatedTo} onChange={val => setUpdatedTo(val)} />
                            </div>
                        </div>
                    </div>
                    {activeCount > 0 && (
                        <div className="bg-slate-50 px-4 py-2 border-t border-slate-100 flex justify-end">
                            <button onClick={() => { clearDates(); closePopover(); }} className="text-xs font-bold text-red-600 hover:text-red-700">Clear Dates</button>
                        </div>
                    )}
                </div>,
                document.body
            )}
        </>
    );
}

const STATUS_TONE: Record<GrnStatus, string> = {
    DRAFT: 'border-slate-200 bg-slate-50 text-slate-600',
    SUBMITTED: 'border-amber-200 bg-amber-50 text-amber-700',
    APPROVED: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    REJECTED: 'border-red-200 bg-red-50 text-red-700',
    PARTIAL: 'border-blue-200 bg-blue-50 text-blue-700'
};
type GrnSortKey = 'grnNumber' | 'poNumber' | 'seller' | 'items' | 'status' | 'receivedAt' | 'updatedAt';

export default function GrnListPage() {
    const router = useRouter();
    const { user } = useAuth();
    const { hasPermission } = usePermissions();
    const [filter, setFilter] = useState<GrnStatus | 'ALL'>('ALL');
    const [showCreate, setShowCreate] = useState(false);
    const [search, setSearch] = useState('');
    const [sortKey, setSortKey] = useState<GrnSortKey>('updatedAt');
    const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
    const [viewMode, setViewMode] = useResponsiveViewMode('phase7:grn-list:view-mode');
    const [filterPo, setFilterPo] = useState<string>('ALL');
    const [filterSeller, setFilterSeller] = useState<string>('ALL');
    const [filterReceivedFrom, setFilterReceivedFrom] = useState<string>('');
    const [filterReceivedTo, setFilterReceivedTo] = useState<string>('');
    const [filterUpdatedFrom, setFilterUpdatedFrom] = useState<string>('');
    const [filterUpdatedTo, setFilterUpdatedTo] = useState<string>('');
    const [filterItems, setFilterItems] = useState<string>('ALL');

    const canViewGrns = hasPermission('grn.view');
    const isAdmin = user?.role === 'admin' || user?.role === 'master_admin';
    const canCreate = hasPermission('grn.create') && user?.role !== 'seller' && !isAdmin;
    const { data, isLoading, error, refetch, isFetching } = useGrns(undefined, { enabled: canViewGrns });

    const grns = data || [];

    const uniquePos = useMemo(() => {
        const pos = new Set<string>();
        grns.forEach(g => {
            if (g.purchaseOrder?.poNumber) pos.add(g.purchaseOrder.poNumber);
        });
        return Array.from(pos).sort();
    }, [grns]);

    const uniqueSellers = useMemo(() => {
        const sellers = new Set<string>();
        grns.forEach(g => {
            if (g.purchaseOrder?.seller?.name) sellers.add(g.purchaseOrder.seller.name);
        });
        return Array.from(sellers).sort();
    }, [grns]);

    const visibleGrns = useMemo(() => {
        const text = search.trim().toLowerCase();
        return [...grns].filter(g => {
            if (filter !== 'ALL') {
                if (filter === 'APPROVED') {
                    if (g.status !== 'APPROVED' && g.status !== 'PARTIAL') return false;
                } else if (g.status !== filter) {
                    return false;
                }
            }
            if (filterPo !== 'ALL' && g.purchaseOrder?.poNumber !== filterPo) return false;
            if (filterSeller !== 'ALL' && g.purchaseOrder?.seller?.name !== filterSeller) return false;
            
            if (filterItems !== 'ALL') {
                const count = g.items?.length || 0;
                if (filterItems === '1' && count !== 1) return false;
                if (filterItems === '2' && count !== 2) return false;
                if (filterItems === '3+' && count < 3) return false;
            }

            if (filterReceivedFrom) {
                if (new Date(g.receivedAt).getTime() < new Date(filterReceivedFrom).getTime()) return false;
            }
            if (filterReceivedTo) {
                const toDate = new Date(filterReceivedTo);
                toDate.setHours(23, 59, 59, 999);
                if (new Date(g.receivedAt).getTime() > toDate.getTime()) return false;
            }
            if (filterUpdatedFrom) {
                if (new Date(g.updatedAt).getTime() < new Date(filterUpdatedFrom).getTime()) return false;
            }
            if (filterUpdatedTo) {
                const toDate = new Date(filterUpdatedTo);
                toDate.setHours(23, 59, 59, 999);
                if (new Date(g.updatedAt).getTime() > toDate.getTime()) return false;
            }

            const haystack = [
                g.grnNumber,
                g.status,
                g.purchaseOrder?.poNumber,
                g.purchaseOrder?.title,
                g.purchaseOrder?.seller?.name,
                g.receivedBy?.name
            ].join(' ').toLowerCase();
            return !text || haystack.includes(text);
        }).sort((a, b) => {
            const valueFor = (g: any) => {
                if (sortKey === 'grnNumber') return g.grnNumber || '';
                if (sortKey === 'poNumber') return g.purchaseOrder?.poNumber || '';
                if (sortKey === 'seller') return g.purchaseOrder?.seller?.name || '';
                if (sortKey === 'items') return g.items?.length || 0;
                if (sortKey === 'status') return g.status || '';
                if (sortKey === 'receivedAt') return new Date(g.receivedAt || 0).getTime();
                return new Date(g.updatedAt || 0).getTime();
            };
            const av = valueFor(a);
            const bv = valueFor(b);
            const result = typeof av === 'number' && typeof bv === 'number'
                ? av - bv
                : String(av).localeCompare(String(bv));
            return sortDirection === 'asc' ? result : -result;
        });
    }, [grns, search, sortDirection, sortKey, filter, filterPo, filterSeller, filterItems, filterReceivedFrom, filterReceivedTo, filterUpdatedFrom, filterUpdatedTo]);

    const toggleSort = (field: GrnSortKey) => {
        setSortDirection(prev => sortKey === field && prev === 'asc' ? 'desc' : 'asc');
        setSortKey(field);
        setPage(1);
    };

    const clearFilters = () => {
        setSearch('');
        setFilter('ALL');
        setFilterPo('ALL');
        setFilterSeller('ALL');
        setFilterReceivedFrom('');
        setFilterReceivedTo('');
        setFilterUpdatedFrom('');
        setFilterUpdatedTo('');
        setFilterItems('ALL');
        setPage(1);
    };

    const activeFilterCount = (search ? 1 : 0) + 
      (filter !== 'ALL' ? 1 : 0) + 
      (filterPo !== 'ALL' ? 1 : 0) + 
      (filterSeller !== 'ALL' ? 1 : 0) + 
      (filterItems !== 'ALL' ? 1 : 0) + 
      (filterReceivedFrom || filterReceivedTo ? 1 : 0) + 
      (filterUpdatedFrom || filterUpdatedTo ? 1 : 0);

    const counts = {
        ALL: grns.length,
        DRAFT: grns.filter(g => g.status === 'DRAFT').length,
        SUBMITTED: grns.filter(g => g.status === 'SUBMITTED').length,
        APPROVED: grns.filter(g => g.status === 'APPROVED').length,
        PARTIAL: grns.filter(g => g.status === 'PARTIAL').length,
        REJECTED: grns.filter(g => g.status === 'REJECTED').length
    };

    const grnColumns = useMemo<ColumnDef<GrnDto>[]>(() => [
        {
            key: 'grnNumber',
            header: 'GRN ID',
            width: 'w-[12%]',
            sortable: true,
            cell: (g) => (
                <EntityIdLink label={g.grnNumber} id={g.id} size="sm" onClick={() => router.push(`/grn/${g.id}`)} />
            ),
        },
        {
            key: 'poNumber',
            header: 'Purchase Order',
            width: 'w-[30%]',
            sortable: true,
            cell: (g) => (
                <div>
                    <p className="text-xs font-black text-slate-900 break-words">{g.purchaseOrder?.poNumber}</p>
                    <p className="text-[10px] font-semibold text-slate-500 break-words">{g.purchaseOrder?.title}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">Seller: {g.purchaseOrder?.seller?.name}</p>
                </div>
            ),
        },
        {
            key: 'items',
            header: 'Items',
            width: 'w-[9%]',
            sortable: true,
            cell: (g) => (
                <span className="text-xs font-semibold text-slate-700">
                    {g.items.length} line{g.items.length === 1 ? '' : 's'}
                </span>
            ),
        },
        {
            key: 'status',
            header: 'Status',
            width: 'w-[10%]',
            sortable: true,
            cell: (g) => <StatusPill status={g.status} />,
        },
        {
            key: 'receivedAt',
            header: 'Received',
            width: 'w-[13%]',
            sortable: true,
            cell: (g) => (
                <div className="text-xs font-semibold text-slate-700">
                    <p>{formatDateTime(g.receivedAt)}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">by {g.receivedBy.name}</p>
                </div>
            ),
        },
        {
            key: 'updatedAt',
            header: 'Updated',
            width: 'w-[13%]',
            sortable: true,
            cell: (g) => (
                <div className="text-xs font-semibold text-slate-700">
                    <p>{formatDateTime(g.updatedAt)}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">{formatRelative(g.updatedAt)}</p>
                </div>
            ),
        },
        {
            key: 'actions',
            header: 'Action',
            width: 'w-[8%]',
            align: 'right',
            cellClassName: 'text-right',
            cell: (g) => (
                <button
                    type="button"
                    onClick={() => router.push(`/grn/${g.id}`)}
                    className="inline-flex h-8 items-center justify-center rounded-lg bg-[#12335f] px-3 text-[10px] font-black uppercase text-white hover:bg-[#0b2445] transition-colors shadow-2xs cursor-pointer"
                >
                    View
                </button>
            ),
        },
    ], [router]);

    const { page, pageSize, pageItems, total, setPage, setPageSize } = usePagination(visibleGrns, 10);

    if (!canViewGrns) {
        return <InlineError message="You do not have permission to view goods receipt notes." />;
    }

    return (
        <div className="space-y-6">
            {/* KPI Cards Grid - 4 Columns */}
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <KpiCard
                    label="Total"
                    value={counts.ALL}
                    subtext="All goods receipts"
                    icon={ClipboardList}
                    active={filter === 'ALL'}
                    onClick={() => { setFilter('ALL'); setPage(1); }}
                    tone="indigo"
                    loading={isLoading}
                />
                <KpiCard
                    label="Draft"
                    value={counts.DRAFT}
                    subtext="Draft GRNs"
                    icon={Clock}
                    active={filter === 'DRAFT'}
                    onClick={() => { setFilter('DRAFT'); setPage(1); }}
                    tone="slate"
                    loading={isLoading}
                />
                <KpiCard
                    label="Submitted"
                    value={counts.SUBMITTED}
                    subtext="Awaiting inspection"
                    icon={FileCheck2}
                    active={filter === 'SUBMITTED'}
                    onClick={() => { setFilter('SUBMITTED'); setPage(1); }}
                    tone="amber"
                    loading={isLoading}
                />
                <KpiCard
                    label="Approved"
                    value={counts.APPROVED + counts.PARTIAL}
                    subtext="Approved & accepted"
                    icon={CheckCircle2}
                    active={filter === 'APPROVED'}
                    onClick={() => { setFilter('APPROVED'); setPage(1); }}
                    tone="green"
                    loading={isLoading}
                />
            </div>

            {error && <InlineError message={(error as Error).message} onRetry={() => refetch()} />}

            {/* Search + Filter + View Toggle Toolbar */}
            <div className={cn("rounded-[18px] border border-slate-200/90 bg-white p-3 shadow-sm", activeFilterCount > 0 ? "space-y-3" : "")}>
                <ResponsiveFilterBar
                    singleRowDesktop={true}
                    searchWrapperClassName="flex-1 min-w-[180px]"
                    activeFilterCount={activeFilterCount}
                    searchInput={
                        <div className="relative w-full">
                            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={search}
                                onChange={event => { setSearch(event.target.value); setPage(1); }}
                                placeholder="Search GRN, PO, seller, receiver, status..."
                                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-4 text-xs font-semibold text-slate-800 placeholder-slate-400 outline-none transition-all focus:border-[#12335f] focus:bg-white focus:ring-2 focus:ring-[#12335f]/10 shadow-inner"
                            />
                        </div>
                    }
                    filters={
                        <>
                            {/* Status */}
                            <div className="w-full sm:w-[115px]">
                                <select aria-label="Filter by status" value={filter} onChange={e => { setFilter(e.target.value as any); setPage(1); }} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 outline-none hover:border-slate-300 focus:border-[#12335f] focus:ring-2 focus:ring-[#12335f]/10 shadow-2xs cursor-pointer transition-colors truncate">
                                    <option value="ALL">Status: All</option>
                                    <option value="DRAFT">Draft</option>
                                    <option value="SUBMITTED">Submitted</option>
                                    <option value="APPROVED">Approved</option>
                                    <option value="PARTIAL">Partial</option>
                                    <option value="REJECTED">Rejected</option>
                                </select>
                            </div>

                            {/* PO */}
                            <div className="w-full sm:w-[115px]">
                                <select aria-label="Filter by purchase order" value={filterPo} onChange={e => { setFilterPo(e.target.value); setPage(1); }} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 outline-none hover:border-slate-300 focus:border-[#12335f] focus:ring-2 focus:ring-[#12335f]/10 shadow-2xs cursor-pointer transition-colors truncate">
                                    <option value="ALL">PO: All</option>
                                    {uniquePos.map(po => <option key={po} value={po}>{po.length > 20 ? po.substring(0, 20) + '...' : po}</option>)}
                                </select>
                            </div>

                            {/* Seller */}
                            <div className="w-full sm:w-[120px]">
                                <select aria-label="Filter by seller" value={filterSeller} onChange={e => { setFilterSeller(e.target.value); setPage(1); }} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 outline-none hover:border-slate-300 focus:border-[#12335f] focus:ring-2 focus:ring-[#12335f]/10 shadow-2xs cursor-pointer transition-colors truncate">
                                    <option value="ALL">Seller: All</option>
                                    {uniqueSellers.map(s => <option key={s} value={s}>{s.length > 20 ? s.substring(0, 20) + '...' : s}</option>)}
                                </select>
                            </div>

                            {/* Items */}
                            <div className="w-full sm:w-[110px]">
                                <select aria-label="Filter by item count" value={filterItems} onChange={e => { setFilterItems(e.target.value); setPage(1); }} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 outline-none hover:border-slate-300 focus:border-[#12335f] focus:ring-2 focus:ring-[#12335f]/10 shadow-2xs cursor-pointer transition-colors truncate">
                                    <option value="ALL">Items: All</option>
                                    <option value="1">1 line</option>
                                    <option value="2">2 lines</option>
                                    <option value="3+">3+ lines</option>
                                </select>
                            </div>

                            {/* Date Filter Component */}
                            <div className="w-full">
                                <DateFilterPopover 
                                    receivedFrom={filterReceivedFrom} setReceivedFrom={(v) => { setFilterReceivedFrom(v); setPage(1); }}
                                    receivedTo={filterReceivedTo} setReceivedTo={(v) => { setFilterReceivedTo(v); setPage(1); }}
                                    updatedFrom={filterUpdatedFrom} setUpdatedFrom={(v) => { setFilterUpdatedFrom(v); setPage(1); }}
                                    updatedTo={filterUpdatedTo} setUpdatedTo={(v) => { setFilterUpdatedTo(v); setPage(1); }}
                                    activeCount={(filterReceivedFrom || filterReceivedTo ? 1 : 0) + (filterUpdatedFrom || filterUpdatedTo ? 1 : 0)}
                                    clearDates={() => {
                                        setFilterReceivedFrom('');
                                        setFilterReceivedTo('');
                                        setFilterUpdatedFrom('');
                                        setFilterUpdatedTo('');
                                        setPage(1);
                                    }}
                                />
                            </div>
                            {activeFilterCount > 0 && (
                                <Button
                                    variant="ghost"
                                    onClick={clearFilters}
                                    className="h-10 px-3 text-xs font-black uppercase text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-xl shrink-0"
                                >
                                    Clear Filters
                                </Button>
                            )}
                        </>
                    }
                    viewToggle={<ViewModeToggle value={viewMode} onChange={setViewMode} />}
                    endContent={
                        canCreate && (
                            <Button onClick={() => setShowCreate(true)} className="h-10 bg-[#12335f] text-white hover:bg-[#0e2a4f] text-xs font-black uppercase rounded-xl shadow-sm whitespace-nowrap px-2.5 sm:px-4 shrink-0 transition-all hover:-translate-y-[1px] active:scale-[0.98]">
                                <Plus className="sm:mr-1.5 h-4 w-4 shrink-0" /> <span className="hidden sm:inline">New GRN</span>
                            </Button>
                        )
                    }
                />

                {/* Active Filter Chips */}
                {activeFilterCount > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 sm:pt-2 border-t border-slate-100">
                        <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 mr-1">Active Filters:</span>
                        
                        {search && (
                            <span className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-1 text-[10px] font-bold text-blue-700 border border-blue-200">
                                Search: {search} <button onClick={() => { setSearch(''); setPage(1); }} className="hover:text-blue-900 ml-0.5"><X className="h-3 w-3" /></button>
                            </span>
                        )}
                        {filter !== 'ALL' && (
                            <span className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-1 text-[10px] font-bold text-blue-700 border border-blue-200">
                                Status: {filter} <button onClick={() => { setFilter('ALL'); setPage(1); }} className="hover:text-blue-900 ml-0.5"><X className="h-3 w-3" /></button>
                            </span>
                        )}
                        {filterPo !== 'ALL' && (
                            <span className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-1 text-[10px] font-bold text-blue-700 border border-blue-200">
                                PO: {filterPo} <button onClick={() => { setFilterPo('ALL'); setPage(1); }} className="hover:text-blue-900 ml-0.5"><X className="h-3 w-3" /></button>
                            </span>
                        )}
                        {filterSeller !== 'ALL' && (
                            <span className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-1 text-[10px] font-bold text-blue-700 border border-blue-200">
                                Seller: {filterSeller} <button onClick={() => { setFilterSeller('ALL'); setPage(1); }} className="hover:text-blue-900 ml-0.5"><X className="h-3 w-3" /></button>
                            </span>
                        )}
                        {filterItems !== 'ALL' && (
                            <span className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-1 text-[10px] font-bold text-blue-700 border border-blue-200">
                                Items: {filterItems === '1' ? '1 line' : filterItems === '2' ? '2 lines' : '3+ lines'} <button onClick={() => { setFilterItems('ALL'); setPage(1); }} className="hover:text-blue-900 ml-0.5"><X className="h-3 w-3" /></button>
                            </span>
                        )}
                        {(filterReceivedFrom || filterReceivedTo) && (
                            <span className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-1 text-[10px] font-bold text-blue-700 border border-blue-200">
                                Received: {filterReceivedFrom || '...'} to {filterReceivedTo || '...'} <button onClick={() => { setFilterReceivedFrom(''); setFilterReceivedTo(''); setPage(1); }} className="hover:text-blue-900 ml-0.5"><X className="h-3 w-3" /></button>
                            </span>
                        )}
                        {(filterUpdatedFrom || filterUpdatedTo) && (
                            <span className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-1 text-[10px] font-bold text-blue-700 border border-blue-200">
                                Updated: {filterUpdatedFrom || '...'} to {filterUpdatedTo || '...'} <button onClick={() => { setFilterUpdatedFrom(''); setFilterUpdatedTo(''); setPage(1); }} className="hover:text-blue-900 ml-0.5"><X className="h-3 w-3" /></button>
                            </span>
                        )}
                        
                        <button onClick={clearFilters} className="text-[10px] font-black uppercase text-slate-500 hover:text-slate-800 ml-1 underline decoration-slate-300 underline-offset-2">
                            Clear All
                        </button>
                    </div>
                )}
            </div>

            {isLoading ? (
                viewMode === 'grid' ? (
                    <GrnGridSkeleton />
                ) : (
                    <GrnTableSkeleton />
                )
            ) : grns.length === 0 ? (
                <EmptyState title="No GRNs found" description={canCreate ? "Create one against an active Purchase Order to record the receipt of goods." : "No goods receipt notes recorded yet."} />
            ) : pageItems.length === 0 ? (
                <EmptyState 
                    title="No GRNs match these filters" 
                    description="Clear filters to see all goods receipt notes." 
                    action={{ label: 'Clear Filters', onClick: clearFilters }}
                />
            ) : viewMode === 'grid' ? (
                <>
                    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                        {pageItems.map((g: any, index) => {
                            const rowIndex = (page - 1) * pageSize + index + 1;
                            return (
                                <button
                                    type="button"
                                    key={g.id}
                                    onClick={() => router.push(`/grn/${g.id}`)}
                                    className="group rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-[#12335f]/40 hover:shadow-md flex flex-col justify-between"
                                >
                                    <div className="w-full space-y-3">
                                        <div className="flex items-start justify-between gap-2.5 sm:gap-3">
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-100 font-mono text-[9px] font-black text-slate-500">
                                                        {String(rowIndex).padStart(2, '0')}
                                                    </span>
                                                    <span className="text-[10px] font-black uppercase tracking-widest text-[#c86413]">{g.grnNumber}</span>
                                                </div>
                                                <h2 className="mt-2 text-sm font-black text-slate-900 group-hover:text-[#12335f] transition-colors">{g.purchaseOrder?.poNumber || 'Purchase Order'}</h2>
                                                <p className="mt-1 text-xs font-semibold text-slate-500 line-clamp-1">{g.purchaseOrder?.title}</p>
                                            </div>
                                            <StatusPill status={g.status} />
                                        </div>
                                        <div className="grid grid-cols-2 gap-2.5 text-[10px] font-semibold text-slate-500 border-t border-slate-100 pt-3">
                                            <InfoTile label="Seller" value={g.purchaseOrder?.seller?.name || '-'} />
                                            <InfoTile label="Items Count" value={`${g.items.length} line${g.items.length === 1 ? '' : 's'}`} />
                                            <InfoTile label="Received" value={formatDateTime(g.receivedAt)} />
                                            <InfoTile label="Updated" value={formatRelative(g.updatedAt)} />
                                        </div>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                    <Pagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} onPageSizeChange={setPageSize} label="GRNs" />
                </>
            ) : (
                <DataTable<GrnDto>
                    data={pageItems}
                    columns={grnColumns}
                    keyExtractor={(g) => g.id}
                    page={page}
                    pageSize={pageSize}
                    total={total}
                    onPageChange={setPage}
                    onPageSizeChange={setPageSize}
                    sortKey={sortKey}
                    sortDirection={sortDirection}
                    onSort={(field) => toggleSort(field as any)}
                    showSrNo
                    srNoWidth="w-[50px]"
                    minWidth="min-w-[1040px] w-full"
                    caption="Goods Receipt Notes List"
                />
            )}

            {showCreate && (
                <GrnCreateModal onClose={() => setShowCreate(false)} onCreated={(g) => { setShowCreate(false); router.push(`/grn/${g.id}`); }} />
            )}
        </div>
    );
}

function StatusPill({ status }: { status: GrnStatus }) {
    return (
        <span className={`inline-flex rounded-md border px-2 py-0.5 text-[10px] font-black uppercase ${STATUS_TONE[status]}`}>
            {status}
        </span>
    );
}



function InfoTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
      <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">{label}</p>
      <p className="mt-1 break-words text-xs font-bold text-slate-800">{value || '-'}</p>
    </div>
  );
}

function GrnTableSkeleton() {
    return (
        <div
            role="status"
            aria-busy="true"
            aria-label="Loading goods receipt notes"
            className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm"
        >
            <span className="sr-only">Loading goods receipt notes...</span>
            <div className="overflow-x-auto w-full max-w-full">
                <table className="w-full border-collapse text-left text-xs table-fixed min-w-[1000px]">
                    <colgroup>
                        <col className="w-[5%]" />
                        <col className="w-[12%]" />
                        <col className="w-[38%]" />
                        <col className="w-[9%]" />
                        <col className="w-[10%]" />
                        <col className="w-[13%]" />
                        <col className="w-[13%]" />
                    </colgroup>
                    <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/75">
                            <th scope="col" className="py-3 px-2 sm:px-2.5 text-[10px] font-black uppercase tracking-wider text-slate-500 w-[5%]">
                                <Skeleton className="h-3 w-6 rounded" />
                            </th>
                            <th scope="col" className="py-3 px-2 sm:px-2.5 text-[10px] font-black uppercase tracking-wider text-slate-500 w-[12%]">
                                <Skeleton className="h-3 w-16 rounded" />
                            </th>
                            <th scope="col" className="py-3 px-2 sm:px-2.5 text-[10px] font-black uppercase tracking-wider text-slate-500 w-[38%]">
                                <Skeleton className="h-3 w-28 rounded" />
                            </th>
                            <th scope="col" className="py-3 px-2 sm:px-2.5 text-[10px] font-black uppercase tracking-wider text-slate-500 w-[9%]">
                                <Skeleton className="h-3 w-12 rounded" />
                            </th>
                            <th scope="col" className="py-3 px-2 sm:px-2.5 text-[10px] font-black uppercase tracking-wider text-slate-500 w-[10%]">
                                <Skeleton className="h-3 w-14 rounded" />
                            </th>
                            <th scope="col" className="py-3 px-2 sm:px-2.5 text-[10px] font-black uppercase tracking-wider text-slate-500 w-[13%]">
                                <Skeleton className="h-3 w-16 rounded" />
                            </th>
                            <th scope="col" className="py-3 px-2 sm:px-2.5 text-[10px] font-black uppercase tracking-wider text-slate-500 w-[13%]">
                                <Skeleton className="h-3 w-16 rounded" />
                            </th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {Array.from({ length: 6 }).map((_, idx) => (
                            <tr key={idx} className="hover:bg-slate-50/40 transition-colors">
                                <td className="py-3.5 px-2 sm:px-2.5">
                                    <Skeleton className="h-4 w-5 rounded" />
                                </td>
                                <td className="py-3.5 px-2 sm:px-2.5">
                                    <Skeleton className="h-4 w-20 rounded" />
                                </td>
                                <td className="py-3.5 px-2 sm:px-2.5 space-y-1.5">
                                    <Skeleton className="h-4 w-32 rounded" />
                                    <Skeleton className="h-3 w-48 rounded" />
                                    <Skeleton className="h-2.5 w-28 rounded" />
                                </td>
                                <td className="py-3.5 px-2 sm:px-2.5">
                                    <Skeleton className="h-4 w-12 rounded" />
                                </td>
                                <td className="py-3.5 px-2 sm:px-2.5">
                                    <Skeleton className="h-5 w-16 rounded-md" />
                                </td>
                                <td className="py-3.5 px-2 sm:px-2.5 space-y-1">
                                    <Skeleton className="h-3.5 w-24 rounded" />
                                    <Skeleton className="h-2.5 w-16 rounded" />
                                </td>
                                <td className="py-3.5 px-2 sm:px-2.5 space-y-1">
                                    <Skeleton className="h-3.5 w-24 rounded" />
                                    <Skeleton className="h-2.5 w-16 rounded" />
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

function GrnGridSkeleton() {
    return (
        <div
            role="status"
            aria-busy="true"
            aria-label="Loading goods receipt notes"
            className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
        >
            <span className="sr-only">Loading goods receipt notes...</span>
            {Array.from({ length: 6 }).map((_, idx) => (
                <div
                    key={idx}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex flex-col justify-between"
                >
                    <div className="w-full space-y-3">
                        <div className="flex items-start justify-between gap-2.5 sm:gap-3">
                            <div className="min-w-0 flex-1 space-y-2">
                                <div className="flex items-center gap-2">
                                    <Skeleton className="h-5 w-5 rounded" />
                                    <Skeleton className="h-3.5 w-24 rounded" />
                                </div>
                                <Skeleton className="h-4 w-32 rounded mt-1" />
                                <Skeleton className="h-3 w-48 rounded" />
                            </div>
                            <Skeleton className="h-5 w-16 rounded-md shrink-0" />
                        </div>
                        <div className="grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-3">
                            {Array.from({ length: 4 }).map((__, tileIdx) => (
                                <div key={tileIdx} className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                                    <Skeleton className="h-2.5 w-14 rounded" />
                                    <Skeleton className="h-3.5 w-20 rounded" />
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            ))}
        </div>
    );
}


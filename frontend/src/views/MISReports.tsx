import React, { useState, useMemo, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell, AreaChart, Area, LabelList
} from 'recharts';
import {
  Users, ClipboardCheck, CreditCard, Gavel, RefreshCw, TrendingUp,
  Building2, IndianRupee, Filter, MapPin, Layers, Scale, FileSpreadsheet,
  Printer, HeartHandshake, Search, RotateCcw, X
} from 'lucide-react';
import { api } from '../lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { KpiCard } from '../features/shared/KpiCard';
import { PdfEngine, DocumentConfig } from '../lib/pdfEngine';
import { ExcelEngine, ExcelDocumentConfig } from '../lib/excelEngine';
import { formatDate, formatDateTime } from '../features/shared/format';
import { useAuth } from '../hooks/useAuth';
import ProcurementReportPage from '../features/reports/pages/ProcurementReportPage';
import { DataTable, ColumnDef, type SortDirection } from '../components/ui/data-table';
import { toast } from 'sonner';

const PIE_COLORS = ['#10b981', '#12335f', '#8b5cf6', '#0284c7', '#f59e0b'];

type ActiveTab = 'overview' | 'procurement' | 'finance' | 'linkage';

const TABS: Array<{ id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Executive Overview', icon: TrendingUp },
  { id: 'procurement', label: 'Procurement & Tenders', icon: Gavel },
  { id: 'finance', label: 'Settlements & MSMED 45d', icon: CreditCard },
  { id: 'linkage', label: 'Category Spend & Local Linkage', icon: Layers },
];

/** Reusable client-side sortable DataTable with Sr. No. and mobile card layout */
function SortableReportTable<T extends Record<string, any>>({
  data,
  columns,
  keyExtractor,
  defaultSortKey,
  defaultSortDir = 'desc',
  emptyTitle,
  emptyDescription,
}: {
  data: T[];
  columns: ColumnDef<T>[];
  keyExtractor: (item: T, index: number) => string | number;
  defaultSortKey: string;
  defaultSortDir?: SortDirection;
  emptyTitle: string;
  emptyDescription: string;
}) {
  const [sortKey, setSortKey] = useState<string>(defaultSortKey);
  const [sortDir, setSortDir] = useState<SortDirection>(defaultSortDir);

  const handleSort = (field: string) => {
    if (sortKey === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(field);
      setSortDir('desc');
    }
  };

  const sortedData = useMemo(() => {
    return [...data].sort((a, b) => {
      const av = a?.[sortKey];
      const bv = b?.[sortKey];
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortDir === 'asc' ? av - bv : bv - av;
      }
      return sortDir === 'asc'
        ? String(av ?? '').localeCompare(String(bv ?? ''))
        : String(bv ?? '').localeCompare(String(av ?? ''));
    });
  }, [data, sortKey, sortDir]);

  return (
    <DataTable<T>
      data={sortedData}
      columns={columns}
      keyExtractor={keyExtractor}
      showSrNo={true}
      srNoHeader="Sr. No."
      minWidth="min-w-[520px]"
      sortKey={sortKey}
      sortDirection={sortDir}
      onSort={handleSort}
      mobileLayout="cards"
      emptyTitle={emptyTitle}
      emptyDescription={emptyDescription}
    />
  );
}

export default function MISReports() {
  const { token, user } = useAuth();
  const authHeaders = useMemo<Record<string, string>>(() => {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  }, [token]);

  const [timeframe, setTimeframe] = useState('30d');
  const [customStartDate, setCustomStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [customEndDate, setCustomEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [roleFilter, setRoleFilter] = useState('all');
  const [categorySearch, setCategorySearch] = useState('');
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [drilldown, setDrilldown] = useState<{ type: string; value: string; label: string } | null>(null);
  const [drilldownSearch, setDrilldownSearch] = useState('');

  useEffect(() => {
    if (!drilldown) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrilldown(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drilldown]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab') || sessionStorage.getItem('mis_reports_active_tab');
      if (tabParam === 'procurement') setActiveTab('procurement');
      else if (tabParam === 'finance' || tabParam === 'payments') setActiveTab('finance');
      else if (tabParam === 'linkage' || tabParam === 'local') setActiveTab('linkage');
      else setActiveTab('overview');
    }
  }, []);

  const handleTabChange = (tab: ActiveTab) => {
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('mis_reports_active_tab', tab);
      const url = new URL(window.location.href);
      url.searchParams.set('tab', tab);
      window.history.replaceState({}, '', url.toString());
    }
  };

  const resetFilters = () => {
    setTimeframe('30d');
    setRoleFilter('all');
    setCategorySearch('');
    const d = new Date();
    d.setDate(d.getDate() - 30);
    setCustomStartDate(d.toISOString().slice(0, 10));
    setCustomEndDate(new Date().toISOString().slice(0, 10));
  };

  const [isExporting, setIsExporting] = useState<string | null>(null);

  const queryFilterParams = useMemo(() => {
    const p: Record<string, string> = { timeframe, role: roleFilter };
    if (timeframe === 'custom') {
      if (customStartDate) p.startDate = customStartDate;
      if (customEndDate) p.endDate = customEndDate;
    }
    return p;
  }, [timeframe, roleFilter, customStartDate, customEndDate]);

  // 1. KPI Stats Query
  const {
    data: kpiData,
    isLoading: isKpiLoading,
    refetch: refetchKpis,
    isFetching: isKpiFetching
  } = useQuery({
    queryKey: ['adminStats', queryFilterParams],
    queryFn: async () => {
      const qs = new URLSearchParams({ ...queryFilterParams, kpiOnly: 'true' }).toString();
      const res = await api.fetch(`/api/admin/reports/summary?${qs}`, { headers: authHeaders });
      if (!res.ok) throw new Error('Failed to fetch KPIs');
      const json = await res.json();
      return json?.data ?? json;
    },
    enabled: !!token,
    staleTime: 60_000,
  });

  // 2. Details & Analytics Query
  const {
    data: detailsData,
    isLoading: isDetailsLoading,
    refetch: refetchDetails,
    isFetching: isDetailsFetching
  } = useQuery({
    queryKey: ['adminStatsDetails', queryFilterParams],
    queryFn: async () => {
      const qs = new URLSearchParams({ ...queryFilterParams, detailsOnly: 'true' }).toString();
      const res = await api.fetch(`/api/admin/reports/summary?${qs}`, { headers: authHeaders });
      if (!res.ok) throw new Error('Failed to fetch details');
      const json = await res.json();
      return json?.data ?? json;
    },
    enabled: !!token,
    staleTime: 60_000,
  });

  const isRefreshing = isKpiFetching || isDetailsFetching;

  const openDrilldown = (type: string, value: string, label?: string) => {
    if (!value) return;
    setDrilldownSearch('');
    setDrilldown({ type, value, label: label || value });
  };

  // 3. Drill-Down Query (runs when user clicks any chart segment)
  const { data: drilldownData, isLoading: isDrilldownLoading } = useQuery({
    queryKey: ['adminReportDrilldown', drilldown?.type, drilldown?.value, queryFilterParams],
    queryFn: async () => {
      if (!drilldown) return null;
      const qs = new URLSearchParams({
        ...queryFilterParams,
        type: drilldown.type,
        value: drilldown.value,
      }).toString();
      const res = await api.fetch(`/api/admin/reports/drilldown?${qs}`, { headers: authHeaders });
      if (!res.ok) throw new Error('Failed to load drilldown records');
      const json = await res.json();
      return json?.data ?? json;
    },
    enabled: !!token && !!drilldown,
  });

  const filteredDrilldownRows = useMemo(() => {
    const rows = Array.isArray(drilldownData?.rows) ? drilldownData.rows : [];
    if (!drilldownSearch.trim()) return rows;
    const q = drilldownSearch.trim().toLowerCase();
    return rows.filter((r: any) =>
      Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(q))
    );
  }, [drilldownData?.rows, drilldownSearch]);

  const renderStatusPill = (rawStatus: unknown) => {
    const s = String(rawStatus || 'UNKNOWN').replace(/_/g, ' ').toUpperCase();
    const isApproved = s.includes('APPROVED') || s === 'SETTLED' || s === 'DELIVERED' || s === 'ACTIVE';
    const isPending = s.includes('PENDING') || s.includes('REVIEW');
    const isRejected = s.includes('REJECTED') || s.includes('RESUBMISSION') || s.includes('SUSPENDED') || s.includes('CANCELLED');
    const isAccepted = s === 'ACCEPTED' || s === 'IN PROGRESS';

    const label = s === 'APPROVED FOR PROCUREMENT' ? 'Verified' : s.charAt(0) + s.slice(1).toLowerCase();
    const tone = isApproved
      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
      : isPending
      ? 'border-amber-200 bg-amber-50 text-amber-700'
      : isRejected
      ? 'border-rose-200 bg-rose-50 text-rose-700'
      : isAccepted
      ? 'border-sky-200 bg-sky-50 text-sky-700'
      : 'border-slate-200 bg-slate-100 text-slate-700';

    return (
      <span className={`inline-flex items-center whitespace-nowrap rounded-md border px-2.5 py-0.5 text-[11px] font-bold ${tone}`}>
        {label}
      </span>
    );
  };

  const drilldownColumns: ColumnDef<any>[] = useMemo(() => {
    const kind = drilldownData?.kind;
    if (kind === 'orders') {
      return [
        { key: 'title', header: 'Purchase Order / Item', sortable: true, width: 'w-[26%]', cell: (r) => <span className="font-bold text-slate-900">{r.title}</span> },
        { key: 'buyer', header: 'Buyer', sortable: true, width: 'w-[20%]', cell: (r) => <span className="text-xs font-semibold text-slate-700">{r.buyer}</span> },
        { key: 'seller', header: 'Seller', sortable: true, width: 'w-[20%]', cell: (r) => <span className="text-xs font-semibold text-slate-700">{r.seller}</span> },
        { key: 'amount', header: 'Amount (₹)', sortable: true, align: 'right', width: 'w-[14%]', cell: (r) => <span className="font-black text-[#12335f]">₹{Number(r.amount || 0).toLocaleString('en-IN')}</span> },
        { key: 'status', header: 'Status', sortable: true, align: 'center', width: 'w-[10%]', cell: (r) => renderStatusPill(r.status) },
        { key: 'createdAt', header: 'Date', sortable: true, width: 'w-[10%]', cell: (r) => <span className="text-[11px] text-slate-500">{formatDate(r.createdAt)}</span> },
      ];
    }
    if (kind === 'stakeholders') {
      return [
        { key: 'name', header: 'Organization', sortable: true, width: 'w-[30%]', cell: (r) => <span className="font-bold text-slate-900">{r.name}</span> },
        { key: 'contactName', header: 'Contact Person', sortable: true, width: 'w-[20%]', cell: (r) => <span className="text-xs font-semibold text-slate-700">{r.contactName}</span> },
        { key: 'role', header: 'Role', sortable: true, width: 'w-[14%]', cell: (r) => <span className="text-xs font-bold text-[#12335f]">{r.role}</span> },
        { key: 'location', header: 'Location', sortable: true, width: 'w-[20%]', cell: (r) => <span className="text-xs text-slate-600">{r.location}</span> },
        { key: 'status', header: 'Status', sortable: true, align: 'center', width: 'w-[16%]', cell: (r) => renderStatusPill(r.status) },
      ];
    }
    return [
      { key: 'name', header: 'Organization Name', sortable: true, width: 'w-[34%]', cell: (r) => <span className="font-bold text-slate-900">{r.name}</span> },
      { key: 'orgType', header: 'Type', sortable: true, width: 'w-[18%]', cell: (r) => <span className="text-xs font-semibold text-slate-700">{r.orgType}</span> },
      { key: 'location', header: 'City / District / State', sortable: true, width: 'w-[30%]', cell: (r) => <span className="text-xs text-slate-600">{r.location}</span> },
      { key: 'status', header: 'Status', sortable: true, align: 'center', width: 'w-[18%]', cell: (r) => renderStatusPill(r.status) },
    ];
  }, [drilldownData?.kind]);

  const handleRefreshAll = () => {
    refetchKpis();
    refetchDetails();
    toast.success('Refreshing Executive MIS analytics...');
  };

  const stats = useMemo(() => ({ ...kpiData, ...detailsData }), [kpiData, detailsData]);

  const transactionData = useMemo(() => (Array.isArray(stats?.transactions) ? stats.transactions : []), [stats?.transactions]);

  const poStatusData = useMemo(() => {
    const raw = Array.isArray(stats?.poStatusBreakdown) ? stats.poStatusBreakdown : [];
    const totalCount = raw.reduce((s: number, r: any) => s + Number(r.count || 0), 0) || 1;
    return raw.map((r: any) => ({
      ...r,
      share: Math.round((Number(r.count || 0) / totalCount) * 100),
    }));
  }, [stats?.poStatusBreakdown]);

  const topBuyersData = useMemo(() => {
    const raw = Array.isArray(stats?.topBuyersList) ? stats.topBuyersList : [];
    return raw.map((b: any) => ({
      ...b,
      avgOrderValue: b.orders > 0 ? Math.round(Number(b.spend || 0) / Number(b.orders)) : 0,
    }));
  }, [stats?.topBuyersList]);

  const onboardingPipeline = useMemo(() => {
    return stats?.onboardingPipeline || {
      rows: [],
      totals: { approved: 0, pending: 0, actionRequired: 0 }
    };
  }, [stats?.onboardingPipeline]);

  const onboardingTableRows = useMemo(() => {
    return (onboardingPipeline.rows || []).map((r: any) => {
      const total = Number(r.approved || 0) + Number(r.pending || 0) + Number(r.actionRequired || 0);
      return {
        ...r,
        total,
        approvalRate: total > 0 ? Math.round((Number(r.approved || 0) / total) * 100) : 0,
      };
    });
  }, [onboardingPipeline.rows]);

  const verifiedMixData = useMemo(
    () => (Array.isArray(stats?.entityClassification) ? stats.entityClassification : []),
    [stats?.entityClassification]
  );

  const totalVerifiedEntities = useMemo(
    () => verifiedMixData.reduce((sum: number, item: any) => sum + Number(item?.count || 0), 0),
    [verifiedMixData]
  );

  const clusterData = useMemo(() => {
    const raw = stats?.clusterBreakdown;
    const list = Array.isArray(raw) ? raw : [];
    if (!categorySearch.trim()) return list;
    const q = categorySearch.trim().toLowerCase();
    return list.filter((c: any) => String(c.name || '').toLowerCase().includes(q));
  }, [stats?.clusterBreakdown, categorySearch]);

  const settlementHealth = useMemo(() => {
    return stats?.settlementCompliance || {
      complianceRate: '0%',
      onTimePaymentsCount: 0,
      delayedCount: 0,
      avgSettlementDays: 0,
      escrowHeldValue: '₹0.00Cr',
      targetSlaDays: 45,
      statutoryAct: 'MSMED Act 2006, Section 15'
    };
  }, [stats?.settlementCompliance]);

  const geographicLinkage = useMemo(() => {
    return stats?.geographicLinkage || {
      jharsugudaDistrict: 0,
      restOfOdisha: 0,
      restOfIndia: 0,
      localLinkagePercent: 0
    };
  }, [stats?.geographicLinkage]);

  const geographicChartData = useMemo(() => {
    const total =
      Number(geographicLinkage.jharsugudaDistrict || 0) +
      Number(geographicLinkage.restOfOdisha || 0) +
      Number(geographicLinkage.restOfIndia || 0) || 1;
    return [
      {
        name: 'Jharsuguda District',
        value: Number(geographicLinkage.jharsugudaDistrict || 0),
        share: Math.round((Number(geographicLinkage.jharsugudaDistrict || 0) / total) * 100),
        fill: '#12335f',
      },
      {
        name: 'Rest of Odisha',
        value: Number(geographicLinkage.restOfOdisha || 0),
        share: Math.round((Number(geographicLinkage.restOfOdisha || 0) / total) * 100),
        fill: '#0284c7',
      },
      {
        name: 'Inter-State',
        value: Number(geographicLinkage.restOfIndia || 0),
        share: Math.round((Number(geographicLinkage.restOfIndia || 0) / total) * 100),
        fill: '#64748b',
      },
    ];
  }, [geographicLinkage]);

  const transactionSummary = useMemo(() => {
    const totalVal = transactionData.reduce((s: number, t: any) => s + Number(t.value || 0), 0);
    const totalCount = transactionData.reduce((s: number, t: any) => s + Number(t.count || 0), 0);
    return { totalVal, totalCount };
  }, [transactionData]);

  const recentActivities = useMemo(() => (Array.isArray(stats?.recentActivities) ? stats.recentActivities : []), [stats?.recentActivities]);

  const shgData = useMemo(() => {
    return stats?.shgStats || {
      collectivesCount: 0,
      ordersCount: 0,
      totalSpend: 0,
      spendFormatted: '₹0'
    };
  }, [stats?.shgStats]);

  // ── Table Column Definitions (All Sortable) ──
  const onboardingColumns: ColumnDef<any>[] = useMemo(() => [
    { key: 'role', header: 'Stakeholder Category', sortable: true, width: 'w-[28%]', cell: (r) => <span className="font-bold text-slate-900">{r.role}</span> },
    { key: 'approved', header: 'Approved', sortable: true, align: 'right', width: 'w-[14%]', cell: (r) => <span className="font-black text-emerald-700">{r.approved}</span> },
    { key: 'pending', header: 'Pending Review', sortable: true, align: 'right', width: 'w-[16%]', cell: (r) => <span className="font-bold text-amber-700">{r.pending}</span> },
    { key: 'actionRequired', header: 'Action Required', sortable: true, align: 'right', width: 'w-[16%]', cell: (r) => <span className="font-bold text-rose-600">{r.actionRequired}</span> },
    { key: 'total', header: 'Total', sortable: true, align: 'right', width: 'w-[12%]', cell: (r) => <span className="font-black text-slate-900">{r.total}</span> },
    { key: 'approvalRate', header: 'Approval Rate', sortable: true, align: 'right', width: 'w-[14%]', cell: (r) => <span className="font-bold text-[#12335f]">{r.approvalRate}%</span> },
  ], []);

  const poStatusColumns: ColumnDef<any>[] = useMemo(() => [
    { key: 'status', header: 'Order Status', sortable: true, width: 'w-[34%]', cell: (p) => <span className="font-bold text-slate-900">{p.status}</span> },
    { key: 'count', header: 'PO Count', sortable: true, align: 'right', width: 'w-[20%]', cell: (p) => <span className="font-bold text-slate-800">{p.count}</span> },
    { key: 'value', header: 'Pipeline Value (₹)', sortable: true, align: 'right', width: 'w-[28%]', cell: (p) => <span className="font-black text-[#12335f]">₹{Number(p.value || 0).toLocaleString('en-IN')}</span> },
    { key: 'share', header: 'Share (%)', sortable: true, align: 'right', width: 'w-[18%]', cell: (p) => <span className="font-bold text-slate-700">{p.share}%</span> },
  ], []);

  const topBuyerColumns: ColumnDef<any>[] = useMemo(() => [
    { key: 'name', header: 'Buyer Organization', sortable: true, width: 'w-[38%]', cell: (b) => <span className="font-bold text-slate-900">{b.name}</span> },
    { key: 'orders', header: 'POs Placed', sortable: true, align: 'right', width: 'w-[16%]', cell: (b) => <span className="font-bold text-slate-800">{b.orders}</span> },
    { key: 'spend', header: 'Total Spend (₹)', sortable: true, align: 'right', width: 'w-[24%]', cell: (b) => <span className="font-black text-[#12335f]">₹{Number(b.spend || 0).toLocaleString('en-IN')}</span> },
    { key: 'avgOrderValue', header: 'Avg PO Value (₹)', sortable: true, align: 'right', width: 'w-[22%]', cell: (b) => <span className="font-semibold text-slate-700">₹{Number(b.avgOrderValue || 0).toLocaleString('en-IN')}</span> },
  ], []);

  const txnColumns: ColumnDef<any>[] = useMemo(() => [
    { key: 'name', header: 'Period', sortable: true, width: 'w-[34%]', cell: (t) => <span className="font-bold text-slate-900">{t.name}</span> },
    { key: 'count', header: 'Transactions', sortable: true, align: 'right', width: 'w-[26%]', cell: (t) => <span className="font-semibold text-slate-700">{t.count}</span> },
    { key: 'value', header: 'Settled Amount (₹)', sortable: true, align: 'right', width: 'w-[40%]', cell: (t) => <span className="font-black text-emerald-700">₹{Number(t.value || 0).toLocaleString('en-IN')}</span> },
  ], []);

  const milestoneColumns: ColumnDef<any>[] = useMemo(() => [
    { key: 'title', header: 'Purchase Order', sortable: true, width: 'w-[24%]', cell: (a) => <span className="font-bold text-slate-900">{a.title}</span> },
    { key: 'partyA', header: 'Buyer', sortable: true, width: 'w-[20%]', cell: (a) => <span className="text-xs font-semibold text-slate-700">{a.partyA}</span> },
    { key: 'partyB', header: 'Seller', sortable: true, width: 'w-[20%]', cell: (a) => <span className="text-xs font-semibold text-slate-700">{a.partyB}</span> },
    { key: 'amount', header: 'Amount (₹)', sortable: true, align: 'right', width: 'w-[14%]', cell: (a) => <span className="font-black text-[#12335f]">₹{Number(a.amount || 0).toLocaleString('en-IN')}</span> },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      align: 'center',
      width: 'w-[10%]',
      cell: (a) => (
        <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
          ['SETTLED', 'DELIVERED'].includes(String(a.status || '').toUpperCase())
            ? 'bg-emerald-100 text-emerald-800'
            : String(a.status || '').toUpperCase() === 'ACCEPTED'
            ? 'bg-blue-100 text-blue-800'
            : 'bg-amber-100 text-amber-800'
        }`}>
          {a.status}
        </span>
      ),
    },
    { key: 'date', header: 'Date', sortable: true, width: 'w-[12%]', cell: (a) => <span className="text-[11px] text-slate-500">{formatDateTime(a.date)}</span> },
  ], []);

  const geoColumns: ColumnDef<any>[] = useMemo(() => [
    { key: 'name', header: 'Region / Segment', sortable: true, width: 'w-[48%]', cell: (g) => <span className="font-bold text-slate-900">{g.name}</span> },
    { key: 'value', header: 'Organizations', sortable: true, align: 'right', width: 'w-[26%]', cell: (g) => <span className="font-black text-[#12335f]">{g.value}</span> },
    { key: 'share', header: 'Network Share (%)', sortable: true, align: 'right', width: 'w-[26%]', cell: (g) => <span className="font-bold text-slate-700">{g.share}%</span> },
  ], []);

  const clusterColumns: ColumnDef<any>[] = useMemo(() => [
    { key: 'name', header: 'Category / Sector', sortable: true, width: 'w-[34%]', cell: (c) => <span className="font-bold text-slate-900">{c.name}</span> },
    { key: 'orders', header: 'Purchase Orders', sortable: true, align: 'right', width: 'w-[16%]', cell: (c) => <span className="font-semibold text-slate-700">{c.orders} POs</span> },
    { key: 'spend', header: 'Total Spend (₹)', sortable: true, align: 'right', width: 'w-[22%]', cell: (c) => <span className="font-black text-[#12335f]">₹{Number(c.spend || 0).toLocaleString('en-IN')}</span> },
    { key: 'percentage', header: 'Spend Share', sortable: true, align: 'right', width: 'w-[14%]', cell: (c) => <span className="font-bold text-slate-700">{c.percentage}%</span> },
    {
      key: 'status',
      sortKey: 'orders',
      header: 'Status',
      sortable: true,
      align: 'center',
      width: 'w-[14%]',
      cell: (c) => (
        c.orders > 0 ? (
          <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">Active</span>
        ) : (
          <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-500">No Orders</span>
        )
      ),
    },
  ], []);

  // ── Export Handlers (PDF & Excel Only) ──
  const periodLabel = timeframe === 'custom'
    ? `${customStartDate || '-'} to ${customEndDate || '-'}`
    : timeframe.toUpperCase();

  const exportExcel = async () => {
    if (isExporting !== null) return;
    setIsExporting('excel');
    try {
      const engine = new ExcelEngine();
      const dateStr = formatDate(new Date());
      const docNum = `MIS-${Date.now().toString().slice(-6)}`;
      const generatedBy = user?.name ? `${user.name} (${String(user.role || '').toUpperCase()})` : 'System Administrator';

      const summaryRows = [
        { category: 'Verified Network', indicator: 'Verified MSME Sellers', volume: Number(stats?.activeSellers || 0), amount: 0, status: 'APPROVED' },
        { category: 'Verified Network', indicator: 'Verified Anchor Buyers & PSUs', volume: Number(stats?.activeBuyers || 0), amount: 0, status: 'APPROVED' },
        { category: 'Verified Network', indicator: 'Verified Women SHG Collectives', volume: Number(stats?.activeShg || 0), amount: 0, status: 'APPROVED' },
        { category: 'Onboarding', indicator: 'Pending Verification Reviews', volume: Number(onboardingPipeline.totals?.pending || 0), amount: 0, status: 'PENDING' },
        { category: 'Procurement', indicator: 'Total Purchase Orders', volume: Number(stats?.purchaseOrders || 0), amount: 0, status: String(stats?.activeProcurementValue || '₹0.00Cr') },
        { category: 'Procurement', indicator: 'Tender Success Rate', volume: Number(stats?.tenders || 0), amount: 0, status: String(stats?.tenderSuccessRate || '0%') },
        { category: 'Compliance', indicator: 'MSMED 45-Day Payment Adherence', volume: `${settlementHealth.onTimePaymentsCount} On-Time`, amount: 0, status: String(settlementHealth.complianceRate) },
        { category: 'Compliance', indicator: 'Escrow Custody Holdings', volume: `${settlementHealth.avgSettlementDays} Avg Days`, amount: 0, status: String(settlementHealth.escrowHeldValue) },
        { category: 'Local Linkage', indicator: 'Jharsuguda District Organizations', volume: Number(geographicLinkage.jharsugudaDistrict || 0), amount: 0, status: `${geographicLinkage.localLinkagePercent}% Local Share` },
        { category: 'Women SHG', indicator: 'SHG Executed Purchase Orders', volume: Number(shgData.ordersCount || 0), amount: Number(shgData.totalSpend || 0), status: 'ACTIVE' },
      ];

      const config: ExcelDocumentConfig = {
        documentTitle: 'Jharsuguda MSME & Industry Linkage Executive MIS',
        documentSubtitle: `JSGSMILE Official Report  |  Period: ${periodLabel}  |  Stakeholder: ${roleFilter.toUpperCase()}  |  Generated: ${dateStr}`,
        documentNumber: docNum,
        dateStr,
        logoUrl: '/logo.png',
        includeLogo: true,
        columns: [
          { header: 'Category', key: 'category', width: 20 },
          { header: 'Indicator', key: 'indicator', width: 34 },
          { header: 'Volume / Metric', key: 'volume', width: 20 },
          { header: 'Financial Value (₹)', key: 'amount', width: 22, isCurrency: true },
          { header: 'Share / Status', key: 'status', width: 22 },
        ],
        data: summaryRows,
        sheets: [
          {
            name: 'Executive Summary',
            documentTitle: 'Jharsuguda MSME & Industry Linkage Executive MIS',
            documentSubtitle: `Ref: ${docNum}  |  Period: ${periodLabel}  |  Generated: ${dateStr}  |  By: ${generatedBy}`,
            infoGrid: {
              'Ecosystem': 'Jharsuguda Industrial Hub',
              'Statutory Mandate': 'MSMED Act 2006 (45-Day Rule)',
              'Period': periodLabel,
              'Stakeholder Scope': roleFilter.toUpperCase(),
              'Active Procurement': String(stats?.activeProcurementValue || '₹0.00Cr'),
            },
            columns: [
              { header: 'Category', key: 'category', width: 20 },
              { header: 'Executive Indicator', key: 'indicator', width: 36 },
              { header: 'Volume / Metric', key: 'volume', width: 20 },
              { header: 'Financial Value (₹)', key: 'amount', width: 22, isCurrency: true },
              { header: 'Share / Status', key: 'status', width: 22 },
            ],
            data: summaryRows,
            notes: [
              'Official administrative report generated from JSGSMILE Portal database.',
              'Under Section 15 of the MSMED Act 2006, payment to MSME suppliers must be completed within 45 days.',
            ],
          },
          {
            name: 'Onboarding & Buyers',
            documentTitle: 'Onboarding Pipeline, PO Status & Top Anchor Buyers',
            columns: [
              { header: 'Section', key: 'section', width: 24 },
              { header: 'Label / Buyer', key: 'label', width: 34 },
              { header: 'Count / Approved', key: 'col1', width: 18 },
              { header: 'Pending / Value (₹)', key: 'col2', width: 22 },
              { header: 'Action Required / Info', key: 'col3', width: 20 },
            ],
            data: [
              ...onboardingTableRows.map((r: any) => ({
                section: 'Onboarding Pipeline',
                label: r.role,
                col1: `${r.approved} Approved`,
                col2: `${r.pending} Pending`,
                col3: `${r.actionRequired} Action Req (${r.approvalRate}%)`,
              })),
              ...poStatusData.map((p: any) => ({
                section: 'PO Status',
                label: p.status,
                col1: `${p.count} POs`,
                col2: `₹${Number(p.value || 0).toLocaleString('en-IN')}`,
                col3: `${p.share}% Share`,
              })),
              ...topBuyersData.map((b: any) => ({
                section: 'Top Anchor Buyer',
                label: b.name,
                col1: `${b.orders} POs`,
                col2: `₹${Number(b.spend || 0).toLocaleString('en-IN')}`,
                col3: `Avg ₹${Number(b.avgOrderValue || 0).toLocaleString('en-IN')}`,
              })),
            ],
          },
          {
            name: 'Category Spend & Geography',
            documentTitle: 'Category-wise Procurement Spend & Geographic Footprint',
            columns: [
              { header: 'Section', key: 'section', width: 22 },
              { header: 'Category / Region', key: 'name', width: 36 },
              { header: 'Orders / Orgs', key: 'orders', width: 18 },
              { header: 'Spend Value (₹)', key: 'spend', width: 22, isCurrency: true },
              { header: 'Share (%)', key: 'share', width: 18 },
            ],
            data: [
              ...clusterData.map((c: any) => ({
                section: 'Category Spend',
                name: c.name,
                orders: Number(c.orders || 0),
                spend: Number(c.spend || 0),
                share: `${c.percentage || 0}%`,
              })),
              ...geographicChartData.map((g: any) => ({
                section: 'Geographic Footprint',
                name: g.name,
                orders: Number(g.value || 0),
                spend: 0,
                share: `${g.share || 0}%`,
              })),
            ],
          },
          {
            name: 'Settlements & Milestones',
            documentTitle: 'Payment Settlement Trend & Recent Purchase Order Milestones',
            columns: [
              { header: 'Record Type', key: 'type', width: 20 },
              { header: 'Period / PO Title', key: 'title', width: 32 },
              { header: 'Parties / Count', key: 'parties', width: 34 },
              { header: 'Amount (₹)', key: 'amount', width: 22, isCurrency: true },
              { header: 'Status', key: 'status', width: 18 },
            ],
            data: [
              ...transactionData.map((t: any) => ({
                type: 'Settlement Trend',
                title: t.name,
                parties: `${t.count || 0} Transactions`,
                amount: Number(t.value || 0),
                status: 'SETTLED',
              })),
              ...recentActivities.map((act: any) => ({
                type: 'PO Milestone',
                title: act.title,
                parties: `${act.partyA || '-'} -> ${act.partyB || '-'}`,
                amount: Number(act.amount || 0),
                status: String(act.status || 'PENDING').toUpperCase(),
              })),
            ],
          },
        ],
      };

      const blob = await engine.generate(config);
      engine.download(blob, `jsg-smile-mis-report-${new Date().toISOString().slice(0, 10)}.xlsx`);
      toast.success('Excel workbook downloaded.');
    } catch (err) {
      console.error('Excel Export Failed:', err);
      toast.error('Failed to generate Excel workbook.');
    } finally {
      setIsExporting(null);
    }
  };

  const exportPdf = async () => {
    if (isExporting !== null) return;
    setIsExporting('pdf');
    try {
      const engine = new PdfEngine('l');
      const docConfig: DocumentConfig = {
        documentTitle: 'Jharsuguda Industry Linkage Executive MIS',
        documentNumber: `MIS-${Date.now().toString().slice(-6)}`,
        dateStr: formatDate(new Date()),
        status: 'OFFICIAL AUDIT COPY',
        issuerLogo: '/logo.png',
        issuerName: 'JSGSMILE — JHARSUGUDA MSME & INDUSTRY LINKAGE PORTAL',
        issuerSubtitle: 'District Industries Centre (DIC), Jharsuguda • Executive MIS & Linkage Analytics',
        parties: [
          {
            title: 'Monitoring Authority',
            name: 'District Industries Centre (DIC), Jharsuguda',
            address: 'Industrial Estate, Jharsuguda, Odisha - 768201',
            email: 'dic.jharsuguda@odisha.gov.in',
            details: ['Platform: JSGSMILE MSME Linkage Portal', 'Jurisdiction: Jharsuguda District']
          },
          {
            title: 'Executive Scope',
            name: 'State Industry & MSME Linkage Hub',
            address: 'Industrial Corridors (Vedanta, MCL, OPGC, NTPC)',
            details: [
              `Period: ${periodLabel}`,
              `Stakeholder Scope: ${roleFilter.toUpperCase()}`
            ]
          }
        ],
        infoGrid: {
          'Verified Sellers / Buyers / SHGs': `${stats?.activeSellers || 0} / ${stats?.activeBuyers || 0} / ${stats?.activeShg || 0}`,
          'Active Procurement Value': String(stats?.activeProcurementValue || 'INR 0.00Cr').replace('₹', 'INR '),
          'Purchase Orders / Tender Success': `${stats?.purchaseOrders || 0} POs / ${stats?.tenderSuccessRate || '0%'}`,
          'MSMED 45-Day Compliance': String(settlementHealth.complianceRate),
          'Pending Onboarding Reviews': String(onboardingPipeline.totals?.pending || 0),
        },
        tableHeaders: ['Sr. No.', 'Category / Sector', 'Purchase Orders', 'Procurement Spend (INR)', 'Spend Share', 'Status'],
        tableData: clusterData.length > 0
          ? clusterData.map((c: any, idx: number) => [
              String(idx + 1),
              c.name,
              String(c.orders),
              `INR ${Number(c.spend || 0).toLocaleString('en-IN')}`,
              `${c.percentage}%`,
              c.orders > 0 ? 'Active' : 'No Orders'
            ])
          : [['1', 'No category spend recorded', '0', 'INR 0', '0%', 'N/A']],
        extraSections: [
          {
            title: 'Onboarding Verification Pipeline',
            headers: ['Sr. No.', 'Stakeholder Type', 'Approved', 'Pending Review', 'Action Required', 'Approval Rate'],
            rows: onboardingTableRows.map((r: any, idx: number) => [
              String(idx + 1),
              r.role,
              String(r.approved || 0),
              String(r.pending || 0),
              String(r.actionRequired || 0),
              `${r.approvalRate}%`,
            ]),
          },
          {
            title: 'Top Anchor Buyers by Procurement Spend',
            headers: ['Sr. No.', 'Buyer Organization', 'Purchase Orders', 'Total Spend (INR)', 'Avg PO Value (INR)'],
            rows: topBuyersData.map((b: any, idx: number) => [
              String(idx + 1),
              b.name,
              String(b.orders || 0),
              `INR ${Number(b.spend || 0).toLocaleString('en-IN')}`,
              `INR ${Number(b.avgOrderValue || 0).toLocaleString('en-IN')}`,
            ]),
          },
          {
            title: 'Purchase Order Status Breakdown',
            headers: ['Sr. No.', 'Order Status', 'PO Count', 'Pipeline Value (INR)', 'Share'],
            rows: poStatusData.map((p: any, idx: number) => [
              String(idx + 1),
              p.status,
              String(p.count || 0),
              `INR ${Number(p.value || 0).toLocaleString('en-IN')}`,
              `${p.share}%`,
            ]),
          },
          {
            title: 'MSMED 45-Day Settlement & Geographic Linkage Summary',
            headers: ['Sr. No.', 'Indicator', 'Value / Metric', 'Statutory / Policy Context'],
            rows: [
              ['1', 'MSMED 45-Day Payment Adherence', String(settlementHealth.complianceRate), `${settlementHealth.onTimePaymentsCount} On-Time / ${settlementHealth.delayedCount} Delayed`],
              ['2', 'Escrow Custody Vault', String(settlementHealth.escrowHeldValue).replace('₹', 'INR '), `Avg Settlement: ${settlementHealth.avgSettlementDays} Days`],
              ['3', 'Jharsuguda District Organizations', String(geographicLinkage.jharsugudaDistrict || 0), `${geographicLinkage.localLinkagePercent}% Local Linkage Share`],
              ['4', 'Rest of Odisha / Inter-State', `${geographicLinkage.restOfOdisha || 0} / ${geographicLinkage.restOfIndia || 0}`, 'Regional & Specialized Supply'],
              ['5', 'Women SHG Sourcing Volume', String(shgData.spendFormatted).replace('₹', 'INR '), `${shgData.collectivesCount} Collectives • ${shgData.ordersCount} POs`],
            ],
          },
          {
            title: 'Recent Platform Purchase Order Milestones',
            headers: ['Sr. No.', 'Milestone', 'Buyer', 'Seller', 'Amount (INR)', 'Status'],
            rows: recentActivities.slice(0, 10).map((act: any, idx: number) => [
              String(idx + 1),
              act.title,
              act.partyA || '-',
              act.partyB || '-',
              `INR ${Number(act.amount || 0).toLocaleString('en-IN')}`,
              String(act.status || 'PENDING').toUpperCase(),
            ]),
          },
        ],
        notes: [
          'Statutory Note: Mandated tracking under MSMED Act 2006 Section 15 requires buyer settlements <= 45 days.',
          'Local Content Policy: Priority linkage given to registered MSMEs and Women SHGs in Jharsuguda District.',
        ],
        footerNote: 'JSGSMILE OFFICIAL EXECUTIVE MIS • FOR INTERNAL ADMINISTRATIVE AND STATUTORY REVIEW',
        signatoryMode: 'single' as const,
        singleSignatoryTitle: 'District Industries Centre (DIC)',
        singleSignatoryName: 'Monitoring & Compliance Officer',
      };

      const doc = await engine.generate(docConfig);
      doc.save(`jsg-smile-executive-mis-${new Date().toISOString().slice(0, 10)}.pdf`);
      toast.success('Branded PDF report downloaded.');
    } catch (err) {
      console.error('PDF Export Failed:', err);
      toast.error('Failed to generate PDF report.');
    } finally {
      setIsExporting(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1580px] space-y-5 px-3 sm:px-4 pb-16 pt-2 animate-in fade-in duration-300">
      {/* ── Compact Enterprise Header ── */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
            <img src="/logo.png" alt="JSGSMILE Logo" className="h-full w-full object-contain" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-black tracking-tight text-slate-950">
              Executive MIS & Linkage Analytics
            </h1>
            <p className="text-xs font-medium text-slate-500">
              Jharsuguda Industrial Hub • Verified ecosystem, procurement linkage & MSMED compliance
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={isRefreshing}
            aria-label="Refresh Dashboard Statistics"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 active:scale-95 transition disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-[#12335f]' : 'text-slate-500'}`} />
            <span>{isRefreshing ? 'Syncing...' : 'Sync'}</span>
          </button>

          <button
            type="button"
            onClick={exportPdf}
            disabled={isExporting !== null}
            title="Download Official JSGSMILE PDF Report"
            aria-label="Download Official JSGSMILE PDF Report"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#12335f]/20 bg-white px-3.5 text-xs font-black uppercase text-[#12335f] shadow-xs hover:bg-blue-50/70 active:scale-95 transition disabled:opacity-50"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{isExporting === 'pdf' ? 'Generating...' : 'PDF'}</span>
          </button>

          <button
            type="button"
            onClick={exportExcel}
            disabled={isExporting !== null}
            title="Download Multi-Sheet Branded Excel Workbook"
            aria-label="Download Multi-Sheet Branded Excel Workbook"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#12335f] px-3.5 text-xs font-black uppercase text-white shadow-xs hover:bg-[#0b2445] active:scale-95 transition disabled:opacity-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>{isExporting === 'excel' ? 'Generating...' : 'Excel'}</span>
          </button>
        </div>
      </div>

      {/* ── Proper Filter Bar (Quick Presets + Custom Date Range + Stakeholder Scope) ── */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 pr-1">
            <Filter className="h-4 w-4 text-[#12335f]" />
            <span className="text-xs font-black uppercase tracking-wider text-slate-700">Period:</span>
          </div>

          <div className="inline-flex flex-wrap items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            {[
              { id: '7d', label: '7D' },
              { id: '30d', label: '30D' },
              { id: '90d', label: '90D' },
              { id: '1y', label: '1Y' },
              { id: 'all', label: 'All' },
              { id: 'custom', label: 'Custom' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setTimeframe(p.id)}
                className={`rounded-md px-2.5 py-1.5 text-[11px] font-extrabold transition ${
                  timeframe === p.id
                    ? 'bg-[#12335f] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {timeframe === 'custom' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <label htmlFor="custom-start-date" className="text-[11px] font-bold text-slate-500">From</label>
                <input
                  id="custom-start-date"
                  type="date"
                  value={customStartDate}
                  max={customEndDate || undefined}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-slate-800 outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <label htmlFor="custom-end-date" className="text-[11px] font-bold text-slate-500">To</label>
                <input
                  id="custom-end-date"
                  type="date"
                  value={customEndDate}
                  min={customStartDate || undefined}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-slate-800 outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]"
                />
              </div>
            </div>
          )}

          <select
            id="role-select"
            aria-label="Stakeholder Role Filter"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-800 outline-none focus-visible:ring-2 focus-visible:ring-[#12335f] hover:border-slate-300 transition"
          >
            <option value="all">All Stakeholders</option>
            <option value="seller">MSME Suppliers Only</option>
            <option value="buyer">Anchor Buyers & PSUs</option>
            <option value="shg">Women SHG Collectives</option>
          </select>
        </div>

        <button
          type="button"
          onClick={resetFilters}
          className="inline-flex h-8 items-center justify-center gap-1.5 self-start lg:self-auto rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset</span>
        </button>
      </div>

      {/* ── Hero KPI Scorecard ── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Verified Sellers"
          value={stats?.activeSellers || 0}
          icon={ClipboardCheck}
          subtext="Suppliers & Fabricators"
          hint="Approved for procurement"
          tone="green"
          loading={isKpiLoading}
        />
        <KpiCard
          label="Verified Buyers"
          value={stats?.activeBuyers || 0}
          icon={Building2}
          subtext="Major Industrial Procurement"
          hint="Vedanta, MCL, OPGC, NTPC"
          tone="blue"
          loading={isKpiLoading}
        />
        <KpiCard
          label="Verified SHG"
          value={stats?.activeShg || 0}
          icon={Users}
          subtext="Approved SHG groups"
          hint="Women SHGs verified"
          tone="indigo"
          loading={isKpiLoading}
        />
        <KpiCard
          label="Active Procurement"
          value={stats?.activeProcurementValue || '₹0.00Cr'}
          icon={IndianRupee}
          subtext={`${stats?.purchaseOrders || 0} Purchase Orders`}
          hint={`Tender Success: ${stats?.tenderSuccessRate || '0%'}`}
          tone="emerald"
          loading={isKpiLoading}
        />
      </div>

      {/* ── Clean 4-Tab Pill Navigation ── */}
      <nav
        className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100/80 p-1.5"
        role="tablist"
        aria-label="MIS Reports Sub-Sections"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              aria-selected={isSelected}
              aria-controls={`panel-${tab.id}`}
              onClick={() => handleTabChange(tab.id)}
              className={`flex flex-1 sm:flex-initial items-center justify-center sm:justify-start gap-1.5 rounded-lg px-3.5 py-2 text-xs font-extrabold tracking-wide transition outline-none focus-visible:ring-2 focus-visible:ring-[#12335f] ${
                isSelected
                  ? 'bg-[#12335f] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-white hover:text-slate-900'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${isSelected ? 'text-sky-300' : 'text-slate-400'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* ── TAB PANEL 1: Executive Overview ── */}
      {activeTab === 'overview' && (
        <div id="panel-overview" role="tabpanel" aria-labelledby="tab-overview" className="space-y-6 animate-in fade-in duration-300">
          {/* Row 1: Verified Stakeholder Mix + Onboarding Pipeline */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card className="shadow-sm border-slate-200/90 rounded-2xl">
              <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-slate-100">
                <div>
                  <CardTitle className="text-sm font-black uppercase tracking-wide text-slate-900">
                    Verified Stakeholder Ecosystem
                  </CardTitle>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    Procurement-ready participants in selected scope
                  </p>
                </div>
                <span className="rounded-md bg-blue-50 px-2.5 py-1 text-[10px] font-black uppercase text-[#12335f]">
                  {totalVerifiedEntities} Verified
                </span>
              </CardHeader>
              <CardContent className="pt-4">
                {isDetailsLoading ? (
                  <div className="h-[260px] animate-pulse rounded-lg bg-slate-50 flex items-center justify-center text-xs font-bold text-slate-400">
                    Loading verified ecosystem...
                  </div>
                ) : verifiedMixData.length === 0 ? (
                  <div className="h-[260px] flex items-center justify-center text-xs font-semibold text-slate-400">
                    No verified stakeholders recorded in this period.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-4 items-center">
                    <div className="sm:col-span-3 h-[250px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={verifiedMixData}
                            cx="50%"
                            cy="50%"
                            innerRadius={58}
                            outerRadius={90}
                            paddingAngle={4}
                            stroke="none"
                            dataKey="count"
                            nameKey="name"
                            className="cursor-pointer"
                            onClick={(entry: any) => openDrilldown('stakeholder', entry?.name || entry?.payload?.name, entry?.name)}
                          >
                            {verifiedMixData.map((entry: any, idx: number) => (
                              <Cell key={entry.name} fill={entry.fill || PIE_COLORS[idx % PIE_COLORS.length]} className="cursor-pointer" />
                            ))}
                          </Pie>
                          <RechartsTooltip
                            formatter={(val: any, name: any, item: any) => [`${val} verified (${item?.payload?.value || 0}%)`, name]}
                            contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 10px 25px -5px rgb(0 0 0 / 0.1)', fontSize: '12px', fontWeight: 'bold' }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="sm:col-span-2 space-y-2.5">
                      {verifiedMixData.map((item: any, idx: number) => (
                        <button
                          key={item.name}
                          type="button"
                          onClick={() => openDrilldown('stakeholder', item.name, item.name)}
                          className="w-full text-left rounded-xl border border-slate-100 bg-slate-50/80 p-2.5 hover:border-[#12335f]/30 hover:bg-blue-50/30 transition cursor-pointer"
                        >
                          <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                            <span className="flex items-center gap-2">
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: item.fill || PIE_COLORS[idx % PIE_COLORS.length] }}
                              />
                              {item.name.replace('Verified ', '')}
                            </span>
                            <span className="font-black text-slate-950">{item.count}</span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${item.value}%`,
                                backgroundColor: item.fill || PIE_COLORS[idx % PIE_COLORS.length]
                              }}
                            />
                          </div>
                          <p className="mt-1 text-[10px] font-semibold text-slate-500">{item.value}% of verified network • Click to view</p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="shadow-sm border-slate-200/90 rounded-2xl">
              <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-slate-100">
                <div>
                  <CardTitle className="text-sm font-black uppercase tracking-wide text-slate-900">
                    Onboarding Verification Pipeline
                  </CardTitle>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    Approved vs pending compliance review vs action required
                  </p>
                </div>
                <span className="rounded-md bg-blue-50 px-2.5 py-1 text-[10px] font-black uppercase text-[#12335f]">
                  Avg: {stats?.avgOnboardingTime || '0 Days'}
                </span>
              </CardHeader>
              <CardContent className="h-[280px] pt-4">
                {isDetailsLoading ? (
                  <div className="h-full animate-pulse rounded-lg bg-slate-50 flex items-center justify-center text-xs font-bold text-slate-400">
                    Loading onboarding pipeline...
                  </div>
                ) : onboardingTableRows.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs font-semibold text-slate-400">
                    No onboarding pipeline records available.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={onboardingTableRows} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis dataKey="role" axisLine={false} tickLine={false} tick={{ fontSize: 11, fontWeight: 700, fill: '#475569' }} dy={6} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }} allowDecimals={false} />
                      <RechartsTooltip
                        cursor={{ fill: '#f8fafc' }}
                        contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 10px 25px -5px rgb(0 0 0 / 0.1)', fontSize: '12px', fontWeight: 'bold' }}
                      />
                      <Legend wrapperStyle={{ paddingTop: '12px', fontSize: '11px', fontWeight: 'bold' }} />
                      <Bar dataKey="approved" name="Approved" stackId="a" fill="#10b981" barSize={36} className="cursor-pointer" onClick={(d: any) => openDrilldown('onboarding', d?.role || d?.payload?.role, `${d?.role || ''} — Onboarding`)} />
                      <Bar dataKey="pending" name="Pending Review" stackId="a" fill="#f59e0b" barSize={36} className="cursor-pointer" onClick={(d: any) => openDrilldown('onboarding', d?.role || d?.payload?.role, `${d?.role || ''} — Onboarding`)} />
                      <Bar dataKey="actionRequired" name="Action Required" stackId="a" fill="#f43f5e" radius={[6, 6, 0, 0]} barSize={36} className="cursor-pointer" onClick={(d: any) => openDrilldown('onboarding', d?.role || d?.payload?.role, `${d?.role || ''} — Onboarding`)} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Table Below Row 1 Graphs */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
              Stakeholder Onboarding & Verification Breakdown
            </h3>
            <SortableReportTable
              data={onboardingTableRows}
              columns={onboardingColumns}
              keyExtractor={(r) => r.role}
              defaultSortKey="total"
              emptyTitle="No onboarding data"
              emptyDescription="No stakeholder registrations found for the selected filter."
            />
          </div>

          {/* Row 2: PO Status Breakdown + Top Anchor Buyers */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card className="shadow-sm border-slate-200/90 rounded-2xl">
              <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-slate-100">
                <div>
                  <CardTitle className="text-sm font-black uppercase tracking-wide text-slate-900">
                    Purchase Order Status & Pipeline
                  </CardTitle>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    Distribution of purchase orders by execution stage
                  </p>
                </div>
                <span className="rounded-md bg-emerald-50 px-2.5 py-1 text-[10px] font-black uppercase text-emerald-700">
                  {stats?.activeProcurementValue || '₹0.00Cr'}
                </span>
              </CardHeader>
              <CardContent className="h-[250px] pt-4">
                {poStatusData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs font-semibold text-slate-400">
                    No purchase orders recorded in this period.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={poStatusData} margin={{ top: 22, right: 20, left: -10, bottom: 0 }}>
                      <defs>
                        <linearGradient id="poBarGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#12335f" />
                          <stop offset="100%" stopColor="#2563eb" />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis dataKey="status" axisLine={false} tickLine={false} tick={{ fontSize: 11, fontWeight: 700, fill: '#475569' }} dy={6} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }} allowDecimals={false} />
                      <RechartsTooltip
                        cursor={{ fill: '#f8fafc' }}
                        formatter={(val: any, _name: any, item: any) => [
                          `${val} POs (₹${Number(item?.payload?.value || 0).toLocaleString('en-IN')})`,
                          'Volume'
                        ]}
                        contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 10px 25px -5px rgb(0 0 0 / 0.1)', fontSize: '12px', fontWeight: 'bold' }}
                      />
                      <Bar dataKey="count" name="Purchase Orders" fill="url(#poBarGrad)" radius={[6, 6, 0, 0]} maxBarSize={44} className="cursor-pointer" onClick={(d: any) => openDrilldown('po_status', d?.status || d?.payload?.status, `PO Status: ${d?.status || ''}`)}>
                        <LabelList dataKey="count" position="top" style={{ fontSize: 11, fontWeight: 800, fill: '#12335f' }} formatter={(v: any) => `${v} POs`} />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card className="shadow-sm border-slate-200/90 rounded-2xl">
              <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-slate-100">
                <div>
                  <CardTitle className="text-sm font-black uppercase tracking-wide text-slate-900">
                    Top Anchor Buyers by Spend
                  </CardTitle>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    Leading industrial buyers driving MSME procurement value
                  </p>
                </div>
                <span className="rounded-md bg-sky-50 px-2.5 py-1 text-[10px] font-black uppercase text-sky-800">
                  Top {topBuyersData.length} Buyers
                </span>
              </CardHeader>
              <CardContent className="h-[250px] pt-4">
                {topBuyersData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs font-semibold text-slate-400">
                    No buyer purchase order spend recorded in this period.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={topBuyersData} layout="vertical" margin={{ top: 8, right: 64, left: 16, bottom: 5 }}>
                      <defs>
                        <linearGradient id="buyerBarGrad" x1="0" y1="0" x2="1" y2="0">
                          <stop offset="0%" stopColor="#0284c7" />
                          <stop offset="100%" stopColor="#38bdf8" />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                      <XAxis
                        type="number"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 10, fill: '#64748b' }}
                        tickFormatter={(v) => v >= 10000000 ? `₹${(v / 10000000).toFixed(1)}Cr` : `₹${(v / 100000).toFixed(0)}L`}
                      />
                      <YAxis type="category" dataKey="name" width={145} axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 700, fill: '#1e293b' }} />
                      <RechartsTooltip
                        cursor={{ fill: '#f8fafc' }}
                        formatter={(val: any, _name: any, item: any) => [
                          `₹${Number(val).toLocaleString('en-IN')} (${item?.payload?.orders || 0} POs)`,
                          'Total Spend'
                        ]}
                        contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 10px 25px -5px rgb(0 0 0 / 0.1)', fontSize: '12px', fontWeight: 'bold' }}
                      />
                      <Bar dataKey="spend" fill="url(#buyerBarGrad)" radius={[0, 6, 6, 0]} maxBarSize={32} className="cursor-pointer" onClick={(d: any) => openDrilldown('buyer_spend', d?.name || d?.payload?.name, `Buyer: ${d?.name || ''}`)}>
                        <LabelList
                          dataKey="spend"
                          position="right"
                          style={{ fontSize: 11, fontWeight: 800, fill: '#0369a1' }}
                          formatter={(v: any) => {
                            const n = Number(v || 0);
                            return n >= 10000000 ? `₹${(n / 10000000).toFixed(2)}Cr` : `₹${(n / 100000).toFixed(1)}L`;
                          }}
                        />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Full-Width Tables Below Row 2 Graphs (Zero Horizontal Scroll) */}
          <div className="space-y-6">
            <div className="space-y-2.5">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
                Purchase Order Status Summary
              </h3>
              <SortableReportTable
                data={poStatusData}
                columns={poStatusColumns}
                keyExtractor={(p) => p.status}
                defaultSortKey="count"
                emptyTitle="No PO status data"
                emptyDescription="No purchase orders recorded in the selected period."
              />
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
                Top Anchor Buyers Leaderboard
              </h3>
              <SortableReportTable
                data={topBuyersData}
                columns={topBuyerColumns}
                keyExtractor={(b) => b.name}
                defaultSortKey="spend"
                emptyTitle="No buyer spend data"
                emptyDescription="No buyer purchase orders recorded in the selected period."
              />
            </div>
          </div>
        </div>
      )}

      {/* ── TAB PANEL 2: Procurement & Tenders ── */}
      {activeTab === 'procurement' && (
        <div id="panel-procurement" role="tabpanel" aria-labelledby="tab-procurement" className="space-y-6 animate-in fade-in duration-300">
          <ProcurementReportPage embedded />
        </div>
      )}

      {/* ── TAB PANEL 3: Settlements & MSMED 45d ── */}
      {activeTab === 'finance' && (
        <div id="panel-finance" role="tabpanel" aria-labelledby="tab-finance" className="space-y-6 animate-in fade-in duration-300">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card className="shadow-sm border-slate-200/90 rounded-2xl lg:col-span-2">
              <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-slate-100">
                <div>
                  <CardTitle className="text-sm font-black uppercase tracking-wide text-slate-900">
                    Payment Transaction Settlement Trend
                  </CardTitle>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    Disbursements released ({transactionSummary.totalCount} txns • ₹{transactionSummary.totalVal.toLocaleString('en-IN')})
                  </p>
                </div>
                <span className="rounded-md bg-emerald-50 px-2.5 py-1 text-[10px] font-black uppercase text-emerald-700">
                  Settlement Flow
                </span>
              </CardHeader>
              <CardContent className="h-[320px] pt-4">
                {transactionData.length === 0 ? (
                  <div className="h-full w-full flex items-center justify-center text-xs font-semibold text-slate-400">
                    No payment transaction records in this period.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={transactionData} margin={{ top: 15, right: 20, left: 10, bottom: 0 }}>
                      <defs>
                        <linearGradient id="txnGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }} dy={8} />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        tickFormatter={(v) => v >= 10000000 ? `₹${(v / 10000000).toFixed(1)}Cr` : `₹${(v / 100000).toFixed(0)}L`}
                      />
                      <RechartsTooltip
                        formatter={(val: any) => [`₹${Number(val).toLocaleString('en-IN')}`, 'Settled Value']}
                        contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 10px 25px -5px rgb(0 0 0 / 0.1)', fontSize: '12px', fontWeight: 'bold' }}
                      />
                      <Area type="monotone" dataKey="value" stroke="#10b981" strokeWidth={3} fill="url(#txnGradient)" dot={{ r: 3, fill: '#10b981' }} activeDot={{ r: 5 }} />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card className="shadow-sm border-slate-200/90 rounded-2xl lg:col-span-1">
              <CardHeader className="pb-2 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <Scale className="h-4 w-4 text-emerald-600" />
                  <CardTitle className="text-sm font-black uppercase tracking-wide text-slate-900">
                    MSMED 45-Day Compliance
                  </CardTitle>
                </div>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Section 15 statutory supplier protection
                </p>
              </CardHeader>
              <CardContent className="space-y-4 pt-4">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase text-emerald-900">Statutory Compliance</span>
                    <span className="text-xl font-black text-emerald-700">{settlementHealth.complianceRate}</span>
                  </div>
                  <div className="mt-2 h-2.5 w-full rounded-full bg-emerald-200/60 overflow-hidden">
                    <div className="h-full rounded-full bg-emerald-600 transition-all duration-500" style={{ width: settlementHealth.complianceRate }} />
                  </div>
                  <p className="mt-2 text-[11px] font-medium text-emerald-800">
                    Mandated limit: 45 calendar days. Portal average: <strong>{settlementHealth.avgSettlementDays} days</strong>.
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100">
                    <span className="font-semibold text-slate-600">On-Time Settlements (≤ 45 Days):</span>
                    <span className="font-black text-emerald-700">{settlementHealth.onTimePaymentsCount} Invoices</span>
                  </div>
                  <div className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100">
                    <span className="font-semibold text-slate-600">Delayed / Escalated (&gt; 45 Days):</span>
                    <span className="font-black text-rose-600">{settlementHealth.delayedCount} Invoices</span>
                  </div>
                  <div className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100">
                    <span className="font-semibold text-slate-600">Escrow Custody Vault:</span>
                    <span className="font-black text-[#12335f]">{settlementHealth.escrowHeldValue}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs py-1.5">
                    <span className="font-semibold text-slate-600">Legal Recourse Jurisdiction:</span>
                    <span className="font-bold text-slate-800">MSEFC Sambalpur Bench</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Sortable Tables Below Settlement Graph */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
              Period-wise Payment Settlement Summary
            </h3>
            <SortableReportTable
              data={transactionData}
              columns={txnColumns}
              keyExtractor={(t) => t.name}
              defaultSortKey="value"
              emptyTitle="No payment settlements"
              emptyDescription="No payment transactions recorded in the selected period."
            />
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
              Recent Purchase Order Milestones
            </h3>
            <SortableReportTable
              data={recentActivities}
              columns={milestoneColumns}
              keyExtractor={(a) => a.id}
              defaultSortKey="date"
              emptyTitle="No purchase order milestones"
              emptyDescription="No purchase order milestones recorded in the selected period."
            />
          </div>
        </div>
      )}

      {/* ── TAB PANEL 4: Category Spend & Local Linkage ── */}
      {activeTab === 'linkage' && (
        <div id="panel-linkage" role="tabpanel" aria-labelledby="tab-linkage" className="space-y-6 animate-in fade-in duration-300">
          {/* Geographic Footprint & SHG Impact */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card className="shadow-sm border-slate-200/90 rounded-2xl lg:col-span-2">
              <CardHeader className="pb-2 border-b border-slate-100">
                <CardTitle className="text-sm font-black uppercase tracking-wide text-slate-900">
                  Geographic Vendor Sourcing Footprint
                </CardTitle>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Organizations in Jharsuguda district versus Rest of Odisha and Inter-State
                </p>
              </CardHeader>
              <CardContent className="pt-5">
                <div className="grid grid-cols-1 md:grid-cols-5 gap-4 items-center">
                  <div className="md:col-span-2 h-[200px]">
                    {geographicChartData.every((g) => g.value === 0) ? (
                      <div className="h-full flex items-center justify-center text-xs text-slate-400 font-semibold">
                        No geographic data available.
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={geographicChartData.filter((g) => g.value > 0)}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius={48}
                            outerRadius={76}
                            paddingAngle={4}
                            stroke="none"
                            className="cursor-pointer"
                            onClick={(entry: any) => openDrilldown('geographic', entry?.name || entry?.payload?.name, `${entry?.name || ''} Organizations`)}
                          >
                            {geographicChartData.filter((g) => g.value > 0).map((entry) => (
                              <Cell key={entry.name} fill={entry.fill} className="cursor-pointer" />
                            ))}
                          </Pie>
                          <RechartsTooltip
                            formatter={(val: any, name: any) => [`${val} organizations`, name]}
                            contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 10px 25px -5px rgb(0 0 0 / 0.1)', fontSize: '12px', fontWeight: 'bold' }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    )}
                  </div>

                  <div className="md:col-span-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <button
                      type="button"
                      onClick={() => openDrilldown('geographic', 'Jharsuguda District', 'Jharsuguda District Organizations')}
                      className="rounded-xl border border-sky-200 bg-sky-50/50 p-3.5 text-center hover:border-[#12335f]/40 hover:bg-sky-50 transition cursor-pointer"
                    >
                      <MapPin className="h-5 w-5 text-[#12335f] mx-auto" />
                      <p className="mt-1.5 text-2xl font-black text-[#12335f]">{geographicLinkage.jharsugudaDistrict}</p>
                      <p className="text-[11px] font-black uppercase text-slate-700 mt-0.5">Jharsuguda</p>
                      <p className="text-[10px] font-semibold text-sky-700 mt-0.5">{geographicLinkage.localLinkagePercent}% local • View</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => openDrilldown('geographic', 'Rest of Odisha', 'Rest of Odisha Organizations')}
                      className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 text-center hover:border-indigo-400 hover:bg-indigo-50 transition cursor-pointer"
                    >
                      <Building2 className="h-5 w-5 text-indigo-700 mx-auto" />
                      <p className="mt-1.5 text-2xl font-black text-indigo-900">{geographicLinkage.restOfOdisha}</p>
                      <p className="text-[11px] font-black uppercase text-slate-700 mt-0.5">Rest of Odisha</p>
                      <p className="text-[10px] font-semibold text-indigo-700 mt-0.5">Statewide • View</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => openDrilldown('geographic', 'Inter-State', 'Inter-State Organizations')}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-center hover:border-slate-400 hover:bg-slate-100 transition cursor-pointer"
                    >
                      <Layers className="h-5 w-5 text-slate-600 mx-auto" />
                      <p className="mt-1.5 text-2xl font-black text-slate-900">{geographicLinkage.restOfIndia}</p>
                      <p className="text-[11px] font-black uppercase text-slate-700 mt-0.5">Inter-State</p>
                      <p className="text-[10px] font-semibold text-slate-500 mt-0.5">Specialized • View</p>
                    </button>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-sm border-slate-200/90 rounded-2xl lg:col-span-1">
              <CardHeader className="pb-2 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <HeartHandshake className="h-4 w-4 text-purple-600" />
                  <CardTitle className="text-sm font-black uppercase tracking-wide text-slate-900">
                    Women SHG Linkage
                  </CardTitle>
                </div>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Subhadra Yojana & grassroots enterprise impact
                </p>
              </CardHeader>
              <CardContent className="space-y-4 pt-4">
                <button
                  type="button"
                  onClick={() => openDrilldown('shg', 'Women SHG', 'Verified Women SHG Collectives')}
                  className="w-full text-left rounded-xl border border-purple-200 bg-purple-50/50 p-4 hover:border-purple-400 hover:bg-purple-50 transition cursor-pointer"
                >
                  <span className="text-xs font-black uppercase text-purple-900">SHG Sourcing Volume</span>
                  <p className="mt-1 text-2xl font-black text-purple-950">{shgData.spendFormatted}</p>
                  <p className="mt-1 text-xs text-purple-800 font-medium">{shgData.ordersCount} executed purchase orders • Click to view SHGs</p>
                </button>

                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                    <span className="font-semibold text-slate-600">Verified SHG Collectives:</span>
                    <span className="font-black text-slate-900">{shgData.collectivesCount} Collectives</span>
                  </div>
                  <div className="flex items-center justify-between py-1.5">
                    <span className="font-semibold text-slate-600">Average Order Value:</span>
                    <span className="font-bold text-slate-800">
                      ₹{shgData.ordersCount > 0 ? Math.round(shgData.totalSpend / shgData.ordersCount).toLocaleString('en-IN') : '0'}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Sortable Table Below Geographic Footprint */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
              Geographic Vendor Distribution Summary
            </h3>
            <SortableReportTable
              data={geographicChartData}
              columns={geoColumns}
              keyExtractor={(g) => g.name}
              defaultSortKey="value"
              emptyTitle="No geographic data"
              emptyDescription="No registered organization location data available."
            />
          </div>

          {/* Category Spend Chart + Sortable Table */}
          <Card className="shadow-sm border-slate-200/90 rounded-2xl">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <CardTitle className="text-sm font-black uppercase tracking-wide text-slate-900">
                  Procurement Spend by Category / Sector
                </CardTitle>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Actual purchase order expenditure grouped by product & service categories
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={categorySearch}
                  onChange={(e) => setCategorySearch(e.target.value)}
                  placeholder="Filter categories..."
                  aria-label="Filter categories"
                  className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs font-semibold text-slate-800 outline-none focus:border-[#12335f]"
                />
              </div>
            </CardHeader>
            <CardContent className="pt-4 space-y-6">
              <div className="h-[320px]">
                {clusterData.length === 0 ? (
                  <div className="h-full w-full flex items-center justify-center text-xs font-semibold text-slate-400">
                    No category procurement spend recorded in this period.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={clusterData.slice(0, 10)}
                      layout="vertical"
                      margin={{ top: 10, right: 30, left: 40, bottom: 5 }}
                    >
                      <defs>
                        <linearGradient id="catSpendGrad" x1="0" y1="0" x2="1" y2="0">
                          <stop offset="0%" stopColor="#12335f" />
                          <stop offset="100%" stopColor="#2563eb" />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                      <XAxis
                        type="number"
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v) => v >= 10000000 ? `₹${(v / 10000000).toFixed(1)}Cr` : `₹${(v / 100000).toFixed(0)}L`}
                        tick={{ fontSize: 11, fill: '#64748b' }}
                      />
                      <YAxis type="category" dataKey="name" width={150} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#1e293b', fontWeight: 600 }} />
                      <RechartsTooltip
                        cursor={{ fill: '#f8fafc' }}
                        formatter={(val: any) => [`₹${Number(val).toLocaleString('en-IN')}`, 'Procurement Spend']}
                        contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 10px 25px -5px rgb(0 0 0 / 0.1)', fontSize: '12px', fontWeight: 'bold' }}
                      />
                      <Bar dataKey="spend" fill="url(#catSpendGrad)" radius={[0, 6, 6, 0]} barSize={20} className="cursor-pointer" onClick={(d: any) => openDrilldown('category_spend', d?.name || d?.payload?.name, `Category: ${d?.name || ''}`)} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>

              <SortableReportTable
                data={clusterData}
                columns={clusterColumns}
                keyExtractor={(c) => c.name}
                defaultSortKey="spend"
                emptyTitle="No category procurement data"
                emptyDescription="No purchase order items matched your filter."
              />
            </CardContent>
          </Card>
        </div>
      )}

      {/* ── Interactive Chart Drill-Down Modal ── */}
      {drilldown && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 sm:p-6 backdrop-blur-xs animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
          aria-label={drilldown.label}
          onClick={() => setDrilldown(null)}
        >
          <div
            className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/80 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base sm:text-lg font-black text-slate-950">
                  {drilldownData?.title || drilldown.label}
                </h2>
                <p className="text-xs font-medium text-slate-500">
                  {isDrilldownLoading
                    ? 'Loading matching records...'
                    : `${filteredDrilldownRows.length} matching records`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:w-60">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={drilldownSearch}
                    onChange={(e) => setDrilldownSearch(e.target.value)}
                    placeholder="Search records..."
                    aria-label="Search drilldown records"
                    className="h-8 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs font-semibold text-slate-800 outline-none focus:border-[#12335f]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setDrilldown(null)}
                  aria-label="Close drilldown modal"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              {isDrilldownLoading ? (
                <div className="flex h-48 items-center justify-center text-xs font-bold text-slate-400">
                  Loading records...
                </div>
              ) : (
                <SortableReportTable
                  data={filteredDrilldownRows}
                  columns={drilldownColumns}
                  keyExtractor={(r, idx) => `${r.id || idx}`}
                  defaultSortKey={drilldownData?.kind === 'orders' ? 'amount' : 'name'}
                  emptyTitle="No matching records"
                  emptyDescription="No organizations or orders matched this chart segment."
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

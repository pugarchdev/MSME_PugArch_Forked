import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  Filter,
  Layers,
  Mail,
  Phone,
  RefreshCw,
  Search,
  ShieldAlert,
  TrendingUp,
  Users,
  UserX,
} from 'lucide-react';
import { Loader2 } from '../../../components/ui/loader';
import { Button } from '../../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card';
import { KpiCard } from '../../shared/KpiCard';
import { InlineError } from '../../shared/FeatureStates';
import { SearchableSelect, type SelectOption } from '../../../components/ui/SearchableSelect';
import { getApi } from '../../shared/apiClient';
import {
  DemandSupplyReportData,
  downloadDemandSupplyExcel,
  downloadDemandSupplyPdf,
} from '../utils/demandSupplyExport';

type DatePreset = '7d' | '14d' | '30d' | 'from_nov15' | 'all' | 'custom';
type StatusFilter = 'all' | 'live' | 'expired' | 'with_responses' | 'no_responses';
type DetailTab = 'procurements' | 'non_responders' | 'categories';
type ChartScope = 'demanded' | 'top_supply';
type SortDir = 'asc' | 'desc';

interface SortableThProps {
  label: string;
  active: boolean;
  dir: SortDir;
  onClick: () => void;
  align?: 'left' | 'center';
  className?: string;
}

function SortableTh({ label, active, dir, onClick, align = 'left', className = '' }: SortableThProps) {
  return (
    <th
      aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={`py-3 px-3 font-semibold select-none ${align === 'center' ? 'text-center' : 'text-left'} ${className}`}
    >
      <button
        type="button"
        onClick={onClick}
        className={`inline-flex items-center gap-1 hover:text-[#12335f] transition-colors ${
          align === 'center' ? 'justify-center' : ''
        } ${active ? 'text-[#12335f] font-bold' : 'text-slate-700'}`}
      >
        <span>{label}</span>
        {active ? (
          dir === 'asc' ? (
            <ArrowUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <ArrowDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          )
        ) : (
          <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
        )}
      </button>
    </th>
  );
}

const PIE_COLORS = ['#10b981', '#f43f5e', '#0284c7', '#f59e0b'];
const READINESS_COLORS = ['#0f766e', '#f59e0b', '#94a3b8'];

function toIstYyyyMmDd(date: Date): string {
  return date.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function getPresetDates(preset: Exclude<DatePreset, 'custom'>): { startDate: string; endDate: string; label: string } {
  const now = new Date();
  const todayStr = toIstYyyyMmDd(now);
  if (preset === '7d') {
    const d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    return { startDate: toIstYyyyMmDd(d), endDate: todayStr, label: 'Last 7 Days' };
  }
  if (preset === '14d') {
    const d = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
    return { startDate: toIstYyyyMmDd(d), endDate: todayStr, label: 'Last 14 Days' };
  }
  if (preset === '30d') {
    const d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    return { startDate: toIstYyyyMmDd(d), endDate: todayStr, label: 'Last 30 Days' };
  }
  if (preset === 'from_nov15') {
    return { startDate: '2026-11-15', endDate: todayStr, label: '15 Nov 2026 – Present' };
  }
  return { startDate: '', endDate: '', label: 'All Time' };
}

function formatIstDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export default function DemandSupplyReportPage({ embedded = false }: { embedded?: boolean }) {
  const initialRange = getPresetDates('14d');
  const [preset, setPreset] = useState<DatePreset>('14d');
  const [startDate, setStartDate] = useState<string>(initialRange.startDate);
  const [endDate, setEndDate] = useState<string>(initialRange.endDate);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [activeTab, setActiveTab] = useState<DetailTab>('procurements');
  const [chartScope, setChartScope] = useState<ChartScope>('demanded');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [exportingType, setExportingType] = useState<'excel' | 'pdf' | null>(null);

  const [procSort, setProcSort] = useState<{ field: 'bidNumber' | 'category' | 'buyerOrganizationName' | 'estimatedValue' | 'createdAt' | 'displayStatus' | 'responsesCount' | 'matchedSellersCount'; dir: SortDir }>({ field: 'createdAt', dir: 'desc' });
  const [nrSort, setNrSort] = useState<{ field: 'bidNumber' | 'category' | 'sellerName' | 'organizationName' | 'verificationStatus'; dir: SortDir }>({ field: 'bidNumber', dir: 'desc' });
  const [catSort, setCatSort] = useState<{ field: 'category' | 'rfqsFloated' | 'totalSellers' | 'verifiedBidEligibleSellers' | 'underReviewSellers' | 'productsCount' | 'supplyStatus'; dir: SortDir }>({ field: 'rfqsFloated', dir: 'desc' });

  const toggleSort = <T extends string>(
    current: { field: T; dir: SortDir },
    setter: React.Dispatch<React.SetStateAction<{ field: T; dir: SortDir }>>,
    field: T
  ) => {
    if (current.field === field) {
      setter({ field, dir: current.dir === 'asc' ? 'desc' : 'asc' });
    } else {
      setter({ field, dir: 'desc' });
    }
  };

  const periodLabel = useMemo(() => {
    if (preset !== 'custom') return getPresetDates(preset).label;
    if (startDate && endDate) return `${startDate} to ${endDate}`;
    if (startDate) return `From ${startDate}`;
    if (endDate) return `Up to ${endDate}`;
    return 'Custom Range';
  }, [preset, startDate, endDate]);

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    if (categoryFilter && categoryFilter !== 'all') params.set('category', categoryFilter);
    if (statusFilter && statusFilter !== 'all') params.set('status', statusFilter);
    return params.toString();
  }, [startDate, endDate, categoryFilter, statusFilter]);

  const {
    data: report,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useQuery<DemandSupplyReportData>({
    queryKey: ['admin-demand-supply-report', queryString],
    queryFn: () => getApi<DemandSupplyReportData>(`/api/admin/reports/demand-supply${queryString ? `?${queryString}` : ''}`),
    staleTime: 30_000,
  });

  const handlePresetSelect = (nextPreset: Exclude<DatePreset, 'custom'>) => {
    const dates = getPresetDates(nextPreset);
    setPreset(nextPreset);
    setStartDate(dates.startDate);
    setEndDate(dates.endDate);
  };

  const handleCustomDateChange = (type: 'start' | 'end', val: string) => {
    setPreset('custom');
    if (type === 'start') setStartDate(val);
    else setEndDate(val);
  };

  const handleResetFilters = () => {
    const d = getPresetDates('14d');
    setPreset('14d');
    setStartDate(d.startDate);
    setEndDate(d.endDate);
    setCategoryFilter('all');
    setStatusFilter('all');
    setSearchTerm('');
  };

  const handleDownloadExcel = async () => {
    if (!report) return;
    setExportingType('excel');
    try {
      await downloadDemandSupplyExcel(report, periodLabel);
    } finally {
      setExportingType(null);
    }
  };

  const handleDownloadPdf = async () => {
    if (!report) return;
    setExportingType('pdf');
    try {
      await downloadDemandSupplyPdf(report, periodLabel);
    } finally {
      setExportingType(null);
    }
  };

  const categorySelectOptions: SelectOption[] = useMemo(() => {
    const base: SelectOption[] = [{ value: 'all', label: 'All Categories' }];
    if (!report) return base;
    return [
      ...base,
      ...report.categorySupplyDemand.map((c) => ({
        value: c.category,
        label: c.category,
        badge: `${c.totalSellers} ${c.totalSellers === 1 ? 'seller' : 'sellers'}`,
      })),
    ];
  }, [report]);

  const statusSelectOptions: SelectOption[] = useMemo(
    () => [
      { value: 'all', label: 'All Procurements' },
      { value: 'with_responses', label: 'Got Responses' },
      { value: 'no_responses', label: 'Got No Responses' },
      { value: 'live', label: 'Still Live (Active)' },
      { value: 'expired', label: 'Closed / Past Due' },
    ],
    []
  );

  const categoryChartData = useMemo(() => {
    if (!report) return [];
    const list =
      chartScope === 'demanded'
        ? report.categorySupplyDemand.filter((c) => c.rfqsFloated > 0)
        : report.categorySupplyDemand.filter((c) => c.totalSellers > 0).slice(0, 12);
    return list.map((c) => ({
      name: c.category.length > 20 ? `${c.category.slice(0, 18)}…` : c.category,
      fullCategory: c.category,
      'Total Sellers': c.totalSellers,
      'Verified & Eligible': c.verifiedBidEligibleSellers,
      'RFQs Floated': c.rfqsFloated,
    }));
  }, [report, chartScope]);

  const responsePieData = useMemo(() => {
    if (!report) return [];
    const s = report.summary;
    return [
      { name: 'Got Responses', value: s.gotResponses },
      { name: 'Expired / Past Due (0 Resp.)', value: Math.max(0, s.noResponses - s.stillLive) },
      { name: 'Still Live (0 Resp. Yet)', value: s.stillLive },
    ].filter((d) => d.value > 0);
  }, [report]);

  const readinessPieData = useMemo(() => {
    if (!report) return [];
    const sr = report.summary.sellerReadiness;
    return [
      { name: 'Verified & Bid-Eligible', value: sr.verifiedAndBidEligible },
      { name: 'Under Compliance Review', value: sr.underReviewSellers },
      { name: 'Unverified / Disabled', value: Math.max(0, sr.totalSellers - sr.verifiedAndBidEligible - sr.underReviewSellers) },
    ].filter((d) => d.value > 0);
  }, [report]);

  const filteredProcurements = useMemo(() => {
    if (!report) return [];
    const q = searchTerm.trim().toLowerCase();
    const list = q
      ? report.procurements.filter(
          (p) =>
            p.bidNumber.toLowerCase().includes(q) ||
            p.title.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q) ||
            p.buyerOrganizationName.toLowerCase().includes(q)
        )
      : [...report.procurements];

    const mult = procSort.dir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      switch (procSort.field) {
        case 'estimatedValue':
        case 'responsesCount':
        case 'matchedSellersCount':
          return (a[procSort.field] - b[procSort.field]) * mult;
        case 'createdAt':
          return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * mult;
        default:
          return String(a[procSort.field] || '').localeCompare(String(b[procSort.field] || '')) * mult;
      }
    });
    return list;
  }, [report, searchTerm, procSort]);

  const flatNonResponders = useMemo(() => {
    if (!report) return [];
    const q = searchTerm.trim().toLowerCase();
    const rows: Array<{
      bidNumber: string;
      title: string;
      category: string;
      displayStatus: string;
      sellerName: string;
      organizationName: string | null;
      email: string | null;
      phone: string | null;
      verificationStatus: string;
      participateInBid: boolean;
      blockerReason: string;
    }> = [];
    for (const p of report.procurements) {
      for (const nr of p.nonRespondedSellers) {
        rows.push({
          bidNumber: p.bidNumber,
          title: p.title,
          category: p.category,
          displayStatus: p.displayStatus,
          ...nr,
        });
      }
    }
    const list = q
      ? rows.filter(
          (r) =>
            r.bidNumber.toLowerCase().includes(q) ||
            r.category.toLowerCase().includes(q) ||
            r.sellerName.toLowerCase().includes(q) ||
            (r.organizationName || '').toLowerCase().includes(q) ||
            (r.email || '').toLowerCase().includes(q) ||
            (r.phone || '').toLowerCase().includes(q) ||
            r.blockerReason.toLowerCase().includes(q)
        )
      : rows;

    const mult = nrSort.dir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      return String(a[nrSort.field] || '').localeCompare(String(b[nrSort.field] || '')) * mult;
    });
    return list;
  }, [report, searchTerm, nrSort]);

  const filteredCategories = useMemo(() => {
    if (!report) return [];
    const q = searchTerm.trim().toLowerCase();
    const list = q
      ? report.categorySupplyDemand.filter(
          (c) => c.category.toLowerCase().includes(q) || c.supplyStatus.toLowerCase().includes(q)
        )
      : [...report.categorySupplyDemand];

    const mult = catSort.dir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      switch (catSort.field) {
        case 'rfqsFloated':
        case 'totalSellers':
        case 'verifiedBidEligibleSellers':
        case 'underReviewSellers':
        case 'productsCount':
          return (a[catSort.field] - b[catSort.field]) * mult;
        default:
          return String(a[catSort.field] || '').localeCompare(String(b[catSort.field] || '')) * mult;
      }
    });
    return list;
  }, [report, searchTerm, catSort]);

  const s = report?.summary;
  const sr = s?.sellerReadiness;

  return (
    <div className={embedded ? 'w-full space-y-4 sm:space-y-5' : 'w-full px-2 sm:px-4 lg:px-6 py-3 sm:py-4 space-y-4 sm:space-y-5'}>
      {/* Live status announcement for screen readers */}
      <div className="sr-only" aria-live="polite" role="status">
        {isLoading || isFetching ? 'Loading demand and supply analytics report.' : report ? `Loaded ${report.summary.totalProcurements} procurements.` : ''}
      </div>

      {/* Compact Portal Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-1">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Procurement Demand &amp; Supply Analytics
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Analyze floated procurements, vendor responses, category-wise seller supply, contact details, and non-participation root causes.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="w-full sm:w-auto justify-center border-slate-300 text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${isFetching ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleDownloadExcel}
            disabled={!report || exportingType !== null}
            className="w-full sm:w-auto justify-center bg-[#0f766e] hover:bg-[#0d655e] text-white border-0"
          >
            {exportingType === 'excel' ? (
              <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" aria-hidden="true" />
            ) : (
              <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
            )}
            Export Excel (.xlsx)
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleDownloadPdf}
            disabled={!report || exportingType !== null}
            className="w-full sm:w-auto justify-center bg-[#12335f] hover:bg-[#0e2748] text-white border-0"
          >
            {exportingType === 'pdf' ? (
              <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
            )}
            Download PDF
          </Button>
        </div>
      </div>

      {/* KPI Strip (Above Filters) */}
      {report && s && sr && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3.5">
          <KpiCard
            label="Total Floated"
            value={s.totalProcurements}
            subtext={periodLabel}
            icon={ClipboardList}
            tone="blue"
          />
          <KpiCard
            label="Got Responses"
            value={s.gotResponses}
            subtext={`${s.responseRatePercent}% (${s.totalResponsesReceived} bids)`}
            icon={CheckCircle2}
            tone="green"
          />
          <KpiCard
            label="Still Live"
            value={s.stillLive}
            subtext={s.openPastDue > 0 ? `+${s.openPastDue} OPEN past due` : 'Active before deadline'}
            icon={TrendingUp}
            tone="blue"
          />
          <KpiCard
            label="No Responses"
            value={s.noResponses}
            subtext={`${s.zeroInvitationCount} had 0 direct invites`}
            icon={AlertCircle}
            tone="amber"
          />
          <KpiCard
            label="Non-Responders"
            value={s.totalNonRespondedOpportunities}
            subtext={`Out of ${s.totalMatchedOpportunities} category matches`}
            icon={UserX}
            tone="amber"
          />
          <KpiCard
            label="Bid-Eligible Sellers"
            value={`${sr.verifiedAndBidEligible} / ${sr.totalSellers}`}
            subtext={`${sr.underReviewSellers} under review`}
            icon={Users}
            tone="slate"
          />
        </div>
      )}

      {/* Filters Card */}
      <Card className="border-slate-200 shadow-xs">
        <CardContent className="p-3 sm:p-4 space-y-3 sm:space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#12335f]">
              <Filter className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Date Range &amp; Analytics Filters</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick date range presets">
              {(
                [
                  ['7d', 'Last 7 Days'],
                  ['14d', 'Last 14 Days'],
                  ['30d', 'Last 30 Days'],
                  ['from_nov15', 'From 15 Nov'],
                  ['all', 'All Time'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handlePresetSelect(key)}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium transition-colors border ${
                    preset === key
                      ? 'bg-[#12335f] text-white border-[#12335f]'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <div>
              <label htmlFor="ds-start-date" className="block text-xs font-medium text-slate-700 mb-1">
                Start Date
              </label>
              <div className="relative">
                <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" aria-hidden="true" />
                <input
                  id="ds-start-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => handleCustomDateChange('start', e.target.value)}
                  className="w-full pl-8 pr-2.5 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#12335f]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="ds-end-date" className="block text-xs font-medium text-slate-700 mb-1">
                End Date
              </label>
              <div className="relative">
                <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" aria-hidden="true" />
                <input
                  id="ds-end-date"
                  type="date"
                  value={endDate}
                  onChange={(e) => handleCustomDateChange('end', e.target.value)}
                  className="w-full pl-8 pr-2.5 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#12335f]"
                />
              </div>
            </div>

            <div>
              <label id="ds-category-label" htmlFor="ds-category-filter" className="block text-xs font-medium text-slate-700 mb-1">
                Category
              </label>
              <SearchableSelect
                id="ds-category-filter"
                aria-labelledby="ds-category-label"
                options={categorySelectOptions}
                value={categoryFilter}
                onChange={(val) => setCategoryFilter(val ? String(val) : 'all')}
                placeholder="All Categories"
                searchPlaceholder="Search category..."
                size="sm"
              />
            </div>

            <div>
              <label id="ds-status-label" htmlFor="ds-status-filter" className="block text-xs font-medium text-slate-700 mb-1">
                Response / Live Status
              </label>
              <SearchableSelect
                id="ds-status-filter"
                aria-labelledby="ds-status-label"
                options={statusSelectOptions}
                value={statusFilter}
                onChange={(val) => setStatusFilter((val ? String(val) : 'all') as StatusFilter)}
                placeholder="All Procurements"
                searchPlaceholder="Search status..."
                size="sm"
              />
            </div>

            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={handleResetFilters} className="w-full">
                Reset Filters
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {error && (
        <InlineError
          message={error instanceof Error ? error.message : 'Failed to load demand and supply report.'}
          onRetry={() => refetch()}
        />
      )}

      {isLoading && (
        <div className="flex flex-col items-center justify-center py-16 text-slate-600">
          <Loader2 className="w-8 h-8 animate-spin text-[#12335f] mb-3" aria-hidden="true" />
          <p className="text-sm font-medium">Analyzing procurements, vendor responses, and category supply…</p>
        </div>
      )}

      {report && s && sr && (
        <>

          {/* Root Causes Diagnostic Section */}
          <Card className="border-slate-200 shadow-xs">
            <CardHeader className="pb-2">
              <CardTitle className="text-base font-semibold text-[#12335f] flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-600" aria-hidden="true" />
                Why Responses Are Low — Diagnostic Root Causes
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
              {report.rootCauses.map((rc) => {
                const style =
                  rc.severity === 'critical'
                    ? 'border-rose-200 bg-rose-50/70'
                    : rc.severity === 'warning'
                    ? 'border-amber-200 bg-amber-50/70'
                    : 'border-slate-200 bg-slate-50';
                const badge =
                  rc.severity === 'critical'
                    ? 'bg-rose-100 text-rose-800'
                    : rc.severity === 'warning'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-slate-200 text-slate-800';
                return (
                  <div key={rc.code} className={`rounded-lg border p-3.5 ${style}`}>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">{rc.title}</h3>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-bold shrink-0 ${badge}`}>
                        {rc.metricValue}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 mt-1.5 leading-relaxed">{rc.description}</p>
                    <p className="text-xs font-medium text-[#12335f] mt-2">
                      Action: {rc.recommendation}
                    </p>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {/* Graphical Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* BarChart: Category Demand vs Supply */}
            <Card className="lg:col-span-2 border-slate-200 shadow-xs">
              <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2">
                <CardTitle className="text-base font-semibold text-[#12335f] flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#0f766e]" aria-hidden="true" />
                  Category Sellers vs. Procurements Floated
                </CardTitle>
                <div className="flex items-center gap-1 rounded-md border border-slate-200 p-0.5 bg-slate-50">
                  <button
                    type="button"
                    onClick={() => setChartScope('demanded')}
                    className={`px-2.5 py-1 text-xs rounded font-medium ${
                      chartScope === 'demanded' ? 'bg-[#12335f] text-white' : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    RFQ Categories
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartScope('top_supply')}
                    className={`px-2.5 py-1 text-xs rounded font-medium ${
                      chartScope === 'top_supply' ? 'bg-[#12335f] text-white' : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    Top Supply
                  </button>
                </div>
              </CardHeader>
              <CardContent className="h-[280px] sm:h-[340px] pt-2 px-2 sm:px-4">
                {categoryChartData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-sm text-slate-500">
                    No category data available for the selected filters.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={categoryChartData} margin={{ top: 10, right: 12, left: -12, bottom: 52 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" angle={-25} textAnchor="end" interval={0} height={60} tick={{ fontSize: 10, fill: '#334155' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#334155' }} />
                      <RechartsTooltip
                        formatter={(value: unknown, name: unknown) => [String(value), String(name)]}
                        labelFormatter={(_label, payload) => payload?.[0]?.payload?.fullCategory || ''}
                      />
                      <Legend verticalAlign="top" height={32} wrapperStyle={{ fontSize: '12px' }} />
                      <Bar dataKey="Total Sellers" fill="#0284c7" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Verified & Eligible" fill="#0f766e" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="RFQs Floated" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            {/* Donut Charts: Response Status & Seller Readiness */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
              <Card className="border-slate-200 shadow-xs">
                <CardHeader className="pb-1 px-4 pt-4">
                  <CardTitle className="text-sm font-semibold text-[#12335f]">
                    Procurement Response Breakdown
                  </CardTitle>
                </CardHeader>
                <CardContent className="h-[190px] pt-0 px-2">
                  {responsePieData.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs text-slate-500">No procurements in range.</div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={responsePieData} dataKey="value" nameKey="name" cx="50%" cy="42%" innerRadius={32} outerRadius={52} paddingAngle={3}>
                          {responsePieData.map((_, i) => (
                            <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <RechartsTooltip />
                        <Legend layout="horizontal" align="center" verticalAlign="bottom" wrapperStyle={{ fontSize: '11px' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>

              <Card className="border-slate-200 shadow-xs">
                <CardHeader className="pb-1 px-4 pt-4">
                  <CardTitle className="text-sm font-semibold text-[#12335f]">
                    Seller Verification Readiness ({sr.totalSellers})
                  </CardTitle>
                </CardHeader>
                <CardContent className="h-[190px] pt-0 px-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={readinessPieData} dataKey="value" nameKey="name" cx="50%" cy="42%" innerRadius={32} outerRadius={52} paddingAngle={3}>
                        {readinessPieData.map((_, i) => (
                          <Cell key={i} fill={READINESS_COLORS[i % READINESS_COLORS.length]} />
                        ))}
                      </Pie>
                      <RechartsTooltip />
                      <Legend layout="horizontal" align="center" verticalAlign="bottom" wrapperStyle={{ fontSize: '11px' }} />
                    </PieChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Daily Trend Chart (Modern Smooth AreaChart) */}
          {report.dailyTrend.length > 0 && (
            <Card className="border-slate-200 shadow-xs">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-semibold text-[#12335f] flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#0284c7]" aria-hidden="true" />
                  Daily Procurement Floating &amp; Response Trend (IST)
                </CardTitle>
              </CardHeader>
              <CardContent className="h-[250px] px-2 sm:px-4">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={report.dailyTrend.map((d) => ({
                      ...d,
                      shortDate: new Date(`${d.date}T00:00:00`).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                      }),
                    }))}
                    margin={{ top: 10, right: 16, left: -12, bottom: 6 }}
                  >
                    <defs>
                      <linearGradient id="gradResponded" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="gradNoResp" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.32} />
                        <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="gradFloated" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0284c7" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#0284c7" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="shortDate" tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                    <RechartsTooltip
                      contentStyle={{
                        borderRadius: '10px',
                        border: '1px solid #e2e8f0',
                        boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                        fontSize: '12px',
                      }}
                    />
                    <Legend verticalAlign="top" height={30} iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                    <Area
                      type="monotone"
                      dataKey="floated"
                      name="Total Floated"
                      stroke="#0284c7"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#gradFloated)"
                      activeDot={{ r: 5 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="withResponses"
                      name="Got Responses"
                      stroke="#10b981"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#gradResponded)"
                      activeDot={{ r: 5 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="noResponses"
                      name="No Responses"
                      stroke="#f43f5e"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#gradNoResp)"
                      activeDot={{ r: 5 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {/* Tabbed Detailed Analytical Tables */}
          <Card className="border-slate-200 shadow-xs">
            <CardHeader className="pb-3 border-b border-slate-100">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div className="flex flex-wrap gap-2" role="tablist" aria-label="Demand and supply report tables">
                  {(
                    [
                      ['procurements', `Procurements (${filteredProcurements.length})`],
                      ['non_responders', `Non-Responding Vendors (${flatNonResponders.length})`],
                      ['categories', `Category Demand vs Supply (${filteredCategories.length})`],
                    ] as const
                  ).map(([tabId, label]) => (
                    <button
                      key={tabId}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === tabId}
                      onClick={() => setActiveTab(tabId)}
                      className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                        activeTab === tabId
                          ? 'bg-[#12335f] text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full md:w-72">
                  <label htmlFor="ds-table-search" className="sr-only">
                    Search table records
                  </label>
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" aria-hidden="true" />
                  <input
                    id="ds-table-search"
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search bid, category, vendor…"
                    className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#12335f]"
                  />
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-0 overflow-x-auto">
              {activeTab === 'procurements' && (
                <table className="w-full min-w-[960px] text-left border-collapse text-xs sm:text-sm">
                  <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-3 font-semibold w-12 text-center">#</th>
                      <SortableTh label="Bid Number & Title" active={procSort.field === 'bidNumber'} dir={procSort.dir} onClick={() => toggleSort(procSort, setProcSort, 'bidNumber')} />
                      <SortableTh label="Category" active={procSort.field === 'category'} dir={procSort.dir} onClick={() => toggleSort(procSort, setProcSort, 'category')} />
                      <SortableTh label="Buyer Organization" active={procSort.field === 'buyerOrganizationName'} dir={procSort.dir} onClick={() => toggleSort(procSort, setProcSort, 'buyerOrganizationName')} />
                      <SortableTh label="Est. Value" active={procSort.field === 'estimatedValue'} dir={procSort.dir} onClick={() => toggleSort(procSort, setProcSort, 'estimatedValue')} />
                      <SortableTh label="Floated / Closing (IST)" active={procSort.field === 'createdAt'} dir={procSort.dir} onClick={() => toggleSort(procSort, setProcSort, 'createdAt')} />
                      <SortableTh label="Status" active={procSort.field === 'displayStatus'} dir={procSort.dir} onClick={() => toggleSort(procSort, setProcSort, 'displayStatus')} />
                      <SortableTh label="Resp." active={procSort.field === 'responsesCount'} dir={procSort.dir} onClick={() => toggleSort(procSort, setProcSort, 'responsesCount')} align="center" />
                      <SortableTh label="Matched" active={procSort.field === 'matchedSellersCount'} dir={procSort.dir} onClick={() => toggleSort(procSort, setProcSort, 'matchedSellersCount')} align="center" />
                      <th className="py-3 px-4 font-semibold">Responded / Non-Responded</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredProcurements.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="py-10 text-center text-slate-500">
                          No procurements found for the selected filters.
                        </td>
                      </tr>
                    ) : (
                      filteredProcurements.map((p, idx) => (
                        <tr key={p.id} className="hover:bg-slate-50/70 align-top">
                          <td className="py-3 px-3 text-center text-slate-500 font-medium">{idx + 1}</td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-[#12335f]">{p.bidNumber}</div>
                            <div className="text-slate-700 text-xs mt-0.5">{p.title}</div>
                          </td>
                          <td className="py-3 px-3 text-slate-700">{p.category}</td>
                          <td className="py-3 px-3 text-slate-700 text-xs">{p.buyerOrganizationName}</td>
                          <td className="py-3 px-3 font-medium text-slate-900 whitespace-nowrap">{formatInr(p.estimatedValue)}</td>
                          <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                            <div>In: {formatIstDateTime(p.createdAt)}</div>
                            <div>End: {formatIstDateTime(p.endDate)}</div>
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${
                                p.displayStatus === 'LIVE'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : p.displayStatus === 'OPEN_PAST_DUE'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-200 text-slate-800'
                              }`}
                            >
                              {p.displayStatus}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-slate-900">{p.responsesCount}</td>
                          <td className="py-3 px-3 text-center text-slate-700">{p.matchedSellersCount}</td>
                          <td className="py-3 px-4 text-xs space-y-1.5 max-w-sm">
                            {p.respondedSellers.length > 0 && (
                              <div className="text-emerald-800 bg-emerald-50 border border-emerald-200 rounded p-1.5 space-y-0.5">
                                <div className="font-semibold">Responded ({p.respondedSellers.length}):</div>
                                {p.respondedSellers.map((r) => (
                                  <div key={r.sellerId}>
                                    {r.sellerName} ({r.quotedAmount !== null ? formatInr(r.quotedAmount) : 'N/A'})
                                    {(r.email || r.phone) && (
                                      <span className="text-emerald-700"> · {r.phone || r.email}</span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                            {p.nonRespondedCount > 0 ? (
                              <div className="text-rose-800 bg-rose-50 border border-rose-200 rounded p-1.5">
                                <span className="font-semibold">Did Not Respond ({p.nonRespondedCount}):</span>{' '}
                                {p.nonRespondedSellers.map((nr) => nr.sellerName).join(', ')}
                              </div>
                            ) : p.matchedSellersCount === 0 ? (
                              <div className="text-amber-800 bg-amber-50 border border-amber-200 rounded p-1.5">
                                0 sellers registered in this category
                              </div>
                            ) : null}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}

              {activeTab === 'non_responders' && (
                <table className="w-full min-w-[1050px] text-left border-collapse text-xs sm:text-sm">
                  <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-3 font-semibold w-12 text-center">#</th>
                      <SortableTh label="Bid Number" active={nrSort.field === 'bidNumber'} dir={nrSort.dir} onClick={() => toggleSort(nrSort, setNrSort, 'bidNumber')} />
                      <SortableTh label="Category" active={nrSort.field === 'category'} dir={nrSort.dir} onClick={() => toggleSort(nrSort, setNrSort, 'category')} />
                      <SortableTh label="Seller Name" active={nrSort.field === 'sellerName'} dir={nrSort.dir} onClick={() => toggleSort(nrSort, setNrSort, 'sellerName')} />
                      <SortableTh label="Organization / Business" active={nrSort.field === 'organizationName'} dir={nrSort.dir} onClick={() => toggleSort(nrSort, setNrSort, 'organizationName')} />
                      <th className="py-3 px-3 font-semibold">Contact Details</th>
                      <SortableTh label="Verification" active={nrSort.field === 'verificationStatus'} dir={nrSort.dir} onClick={() => toggleSort(nrSort, setNrSort, 'verificationStatus')} />
                      <th className="py-3 px-4 font-semibold">Likely Blocker / Issue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {flatNonResponders.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-slate-500">
                          No non-responding category sellers for the selected filters.
                        </td>
                      </tr>
                    ) : (
                      flatNonResponders.map((nr, idx) => (
                        <tr key={`${nr.bidNumber}-${nr.sellerName}-${idx}`} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 text-center text-slate-500 font-medium">{idx + 1}</td>
                          <td className="py-2.5 px-3 font-semibold text-[#12335f]">
                            <div>{nr.bidNumber}</div>
                            <div className="text-xs font-normal text-slate-500">{nr.title}</div>
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">{nr.category}</td>
                          <td className="py-2.5 px-3 font-medium text-slate-900">{nr.sellerName}</td>
                          <td className="py-2.5 px-3 text-slate-700">
                            {nr.organizationName || <span className="text-slate-400 italic">Not Linked</span>}
                          </td>
                          <td className="py-2.5 px-3 text-xs text-slate-700 space-y-0.5">
                            {nr.email && (
                              <div className="flex items-center gap-1.5">
                                <Mail className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                                <a href={`mailto:${nr.email}`} className="hover:underline text-[#12335f] break-all">
                                  {nr.email}
                                </a>
                              </div>
                            )}
                            {nr.phone && (
                              <div className="flex items-center gap-1.5">
                                <Phone className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                                <a href={`tel:${nr.phone}`} className="hover:underline font-medium text-slate-800 whitespace-nowrap">
                                  {nr.phone}
                                </a>
                              </div>
                            )}
                            {!nr.email && !nr.phone && <span className="text-slate-400">—</span>}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${
                                nr.verificationStatus === 'VERIFIED'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : nr.verificationStatus === 'UNDER_REVIEW'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {nr.verificationStatus}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-slate-700">{nr.blockerReason}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}

              {activeTab === 'categories' && (
                <table className="w-full min-w-[920px] text-left border-collapse text-xs sm:text-sm">
                  <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-3 font-semibold w-12 text-center">#</th>
                      <SortableTh label="Category Name" active={catSort.field === 'category'} dir={catSort.dir} onClick={() => toggleSort(catSort, setCatSort, 'category')} />
                      <th className="py-3 px-3 font-semibold text-center">In Master?</th>
                      <SortableTh label="RFQs Floated" active={catSort.field === 'rfqsFloated'} dir={catSort.dir} onClick={() => toggleSort(catSort, setCatSort, 'rfqsFloated')} align="center" />
                      <SortableTh label="Total Sellers" active={catSort.field === 'totalSellers'} dir={catSort.dir} onClick={() => toggleSort(catSort, setCatSort, 'totalSellers')} align="center" />
                      <SortableTh label="Verified & Eligible" active={catSort.field === 'verifiedBidEligibleSellers'} dir={catSort.dir} onClick={() => toggleSort(catSort, setCatSort, 'verifiedBidEligibleSellers')} align="center" />
                      <SortableTh label="Under Review" active={catSort.field === 'underReviewSellers'} dir={catSort.dir} onClick={() => toggleSort(catSort, setCatSort, 'underReviewSellers')} align="center" />
                      <SortableTh label="Products / Services" active={catSort.field === 'productsCount'} dir={catSort.dir} onClick={() => toggleSort(catSort, setCatSort, 'productsCount')} align="center" />
                      <SortableTh label="Supply Assessment" active={catSort.field === 'supplyStatus'} dir={catSort.dir} onClick={() => toggleSort(catSort, setCatSort, 'supplyStatus')} />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredCategories.map((c, idx) => (
                      <tr key={c.category} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 text-center text-slate-500 font-medium">{idx + 1}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-900">{c.category}</td>
                        <td className="py-2.5 px-3 text-center">
                          {c.inCategoryMaster ? 'Yes' : <span className="text-rose-700 font-semibold">No</span>}
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold text-[#12335f]">{c.rfqsFloated}</td>
                        <td className="py-2.5 px-3 text-center font-semibold text-slate-900">{c.totalSellers}</td>
                        <td className="py-2.5 px-3 text-center text-emerald-700 font-semibold">{c.verifiedBidEligibleSellers}</td>
                        <td className="py-2.5 px-3 text-center text-amber-700">{c.underReviewSellers}</td>
                        <td className="py-2.5 px-3 text-center text-slate-700">
                          {c.productsCount} / {c.servicesCount}
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${
                              c.supplyStatus.startsWith('CRITICAL')
                                ? 'bg-rose-100 text-rose-800'
                                : c.supplyStatus.includes('Bottleneck') || c.supplyStatus.includes('Thin') || c.supplyStatus.includes('Low')
                                ? 'bg-amber-100 text-amber-800'
                                : c.supplyStatus.includes('Good')
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {c.supplyStatus.startsWith('CRITICAL') && <AlertTriangle className="w-3 h-3" aria-hidden="true" />}
                            {c.supplyStatus}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

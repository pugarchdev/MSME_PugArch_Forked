/**
 * CategoryVolumeAnalysisPage — Category-wise Volume, Vendor Supply & Insights
 *
 * Dedicated Admin & Master Admin Analytics Page:
 * - Route: /admin/analytics/category-volume
 * - Access: Strictly restricted to Admin & Master Admin
 * - Authentic database data only (zero mock / seed fallback)
 */

import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import {
  BarChart3,
  ListFilter,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  RefreshCw,
  Download,
  Layers,
  TrendingUp,
  IndianRupee,
  Package,
  ShoppingCart,
  Award,
  Search,
  Users,
  FileSpreadsheet,
  ChevronDown,
  ChevronRight,
  Mail,
  Phone,
  AlertTriangle,
} from 'lucide-react';
import { Loader2 } from '@/components/ui/loader';
import { Button } from '../../../components/ui/button';
import { Card, CardContent } from '../../../components/ui/card';
import { KpiCard } from '../../shared/KpiCard';
import { InlineError } from '../../shared/FeatureStates';
import { getApi } from '../../shared/apiClient';
import { downloadCsv } from '../../shared/exportUtils';
import {
  CategoryVolumeExportItem,
  CategoryVolumeExportSummary,
  downloadCategoryVolumeExcel,
  downloadCategoryVolumePdf,
} from '../utils/categoryVolumeExport';

export type CategoryVolumeItem = CategoryVolumeExportItem;
export type CategoryVolumeSummary = CategoryVolumeExportSummary;

export interface CategoryVolumeResponse {
  summary: CategoryVolumeSummary;
  categories: CategoryVolumeItem[];
}

type SortField = 'vendorCount' | 'rfqCount' | 'productCount' | 'transactionCount' | 'totalAmount' | 'category';
type SortOrder = 'asc' | 'desc';
type ViewMode = 'list' | 'graph';
type GraphMetric = 'vendors' | 'count' | 'amount' | 'rfqs';
type ScopeFilter = 'active' | 'all' | 'zero_vendors';

export const formatCompactInr = (amount: number): string => {
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(1).replace(/\.0$/, '')}Cr`;
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(1).replace(/\.0$/, '')}L`;
  if (amount >= 1000) return `₹${(amount / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return `₹${amount.toLocaleString('en-IN')}`;
};

export const formatInr = (amount: number): string => `₹${Math.round(amount).toLocaleString('en-IN')}`;

const CategoryAxisTick = (props: any) => {
  const { x, y, payload } = props;
  if (!payload || payload.value === undefined) return null;
  const fullText = String(payload.value);
  const maxLength = 15;
  const displayText = fullText.length > maxLength ? `${fullText.substring(0, maxLength)}…` : fullText;

  return (
    <g transform={`translate(${x},${y})`}>
      <title>{fullText}</title>
      <text x={0} y={0} dy={12} textAnchor="end" fill="#475569" fontSize={10} fontWeight={600} transform="rotate(-32)">
        {displayText}
      </text>
    </g>
  );
};

export default function CategoryVolumeAnalysisPage() {
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [graphMetric, setGraphMetric] = useState<GraphMetric>('vendors');
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('active');
  const [sortField, setSortField] = useState<SortField>('vendorCount');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);
  const [exporting, setExporting] = useState<'excel' | 'pdf' | null>(null);

  const { data, isLoading, error, refetch, isFetching } = useQuery<CategoryVolumeResponse>({
    queryKey: ['admin', 'reports', 'category-volume'] as const,
    queryFn: () => getApi<CategoryVolumeResponse>('/api/admin/reports/category-volume'),
    staleTime: 60_000,
  });

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortOrder(field === 'category' ? 'asc' : 'desc');
    }
  };

  const filteredAndSortedCategories = useMemo(() => {
    if (!data?.categories) return [];

    let list = [...data.categories];

    if (scopeFilter === 'active') {
      list = list.filter((c) => c.vendorCount > 0 || c.transactionCount > 0 || c.rfqCount > 0 || c.productCount > 0);
    } else if (scopeFilter === 'zero_vendors') {
      list = list.filter((c) => c.vendorCount === 0);
    }

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase().trim();
      list = list.filter(
        (item) =>
          item.category.toLowerCase().includes(q) ||
          item.vendors.some(
            (v) =>
              v.sellerName.toLowerCase().includes(q) ||
              (v.organizationName || '').toLowerCase().includes(q)
          )
      );
    }

    list.sort((a, b) => {
      let comparison = 0;
      if (sortField === 'category') {
        comparison = a.category.localeCompare(b.category);
      } else {
        comparison = (a[sortField] || 0) - (b[sortField] || 0);
      }
      return sortOrder === 'desc' ? -comparison : comparison;
    });

    return list;
  }, [data?.categories, scopeFilter, searchTerm, sortField, sortOrder]);

  const handleExportCsv = () => {
    if (!filteredAndSortedCategories.length) return;
    const rows = filteredAndSortedCategories.map((item, index) => ({
      '#': index + 1,
      Category: item.category,
      Vendors: item.vendorCount,
      'Verified Vendors': item.verifiedVendorCount,
      'RFQs Floated': item.rfqCount,
      Products: item.productCount,
      'Transaction Count': item.transactionCount,
      'Total Amount (INR)': item.totalAmount,
      '% of Transactions': `${item.percentageTransactions}%`,
      '% of Value': `${item.percentageValue}%`,
      'Vendors List': item.vendors.map((v) => v.sellerName).join('; '),
    }));
    downloadCsv(`category_volume_analysis_${new Date().toISOString().split('T')[0]}.csv`, rows);
  };

  const handleExportExcel = async () => {
    if (!data) return;
    setExporting('excel');
    try {
      await downloadCategoryVolumeExcel(data.summary, filteredAndSortedCategories);
    } finally {
      setExporting(null);
    }
  };

  const handleExportPdf = async () => {
    if (!data) return;
    setExporting('pdf');
    try {
      await downloadCategoryVolumePdf(data.summary, filteredAndSortedCategories);
    } finally {
      setExporting(null);
    }
  };

  const chartData = useMemo(() => {
    return filteredAndSortedCategories.slice(0, 18);
  }, [filteredAndSortedCategories]);

  const SortIcon = ({ field }: { field: SortField }) =>
    sortField === field ? (
      sortOrder === 'asc' ? (
        <ArrowUp className="h-3 w-3 text-[#12335f]" aria-hidden="true" />
      ) : (
        <ArrowDown className="h-3 w-3 text-[#12335f]" aria-hidden="true" />
      )
    ) : (
      <ArrowUpDown className="h-3 w-3 text-slate-400" aria-hidden="true" />
    );

  return (
    <div className="w-full px-2 sm:px-4 lg:px-6 py-3 sm:py-4 space-y-4 sm:space-y-5 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Category-wise Volume, Vendor Supply &amp; Insights
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-600">
            Explore registered vendors per category, RFQs floated, catalog products, and purchase order volume.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="View Switcher"
            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-1"
          >
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-pressed={viewMode === 'list'}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition-all ${
                viewMode === 'list' ? 'bg-white text-[#12335f] shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ListFilter className="h-3.5 w-3.5" aria-hidden="true" />
              List View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('graph')}
              aria-pressed={viewMode === 'graph'}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition-all ${
                viewMode === 'graph' ? 'bg-white text-[#12335f] shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              Graph View
            </button>
          </div>

          <Button type="button" variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${isFetching ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={handleExportCsv} disabled={!filteredAndSortedCategories.length}>
            <Download className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
            CSV
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleExportExcel}
            disabled={!data || exporting !== null}
            className="bg-[#0f766e] hover:bg-[#0d655e] text-white border-0"
          >
            {exporting === 'excel' ? (
              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" aria-hidden="true" />
            ) : (
              <FileSpreadsheet className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
            )}
            Excel (.xlsx)
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleExportPdf}
            disabled={!data || exporting !== null}
            className="bg-[#12335f] hover:bg-[#0e2748] text-white border-0"
          >
            {exporting === 'pdf' ? (
              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
            )}
            PDF
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-20 text-slate-500">
          <Loader2 className="h-8 w-8 animate-spin text-[#12335f] mb-3" />
          <p className="text-sm font-medium">Loading category analytics &amp; vendor mappings…</p>
        </div>
      ) : error ? (
        <InlineError
          message={error instanceof Error ? error.message : 'Failed to load category volume data'}
          onRetry={() => refetch()}
        />
      ) : data ? (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3.5">
            <KpiCard
              label="Categories w/ Vendors"
              value={`${data.summary.categoriesWithVendors} / ${data.summary.totalCategoriesInSystem}`}
              subtext={`${data.summary.zeroVendorCategories} have 0 vendors`}
              icon={Layers}
              tone="blue"
            />
            <KpiCard
              label="Registered Vendors"
              value={data.summary.totalRegisteredVendors}
              subtext={`${data.summary.verifiedBidEligibleVendors} verified & eligible`}
              icon={Users}
              tone="teal"
            />
            <KpiCard
              label="Top Vendor Category"
              value={data.summary.topVendorCategory}
              subtext="Deepest supplier pool"
              icon={Award}
              tone="amber"
            />
            <KpiCard
              label="Total POs"
              value={data.summary.totalTransactions}
              subtext="Procurement POs"
              icon={ShoppingCart}
              tone="purple"
            />
            <KpiCard
              label="Total PO Value"
              value={formatCompactInr(data.summary.totalTransactionValue)}
              subtext={formatInr(data.summary.totalTransactionValue)}
              icon={IndianRupee}
              tone="green"
            />
            <KpiCard
              label="RFQs Floated"
              value={data.summary.totalRfqsFloated}
              subtext={`Avg PO: ${formatCompactInr(data.summary.averageTransactionValue)}`}
              icon={TrendingUp}
              tone="slate"
            />
          </div>

          {/* Search & Scope Filter Bar */}
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
            <div className="relative flex-1 lg:max-w-md">
              <label htmlFor="cat-vol-search" className="sr-only">
                Search categories or vendors
              </label>
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" aria-hidden="true" />
              <input
                id="cat-vol-search"
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search category or vendor name (e.g. Electrical, Stylus)..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50/50 pl-9 pr-3 py-1.5 text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:border-[#12335f] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#12335f]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5" role="group" aria-label="Category scope filter">
                {(
                  [
                    ['active', 'With Vendors / Activity'],
                    ['all', `All Categories (${data.categories.length})`],
                    ['zero_vendors', `0-Vendor Categories (${data.summary.zeroVendorCategories})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setScopeFilter(key)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                      scopeFilter === key
                        ? 'bg-[#12335f] text-white border-[#12335f]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="text-xs font-semibold text-slate-500">
                Showing <strong className="text-slate-800">{filteredAndSortedCategories.length}</strong> categories
              </div>
            </div>
          </div>

          {/* VIEW: LIST VIEW */}
          {viewMode === 'list' && (
            <Card className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
              <div className="w-full overflow-x-auto">
                <table className="w-full min-w-[920px] text-left text-xs sm:text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                    <tr>
                      <th className="py-3 px-3 text-center w-12">#</th>
                      <th className="py-3 px-3" aria-sort={sortField === 'category' ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}>
                        <button type="button" onClick={() => handleSort('category')} className="inline-flex items-center gap-1 hover:text-[#12335f]">
                          Category <SortIcon field="category" />
                        </button>
                      </th>
                      <th className="py-3 px-3 text-center" aria-sort={sortField === 'vendorCount' ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}>
                        <button type="button" onClick={() => handleSort('vendorCount')} className="inline-flex items-center gap-1 hover:text-[#12335f]">
                          Vendors <SortIcon field="vendorCount" />
                        </button>
                      </th>
                      <th className="py-3 px-3 text-center" aria-sort={sortField === 'rfqCount' ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}>
                        <button type="button" onClick={() => handleSort('rfqCount')} className="inline-flex items-center gap-1 hover:text-[#12335f]">
                          RFQs <SortIcon field="rfqCount" />
                        </button>
                      </th>
                      <th className="py-3 px-3 text-center" aria-sort={sortField === 'productCount' ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}>
                        <button type="button" onClick={() => handleSort('productCount')} className="inline-flex items-center gap-1 hover:text-[#12335f]">
                          Products <SortIcon field="productCount" />
                        </button>
                      </th>
                      <th className="py-3 px-3 text-center" aria-sort={sortField === 'transactionCount' ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}>
                        <button type="button" onClick={() => handleSort('transactionCount')} className="inline-flex items-center gap-1 hover:text-[#12335f]">
                          PO Count <SortIcon field="transactionCount" />
                        </button>
                      </th>
                      <th className="py-3 px-3 text-right" aria-sort={sortField === 'totalAmount' ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}>
                        <button type="button" onClick={() => handleSort('totalAmount')} className="inline-flex items-center gap-1 hover:text-[#12335f]">
                          Total PO Amount <SortIcon field="totalAmount" />
                        </button>
                      </th>
                      <th className="py-3 px-4">Vendors in Category</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAndSortedCategories.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-slate-500">
                          No categories match your current filter.
                        </td>
                      </tr>
                    ) : (
                      filteredAndSortedCategories.map((item, idx) => {
                        const isExpanded = expandedCategory === item.category;
                        return (
                          <React.Fragment key={item.category}>
                            <tr className="hover:bg-slate-50/70 align-middle">
                              <td className="py-3 px-3 text-center text-slate-500 font-medium">{idx + 1}</td>
                              <td className="py-3 px-3 font-semibold text-slate-900">{item.category}</td>
                              <td className="py-3 px-3 text-center">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold ${
                                    item.vendorCount === 0
                                      ? 'bg-rose-100 text-rose-800'
                                      : 'bg-sky-100 text-[#12335f]'
                                  }`}
                                >
                                  {item.vendorCount}
                                  {item.vendorCount > 0 && (
                                    <span className="text-[10px] font-normal text-slate-600">
                                      ({item.verifiedVendorCount} ver.)
                                    </span>
                                  )}
                                </span>
                              </td>
                              <td className="py-3 px-3 text-center font-semibold text-slate-800">{item.rfqCount}</td>
                              <td className="py-3 px-3 text-center text-slate-700">{item.productCount}</td>
                              <td className="py-3 px-3 text-center font-semibold text-slate-900">{item.transactionCount}</td>
                              <td className="py-3 px-3 text-right font-semibold text-emerald-700 whitespace-nowrap">
                                {formatInr(item.totalAmount)}
                              </td>
                              <td className="py-3 px-4">
                                {item.vendors.length === 0 ? (
                                  <span className="inline-flex items-center gap-1 text-xs text-rose-700 font-medium">
                                    <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                                    No vendors registered
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setExpandedCategory(isExpanded ? null : item.category)}
                                    aria-expanded={isExpanded}
                                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#12335f] hover:underline"
                                  >
                                    {isExpanded ? (
                                      <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                                    ) : (
                                      <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                                    )}
                                    <span>
                                      {isExpanded ? 'Hide Vendors' : `View Vendors (${item.vendors.length})`}
                                    </span>
                                  </button>
                                )}
                              </td>
                            </tr>
                            {isExpanded && item.vendors.length > 0 && (
                              <tr className="bg-slate-50/90">
                                <td colSpan={8} className="px-6 py-3">
                                  <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
                                    <table className="w-full text-left text-xs">
                                      <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                                        <tr>
                                          <th className="py-2 px-3 w-10 text-center">#</th>
                                          <th className="py-2 px-3">Vendor Name</th>
                                          <th className="py-2 px-3">Organization / Business</th>
                                          <th className="py-2 px-3">Email</th>
                                          <th className="py-2 px-3">Phone</th>
                                          <th className="py-2 px-3">Verification</th>
                                          <th className="py-2 px-3 text-center">Products</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100">
                                        {item.vendors.map((v, vIdx) => (
                                          <tr key={v.userId} className="hover:bg-slate-50">
                                            <td className="py-2 px-3 text-center text-slate-500">{vIdx + 1}</td>
                                            <td className="py-2 px-3 font-semibold text-slate-900">{v.sellerName}</td>
                                            <td className="py-2 px-3 text-slate-700">
                                              {v.organizationName || <span className="italic text-slate-400">Not Linked</span>}
                                            </td>
                                            <td className="py-2 px-3 text-slate-700">
                                              {v.email ? (
                                                <a href={`mailto:${v.email}`} className="inline-flex items-center gap-1 text-[#12335f] hover:underline">
                                                  <Mail className="w-3 h-3" aria-hidden="true" />
                                                  {v.email}
                                                </a>
                                              ) : (
                                                '—'
                                              )}
                                            </td>
                                            <td className="py-2 px-3 text-slate-700 whitespace-nowrap">
                                              {v.phone ? (
                                                <a href={`tel:${v.phone}`} className="inline-flex items-center gap-1 hover:underline">
                                                  <Phone className="w-3 h-3" aria-hidden="true" />
                                                  {v.phone}
                                                </a>
                                              ) : (
                                                '—'
                                              )}
                                            </td>
                                            <td className="py-2 px-3">
                                              <span
                                                className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                                  v.verificationStatus === 'VERIFIED'
                                                    ? 'bg-emerald-100 text-emerald-800'
                                                    : v.verificationStatus === 'UNDER_REVIEW'
                                                    ? 'bg-amber-100 text-amber-800'
                                                    : 'bg-rose-100 text-rose-800'
                                                }`}
                                              >
                                                {v.verificationStatus}
                                              </span>
                                            </td>
                                            <td className="py-2 px-3 text-center font-medium">{v.productCount}</td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* VIEW: GRAPH VIEW */}
          {viewMode === 'graph' && (
            <Card className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Package className="h-4 w-4 text-[#12335f]" aria-hidden="true" />
                  <h2 className="text-sm font-bold text-[#12335f]">
                    Category Analytics Chart (Top {chartData.length} Categories)
                  </h2>
                </div>
                <div role="group" aria-label="Chart Metric Selection" className="flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                  {(
                    [
                      ['vendors', 'Vendors & Verified'],
                      ['rfqs', 'RFQs Floated'],
                      ['count', 'PO Count'],
                      ['amount', 'PO Amount'],
                    ] as const
                  ).map(([mKey, mLabel]) => (
                    <button
                      key={mKey}
                      type="button"
                      onClick={() => setGraphMetric(mKey)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                        graphMetric === mKey ? 'bg-[#12335f] text-white' : 'text-slate-600 hover:bg-white'
                      }`}
                    >
                      {mLabel}
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-[380px] w-full">
                {chartData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-sm text-slate-400">
                    No category data available to plot.
                  </div>
                ) : graphMetric === 'vendors' ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 12, right: 16, left: -10, bottom: 72 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="category" tick={<CategoryAxisTick />} interval={0} height={80} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                      <RechartsTooltip />
                      <Legend verticalAlign="top" height={32} />
                      <Bar dataKey="vendorCount" name="Total Vendors" fill="#0284c7" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="verifiedVendorCount" name="Verified Vendors" fill="#0f766e" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="rfqCount" name="RFQs Floated" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={{ top: 12, right: 16, left: 8, bottom: 72 }}>
                      <defs>
                        <linearGradient id="catAreaGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#12335f" stopOpacity={0.32} />
                          <stop offset="95%" stopColor="#12335f" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="category" tick={<CategoryAxisTick />} interval={0} height={80} />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: '#475569' }}
                        tickFormatter={(val) => (graphMetric === 'amount' ? formatCompactInr(Number(val)) : String(val))}
                      />
                      <RechartsTooltip
                        formatter={(val: unknown) =>
                          graphMetric === 'amount' ? [formatInr(Number(val)), 'PO Amount'] : [String(val), graphMetric === 'rfqs' ? 'RFQs Floated' : 'PO Count']
                        }
                      />
                      <Area
                        type="monotone"
                        dataKey={graphMetric === 'amount' ? 'totalAmount' : graphMetric === 'rfqs' ? 'rfqCount' : 'transactionCount'}
                        stroke="#12335f"
                        strokeWidth={2.5}
                        fill="url(#catAreaGrad)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Card>
          )}
        </>
      ) : null}
    </div>
  );
}

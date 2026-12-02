/**
 * ProcurementReportPage — method-wise procurement analytics.
 *
 * Route: /admin/reports/procurement
 */
import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw, Gavel, ShieldAlert } from 'lucide-react';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer,
    PieChart, Pie, Cell, Legend
} from 'recharts';
import { Loader2 } from '@/components/ui/loader';
import { Button } from '../../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card';
import { DataTable, ColumnDef, type SortDirection } from '../../../components/ui/data-table';
import { InlineError } from '../../shared/FeatureStates';
import { getApi } from '../../shared/apiClient';
import { fetchMethodWiseReports } from '../../audit/api';

interface ProcurementStats {
    requirements: number;
    tenders: number;
    directPurchases: number;
    quoteRequests: number;
    purchaseOrders: number;
}

const CHART_COLORS = ['#12335f', '#0284c7', '#10b981', '#8b5cf6', '#f59e0b', '#f43f5e'];

export default function ProcurementReportPage({ embedded = false }: { embedded?: boolean }) {
    const { data, isLoading, error, refetch, isFetching } = useQuery({
        queryKey: ['admin', 'reports', 'procurement'] as const,
        queryFn: () => getApi<ProcurementStats>('/api/admin/reports/procurement')
    });

    const methodWise = useQuery({
        queryKey: ['admin', 'reports', 'procurement', 'method-wise'],
        queryFn: () => fetchMethodWiseReports(),
    });

    const [sortKey, setSortKey] = useState<string>('count');
    const [sortDir, setSortDir] = useState<SortDirection>('desc');

    const handleSort = (field: string) => {
        if (sortKey === field) {
            setSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
        } else {
            setSortKey(field);
            setSortDir('desc');
        }
    };

    const methodCounts = (methodWise.data?.counts || []).filter((c) => c.count > 0);
    const methodSpend = (methodWise.data?.spend || []).filter((s) => s.totalSpend > 0);

    const methodTableRows = useMemo(() => {
        const spendMap = new Map((methodWise.data?.spend || []).map(s => [s.method, s.totalSpend]));
        const rows = (methodWise.data?.counts || []).map((c) => ({
            method: c.method,
            label: c.label,
            broadMethod: c.broadMethod,
            count: Number(c.count || 0),
            totalSpend: Number(spendMap.get(c.method) || 0),
            compliance: c.isException ? 'Exception' : 'Standard',
            isException: c.isException,
        }));
        return [...rows].sort((a: any, b: any) => {
            const av = a[sortKey];
            const bv = b[sortKey];
            if (typeof av === 'number' && typeof bv === 'number') {
                return sortDir === 'asc' ? av - bv : bv - av;
            }
            return sortDir === 'asc'
                ? String(av || '').localeCompare(String(bv || ''))
                : String(bv || '').localeCompare(String(av || ''));
        });
    }, [methodWise.data, sortKey, sortDir]);

    const methodColumns: ColumnDef<any>[] = useMemo(() => [
        {
            key: 'label',
            header: 'Procurement Method',
            sortable: true,
            width: 'w-[28%]',
            cell: (row) => <span className="font-bold text-slate-900">{row.label}</span>,
        },
        {
            key: 'broadMethod',
            header: 'Category',
            sortable: true,
            width: 'w-[18%]',
            cell: (row) => <span className="text-xs font-semibold text-slate-600">{row.broadMethod}</span>,
        },
        {
            key: 'count',
            header: 'Events / Count',
            sortable: true,
            align: 'right',
            width: 'w-[16%]',
            cell: (row) => <span className="font-bold text-slate-800">{row.count.toLocaleString('en-IN')}</span>,
        },
        {
            key: 'totalSpend',
            header: 'Total Spend (₹)',
            sortable: true,
            align: 'right',
            width: 'w-[22%]',
            cell: (row) => <span className="font-black text-[#12335f]">₹{row.totalSpend.toLocaleString('en-IN')}</span>,
        },
        {
            key: 'compliance',
            header: 'Audit Type',
            sortable: true,
            align: 'center',
            width: 'w-[16%]',
            cell: (row) => (
                <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    row.isException ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'
                }`}>
                    {row.compliance}
                </span>
            ),
        },
    ], []);

    return (
        <div className="space-y-5">
            {!embedded && (
                <div className="flex items-end justify-between border-b border-slate-200 pb-4">
                    <div>
                        <h1 className="text-2xl font-black text-slate-950">Procurement Report</h1>
                        <p className="mt-1 text-xs font-semibold text-slate-500">
                            Method-wise procurement analytics across all organisations.
                        </p>
                    </div>
                    <Button variant="outline" onClick={() => { refetch(); methodWise.refetch(); }} className="h-10 rounded-lg text-xs font-black uppercase">
                        <RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} /> Refresh
                    </Button>
                </div>
            )}

            {error ? <InlineError message={(error as Error).message} onRetry={() => refetch()} /> :
                isLoading ? (
                    <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-[#12335f]" /></div>
                ) : (
                    <>
                        {data && (
                            <div className="space-y-6">
                                {/* KPI Strip */}
                                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                                    {[
                                        { label: 'Requirements', value: data.requirements, accent: 'text-[#12335f] bg-blue-50/70 border-blue-200/80' },
                                        { label: 'Quote Requests', value: data.quoteRequests, accent: 'text-sky-800 bg-sky-50/70 border-sky-200/80' },
                                        { label: 'Tenders', value: data.tenders, accent: 'text-indigo-800 bg-indigo-50/70 border-indigo-200/80' },
                                        { label: 'Direct Purchases', value: data.directPurchases, accent: 'text-amber-800 bg-amber-50/70 border-amber-200/80' },
                                        { label: 'Purchase Orders', value: data.purchaseOrders, accent: 'text-emerald-800 bg-emerald-50/70 border-emerald-200/80' },
                                    ].map((item) => (
                                        <div key={item.label} className={`rounded-xl border p-3.5 ${item.accent}`}>
                                            <p className="text-[10px] font-black uppercase tracking-wider opacity-80">{item.label}</p>
                                            <p className="mt-1 text-2xl font-black">{Number(item.value || 0).toLocaleString('en-IN')}</p>
                                        </div>
                                    ))}
                                </div>

                                {/* Method-wise Volume Share & Spend Allocation */}
                                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                                    <Card className="shadow-sm border-slate-200/90 rounded-2xl">
                                        <CardHeader className="pb-2 border-b border-slate-100">
                                            <CardTitle className="text-xs font-black uppercase tracking-wider text-slate-900">
                                                Canonical Method Mix (Volume)
                                            </CardTitle>
                                        </CardHeader>
                                        <CardContent className="p-5 h-[300px] min-w-0">
                                            {methodCounts.length > 0 ? (
                                                <ResponsiveContainer width="100%" height="100%">
                                                    <PieChart>
                                                        <Pie
                                                            data={methodCounts}
                                                            dataKey="count"
                                                            nameKey="label"
                                                            cx="50%"
                                                            cy="45%"
                                                            innerRadius={58}
                                                            outerRadius={88}
                                                            paddingAngle={4}
                                                            stroke="none"
                                                        >
                                                            {methodCounts.map((entry, idx) => (
                                                                <Cell key={entry.method} fill={entry.isException ? '#f43f5e' : CHART_COLORS[idx % CHART_COLORS.length]} />
                                                            ))}
                                                        </Pie>
                                                        <RechartsTooltip
                                                            formatter={(val: number, name: string) => [`${val} procurements`, name]}
                                                            contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 10px 25px -5px rgb(0 0 0 / 0.1)', fontSize: '12px', fontWeight: 'bold' }}
                                                        />
                                                        <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: '11px', fontWeight: 'bold' }} />
                                                    </PieChart>
                                                </ResponsiveContainer>
                                            ) : (
                                                <div className="flex h-full flex-col items-center justify-center text-slate-400">
                                                    <Gavel className="h-7 w-7 mb-2 opacity-40" />
                                                    <p className="text-xs font-semibold">No method-wise volume records available yet.</p>
                                                </div>
                                            )}
                                        </CardContent>
                                    </Card>

                                    <Card className="shadow-sm border-slate-200/90 rounded-2xl">
                                        <CardHeader className="pb-2 border-b border-slate-100">
                                            <CardTitle className="text-xs font-black uppercase tracking-wider text-slate-900">
                                                Method-wise Spend Allocation (₹)
                                            </CardTitle>
                                        </CardHeader>
                                        <CardContent className="p-5 h-[300px] min-w-0">
                                            {methodSpend.length > 0 ? (
                                                <ResponsiveContainer width="100%" height="100%">
                                                    <BarChart data={methodSpend} layout="vertical" margin={{ top: 5, right: 24, left: 20, bottom: 5 }}>
                                                        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                                                        <XAxis type="number" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} tickFormatter={(v) => v >= 10000000 ? `₹${(v / 10000000).toFixed(1)}Cr` : `₹${(v / 100000).toFixed(0)}L`} />
                                                        <YAxis type="category" dataKey="label" width={120} axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 600, fill: '#1e293b' }} />
                                                        <RechartsTooltip
                                                            cursor={{ fill: '#f8fafc' }}
                                                            formatter={(val: number) => [`₹${Number(val).toLocaleString('en-IN')}`, 'Total Spend']}
                                                            contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 10px 25px -5px rgb(0 0 0 / 0.1)', fontSize: '12px', fontWeight: 'bold' }}
                                                        />
                                                        <Bar dataKey="totalSpend" radius={[0, 6, 6, 0]} barSize={22}>
                                                            {methodSpend.map((entry, idx) => (
                                                                <Cell key={entry.method} fill={entry.isException ? '#f43f5e' : CHART_COLORS[idx % CHART_COLORS.length]} />
                                                            ))}
                                                        </Bar>
                                                    </BarChart>
                                                </ResponsiveContainer>
                                            ) : (
                                                <div className="flex h-full flex-col items-center justify-center text-slate-400">
                                                    <ShieldAlert className="h-7 w-7 mb-2 opacity-40" />
                                                    <p className="text-xs font-semibold">No method-wise spend records available yet.</p>
                                                </div>
                                            )}
                                        </CardContent>
                                    </Card>
                                </div>

                                {/* Procurement Lifecycle & Tender Spend */}
                                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                                    <Card className="shadow-sm border-slate-200/90 rounded-2xl">
                                        <CardHeader className="pb-2 border-b border-slate-100">
                                            <CardTitle className="text-xs font-black uppercase tracking-wider text-slate-900">
                                                Procurement Lifecycle Funnel
                                            </CardTitle>
                                        </CardHeader>
                                        <CardContent className="p-5 min-w-0">
                                            <div className="h-72 w-full min-w-0">
                                                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                                                    <BarChart data={[
                                                        { name: 'Requirements', value: data.requirements },
                                                        { name: 'Quote Requests', value: data.quoteRequests },
                                                        { name: 'Tenders', value: data.tenders },
                                                        { name: 'Direct Purchases', value: data.directPurchases },
                                                        { name: 'Purchase Orders', value: data.purchaseOrders },
                                                    ]}>
                                                        <defs>
                                                            <linearGradient id="procFunnelGrad" x1="0" y1="0" x2="0" y2="1">
                                                                <stop offset="0%" stopColor="#12335f" />
                                                                <stop offset="100%" stopColor="#2563eb" />
                                                            </linearGradient>
                                                        </defs>
                                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                                        <XAxis dataKey="name" tick={{ fontSize: 10, fontWeight: 600, fill: '#64748b' }} axisLine={false} tickLine={false} />
                                                        <YAxis tick={{ fontSize: 10, fontWeight: 600, fill: '#64748b' }} axisLine={false} tickLine={false} />
                                                        <RechartsTooltip cursor={{ fill: '#f8fafc' }} contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 10px 25px -5px rgb(0 0 0 / 0.1)', fontSize: '12px', fontWeight: 'bold' }} />
                                                        <Bar dataKey="value" name="Volume" fill="url(#procFunnelGrad)" radius={[6, 6, 0, 0]} barSize={38} />
                                                    </BarChart>
                                                </ResponsiveContainer>
                                            </div>
                                        </CardContent>
                                    </Card>
                                    <Card className="shadow-sm border-slate-200/90 rounded-2xl">
                                        <CardHeader className="pb-2 border-b border-slate-100">
                                            <CardTitle className="text-xs font-black uppercase tracking-wider text-slate-900">
                                                Tender Lifecycle / Spend
                                            </CardTitle>
                                        </CardHeader>
                                        <CardContent className="p-5 min-w-0">
                                            {methodWise.data?.tenderComparison && methodWise.data.tenderComparison.length > 0 ? (
                                                <div className="h-72 w-full min-w-0">
                                                    <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                                                        <BarChart data={methodWise.data.tenderComparison}>
                                                            <defs>
                                                                <linearGradient id="tenderSpendGrad" x1="0" y1="0" x2="0" y2="1">
                                                                    <stop offset="0%" stopColor="#0284c7" />
                                                                    <stop offset="100%" stopColor="#38bdf8" />
                                                                </linearGradient>
                                                            </defs>
                                                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                                            <XAxis dataKey="label" tick={{ fontSize: 10, fontWeight: 600, fill: '#64748b' }} axisLine={false} tickLine={false} />
                                                            <YAxis tick={{ fontSize: 10, fontWeight: 600, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={(val) => `₹${(val / 10000000).toFixed(1)}Cr`} />
                                                            <RechartsTooltip cursor={{ fill: '#f8fafc' }} contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 10px 25px -5px rgb(0 0 0 / 0.1)', fontSize: '12px', fontWeight: 'bold' }} formatter={(val: number) => `₹${val.toLocaleString('en-IN')}`} />
                                                            <Bar dataKey="totalSpend" name="Spend Value (₹)" fill="url(#tenderSpendGrad)" radius={[6, 6, 0, 0]} barSize={38} />
                                                        </BarChart>
                                                    </ResponsiveContainer>
                                                </div>
                                            ) : (
                                                <div className="flex justify-center items-center h-72 text-slate-400 text-sm font-semibold">
                                                    <Gavel className="h-5 w-5 mr-2 opacity-50" /> No tender value data available.
                                                </div>
                                            )}
                                        </CardContent>
                                    </Card>
                                </div>

                                {/* Sortable Table Below Graphs */}
                                <div className="space-y-2.5">
                                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
                                        Method-wise Procurement Breakdown
                                    </h3>
                                    <DataTable<any>
                                        data={methodTableRows}
                                        columns={methodColumns}
                                        keyExtractor={(r) => r.method}
                                        showSrNo={true}
                                        srNoHeader="Sr. No."
                                        minWidth="min-w-[520px]"
                                        sortKey={sortKey}
                                        sortDirection={sortDir}
                                        onSort={handleSort}
                                        mobileLayout="cards"
                                        emptyTitle="No procurement method data"
                                        emptyDescription="No procurement method breakdown recorded yet."
                                    />
                                </div>
                            </div>
                        )}
                    </>
                )
            }
        </div>
    );
}

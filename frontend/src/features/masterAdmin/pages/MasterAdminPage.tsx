import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  BarChart3,
  Bell,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  Eye,
  FileClock,
  FileSearch,
  FileSpreadsheet,
  FileText,
  Filter,
  Grid2X2,
  KeyRound,
  LayoutDashboard,
  List,
  Mail,
  MoreVertical,
  Palette,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Store,
  ToggleLeft,
  ToggleRight,
  Trash2,
  Truck,
  Unlock,
  Upload,
  UserPlus,
  Users,
  XCircle
} from 'lucide-react';
import { toast } from 'sonner';
import { useDebounce } from '../../../hooks/useDebounce';
import { useAuth } from '../../../hooks/useAuth';
import { downloadCsv } from '../../shared/exportUtils';
import { Button } from '../../../components/ui/button';
import { Card, CardContent } from '../../../components/ui/card';
import { Loader2 } from '../../../components/ui/loader';
import { FocusTrap } from '../../../components/ui/FocusTrap';
import { api } from '../../../lib/api';
import { openFileAsset } from '../../../lib/files';
import { cn } from '../../../lib/utils';
import { formatDate } from '../../shared/format';
import { sanitizeIndianMobileInput, sanitizePersonNameInput, validateIndianMobile, validateOptionalField, validateOptionalIndianMobile, validatePersonName } from '../../../lib/validation';
import { Pagination } from '../../shared/Pagination';
import { SortableHeader, type SortDirection } from '../../shared/SortableHeader';
import { useResponsiveViewMode, type ViewMode } from '../../shared/hooks';
import { DataTable, ColumnDef } from '../../../components/ui/data-table';
import { masterAdminApi } from '../masterAdminApi';
import { AppealQueue } from '../../shared/AppealQueue';
import AdminNoticeCircularModal from '../components/AdminNoticeCircularModal';
import DemandSupplyReportPage from '../../reports/pages/DemandSupplyReportPage';

type ApiPage<T> = { items: T[]; total: number; page: number; pageSize: number; summary?: Record<string, number> };
type TabId = 'overview' | 'organizations' | 'branding' | 'users' | 'procurement' | 'marketplace' | 'payments' | 'features' | 'exports' | 'email' | 'audit' | 'settings' | 'security';
type FilterId = TabId | 'tenders' | 'rfqs' | 'orders' | 'invoices' | 'escrows' | 'settlements' | 'documents';

type Company = {
  id: number;
  name: string;
  portalDisplayName?: string | null;
  shortName?: string | null;
  logoUrl?: string | null;
  district?: string | null;
  state?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
  _count?: { users?: number; organizations?: number; features?: number; buyerRequirements?: number };
};
type Organization = {
  id: number;
  organizationName?: string | null;
  organizationType?: string | null;
  gstin?: string | null;
  pan?: string | null;
  udyamNumber?: string | null;
  cin?: string | null;
  contactPerson?: string | null;
  email?: string | null;
  mobile?: string | null;
  district?: string | null;
  state?: string | null;
  pincode?: string | null;
  verificationStatus?: string | null;
  isBlacklisted?: boolean;
  gstReuseAllowed?: boolean;
  previousOrganizationId?: number | null;
  replacementOrganizationId?: number | null;
  createdAt?: string;
  updatedAt?: string;
  users?: Array<{ id: number }>;
  aadhaarKyc?: AadhaarKycSummary | null;
};

type UserRecord = {
  id: number;
  userId?: string | null;
  name?: string | null;
  email?: string | null;
  mobile?: string | null;
  role?: string | null;
  onboardingStatus?: string | null;
  accountStatus?: string | null;
  failedLoginCount?: number;
  lockedUntil?: string | null;
  createdAt?: string;
  organization?: { id: number; organizationName?: string | null; organizationType?: string | null } | null;
  company?: { id: number; name?: string | null } | null;
  aadhaarKyc?: AadhaarKycSummary | null;
};

type AadhaarKycSummary = {
  status?: string | null;
  provider?: string | null;
  verificationType?: string | null;
  verifiedName?: string | null;
  verifiedAt?: string | null;
  referenceKey?: string | null;
  idTokenSubject?: string | null;
};

type Feature = {
  id: number;
  code: string;
  name: string;
  module: string;
  description?: string | null;
  enabled?: boolean;
};

type BidRecord = {
  id: number;
  bidNumber?: string;
  title?: string;
  buyerOrganizationName?: string;
  category?: string;
  status?: string;
  approvalStatus?: string;
  lifecycleStage?: string;
  estimatedValue?: string | number | null;
  endDate?: string;
  createdAt?: string;
  _count?: { participations?: number; documents?: number; awards?: number };
};

type PaymentRecord = {
  id: number;
  referenceId?: string;
  gateway?: string | null;
  method?: string | null;
  status?: string | null;
  paymentStatus?: string | null;
  amount?: string | number | null;
  currency?: string;
  createdAt?: string;
  payer?: { name?: string | null; email?: string | null };
  payee?: { name?: string | null; email?: string | null };
};

type EscrowRecord = {
  id: number;
  amount?: string | number | null;
  currency?: string;
  status?: string | null;
  escrowStatus?: string | null;
  fundedAt?: string | null;
  frozenAt?: string | null;
  releasedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  paymentTransaction?: { id: number; referenceId?: string | null; status?: string | null } | null;
  purchaseOrder?: { id: number; poNumber?: string | null; title?: string | null; status?: string | null } | null;
  buyer?: { name?: string | null; email?: string | null };
  seller?: { name?: string | null; email?: string | null };
  _count?: { transactions?: number; milestones?: number };
};

type SettlementRecord = {
  id: number;
  status?: string | null;
  transactionReference?: string | null;
  netReleasedAmount?: string | number | null;
  deductionAmount?: string | number | null;
  penaltyAmount?: string | number | null;
  approvedAt?: string | null;
  releasedAt?: string | null;
  rejectedAt?: string | null;
  rejectionReason?: string | null;
  createdAt?: string;
  updatedAt?: string;
  invoice?: { id: number; invoiceNumber?: string | null; status?: string | null; amount?: string | number | null } | null;
  paymentTransaction?: { id: number; referenceId?: string | null; status?: string | null; amount?: string | number | null } | null;
};

type DocumentRecord = {
  id: number;
  originalName?: string | null;
  entityType?: string | null;
  entityId?: number | null;
  mimeType?: string | null;
  size?: number | null;
  status?: string | null;
  url?: string | null;
  key?: string | null;
  storageProvider?: string | null;
  createdAt?: string;
  updatedAt?: string;
  owner?: {
    id: number;
    name?: string | null;
    email?: string | null;
    company?: { id: number; name?: string | null; portalDisplayName?: string | null } | null;
    organization?: { id: number; organizationName?: string | null } | null;
  } | null;
};

type MasterSearchResult = {
  id: number | string;
  type: string;
  title: string;
  subtitle?: string | null;
  status?: string | null;
  company?: string | null;
  updatedAt?: string | null;
  href?: string | null;
};

type MarketplaceProductRecord = {
  id: number;
  name?: string;
  sku?: string | null;
  brand?: string | null;
  price?: string | number | null;
  currency?: string | null;
  status?: string;
  isMsmeMade?: boolean;
  seller?: { name?: string | null; email?: string | null };
  organization?: { organizationName?: string | null } | null;
  category?: { name?: string | null; type?: string | null } | null;
  _count?: { images?: number; cartItems?: number; guestCartItems?: number };
};

type MarketplaceServiceRecord = {
  id: number;
  name?: string;
  pricingModel?: string;
  basePrice?: string | number | null;
  currency?: string | null;
  serviceArea?: string | null;
  status?: string;
  seller?: { name?: string | null; email?: string | null };
  organization?: { organizationName?: string | null } | null;
  category?: { name?: string | null; type?: string | null } | null;
  _count?: { cartItems?: number; guestCartItems?: number };
};

type TenderRecord = {
  id: number;
  tenderId?: string;
  title?: string;
  category?: string;
  status?: string;
  budget?: string | number | null;
  bidsCount?: number;
  closesAt?: string;
  publishedAt?: string;
  createdAt?: string;
  buyer?: { name?: string | null; email?: string | null };
  organization?: { organizationName?: string | null; organizationType?: string | null } | null;
  _count?: { bids?: number; tenderParticipants?: number; purchaseOrders?: number };
};

type RfqRecord = {
  id: number;
  subject?: string;
  status?: string;
  estimatedValue?: string | number | null;
  deadlineDate?: string;
  createdAt?: string;
  buyer?: { name?: string | null; email?: string | null };
  seller?: { name?: string | null; email?: string | null };
  _count?: { quoteResponses?: number };
};

type OrderRecord = {
  id: number;
  poNumber?: string;
  title?: string;
  amount?: string | number | null;
  totalValue?: string | number | null;
  currency?: string;
  status?: string;
  sourceType?: string | null;
  expectedDelivery?: string;
  createdAt?: string;
  buyer?: { name?: string | null; email?: string | null };
  seller?: { name?: string | null; email?: string | null };
  tender?: { tenderId?: string | null; title?: string | null } | null;
  _count?: { invoices?: number; payments?: number; grns?: number };
};

type InvoiceRecord = {
  id: number;
  invoiceNumber?: string;
  amount?: string | number | null;
  currency?: string;
  status?: string;
  invoiceStatus?: string | null;
  taxableAmount?: string | number | null;
  totalTaxAmount?: string | number | null;
  tdsAmount?: string | number | null;
  approvedAt?: string;
  createdAt?: string;
  purchaseOrder?: { poNumber?: string | null; title?: string | null; status?: string | null };
  buyer?: { name?: string | null; email?: string | null };
  seller?: { name?: string | null; email?: string | null };
  _count?: { items?: number; payments?: number; paymentSettlements?: number };
};

type AuditRecord = {
  id: number;
  action?: string | null;
  entityType?: string | null;
  entityId?: string | number | null;
  createdAt?: string;
  User?: { name?: string | null; email?: string | null; role?: string | null } | null;
};

type ActionDialogState = {
  entity: 'company' | 'organization' | 'user' | 'feature' | 'email' | 'emailTemplate' | 'marketplaceProduct' | 'marketplaceService' | 'order' | 'invoice' | 'payment' | 'escrow';
  action: string;
  id?: number;
  templateId?: string;
  label: string;
  danger?: boolean;
  featureKey?: string;
  status?: string;
} | null;

type EmailTemplateRecord = {
  id: string;
  slug: string;
  name: string;
  subject: string;
  htmlBody: string;
  textBody?: string;
  isActive: boolean;
  variables: string[];
  createdAt: string;
  updatedAt: string;
};

type EditorState = {
  type: 'company' | 'organization' | 'user' | 'email' | 'emailTemplate';
  mode: 'create' | 'edit';
  record?: any;
} | null;

const tabs: Array<{ id: TabId; label: string; icon: any }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'organizations', label: 'Organizations', icon: Building2 },
  { id: 'branding', label: 'Branding', icon: Palette },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'procurement', label: 'Procurement', icon: BarChart3 },
  { id: 'marketplace', label: 'Marketplace', icon: Store },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'exports', label: 'Reports & Export', icon: Download },
  { id: 'email', label: 'Email Setup', icon: Mail },
  { id: 'audit', label: 'Audit Logs', icon: FileClock },
  { id: 'settings', label: 'Settings', icon: SlidersHorizontal },
  { id: 'security', label: 'Security', icon: ShieldCheck }
];

const quickActions = [
  ['Edit Branding', 'branding', Palette],
  ['Add Organization', 'organizations', Plus],
  ['Add User', 'users', Users],
  ['Review Pending Bids', 'procurement', BarChart3],
  ['Export Data', 'exports', Download],
  ['Configure Email', 'email', Mail],
  ['View Audit Logs', 'audit', FileClock],
  ['View Payments', 'payments', CreditCard]
] as const;

const pageSizeOptions = [10, 20, 50];

const tabAliases: Record<string, TabId> = {
  companies: 'organizations',
  organizations: 'organizations',
  branding: 'branding',
  homepage: 'branding',
  users: 'users',
  roles: 'users',
  procurement: 'procurement',
  orders: 'procurement',
  delivery: 'procurement',
  marketplace: 'marketplace',
  payments: 'payments',
  escrow: 'payments',
  features: 'overview',
  plans: 'overview',
  entitlements: 'overview',
  monitoring: 'security',
  reports: 'exports',
  export: 'exports',
  exports: 'exports',
  'audit-logs': 'audit',
  audit: 'audit',
  system: 'security',
  security: 'security',
  settings: 'settings',
  email: 'email',
  'email-setup': 'email'
};

const getPathForTab = (tabId: TabId): string => {
  if (tabId === 'overview') return '/master-admin';
  return `/master-admin/${tabId}`;
};

export default function MasterAdminPage() {
  const { token } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [isNoticeModalOpen, setIsNoticeModalOpen] = useState(false);
  const [overview, setOverview] = useState<any>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [selectedCompanyId, setSelectedCompanyId] = useState<number | null>(null);
  const [companies, setCompanies] = useState<ApiPage<Company>>({ items: [], total: 0, page: 1, pageSize: 20 });
  const [organizations, setOrganizations] = useState<ApiPage<Organization>>({ items: [], total: 0, page: 1, pageSize: 20 });
  const [users, setUsers] = useState<ApiPage<UserRecord>>({ items: [], total: 0, page: 1, pageSize: 20 });
  const [procurement, setProcurement] = useState<ApiPage<BidRecord>>({ items: [], total: 0, page: 1, pageSize: 20 });
  const [marketplaceProducts, setMarketplaceProducts] = useState<ApiPage<MarketplaceProductRecord>>({ items: [], total: 0, page: 1, pageSize: 10 });
  const [marketplaceServices, setMarketplaceServices] = useState<ApiPage<MarketplaceServiceRecord>>({ items: [], total: 0, page: 1, pageSize: 10 });
  const [tenders, setTenders] = useState<ApiPage<TenderRecord>>({ items: [], total: 0, page: 1, pageSize: 10 });
  const [rfqs, setRfqs] = useState<ApiPage<RfqRecord>>({ items: [], total: 0, page: 1, pageSize: 10 });
  const [orders, setOrders] = useState<ApiPage<OrderRecord>>({ items: [], total: 0, page: 1, pageSize: 10 });
  const [invoices, setInvoices] = useState<ApiPage<InvoiceRecord>>({ items: [], total: 0, page: 1, pageSize: 10 });
  const [payments, setPayments] = useState<ApiPage<PaymentRecord>>({ items: [], total: 0, page: 1, pageSize: 20 });
  const [escrows, setEscrows] = useState<ApiPage<EscrowRecord>>({ items: [], total: 0, page: 1, pageSize: 10 });
  const [settlements, setSettlements] = useState<ApiPage<SettlementRecord>>({ items: [], total: 0, page: 1, pageSize: 10 });
  const [documents, setDocuments] = useState<ApiPage<DocumentRecord>>({ items: [], total: 0, page: 1, pageSize: 10 });
  const [features, setFeatures] = useState<Feature[]>([]);
  const [loadedFeatureCompanyId, setLoadedFeatureCompanyId] = useState<number | null>(null);
  const [emailSettings, setEmailSettings] = useState<any>(null);
  const [emailTemplates, setEmailTemplates] = useState<EmailTemplateRecord[]>([]);
  const [emailTemplateCompanyId, setEmailTemplateCompanyId] = useState<number | null>(null);
  const [emailTemplateAvailableVars, setEmailTemplateAvailableVars] = useState<string[]>([]);
  const [emailTemplateLoading, setEmailTemplateLoading] = useState(false);
  const [templatePreviewHtml, setTemplatePreviewHtml] = useState('');
  const [auditLogs, setAuditLogs] = useState<ApiPage<AuditRecord>>({ items: [], total: 0, page: 1, pageSize: 20 });
  const [security, setSecurity] = useState<any>(null);
  const [systemHealth, setSystemHealth] = useState<any>(null);
  const [portalSettings, setPortalSettings] = useState<any>(null);
  const [reports, setReports] = useState<any>(null);
  const [globalSearch, setGlobalSearch] = useState('');
  const debouncedGlobalSearch = useDebounce(globalSearch, 300);
  const [searchResults, setSearchResults] = useState<MasterSearchResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [loading, setLoading] = useState<Record<string, boolean>>({
    companies: true,
    organizations: true,
    users: true,
    procurement: true,
    marketplaceProducts: true,
    marketplaceServices: true,
    tenders: true,
    rfqs: true,
    orders: true,
    invoices: true,
    payments: true,
    escrows: true,
    settlements: true,
    documents: true,
    email: true,
    audit: true,
    security: true,
    systemHealth: true,
    settings: true,
    reports: true
  });
  const [error, setError] = useState<Record<string, string | null>>({});
  const [orgSubTab, setOrgSubTab] = useState<'directory' | 'appeals'>('directory');
  const [filters, setFilters] = useState<Record<FilterId, Record<string, string>>>({
    overview: {},
    organizations: { search: '', status: '', organizationType: '' },
    branding: { search: '' },
    users: { search: '', role: '', status: '' },
    procurement: { search: '', status: '' },
    marketplace: { search: '', status: '' },
    tenders: { search: '', status: '' },
    rfqs: { search: '', status: '' },
    orders: { search: '', status: '' },
    invoices: { search: '', status: '' },
    payments: { search: '', status: '' },
    escrows: { search: '', status: '' },
    settlements: { search: '', status: '' },
    documents: { search: '', status: '' },
    features: { search: '', module: '' },
    exports: {},
    email: {},
    audit: { search: '', action: '', entityType: '' },
    settings: {},
    security: {}
  });
  const [sorts, setSorts] = useState<Record<string, { field: string; direction: SortDirection }>>({
    companies: { field: 'updatedAt', direction: 'desc' },
    organizations: { field: 'updatedAt', direction: 'desc' },
    users: { field: 'createdAt', direction: 'desc' },
    procurement: { field: 'createdAt', direction: 'desc' },
    marketplaceProducts: { field: 'updatedAt', direction: 'desc' },
    marketplaceServices: { field: 'updatedAt', direction: 'desc' },
    tenders: { field: 'createdAt', direction: 'desc' },
    rfqs: { field: 'createdAt', direction: 'desc' },
    orders: { field: 'createdAt', direction: 'desc' },
    invoices: { field: 'createdAt', direction: 'desc' },
    payments: { field: 'createdAt', direction: 'desc' },
    escrows: { field: 'updatedAt', direction: 'desc' },
    settlements: { field: 'updatedAt', direction: 'desc' },
    documents: { field: 'createdAt', direction: 'desc' },
    audit: { field: 'createdAt', direction: 'desc' }
  });
  const [pages, setPages] = useState<Record<string, { page: number; pageSize: number }>>({
    companies: { page: 1, pageSize: 20 },
    organizations: { page: 1, pageSize: 20 },
    users: { page: 1, pageSize: 20 },
    procurement: { page: 1, pageSize: 20 },
    marketplaceProducts: { page: 1, pageSize: 10 },
    marketplaceServices: { page: 1, pageSize: 10 },
    tenders: { page: 1, pageSize: 10 },
    rfqs: { page: 1, pageSize: 10 },
    orders: { page: 1, pageSize: 10 },
    invoices: { page: 1, pageSize: 10 },
    payments: { page: 1, pageSize: 20 },
    escrows: { page: 1, pageSize: 10 },
    settlements: { page: 1, pageSize: 10 },
    documents: { page: 1, pageSize: 10 },
    audit: { page: 1, pageSize: 20 }
  });
  const [viewMode, setViewMode] = useResponsiveViewMode('master-admin:control-center:view-mode');
  const [actionDialog, setActionDialog] = useState<ActionDialogState>(null);
  const [exportDialog, setExportDialog] = useState<{ module: string; label: string; count: number; fallbackRows: Array<Record<string, any>> } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [editor, setEditor] = useState<EditorState>(null);
  const [mutating, setMutating] = useState(false);
  const debouncedFilters = useDebounce(filters, 350);

  const fetchJson = async <T,>(path: string, options: { skipCache?: boolean } = {}): Promise<T> => {
    const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('token') : null);
    const headers = authToken ? { Authorization: `Bearer ${authToken}` } : undefined;
    const res = await api.fetch(path, { headers, skipCache: options.skipCache });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body?.message || 'Request failed');
    return (body?.data ?? body) as T;
  };

  const setBusy = (key: string, busy: boolean) => setLoading(prev => ({ ...prev, [key]: busy }));
  const setSectionError = (key: string, message: string | null) => setError(prev => ({ ...prev, [key]: message }));

  const loadOverview = async () => {
    setOverviewLoading(true);
    try {
      const data = await fetchJson<any>('/api/master-admin/dashboard');
      setOverview(data);
      setSectionError('overview', null);
    } catch (err: any) {
      setSectionError('overview', err.message);
    } finally {
      setOverviewLoading(false);
    }
  };

  const loadCompanies = async () => {
    setBusy('companies', true);
    try {
      const useFilters = activeTab === 'organizations' && !editor;
      const data = await fetchJson<ApiPage<Company>>(endpoint('/api/master-admin/companies', {
        page: useFilters ? pages.companies.page : 1,
        pageSize: useFilters ? pages.companies.pageSize : 100,
        search: useFilters ? debouncedFilters.organizations.search : '',
        status: useFilters ? debouncedFilters.organizations.status : '',
        sortBy: sorts.companies.field,
        sortOrder: sorts.companies.direction
      }));
      setCompanies(data);
      setSelectedCompanyId(current => current ?? data.items[0]?.id ?? null);
      setSectionError('companies', null);
    } catch (err: any) {
      setSectionError('companies', err.message);
    } finally {
      setBusy('companies', false);
    }
  };

  const loadOrganizations = async () => {
    setBusy('organizations', true);
    try {
      const data = await fetchJson<ApiPage<Organization>>(endpoint('/api/master-admin/organizations', {
        ...pages.organizations,
        search: debouncedFilters.organizations.search,
        status: debouncedFilters.organizations.status,
        organizationType: debouncedFilters.organizations.organizationType,
        sortBy: sorts.organizations.field,
        sortOrder: sorts.organizations.direction
      }));
      setOrganizations(data);
      setSectionError('organizations', null);
    } catch (err: any) {
      setSectionError('organizations', err.message);
    } finally {
      setBusy('organizations', false);
    }
  };

  const loadUsers = async () => {
    setBusy('users', true);
    try {
      const data = await fetchJson<ApiPage<UserRecord>>(endpoint('/api/master-admin/users', {
        ...pages.users,
        search: debouncedFilters.users.search,
        role: debouncedFilters.users.role,
        status: debouncedFilters.users.status,
        sortBy: sorts.users.field,
        sortOrder: sorts.users.direction
      }));
      setUsers(data);
      setSectionError('users', null);
    } catch (err: any) {
      setSectionError('users', err.message);
    } finally {
      setBusy('users', false);
    }
  };

  const loadProcurement = async () => {
    setBusy('procurement', true);
    try {
      const data = await fetchJson<ApiPage<BidRecord>>(endpoint('/api/master-admin/procurement', {
        ...pages.procurement,
        search: debouncedFilters.procurement.search,
        status: debouncedFilters.procurement.status,
        sortBy: sorts.procurement.field,
        sortOrder: sorts.procurement.direction
      }));
      setProcurement(data);
      setSectionError('procurement', null);
    } catch (err: any) {
      setSectionError('procurement', err.message);
    } finally {
      setBusy('procurement', false);
    }
  };

  const loadMarketplaceProducts = async () => {
    setBusy('marketplaceProducts', true);
    try {
      const data = await masterAdminApi.getMarketplaceProducts({
        ...pages.marketplaceProducts,
        search: debouncedFilters.marketplace.search,
        status: debouncedFilters.marketplace.status,
        sortBy: sorts.marketplaceProducts.field,
        sortOrder: sorts.marketplaceProducts.direction
      }) as ApiPage<MarketplaceProductRecord>;
      setMarketplaceProducts(data);
      setSectionError('marketplaceProducts', null);
    } catch (err: any) {
      setSectionError('marketplaceProducts', err.message);
    } finally {
      setBusy('marketplaceProducts', false);
    }
  };

  const loadMarketplaceServices = async () => {
    setBusy('marketplaceServices', true);
    try {
      const data = await masterAdminApi.getMarketplaceServices({
        ...pages.marketplaceServices,
        search: debouncedFilters.marketplace.search,
        status: debouncedFilters.marketplace.status,
        sortBy: sorts.marketplaceServices.field,
        sortOrder: sorts.marketplaceServices.direction
      }) as ApiPage<MarketplaceServiceRecord>;
      setMarketplaceServices(data);
      setSectionError('marketplaceServices', null);
    } catch (err: any) {
      setSectionError('marketplaceServices', err.message);
    } finally {
      setBusy('marketplaceServices', false);
    }
  };

  const loadTenders = async () => {
    setBusy('tenders', true);
    try {
      const data = await fetchJson<ApiPage<TenderRecord>>(endpoint('/api/master-admin/tenders', {
        ...pages.tenders,
        search: debouncedFilters.tenders.search,
        status: debouncedFilters.tenders.status,
        sortBy: sorts.tenders.field,
        sortOrder: sorts.tenders.direction
      }));
      setTenders(data);
      setSectionError('tenders', null);
    } catch (err: any) {
      setSectionError('tenders', err.message);
    } finally {
      setBusy('tenders', false);
    }
  };

  const loadRfqs = async () => {
    setBusy('rfqs', true);
    try {
      const data = await fetchJson<ApiPage<RfqRecord>>(endpoint('/api/master-admin/rfqs', {
        ...pages.rfqs,
        search: debouncedFilters.rfqs.search,
        status: debouncedFilters.rfqs.status,
        sortBy: sorts.rfqs.field,
        sortOrder: sorts.rfqs.direction
      }));
      setRfqs(data);
      setSectionError('rfqs', null);
    } catch (err: any) {
      setSectionError('rfqs', err.message);
    } finally {
      setBusy('rfqs', false);
    }
  };

  const loadOrders = async () => {
    setBusy('orders', true);
    try {
      const data = await fetchJson<ApiPage<OrderRecord>>(endpoint('/api/master-admin/orders', {
        ...pages.orders,
        search: debouncedFilters.orders.search,
        status: debouncedFilters.orders.status,
        sortBy: sorts.orders.field,
        sortOrder: sorts.orders.direction
      }));
      setOrders(data);
      setSectionError('orders', null);
    } catch (err: any) {
      setSectionError('orders', err.message);
    } finally {
      setBusy('orders', false);
    }
  };

  const loadInvoices = async () => {
    setBusy('invoices', true);
    try {
      const data = await fetchJson<ApiPage<InvoiceRecord>>(endpoint('/api/master-admin/invoices', {
        ...pages.invoices,
        search: debouncedFilters.invoices.search,
        status: debouncedFilters.invoices.status,
        sortBy: sorts.invoices.field,
        sortOrder: sorts.invoices.direction
      }));
      setInvoices(data);
      setSectionError('invoices', null);
    } catch (err: any) {
      setSectionError('invoices', err.message);
    } finally {
      setBusy('invoices', false);
    }
  };

  const loadPayments = async () => {
    setBusy('payments', true);
    try {
      const data = await fetchJson<ApiPage<PaymentRecord>>(endpoint('/api/master-admin/payments', {
        ...pages.payments,
        search: debouncedFilters.payments.search,
        status: debouncedFilters.payments.status,
        sortBy: sorts.payments.field,
        sortOrder: sorts.payments.direction
      }));
      setPayments(data);
      setSectionError('payments', null);
    } catch (err: any) {
      setSectionError('payments', err.message);
    } finally {
      setBusy('payments', false);
    }
  };

  const loadEscrows = async () => {
    setBusy('escrows', true);
    try {
      const data = await masterAdminApi.getEscrowAccounts({
        ...pages.escrows,
        search: debouncedFilters.escrows.search,
        status: debouncedFilters.escrows.status,
        sortBy: sorts.escrows.field,
        sortOrder: sorts.escrows.direction
      }) as ApiPage<EscrowRecord>;
      setEscrows(data);
      setSectionError('escrows', null);
    } catch (err: any) {
      setSectionError('escrows', err.message);
    } finally {
      setBusy('escrows', false);
    }
  };

  const loadSettlements = async () => {
    setBusy('settlements', true);
    try {
      const data = await masterAdminApi.getPaymentSettlements({
        ...pages.settlements,
        search: debouncedFilters.settlements.search,
        status: debouncedFilters.settlements.status,
        sortBy: sorts.settlements.field,
        sortOrder: sorts.settlements.direction
      }) as ApiPage<SettlementRecord>;
      setSettlements(data);
      setSectionError('settlements', null);
    } catch (err: any) {
      setSectionError('settlements', err.message);
    } finally {
      setBusy('settlements', false);
    }
  };

  const loadDocuments = async () => {
    setBusy('documents', true);
    try {
      const data = await masterAdminApi.getDocuments({
        ...pages.documents,
        search: debouncedFilters.documents.search,
        status: debouncedFilters.documents.status,
        sortBy: sorts.documents.field,
        sortOrder: sorts.documents.direction
      }) as ApiPage<DocumentRecord>;
      setDocuments(data);
      setSectionError('documents', null);
    } catch (err: any) {
      setSectionError('documents', err.message);
    } finally {
      setBusy('documents', false);
    }
  };

  const loadFeatures = async () => {
    // Feature toggling is deprecated in favor of unified district RBAC
    setBusy('features', false);
    setLoadedFeatureCompanyId(selectedCompanyId);
    setSectionError('features', null);
  };

  const loadEmail = async () => {
    setBusy('email', true);
    try {
      setEmailSettings(await fetchJson<any>('/api/master-admin/email-settings'));
      setSectionError('email', null);
    } catch (err: any) {
      setSectionError('email', err.message);
    } finally {
      setBusy('email', false);
    }
  };

  const loadEmailTemplates = async (companyId: number) => {
    setEmailTemplateLoading(true);
    try {
      const data = await masterAdminApi.getEmailTemplates() as any;
      setEmailTemplates(data?.templates || []);
      setEmailTemplateAvailableVars(data?.availableVariables || []);
      setEmailTemplateCompanyId(companyId);
    } catch (err: any) {
      toast.error(err.message || 'Failed to load email templates');
    } finally {
      setEmailTemplateLoading(false);
    }
  };

  const loadAudit = async () => {
    setBusy('audit', true);
    try {
      const data = await fetchJson<ApiPage<AuditRecord>>(endpoint('/api/master-admin/audit-logs', {
        ...pages.audit,
        search: debouncedFilters.audit.search,
        action: debouncedFilters.audit.action,
        entityType: debouncedFilters.audit.entityType,
        sortBy: sorts.audit.field,
        sortOrder: sorts.audit.direction
      }));
      setAuditLogs(data);
      setSectionError('audit', null);
    } catch (err: any) {
      setSectionError('audit', err.message);
    } finally {
      setBusy('audit', false);
    }
  };

  const loadSecurity = async () => {
    setBusy('security', true);
    try {
      setSecurity(await fetchJson<any>('/api/master-admin/security-overview'));
      setSectionError('security', null);
    } catch (err: any) {
      setSectionError('security', err.message);
    } finally {
      setBusy('security', false);
    }
  };

  const loadSystemHealth = async () => {
    setBusy('systemHealth', true);
    try {
      setSystemHealth(await masterAdminApi.getMasterSystemHealth());
      setSectionError('systemHealth', null);
    } catch (err: any) {
      setSectionError('systemHealth', err.message);
    } finally {
      setBusy('systemHealth', false);
    }
  };

  const loadSettings = async () => {
    setBusy('settings', true);
    try {
      setPortalSettings(await masterAdminApi.getPortalSettings());
      setSectionError('settings', null);
    } catch (err: any) {
      setSectionError('settings', err.message);
    } finally {
      setBusy('settings', false);
    }
  };

  const loadReports = async () => {
    setBusy('reports', true);
    try {
      setReports(await masterAdminApi.getReports());
      setSectionError('reports', null);
    } catch (err: any) {
      setSectionError('reports', err.message);
    } finally {
      setBusy('reports', false);
    }
  };

  useEffect(() => {
    if (activeTab === 'overview') {
      void loadOverview();
    }
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === 'organizations' || activeTab === 'branding' || activeTab === 'features' || activeTab === 'email' || editor?.type === 'organization' || editor?.type === 'user') {
      void loadCompanies();
    }
  }, [activeTab, editor, pages.companies, debouncedFilters.organizations.search, debouncedFilters.organizations.status, sorts.companies]);

  useEffect(() => {
    if (activeTab === 'organizations' || editor?.type === 'user') {
      void loadOrganizations();
    }
  }, [activeTab, editor?.type, pages.organizations, debouncedFilters.organizations, sorts.organizations]);

  useEffect(() => {
    if (activeTab === 'users') {
      void loadUsers();
    }
  }, [activeTab, pages.users, debouncedFilters.users, sorts.users]);

  useEffect(() => {
    if (activeTab === 'procurement') {
      void loadProcurement();
    }
  }, [activeTab, pages.procurement, debouncedFilters.procurement, sorts.procurement]);

  useEffect(() => {
    if (activeTab === 'marketplace') {
      void loadMarketplaceProducts();
    }
  }, [activeTab, pages.marketplaceProducts, debouncedFilters.marketplace, sorts.marketplaceProducts]);

  useEffect(() => {
    if (activeTab === 'marketplace') {
      void loadMarketplaceServices();
    }
  }, [activeTab, pages.marketplaceServices, debouncedFilters.marketplace, sorts.marketplaceServices]);

  useEffect(() => {
    if (activeTab === 'procurement') {
      void loadTenders();
    }
  }, [activeTab, pages.tenders, debouncedFilters.tenders, sorts.tenders]);

  useEffect(() => {
    if (activeTab === 'procurement') {
      void loadRfqs();
    }
  }, [activeTab, pages.rfqs, debouncedFilters.rfqs, sorts.rfqs]);

  useEffect(() => {
    if (activeTab === 'procurement') {
      void loadOrders();
    }
  }, [activeTab, pages.orders, debouncedFilters.orders, sorts.orders]);

  useEffect(() => {
    if (activeTab === 'payments') {
      void loadInvoices();
    }
  }, [activeTab, pages.invoices, debouncedFilters.invoices, sorts.invoices]);

  useEffect(() => {
    if (activeTab === 'payments') {
      void loadPayments();
    }
  }, [activeTab, pages.payments, debouncedFilters.payments, sorts.payments]);

  useEffect(() => {
    if (activeTab === 'payments') {
      void loadEscrows();
    }
  }, [activeTab, pages.escrows, debouncedFilters.escrows, sorts.escrows]);

  useEffect(() => {
    if (activeTab === 'payments') {
      void loadSettlements();
    }
  }, [activeTab, pages.settlements, debouncedFilters.settlements, sorts.settlements]);

  useEffect(() => {
    if (activeTab === 'exports') {
      void loadDocuments();
    }
  }, [activeTab, pages.documents, debouncedFilters.documents, sorts.documents]);

  useEffect(() => {
    if (activeTab === 'email') {
      void loadEmail();
      // Auto-load templates for first company if available
      if (companies.items.length > 0 && !emailTemplateCompanyId) {
        void loadEmailTemplates(companies.items[0].id);
      }
    }
  }, [activeTab, companies.items]);

  useEffect(() => {
    if (activeTab === 'security') {
      void loadSecurity();
      void loadSystemHealth();
    }
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === 'branding' || activeTab === 'settings') {
      void loadSettings();
    }
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === 'organizations' || activeTab === 'exports') {
      void loadReports();
    }
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === 'audit') {
      void loadAudit();
    }
  }, [activeTab, pages.audit, debouncedFilters.audit, sorts.audit]);

  useEffect(() => {
    if (debouncedGlobalSearch.trim().length < 2) {
      setSearchResults([]);
      setSearchError(null);
      setSearchLoading(false);
      return;
    }
    let active = true;
    setSearchLoading(true);
    masterAdminApi.searchMasterAdmin({ q: debouncedGlobalSearch.trim(), limit: 4 })
      .then((data: any) => {
        if (!active) return;
        setSearchResults(data.items || []);
        setSearchError(null);
      })
      .catch((err: any) => {
        if (!active) return;
        setSearchError(err.message || 'Search failed');
      })
      .finally(() => {
        if (active) setSearchLoading(false);
      });
    return () => { active = false; };
  }, [debouncedGlobalSearch]);
  useEffect(() => {
    const requestedTab = pathname?.split('/').filter(Boolean)[1] || searchParams?.get('tab');
    if (!requestedTab) {
      setActiveTab('overview');
      return;
    }
    const tab = tabAliases[requestedTab] || (tabs.some(t => t.id === requestedTab) ? requestedTab as TabId : null);
    if (tab) {
      setActiveTab(tab);
    } else {
      setActiveTab('overview');
    }
  }, [pathname, searchParams]);

  const summaryCards = useMemo(() => {
    const summary = overview?.summary || {};
    return [
      ['Organizations', summary.totalOrganizations, `${summary.activeOrganizations || 0} verified`, Building2, 'blue', 'organizations' as TabId],
      ['Pending Orgs', summary.pendingOrganizations, `${summary.suspendedOrganizations || 0} suspended`, AlertTriangle, 'amber', 'organizations' as TabId],
      ['Users', summary.totalUsers, `${summary.totalBuyers || 0} buyers / ${summary.totalSellers || 0} sellers`, Users, 'green', 'users' as TabId],
      ['Active Bids', summary.activeBids, `${summary.pendingApprovals || 0} pending approvals`, BarChart3, 'blue', 'procurement' as TabId],
      ['Payments', summary.totalPayments, `${summary.pendingSettlements || 0} pending settlements`, CreditCard, 'green', 'payments' as TabId],
      ['Fraud Alerts', summary.openFraudAlerts, 'open security signals', ShieldCheck, 'red', 'security' as TabId]
    ];
  }, [overview]);

  const visibleFeatures = useMemo(() => {
    const text = filters.features.search.toLowerCase();
    const moduleFilter = filters.features.module.toLowerCase();
    return features.filter(feature =>
      (!text || `${feature.name} ${feature.code} ${feature.description || ''}`.toLowerCase().includes(text)) &&
      (!moduleFilter || feature.module.toLowerCase().includes(moduleFilter))
    );
  }, [features, filters.features]);

  const visibleBrandingCompanies = useMemo(() => {
    const text = filters.branding.search.toLowerCase();
    return companies.items.filter(company =>
      !text || `${company.name || ''} ${company.portalDisplayName || ''} ${company.district || ''} ${company.state || ''}`.toLowerCase().includes(text)
    );
  }, [companies.items, filters.branding.search]);

  const selectedCompany = useMemo(
    () => companies.items.find(company => company.id === selectedCompanyId) || companies.items[0] || null,
    [companies.items, selectedCompanyId]
  );

  const overviewQueue = useMemo(() => {
    const summary = overview?.summary || {};
    return [
      {
        label: 'Organization approvals',
        value: summary.pendingOrganizations || 0,
        detail: 'Pending or under review organizations',
        tab: 'organizations' as TabId,
        icon: Building2,
        tone: 'amber'
      },
      {
        label: 'Bid approvals',
        value: summary.pendingApprovals || 0,
        detail: 'Buyer and seller procurement checks',
        tab: 'procurement' as TabId,
        icon: BarChart3,
        tone: 'blue'
      },
      {
        label: 'Settlements',
        value: summary.pendingSettlements || 0,
        detail: 'Payment releases needing finance review',
        tab: 'payments' as TabId,
        icon: CreditCard,
        tone: 'green'
      },
      {
        label: 'Security alerts',
        value: summary.openFraudAlerts || 0,
        detail: 'Open risk signals to investigate',
        tab: 'security' as TabId,
        icon: ShieldCheck,
        tone: 'red'
      }
    ];
  }, [overview]);

  const activeQuickActions = useMemo(
    () => quickActions.filter(([, tab]) => activeTab === 'overview' || tab === activeTab).slice(0, activeTab === 'overview' ? 5 : 4),
    [activeTab]
  );

  const updateFilter = (tab: FilterId, key: string, value: string) => {
    setFilters(prev => ({ ...prev, [tab]: { ...prev[tab], [key]: value } }));
    const pageKey = tab === 'organizations' ? 'organizations' : tab;
    if (pages[pageKey]) setPages(prev => ({ ...prev, [pageKey]: { ...prev[pageKey], page: 1 } }));
  };

  const resetFilters = (tab: FilterId) => {
    setFilters(prev => ({ ...prev, [tab]: Object.fromEntries(Object.keys(prev[tab]).map(key => [key, ''])) }));
    const pageKey = tab === 'organizations' ? 'organizations' : tab;
    if (pages[pageKey]) setPages(prev => ({ ...prev, [pageKey]: { ...prev[pageKey], page: 1 } }));
  };

  const onSort = (key: string, field: string) => {
    setSorts(prev => ({
      ...prev,
      [key]: {
        field,
        direction: prev[key]?.field === field && prev[key]?.direction === 'asc' ? 'desc' : 'asc'
      }
    }));
  };

  const setPageState = (key: string, page: number) => setPages(prev => ({ ...prev, [key]: { ...prev[key], page } }));
  const setPageSizeState = (key: string, pageSize: number) => setPages(prev => ({ ...prev, [key]: { page: 1, pageSize } }));
  const refreshActive = () => {
    const loaders: Record<TabId, () => Promise<void>> = {
      overview: loadOverview,
      organizations: async () => { await Promise.all([loadCompanies(), loadOrganizations(), loadReports()]); },
      branding: async () => { await Promise.all([loadCompanies(), loadSettings()]); },
      users: loadUsers,
      procurement: async () => { await Promise.all([loadProcurement(), loadTenders(), loadRfqs(), loadOrders()]); },
      marketplace: async () => { await Promise.all([loadMarketplaceProducts(), loadMarketplaceServices()]); },
      payments: async () => { await Promise.all([loadPayments(), loadInvoices(), loadEscrows(), loadSettlements()]); },
      features: loadFeatures,
      exports: async () => { await Promise.all([loadReports(), loadDocuments()]); },
      email: async () => { await Promise.all([loadEmail(), loadCompanies()]); },
      audit: loadAudit,
      settings: loadSettings,
      security: async () => { await Promise.all([loadSecurity(), loadSystemHealth()]); }
    };
    void loaders[activeTab]();
  };

  const exportCsv = (label: string, rows: Array<Record<string, any>>) => {
    if (!rows.length) {
      toast.info(`No ${label} records are loaded to export.`);
      return;
    }
    const keySet = rows.reduce<Set<string>>((set, row) => {
      Object.keys(row).forEach(key => {
        if (typeof row[key] !== 'object' || row[key] == null) set.add(key);
      });
      return set;
    }, new Set<string>());
    const keys = Array.from(keySet);
    const csvRows = [
      keys,
      ...rows.map(row => keys.map(key => {
        const text = formatCell(row[key]);
        return typeof text === 'string' ? text.replace(/\s+/g, ' ').trim() : text;
      }))
    ];
    downloadCsv(`master-admin-${label}-${new Date().toISOString().slice(0, 10)}.csv`, csvRows);
    toast.success(`${labelize(label)} export prepared`);
  };

  const exportMasterReport = (module: string, label: string, count: number, fallbackRows: Array<Record<string, any>> = []) => {
    setExportDialog({ module, label, count, fallbackRows });
  };

  const handleExportSubmit = async (reason: string) => {
    if (!exportDialog) return;
    const { module, label, fallbackRows } = exportDialog;
    setExporting(true);
    try {
      const blob = await masterAdminApi.downloadReportExport({ module, reason: reason.trim(), format: 'xlsx', limit: 5000 });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `master-admin-${module}-${new Date().toISOString().slice(0, 10)}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
      toast.success(`${label} Excel export downloaded successfully`);
      setExportDialog(null);
    } catch (err: any) {
      try {
        const ExcelJS = (await import('exceljs')).default;
        const workbook = new ExcelJS.Workbook();
        workbook.creator = 'Collectorate Jharsuguda Governance';
        const worksheet = workbook.addWorksheet(label.slice(0, 31));
        const rows = fallbackRows || [];
        if (rows.length > 0) {
          worksheet.columns = Object.keys(rows[0]).map(k => ({ header: k, key: k, width: Math.max(k.length + 4, 15) }));
          rows.forEach((r: any) => worksheet.addRow(r));
        } else {
          worksheet.addRow(['No records available in local cache']);
        }
        const buffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `master-admin-${module}-${new Date().toISOString().slice(0, 10)}.xlsx`;
        link.click();
        URL.revokeObjectURL(url);
        toast.success(`${label} Excel fallback export generated successfully`);
        setExportDialog(null);
      } catch (fallbackErr: any) {
        toast.error(err.message || 'Export failed. Please check network connection.');
      }
    } finally {
      setExporting(false);
    }
  };

  const openAction = (dialog: NonNullable<ActionDialogState>) => setActionDialog(dialog);

  const runAction = async (reason: string, confirmPhrase?: string) => {
    if (!actionDialog) return;
    setMutating(true);
    let successMessage: string | undefined;
    try {
      const { entity, action, id, featureKey, status } = actionDialog;
      if (entity === 'organization' && id) {
        const actions: Record<string, () => Promise<any>> = {
          activate: () => masterAdminApi.activateOrganization(id, reason),
          inactivate: () => masterAdminApi.inactivateOrganization(id, reason),
          suspend: () => masterAdminApi.suspendOrganization(id, reason),
          reactivate: () => masterAdminApi.reactivateOrganization(id, reason),
          archive: () => masterAdminApi.archiveOrganizationPatch(id, reason, true),
          close: () => masterAdminApi.closeOrganization(id, reason, true),
          restore: () => masterAdminApi.restoreOrganization(id, reason),
          allowGstReuse: () => masterAdminApi.allowGstReuse(id, reason, true),
          revokeGstReuse: () => masterAdminApi.revokeGstReuse(id, reason, true),
          cascadeDelete: () => masterAdminApi.cascadeDeleteOrganization(id, reason, confirmPhrase || '')
        };
        await actions[action]?.();
        void loadOrganizations();
      }
      if (entity === 'company' && id) {
        if (action === 'cascadeDelete') {
          await masterAdminApi.cascadeDeleteCompany(id, reason, confirmPhrase || '');
        } else {
          const path = `/api/master-admin/companies/${id}/${action}`;
          const res = await api.fetch(path, {
            method: 'POST',
            body: JSON.stringify({ reason }),
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
            skipCache: true
          });
          const body = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(body?.message || 'Request failed');
        }
        void loadCompanies();
      }
      if (entity === 'user' && id) {
        const actions: Record<string, () => Promise<any>> = {
          activate: () => masterAdminApi.activateUser(id, reason),
          inactivate: () => masterAdminApi.inactivateUser(id, reason),
          suspend: () => masterAdminApi.suspendUser(id, reason),
          reactivate: () => masterAdminApi.reactivateUser(id, reason),
          archive: () => masterAdminApi.archiveUser(id, reason),
          delete: () => masterAdminApi.deleteUser(id, reason),
          cascadeDelete: () => masterAdminApi.deleteUser(id, reason),
          invite: () => masterAdminApi.sendUserInvite(id, reason),
          resetPassword: () => masterAdminApi.resetUserPassword(id, reason),
          unlock: () => masterAdminApi.unlockUser(id, reason)
        };
        const result: any = await actions[action]?.();
        if (action === 'resetPassword' && result?.temporaryPassword) {
          toast.success(`Temporary password generated: ${result.temporaryPassword}`);
        }
        const updatedUser = result?.user || result?.data || result;
        if (updatedUser?.id) {
          setUsers(prev => ({
            ...prev,
            items: prev.items.map(u => u.id === updatedUser.id ? { ...u, ...updatedUser } : u)
          }));
        }
        void loadUsers();
      }
      if (entity === 'feature' && selectedCompanyId && featureKey) {
        const res = await api.fetch(`/api/master-admin/companies/${selectedCompanyId}/features/${featureKey}/${action}`, {
          method: 'POST',
          body: JSON.stringify({ reason }),
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          skipCache: true
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body?.message || 'Request failed');
        void loadFeatures();
      }
      if (entity === 'email' && action === 'test') {
        await masterAdminApi.sendTestEmail({ to: reason, reason: 'Master admin SMTP test' });
      }
      if (entity === 'emailTemplate' && actionDialog.templateId && action === 'deactivate') {
        await masterAdminApi.deleteEmailTemplate(actionDialog.templateId, reason);
        if (emailTemplateCompanyId) void loadEmailTemplates(emailTemplateCompanyId);
      }
      if (entity === 'marketplaceProduct' && id && status) {
        await masterAdminApi.updateMarketplaceProductStatus(id, status, reason);
        void loadMarketplaceProducts();
      }
      if (entity === 'marketplaceService' && id && status) {
        await masterAdminApi.updateMarketplaceServiceStatus(id, status, reason);
        void loadMarketplaceServices();
      }
      if (entity === 'order' && id && status) {
        await masterAdminApi.updateOrderStatus(id, status, reason);
        void loadOrders();
      }
      if (entity === 'invoice' && id && status) {
        await masterAdminApi.updateInvoiceStatus(id, status, reason);
        void loadInvoices();
      }
      if (entity === 'payment' && id && status) {
        await masterAdminApi.updatePaymentStatus(id, status, reason);
        void loadPayments();
      }
      if (entity === 'escrow' && id && status) {
        await masterAdminApi.updateEscrowStatus(id, status, reason);
        void loadEscrows();
      }
      toast.success(successMessage || `${labelize(action)} completed`);
      setActionDialog(null);
      void loadOverview();
    } catch (err: any) {
      toast.error(err.message || 'Action failed');
    } finally {
      setMutating(false);
    }
  };

  const saveEditor = async (values: Record<string, any>) => {
    if (!editor) return;
    setMutating(true);
    try {
      if (editor.type === 'organization') {
        if (editor.mode === 'create') await masterAdminApi.createOrganization(values);
        else await masterAdminApi.updateOrganization(Number(editor.record.id), values);
        void Promise.allSettled([loadOrganizations(), loadCompanies()]);
      }
      if (editor.type === 'company') {
        if (editor.mode === 'create') await masterAdminApi.createCompany(values);
        else await masterAdminApi.updateCompany(Number(editor.record.id), values);
        void Promise.allSettled([loadCompanies(), loadSettings()]);
      }
      if (editor.type === 'user') {
        if (editor.mode === 'create') await masterAdminApi.createUser(values);
        else await masterAdminApi.updateUser(Number(editor.record.id), values);
        void loadUsers();
      }
      if (editor.type === 'email') {
        await masterAdminApi.updateEmailSettings(values);
        void loadEmail();
      }
      if (editor.type === 'emailTemplate') {
        const payload = { ...values, companyId: emailTemplateCompanyId || values.companyId };
        if (editor.mode === 'create') {
          await masterAdminApi.createEmailTemplate(payload);
        } else {
          await masterAdminApi.updateEmailTemplate(editor.record.id, payload);
        }
        if (emailTemplateCompanyId) void loadEmailTemplates(emailTemplateCompanyId);
      }
      toast.success(`${labelize(editor.type)} saved`);
      setEditor(null);
      void loadOverview();
    } catch (err: any) {
      toast.error(err.message || 'Save failed');
    } finally {
      setMutating(false);
    }
  };

  return (
    <div className="min-h-full bg-slate-50">
      <div className="mx-auto max-w-[1560px] space-y-5 px-3 py-4 sm:px-5 lg:px-6">
        <header className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white/90 p-5 shadow-xl shadow-slate-900/5 backdrop-blur-xl sm:p-6 lg:p-7">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-amber-500 animate-ping" />
                <p className="text-[10px] font-extrabold uppercase tracking-[0.25em] text-amber-600">Collectorate Jharsuguda Governance</p>
              </div>
              <h1 className="flex flex-wrap items-center gap-3 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl lg:text-4xl">
                <span>Master Admin Control Center</span>
                <span className="shrink-0 rounded-full bg-gradient-to-r from-[#12335f] to-indigo-900 px-3 py-1 text-xs font-black uppercase tracking-wider text-white shadow-md shadow-[#12335f]/20">
                  {tabs.find(t => t.id === activeTab)?.label || 'Overview'}
                </span>
              </h1>
              <p className="max-w-4xl text-xs font-medium leading-relaxed text-slate-600 sm:text-sm">
                Complete single-tenant portal governance, organization control, user management, feature settings, procurement monitoring, payment oversight, and security review for Collectorate Jharsuguda.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex flex-wrap gap-2">
                {activeQuickActions.map(([label, tab, Icon]) => (
                  <Button
                    key={label}
                    type="button"
                    variant="outline"
                    onClick={() => {
                      router.push(getPathForTab(tab));
                      if ((label as string) === 'Edit Branding') setEditor({ type: 'company', mode: 'edit', record: portalSettings?.company || companies.items[0] || {} });
                      if ((label as string) === 'Add Organization') setEditor({ type: 'organization', mode: 'create' });
                      if ((label as string) === 'Add User') setEditor({ type: 'user', mode: 'create' });
                      if ((label as string) === 'Configure Email') setEditor({ type: 'email', mode: 'edit', record: emailSettings?.smtp || {} });
                    }}
                    className="h-10 rounded-xl border-slate-200/90 bg-white/80 px-3.5 text-xs font-bold shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-[#12335f]/40 hover:bg-slate-50 hover:shadow-md"
                  >
                    <Icon className="mr-2 h-4 w-4 text-[#12335f]" />
                    {label}
                  </Button>
                ))}
              </div>
              <Button
                type="button"
                onClick={() => setIsNoticeModalOpen(true)}
                className="h-10 rounded-xl bg-gradient-to-r from-blue-700 to-indigo-800 px-4 text-xs font-black text-white shadow-md shadow-blue-900/25 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg"
              >
                <Send className="mr-2 h-4 w-4" />
                Broadcast Notice
              </Button>
              <Button
                type="button"
                onClick={refreshActive}
                disabled={overviewLoading && activeTab === 'overview'}
                className="h-10 rounded-xl bg-gradient-to-r from-[#12335f] to-indigo-900 px-4 text-xs font-black text-white shadow-md shadow-[#12335f]/25 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg disabled:opacity-70"
              >
                <RefreshCw className={cn('mr-2 h-4 w-4', overviewLoading && activeTab === 'overview' && 'animate-spin')} />
                Refresh
              </Button>
            </div>
          </div>
        </header>

        {/* Master Admin Portal Theme Tab Navigation */}
        <nav aria-label="Master Admin Navigation" className="flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/95 p-1.5 shadow-sm scrollbar-thin backdrop-blur-sm">
          {tabs.map(tab => {
            const isActive = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => router.push(getPathForTab(tab.id))}
                className={cn(
                  'flex items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-bold transition-all duration-200',
                  isActive
                    ? 'bg-[#12335f] text-white shadow-md shadow-[#12335f]/25'
                    : 'text-slate-600 hover:bg-slate-100/90 hover:text-slate-900'
                )}
              >
                <Icon className={cn('h-4 w-4', isActive ? 'text-amber-400' : 'text-slate-500')} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>



        {/* <Panel title="Global Master Admin Search" icon={Search} loading={searchLoading} error={searchError}>
          <div className="space-y-3">
            <SearchInput value={globalSearch} onChange={setGlobalSearch} placeholder="Search companies, users, organizations, tenders, RFQs, orders, payments, listings, and documents..." />
            {globalSearch.trim().length < 2 ? (
              <p className="text-xs font-semibold text-slate-500">Enter at least 2 characters to search across protected Master Admin data.</p>
            ) : (
              <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
                {searchResults.map(result => (
                  <a
                    key={`${result.type}-${result.id}`}
                    href={result.href || '/master-admin'}
                    className="rounded-md border border-slate-200 bg-slate-50 p-3 transition hover:border-[#12335f]/30 hover:bg-white"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">{result.type}</p>
                        <p className="mt-1 truncate text-sm font-black text-slate-900">{result.title}</p>
                      </div>
                      {result.status ? <span className="shrink-0 rounded-md bg-white px-2 py-1 text-[10px] font-black uppercase text-[#12335f]">{formatCell(result.status)}</span> : null}
                    </div>
                    <p className="mt-2 line-clamp-2 text-xs font-semibold leading-5 text-slate-500">{result.subtitle || result.company || 'Open record'}</p>
                    <p className="mt-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">{result.company || 'Platform'}{result.updatedAt ? ` - ${formatDate(result.updatedAt)}` : ''}</p>
                  </a>
                ))}
                {!searchLoading && !searchResults.length ? <EmptyState /> : null}
              </div>
            )}
          </div>
        </Panel> */}

        {activeTab === 'overview' && (
          <section className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3 sm:grid-cols-2 xl:grid-cols-6">
              {summaryCards.map(([label, value, subtext, Icon, tone, targetTab]: any) => (
                <KpiCard key={label} label={label} value={value ?? 0} subtext={subtext} icon={Icon} tone={tone} loading={overviewLoading} onClick={targetTab ? () => router.push(getPathForTab(targetTab)) : undefined} />
              ))}
            </div>
            <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
              <Panel title="Priority Work Queue" icon={Bell} loading={overviewLoading} error={error.overview}>
                <div className="grid gap-3 md:grid-cols-2">
                  {overviewQueue.map(item => (
                    <QueueCard
                      key={item.label}
                      label={item.label}
                      value={item.value}
                      detail={item.detail}
                      icon={item.icon}
                      tone={item.tone}
                      onClick={() => router.push(getPathForTab(item.tab))}
                    />
                  ))}
                </div>
              </Panel>
              <Panel title="Portal Health" icon={ShieldCheck} loading={overviewLoading}>
                <div className="grid gap-3">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <HealthPill label="API" value={overview?.systemHealth?.api} />
                    <HealthPill label="Database" value={overview?.systemHealth?.database} />
                  </div>
                  <StatusLine label="Master-only backend routes enforced" ok />
                  <StatusLine label="Archive, suspend, restore require reason" ok />
                  <StatusLine label="Payments, settlements, audit logs preserved" ok />
                </div>
              </Panel>
            </div>
            <div className="grid gap-4 xl:grid-cols-[1.4fr_0.6fr]">
              <Panel title="Recent Audit Trail" icon={FileClock} error={error.overview}>
                <SimpleList rows={overview?.recentAuditLogs || []} primary="action" secondary="entityType" meta="createdAt" />
              </Panel>
              <Panel title="Fast Paths" icon={Grid2X2}>
                <div className="grid gap-2">
                  {[
                    ['Companies & organizations', 'organizations', Building2],
                    ['Users & access', 'users', Users],
                    ['Procurement monitor', 'procurement', BarChart3],
                    ['Payment oversight', 'payments', CreditCard]
                  ].map(([label, tab, Icon]: any) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => router.push(getPathForTab(tab))}
                      className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs font-black uppercase tracking-wide text-[#12335f] transition hover:border-[#12335f]/30 hover:bg-white"
                    >
                      <span className="flex items-center gap-2"><Icon className="h-4 w-4" />{label}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  ))}
                </div>
              </Panel>
            </div>
          </section>
        )}

        {activeTab === 'organizations' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-slate-200">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Desk View:</span>
                <div className="inline-flex rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setOrgSubTab('directory')}
                    className={`px-3 py-1.5 text-xs font-bold rounded-md transition ${
                      orgSubTab === 'directory'
                        ? 'bg-[#0c2340] text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Organizations Directory
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrgSubTab('appeals')}
                    className={`px-3 py-1.5 text-xs font-bold rounded-md transition ${
                      orgSubTab === 'appeals'
                        ? 'bg-[#0c2340] text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Suspension Appeals Desk
                  </button>
                </div>
              </div>

              {orgSubTab === 'directory' && (
                <Button type="button" className="h-9 rounded-md bg-[#12335f] text-xs font-black text-white hover:bg-[#0d274b]" onClick={() => setEditor({ type: 'organization', mode: 'create' })}>
                  <Plus className="mr-2 h-4 w-4" />
                  Add Organization
                </Button>
              )}
            </div>

            {orgSubTab === 'appeals' ? (
              <AppealQueue
                authHeaders={{ Authorization: token ? `Bearer ${token}` : '' }}
                title="Global Suspension Appeals Desk (Master Admin Override)"
              />
            ) : (
              <>
                <Toolbar
                  tab="organizations"
                  filters={filters.organizations}
                  updateFilter={updateFilter}
                  resetFilters={resetFilters}
                  viewMode={viewMode}
                  setViewMode={setViewMode}
                  selects={[
                    ['status', 'All statuses', ['VERIFIED', 'PENDING', 'UNDER_REVIEW', 'REJECTED', 'SUSPENDED']],
                    ['organizationType', 'All organization types', ['Buyer', 'Seller', 'MSME', 'Large Industry', 'Government', 'Private', 'PSU', 'Service Provider']]
                  ]}
                />
                <div>
                  <PaginatedTable
                    title="Registered Organizations (Sellers & Buyers)"
                    icon={Building2}
                    rows={organizations.items}
                    total={organizations.total}
                    page={pages.organizations.page}
                    pageSize={pages.organizations.pageSize}
                    loading={loading.organizations}
                    error={error.organizations}
                    columns={[
                      ['organizationName', 'Organization'],
                      ['organizationType', 'Type'],
                      ['verificationStatus', 'Verification'],
                      ['state', 'State', (row: any) => {
                        const val = row.state || row.sellerProfiles?.[0]?.state || row.sellerProfiles?.[0]?.offices?.[0]?.state || row.buyerProfiles?.[0]?.state || row.users?.[0]?.registrationDetails?.state || row.users?.[0]?.registrationDetails?.gstDetails?.state;
                        return formatCell(val);
                      }],
                      ['updatedAt', 'Updated']
                    ]}
                    sort={sorts.organizations}
                    onSort={field => onSort('organizations', field)}
                    onPageChange={page => setPageState('organizations', page)}
                    onPageSizeChange={size => setPageSizeState('organizations', size)}
                    viewMode={viewMode}
                    actions={row => (
                      <OrganizationActions
                        org={row}
                        onEdit={() => setEditor({ type: 'organization', mode: 'edit', record: row })}
                        onActivate={() => openAction({ entity: 'organization', action: row.verificationStatus === 'VERIFIED' && !row.isBlacklisted ? 'inactivate' : 'reactivate', id: row.id, label: row.organizationName || 'organization' })}
                        onSuspend={() => openAction({ entity: 'organization', action: 'suspend', id: row.id, label: row.organizationName || 'organization' })}
                        onArchive={() => openAction({ entity: 'organization', action: 'archive', id: row.id, label: row.organizationName || 'organization', danger: true })}
                        onClose={() => openAction({ entity: 'organization', action: 'close', id: row.id, label: row.organizationName || 'organization', danger: true })}
                        onRestore={() => openAction({ entity: 'organization', action: 'restore', id: row.id, label: row.organizationName || 'organization' })}
                        onAllowGstReuse={() => openAction({ entity: 'organization', action: 'allowGstReuse', id: row.id, label: row.organizationName || 'organization' })}
                        onRevokeGstReuse={() => openAction({ entity: 'organization', action: 'revokeGstReuse', id: row.id, label: row.organizationName || 'organization', danger: true })}
                        onCascadeDelete={() => openAction({ entity: 'organization', action: 'cascadeDelete', id: row.id, label: row.organizationName || 'organization', danger: true })}
                      />
                    )}
                  />
                </div>
              </>
            )}
          </section>
        )}

        {activeTab === 'branding' && (
          <section className="space-y-4">
            <div className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
              <Panel title="Primary Portal Branding" icon={Palette} loading={loading.settings} error={error.settings}>
                <div className="grid gap-3">
                  <Detail label="Portal name" value={portalSettings?.company?.portalDisplayName || 'JsgSmile Portal'} />
                  <Detail label="Company / district portal" value={portalSettings?.company?.name || 'Jharsuguda District'} />
                  <Detail label="District" value={portalSettings?.company?.district || 'Jharsuguda'} />
                  <Detail label="State" value={portalSettings?.company?.state || 'Odisha'} />
                  <Detail label="Contact email" value={portalSettings?.company?.contactEmail} />
                  <StatusLine label="Existing JSG SMILE / Jharsuguda portal data remains visible" ok />
                  <Button
                    type="button"
                    className="h-9 rounded-md bg-[#12335f] text-xs font-black text-white hover:bg-[#0d274b]"
                    onClick={() => setEditor({ type: 'company', mode: 'edit', record: portalSettings?.company || companies.items[0] || {} })}
                  >
                    <Palette className="mr-2 h-4 w-4" />
                    Edit Branding & Content
                  </Button>
                </div>
              </Panel>
              <Panel title="District Portal Content" icon={FileText} loading={loading.settings} error={error.settings}>
                <div className="grid gap-3">
                  <Detail label="Logo URL" value={portalSettings?.company?.logoUrl} />
                  <Detail label="Homepage content" value={portalSettings?.company?.homepageContent} />
                  <Detail label="About content" value={portalSettings?.company?.aboutContent} />
                  <Detail label="Footer content" value={portalSettings?.company?.footerContent} />
                  <Detail label="Grievance content" value={portalSettings?.company?.grievanceContent} />
                  <Detail label="Procurement policy" value={portalSettings?.company?.procurementPolicy} />
                </div>
              </Panel>
            </div>
            <Toolbar
              tab="branding"
              filters={filters.branding}
              updateFilter={updateFilter}
              resetFilters={resetFilters}
              viewMode={viewMode}
              setViewMode={setViewMode}
            />
            <Panel title="Companies / District Portals" icon={Building2} loading={loading.companies} error={error.companies}>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {visibleBrandingCompanies.map(company => (
                  <article key={company.id} className="rounded-md border border-slate-200 bg-slate-50 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-black text-slate-900">{company.portalDisplayName || company.name}</p>
                        <p className="mt-1 text-xs font-semibold text-slate-500">{company.district || 'District not set'}, {company.state || 'State not set'}</p>
                      </div>
                      <span className={cn('rounded-full px-2 py-1 text-[10px] font-black uppercase tracking-wider', company.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700')}>
                        {company.isActive ? 'Active' : 'Review'}
                      </span>
                    </div>
                    <div className="mt-4 grid gap-2">
                      <Detail label="Short name" value={company.shortName} />
                      <Detail label="Contact email" value={company.contactEmail} />
                      <Detail label="Contact phone" value={company.contactPhone} />
                    </div>
                  </article>
                ))}
                {!visibleBrandingCompanies.length && <EmptyState />}
              </div>
            </Panel>
          </section>
        )}

        {activeTab === 'users' && (
          <section className="space-y-4">
            <Toolbar
              tab="users"
              filters={filters.users}
              updateFilter={updateFilter}
              resetFilters={resetFilters}
              viewMode={viewMode}
              setViewMode={setViewMode}
              selects={[
                ['role', 'All roles', ['master_admin', 'admin', 'buyer', 'seller', 'shg']],
                ['status', 'All account statuses', ['ACTIVE', 'SUSPENDED', 'DEACTIVATED', 'PENDING']]
              ]}
            />
            <PaginatedTable
              title="Portal Users"
              icon={Users}
              rows={users.items}
              total={users.total}
              page={pages.users.page}
              pageSize={pages.users.pageSize}
              loading={loading.users}
              error={error.users}
              columns={[
                ['name', 'Name'],
                ['email', 'Email'],
                ['mobile', 'Phone'],
                ['role', 'Role'],
                ['organization.organizationName', 'Organization'],
                ['accountStatus', 'Account', (row: any) => {
                  const isLocked = row.lockedUntil && new Date(row.lockedUntil) > new Date();
                  const baseStatus = formatCell(row.accountStatus);
                  if (isLocked) {
                    return (
                      <span className="inline-flex items-center gap-1.5">
                        <span>{baseStatus}</span>
                        <span className="shrink-0 rounded bg-red-50 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-red-700 border border-red-200">
                          Locked
                        </span>
                      </span>
                    );
                  }
                  return baseStatus;
                }],
                ['onboardingStatus', 'Verification'],
                ['createdAt', 'Created']
              ]}
              sort={sorts.users}
              onSort={field => onSort('users', field)}
              onPageChange={page => setPageState('users', page)}
              onPageSizeChange={size => setPageSizeState('users', size)}
              viewMode={viewMode}
              actions={row => (
                <UserActions
                  label={row.email || 'user'}
                  active={row.accountStatus === 'ACTIVE'}
                  onEdit={() => setEditor({ type: 'user', mode: 'edit', record: row })}
                  onActivate={() => openAction({ entity: 'user', action: row.accountStatus === 'ACTIVE' ? 'inactivate' : 'reactivate', id: row.id, label: row.email || 'user' })}
                  onDelete={() => openAction({ entity: 'user', action: 'delete', id: row.id, label: row.email || 'user', danger: true })}
                  onCascadeDelete={() => openAction({ entity: 'user', action: 'cascadeDelete', id: row.id, label: row.email || 'user', danger: true })}
                  onArchive={() => openAction({ entity: 'user', action: 'archive', id: row.id, label: row.email || 'user', danger: true })}
                  onInvite={() => openAction({ entity: 'user', action: 'invite', id: row.id, label: row.email || 'user' })}
                  onResetPassword={() => openAction({ entity: 'user', action: 'resetPassword', id: row.id, label: row.email || 'user', danger: true })}
                  isLocked={row.lockedUntil && new Date(row.lockedUntil) > new Date()}
                  onUnlock={() => openAction({ entity: 'user', action: 'unlock', id: row.id, label: row.email || 'user' })}
                />
              )}
            />
          </section>
        )}

        {activeTab === 'procurement' && (
          <section className="space-y-4">
            <MetricStrip summary={procurement.summary} labels={[
              ['totalBids', 'All bids'],
              ['pendingApprovals', 'Pending approvals'],
              ['activeBids', 'Active bids'],
              ['technicalEvaluation', 'Technical eval'],
              ['financialEvaluation', 'Financial eval'],
              ['awardRecommended', 'Award recommended'],
              ['participations', 'Participations']
            ]} />
            <Toolbar
              tab="procurement"
              filters={filters.procurement}
              updateFilter={updateFilter}
              resetFilters={resetFilters}
              viewMode={viewMode}
              setViewMode={setViewMode}
              selects={[['status', 'All statuses', ['OPEN', 'PENDING_ADMIN_APPROVAL', 'TECHNICAL_EVALUATION', 'FINANCIAL_EVALUATION', 'L1_GENERATED', 'AWARD_RECOMMENDED', 'AWARDED', 'CANCELLED', 'EXPIRED']]]}
            />
            <PaginatedTable
              title="Procurement Bids"
              icon={BarChart3}
              rows={procurement.items}
              total={procurement.total}
              page={pages.procurement.page}
              pageSize={pages.procurement.pageSize}
              loading={loading.procurement}
              error={error.procurement}
              columns={[
                ['bidNumber', 'Bid No.'],
                ['title', 'Title'],
                ['buyerOrganizationName', 'Buyer'],
                ['status', 'Status'],
                ['approvalStatus', 'Approval'],
                ['endDate', 'End Date']
              ]}
              sort={sorts.procurement}
              onSort={field => onSort('procurement', field)}
              onPageChange={page => setPageState('procurement', page)}
              onPageSizeChange={size => setPageSizeState('procurement', size)}
              viewMode={viewMode}
              actions={row => (
                <Button type="button" variant="outline" className="h-8 rounded-md px-2 text-[10px] font-black" onClick={() => toast.info(`Open /bids/${row.id} to inspect this bid.`)}>
                  <Eye className="mr-1 h-3 w-3" />
                  View
                </Button>
              )}
            />
            <div className="grid gap-4 xl:grid-cols-2">
              <section className="space-y-3">
                <Toolbar
                  tab="tenders"
                  filters={filters.tenders}
                  updateFilter={updateFilter}
                  resetFilters={resetFilters}
                  viewMode={viewMode}
                  setViewMode={setViewMode}
                  selects={[['status', 'All tender statuses', ['draft', 'approved', 'published', 'bid_submission', 'tech_evaluation', 'financial_evaluation', 'awarded', 'po_generated', 'closed']]]}
                />
                <PaginatedTable
                  title="Tenders / Large Procurements"
                  icon={FileText}
                  rows={tenders.items}
                  total={tenders.total}
                  page={pages.tenders.page}
                  pageSize={pages.tenders.pageSize}
                  loading={loading.tenders}
                  error={error.tenders}
                  columns={[
                    ['tenderId', 'Tender ID'],
                    ['title', 'Title'],
                    ['buyer.name', 'Buyer'],
                    ['status', 'Status'],
                    ['budget', 'Budget'],
                    ['_count.bids', 'Bids']
                  ]}
                  sort={sorts.tenders}
                  onSort={field => onSort('tenders', field)}
                  onPageChange={page => setPageState('tenders', page)}
                  onPageSizeChange={size => setPageSizeState('tenders', size)}
                  viewMode={viewMode}
                />
              </section>
              <section className="space-y-3">
                <Toolbar
                  tab="rfqs"
                  filters={filters.rfqs}
                  updateFilter={updateFilter}
                  resetFilters={resetFilters}
                  viewMode={viewMode}
                  setViewMode={setViewMode}
                  selects={[['status', 'All RFQ statuses', ['pending', 'sent', 'responded', 'accepted', 'completed', 'closed', 'cancelled']]]}
                />
                <PaginatedTable
                  title="RFQs / Request Quotations"
                  icon={FileText}
                  rows={rfqs.items}
                  total={rfqs.total}
                  page={pages.rfqs.page}
                  pageSize={pages.rfqs.pageSize}
                  loading={loading.rfqs}
                  error={error.rfqs}
                  columns={[
                    ['subject', 'Subject'],
                    ['buyer.name', 'Buyer'],
                    ['seller.name', 'Seller'],
                    ['status', 'Status'],
                    ['estimatedValue', 'Value'],
                    ['_count.quoteResponses', 'Responses']
                  ]}
                  sort={sorts.rfqs}
                  onSort={field => onSort('rfqs', field)}
                  onPageChange={page => setPageState('rfqs', page)}
                  onPageSizeChange={size => setPageSizeState('rfqs', size)}
                  viewMode={viewMode}
                />
              </section>
            </div>
            <section className="space-y-3">
              <Toolbar
                tab="orders"
                filters={filters.orders}
                updateFilter={updateFilter}
                resetFilters={resetFilters}
                viewMode={viewMode}
                setViewMode={setViewMode}
                selects={[['status', 'All order statuses', ['generated', 'issued', 'accepted', 'in_fulfillment', 'delivered', 'completed', 'closed', 'cancelled']]]}
              />
              <PaginatedTable
                title="Orders"
                icon={FileText}
                rows={orders.items}
                total={orders.total}
                page={pages.orders.page}
                pageSize={pages.orders.pageSize}
                loading={loading.orders}
                error={error.orders}
                columns={[
                  ['poNumber', 'PO Number'],
                  ['title', 'Title'],
                  ['buyer.name', 'Buyer'],
                  ['seller.name', 'Seller'],
                  ['status', 'Status'],
                  ['amount', 'Amount'],
                  ['_count.invoices', 'Invoices']
                ]}
                sort={sorts.orders}
                onSort={field => onSort('orders', field)}
                onPageChange={page => setPageState('orders', page)}
                onPageSizeChange={size => setPageSizeState('orders', size)}
                viewMode={viewMode}
                actions={row => <OrderStatusActions row={row} openAction={openAction} />}
              />
            </section>
            <RecordShortcutGrid
              title="Procurement Record Areas"
              icon={FileText}
              links={[
                ['Procurement Records', '/buyer/procurements', procurement.summary?.totalBids ?? procurement.total, 'Unified procurement view'],
                ['Tenders / Large Procurement', '/buyer/tenders', tenders.summary?.totalTenders ?? tenders.total, 'Existing tender workflow'],
                ['RFQs / Request Quotations', '/buyer/rfq', rfqs.summary?.totalRfqs ?? rfqs.total, 'Existing quotation workflow'],
                ['Reverse Auctions', '/reverse-auctions', procurement.summary?.activeBids ?? 0, 'Negotiation workflow'],
                ['Orders', '/orders', orders.summary?.totalOrders ?? orders.total, 'Purchase order lifecycle']
              ]}
            />
            <SafetyNotice />
          </section>
        )}

        {activeTab === 'marketplace' && (
          <section className="space-y-4">
            <MetricStrip summary={{
              totalProducts: marketplaceProducts.summary?.totalProducts ?? marketplaceProducts.total,
              activeProducts: marketplaceProducts.summary?.activeProducts ?? 0,
              totalServices: marketplaceServices.summary?.totalServices ?? marketplaceServices.total,
              activeServices: marketplaceServices.summary?.activeServices ?? 0
            }} labels={[
              ['totalProducts', 'Products'],
              ['activeProducts', 'Active products'],
              ['totalServices', 'Services'],
              ['activeServices', 'Active services']
            ]} />
            <Toolbar
              tab="marketplace"
              filters={filters.marketplace}
              updateFilter={updateFilter}
              resetFilters={resetFilters}
              viewMode={viewMode}
              setViewMode={setViewMode}
              selects={[['status', 'All listing statuses', ['DRAFT', 'ACTIVE', 'INACTIVE', 'OUT_OF_STOCK', 'ARCHIVED']]]}
            />
            <section className="space-y-3">
              <PaginatedTable
                title="Product Listings"
                icon={ShoppingCart}
                rows={marketplaceProducts.items}
                total={marketplaceProducts.total}
                page={pages.marketplaceProducts.page}
                pageSize={pages.marketplaceProducts.pageSize}
                loading={loading.marketplaceProducts}
                error={error.marketplaceProducts}
                columns={[
                  ['name', 'Product'],
                  ['seller.name', 'Seller'],
                  ['organization.organizationName', 'Organization'],
                  ['category.name', 'Category'],
                  ['status', 'Status'],
                  ['price', 'Price'],
                  ['_count.images', 'Images']
                ]}
                sort={sorts.marketplaceProducts}
                onSort={field => onSort('marketplaceProducts', field)}
                onPageChange={page => setPageState('marketplaceProducts', page)}
                onPageSizeChange={size => setPageSizeState('marketplaceProducts', size)}
                viewMode={viewMode}
                actions={row => <MarketplaceStatusActions entity="marketplaceProduct" row={row} openAction={openAction} />}
              />
            </section>
            <section className="space-y-3">
              <PaginatedTable
                title="Service Listings"
                icon={Store}
                rows={marketplaceServices.items}
                total={marketplaceServices.total}
                page={pages.marketplaceServices.page}
                pageSize={pages.marketplaceServices.pageSize}
                loading={loading.marketplaceServices}
                error={error.marketplaceServices}
                columns={[
                  ['name', 'Service'],
                  ['seller.name', 'Seller'],
                  ['organization.organizationName', 'Organization'],
                  ['category.name', 'Category'],
                  ['status', 'Status'],
                  ['basePrice', 'Base Price'],
                  ['serviceArea', 'Area']
                ]}
                sort={sorts.marketplaceServices}
                onSort={field => onSort('marketplaceServices', field)}
                onPageChange={page => setPageState('marketplaceServices', page)}
                onPageSizeChange={size => setPageSizeState('marketplaceServices', size)}
                viewMode={viewMode}
                actions={row => <MarketplaceStatusActions entity="marketplaceService" row={row} openAction={openAction} />}
              />
            </section>
            <RecordShortcutGrid
              title="Marketplace Supporting Areas"
              icon={Store}
              links={[
                ['Categories', '/admin/categories', 0, 'Preserved existing category controls'],
                ['CMS & Banners', '/admin/cms', 0, 'Centralized banners and marketplace discovery rails'],
                ['Monthly Rankings', '/admin/monthly-rankings', 0, 'Seller and listing visibility signals']
              ]}
            />
            <SafetyNotice text="Marketplace status changes require a reason and are audited. Archive or inactive status hides listings while preserving catalogue history." />
          </section>
        )}

        {activeTab === 'payments' && (
          <section className="space-y-4">
            <MetricStrip summary={payments.summary} labels={[
              ['totalPayments', 'Payments'],
              ['failedPayments', 'Failed'],
              ['pendingSettlements', 'Pending settlements'],
              ['completedSettlements', 'Completed settlements'],
              ['pendingWebhooks', 'Pending webhooks']
            ]} />
            <Toolbar
              tab="payments"
              filters={filters.payments}
              updateFilter={updateFilter}
              resetFilters={resetFilters}
              viewMode={viewMode}
              setViewMode={setViewMode}
              selects={[['status', 'All statuses', ['initiated', 'success', 'failed', 'refunded', 'cancelled']]]}
            />
            <PaginatedTable
              title="Payment Transactions"
              icon={CreditCard}
              rows={payments.items}
              total={payments.total}
              page={pages.payments.page}
              pageSize={pages.payments.pageSize}
              loading={loading.payments}
              error={error.payments}
              columns={[
                ['referenceId', 'Reference'],
                ['gateway', 'Gateway'],
                ['status', 'Status'],
                ['amount', 'Amount'],
                ['currency', 'Currency'],
                ['createdAt', 'Created']
              ]}
              sort={sorts.payments}
              onSort={field => onSort('payments', field)}
              onPageChange={page => setPageState('payments', page)}
              onPageSizeChange={size => setPageSizeState('payments', size)}
              viewMode={viewMode}
              actions={row => <PaymentStatusActions row={row} openAction={openAction} />}
            />
            <section className="space-y-3">
              <Toolbar
                tab="escrows"
                filters={filters.escrows}
                updateFilter={updateFilter}
                resetFilters={resetFilters}
                viewMode={viewMode}
                setViewMode={setViewMode}
                selects={[['status', 'All escrow statuses', ['held', 'funded', 'frozen', 'released', 'dispute', 'cancelled']]]}
              />
              <PaginatedTable
                title="Escrow Accounts"
                icon={ShieldCheck}
                rows={escrows.items}
                total={escrows.total}
                page={pages.escrows.page}
                pageSize={pages.escrows.pageSize}
                loading={loading.escrows}
                error={error.escrows}
                columns={[
                  ['paymentTransaction.referenceId', 'Payment Ref'],
                  ['purchaseOrder.poNumber', 'PO Number'],
                  ['buyer.name', 'Buyer'],
                  ['seller.name', 'Seller'],
                  ['status', 'Status'],
                  ['amount', 'Amount'],
                  ['currency', 'Currency']
                ]}
                sort={sorts.escrows}
                onSort={field => onSort('escrows', field)}
                onPageChange={page => setPageState('escrows', page)}
                onPageSizeChange={size => setPageSizeState('escrows', size)}
                viewMode={viewMode}
                actions={row => <EscrowStatusActions row={row} openAction={openAction} />}
              />
            </section>
            <section className="space-y-3">
              <Toolbar
                tab="invoices"
                filters={filters.invoices}
                updateFilter={updateFilter}
                resetFilters={resetFilters}
                viewMode={viewMode}
                setViewMode={setViewMode}
                selects={[['status', 'All invoice statuses', ['submitted', 'under_review', 'approved', 'rejected', 'paid', 'cancelled']]]}
              />
              <PaginatedTable
                title="Invoices"
                icon={FileText}
                rows={invoices.items}
                total={invoices.total}
                page={pages.invoices.page}
                pageSize={pages.invoices.pageSize}
                loading={loading.invoices}
                error={error.invoices}
                columns={[
                  ['invoiceNumber', 'Invoice No.'],
                  ['purchaseOrder.poNumber', 'PO Number'],
                  ['seller.name', 'Seller'],
                  ['buyer.name', 'Buyer'],
                  ['status', 'Status'],
                  ['amount', 'Amount'],
                  ['_count.payments', 'Payments']
                ]}
                sort={sorts.invoices}
                onSort={field => onSort('invoices', field)}
                onPageChange={page => setPageState('invoices', page)}
                onPageSizeChange={size => setPageSizeState('invoices', size)}
                viewMode={viewMode}
                actions={row => <InvoiceStatusActions row={row} openAction={openAction} />}
              />
            </section>
            <section className="space-y-3">
              <Toolbar
                tab="settlements"
                filters={filters.settlements}
                updateFilter={updateFilter}
                resetFilters={resetFilters}
                viewMode={viewMode}
                setViewMode={setViewMode}
                selects={[['status', 'All settlement statuses', ['PENDING', 'INVOICE_VERIFIED', 'APPROVED', 'RELEASED', 'REJECTED']]]}
              />
              <PaginatedTable
                title="Payment Settlements"
                icon={FileClock}
                rows={settlements.items}
                total={settlements.total}
                page={pages.settlements.page}
                pageSize={pages.settlements.pageSize}
                loading={loading.settlements}
                error={error.settlements}
                columns={[
                  ['paymentTransaction.referenceId', 'Payment Ref'],
                  ['invoice.invoiceNumber', 'Invoice'],
                  ['status', 'Status'],
                  ['transactionReference', 'Settlement Ref'],
                  ['netReleasedAmount', 'Net Released'],
                  ['releasedAt', 'Released']
                ]}
                sort={sorts.settlements}
                onSort={field => onSort('settlements', field)}
                onPageChange={page => setPageState('settlements', page)}
                onPageSizeChange={size => setPageSizeState('settlements', size)}
                viewMode={viewMode}
              />
            </section>
            <RecordShortcutGrid
              title="Finance Record Areas"
              icon={CreditCard}
              links={[
                ['Invoices', '/payments/invoices', invoices.summary?.totalInvoices ?? invoices.total, 'Invoice register and billing records'],
                ['Transactions', '/payments/transactions', payments.summary?.totalPayments ?? payments.total, 'Payment transactions'],
                ['Payment Hold / Escrow', '/payments/escrow', escrows.summary?.heldEscrows ?? 0, 'Escrow and settlement oversight'],
                ['Legacy Payments', '/payments', payments.total, 'Preserved existing payment route']
              ]}
            />
            <SafetyNotice text="Payments, settlements, invoices, ledgers, and audit logs are immutable operational records. Do not hard-delete financial history." />
          </section>
        )}

        {activeTab === 'exports' && (
          <section className="space-y-5">
            <DemandSupplyReportPage embedded />
            <MetricStrip summary={reports} labels={[
              ['companies', 'Companies'],
              ['organizations', 'Organizations'],
              ['users', 'Users'],
              ['procurementBids', 'Procurements'],
              ['tenders', 'Tenders'],
              ['rfqs', 'RFQs'],
              ['buyerRequirements', 'Requirements'],
              ['purchaseOrders', 'Orders'],
              ['invoices', 'Invoices'],
              ['payments', 'Payments'],
              ['products', 'Products'],
              ['services', 'Services'],
              ['documents', 'Documents'],
              ['auditLogs', 'Audit Logs']
            ]} />
            <Panel title="Enterprise Data Export Center (Microsoft Excel .xlsx)" icon={FileSpreadsheet} loading={loading.reports} error={error.reports}>
              <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
                <ExportCard label="Companies" count={reports?.companies ?? companies.total} onExport={() => exportMasterReport('companies', 'Companies', reports?.companies ?? companies.total, companies.items as any)} />
                <ExportCard label="Organizations" count={reports?.organizations ?? organizations.total} onExport={() => exportMasterReport('organizations', 'Organizations', reports?.organizations ?? organizations.total, organizations.items as any)} />
                <ExportCard label="Users" count={reports?.users ?? users.total} onExport={() => exportMasterReport('users', 'Users', reports?.users ?? users.total, users.items as any)} />
                <ExportCard label="Procurement Records" count={reports?.procurementBids ?? procurement.total} onExport={() => exportMasterReport('procurement-bids', 'Procurement Records', reports?.procurementBids ?? procurement.total, procurement.items as any)} />
                <ExportCard label="Tenders" count={reports?.tenders ?? tenders.total} onExport={() => exportMasterReport('tenders', 'Tenders', reports?.tenders ?? tenders.total, tenders.items as any)} />
                <ExportCard label="RFQs" count={reports?.rfqs ?? rfqs.total} onExport={() => exportMasterReport('rfqs', 'RFQs', reports?.rfqs ?? rfqs.total, rfqs.items as any)} />
                <ExportCard label="Buyer Requirements" count={reports?.buyerRequirements ?? 0} onExport={() => exportMasterReport('buyer-requirements', 'Buyer Requirements', reports?.buyerRequirements ?? 0, [])} />
                <ExportCard label="Orders" count={reports?.purchaseOrders ?? orders.total} onExport={() => exportMasterReport('orders', 'Orders', reports?.purchaseOrders ?? orders.total, orders.items as any)} />
                <ExportCard label="Invoices" count={reports?.invoices ?? invoices.total} onExport={() => exportMasterReport('invoices', 'Invoices', reports?.invoices ?? invoices.total, invoices.items as any)} />
                <ExportCard label="Payments" count={reports?.payments ?? payments.total} onExport={() => exportMasterReport('payments', 'Payments', reports?.payments ?? payments.total, payments.items as any)} />
                <ExportCard label="Products" count={reports?.products ?? 0} onExport={() => exportMasterReport('products', 'Products', reports?.products ?? 0, [])} />
                <ExportCard label="Services" count={reports?.services ?? 0} onExport={() => exportMasterReport('services', 'Services', reports?.services ?? 0, [])} />
                <ExportCard label="Documents" count={reports?.documents ?? documents.total} onExport={() => exportMasterReport('documents', 'Documents', reports?.documents ?? documents.total, documents.items as any)} />
                <ExportCard label="Audit Logs" count={reports?.auditLogs ?? auditLogs.total} onExport={() => exportMasterReport('audit-logs', 'Audit Logs', reports?.auditLogs ?? auditLogs.total, auditLogs.items as any)} />
              </div>
            </Panel>
            <section className="space-y-3">
              <Toolbar
                tab="documents"
                filters={filters.documents}
                updateFilter={updateFilter}
                resetFilters={resetFilters}
                viewMode={viewMode}
                setViewMode={setViewMode}
                selects={[['status', 'All document statuses', ['active', 'archived', 'deleted']]]}
              />
              <PaginatedTable
                title="Document Register"
                icon={FileSearch}
                rows={documents.items}
                total={documents.total}
                page={pages.documents.page}
                pageSize={pages.documents.pageSize}
                loading={loading.documents}
                error={error.documents}
                columns={[
                  ['originalName', 'Document'],
                  ['entityType', 'Entity'],
                  ['owner.organization.organizationName', 'Organization'],
                  ['owner.company.portalDisplayName', 'Company'],
                  ['mimeType', 'Type'],
                  ['size', 'Size'],
                  ['status', 'Status']
                ]}
                sort={sorts.documents}
                onSort={field => onSort('documents', field)}
                onPageChange={page => setPageState('documents', page)}
                onPageSizeChange={size => setPageSizeState('documents', size)}
                viewMode={viewMode}
                actions={row => <DocumentActions row={row} />}
              />
            </section>
            <SafetyNotice text="Exports are generated by the backend, require an audit reason, and preserve records without deletion or mutation." />
          </section>
        )}

        {activeTab === 'email' && (
          <section className="space-y-6">
            {/* SMTP Configuration */}
            <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
              <Panel title="SMTP Configuration" icon={Mail} loading={loading.email} error={error.email}>
                <div className="grid gap-3">
                  <Detail label="SMTP Host" value={emailSettings?.smtp?.host} />
                  <Detail label="SMTP Port" value={emailSettings?.smtp?.port} />
                  <Detail label="SMTP Username" value={emailSettings?.smtp?.user || 'Not configured'} />
                  <Detail label="From Email" value={emailSettings?.smtp?.fromEmail || 'Not configured'} />
                  <Detail label="From Name" value={emailSettings?.smtp?.fromName} />
                  <StatusLine label="SMTP password configured" ok={Boolean(emailSettings?.smtp?.passwordConfigured)} />
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" className="h-9 rounded-md bg-[#12335f] text-xs font-black text-white hover:bg-[#0d274b]" onClick={() => setEditor({ type: 'email', mode: 'edit', record: emailSettings?.smtp || {} })}>
                      <Mail className="mr-2 h-4 w-4" />
                      Save Email Setup
                    </Button>
                    <Button type="button" variant="outline" className="h-9 rounded-md text-xs font-black" onClick={() => openAction({ entity: 'email', action: 'test', label: 'SMTP test' })}>
                      <Mail className="mr-2 h-4 w-4" />
                      Send Test Email
                    </Button>
                    <Button type="button" className="h-9 rounded-md bg-blue-700 text-xs font-black text-white hover:bg-blue-800 shadow-sm" onClick={() => setIsNoticeModalOpen(true)}>
                      <Send className="mr-2 h-4 w-4" />
                      Circulate Notice / Email
                    </Button>
                  </div>
                </div>
              </Panel>
              <Panel title="Quick Status" icon={Bell}>
                <div className="grid gap-2">
                  <StatusLine label="SMTP email enabled" ok={Boolean(emailSettings?.smtp?.emailEnabled)} />
                  <StatusLine label="SMTP password configured" ok={Boolean(emailSettings?.smtp?.passwordConfigured)} />
                  <Detail label="Total templates" value={emailTemplates.length} />
                  <Detail label="Active templates" value={emailTemplates.filter(t => t.isActive).length} />
                </div>
              </Panel>
            </div>

            {/* Company-Specific Email Templates */}
            <Panel title="Email Templates" icon={Mail}>
              {/* Company selector */}
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <label className="text-xs font-bold text-slate-600">Company:</label>
                <select
                  className="h-9 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 shadow-sm focus:border-[#12335f] focus:outline-none focus:ring-1 focus:ring-[#12335f]"
                  value={emailTemplateCompanyId || ''}
                  onChange={e => {
                    const id = Number(e.target.value);
                    if (id) void loadEmailTemplates(id);
                  }}
                >
                  <option value="">Select company…</option>
                  {companies.items.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <Button
                  type="button"
                  className="ml-auto h-9 rounded-md bg-[#12335f] text-xs font-black text-white hover:bg-[#0d274b]"
                  disabled={!emailTemplateCompanyId}
                  onClick={() => setEditor({ type: 'emailTemplate', mode: 'create', record: {} })}
                >
                  <Plus className="mr-2 h-4 w-4" />
                  Add Template
                </Button>
              </div>

              {emailTemplateLoading && (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-[#12335f]" />
                  <span className="ml-2 text-xs text-slate-500">Loading templates…</span>
                </div>
              )}

              {!emailTemplateLoading && emailTemplateCompanyId && emailTemplates.length === 0 && (
                <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 py-10 text-center">
                  <Mail className="mx-auto h-10 w-10 text-slate-300" />
                  <p className="mt-2 text-sm font-medium text-slate-500">No email templates yet</p>
                  <p className="text-xs text-slate-400">Click &ldquo;Add Template&rdquo; to create one.</p>
                </div>
              )}

              {!emailTemplateLoading && emailTemplates.length > 0 && (
                <DataTable<any>
                  data={emailTemplates}
                  columns={[
                    {
                      key: 'name',
                      header: 'Name',
                      cell: (tpl: any) => <span className="font-semibold text-slate-800">{tpl.name}</span>,
                    },
                    {
                      key: 'slug',
                      header: 'Slug',
                      width: 'w-36',
                      cell: (tpl: any) => <span className="font-mono text-slate-500">{tpl.slug}</span>,
                    },
                    {
                      key: 'subject',
                      header: 'Subject',
                      cell: (tpl: any) => <span title={tpl.subject} className="text-slate-600 max-w-[200px] truncate block">{tpl.subject}</span>,
                    },
                    {
                      key: 'status',
                      header: 'Status',
                      width: 'w-24',
                      cell: (tpl: any) => (
                        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${tpl.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'}`}>
                          {tpl.isActive ? 'Active' : 'Inactive'}
                        </span>
                      ),
                    },
                    {
                      key: 'updatedAt',
                      header: 'Updated',
                      width: 'w-28',
                      cell: (tpl: any) => <span className="text-slate-500">{formatDate(tpl.updatedAt)}</span>,
                    },
                    {
                      key: 'actions',
                      header: 'Actions',
                      width: 'w-44',
                      align: 'right',
                      cell: (tpl: any) => (
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            className="h-7 rounded px-2 text-[10px] font-bold"
                            onClick={() => setEditor({ type: 'emailTemplate', mode: 'edit', record: tpl })}
                          >
                            <Pencil className="mr-1 h-3 w-3" /> Edit
                          </Button>
                          {tpl.isActive && (
                            <Button
                              type="button"
                              variant="outline"
                              className="h-7 rounded border-red-200 px-2 text-[10px] font-bold text-red-600 hover:bg-red-50"
                              onClick={() => {
                                openAction({
                                  entity: 'emailTemplate',
                                  action: 'deactivate',
                                  templateId: tpl.id,
                                  label: `Email Template: ${tpl.name}`,
                                  danger: true
                                });
                              }}
                            >
                              <XCircle className="mr-1 h-3 w-3" /> Deactivate
                            </Button>
                          )}
                        </div>
                      ),
                    },
                  ]}
                  keyExtractor={(tpl) => tpl.id}
                  showSrNo={false}
                />
              )}
            </Panel>
          </section>
        )}

        {activeTab === 'audit' && (
          <section className="space-y-4">
            <Toolbar
              tab="audit"
              filters={filters.audit}
              updateFilter={updateFilter}
              resetFilters={resetFilters}
              viewMode={viewMode}
              setViewMode={setViewMode}
              selects={[
                ['action', 'Any action', ['company', 'role', 'payment', 'file', 'bid', 'login']],
                ['entityType', 'Any entity', ['user', 'organization', 'company', 'payment', 'procurement', 'file']]
              ]}
            />
            <PaginatedTable
              title="Audit Logs"
              icon={FileClock}
              rows={auditLogs.items}
              total={auditLogs.total}
              page={pages.audit.page}
              pageSize={pages.audit.pageSize}
              loading={loading.audit}
              error={error.audit}
              columns={[
                ['action', 'Action'],
                ['entityType', 'Entity'],
                ['entityId', 'Entity ID'],
                ['createdAt', 'Created']
              ]}
              sort={sorts.audit}
              onSort={field => onSort('audit', field)}
              onPageChange={page => setPageState('audit', page)}
              onPageSizeChange={size => setPageSizeState('audit', size)}
              viewMode={viewMode}
            />
          </section>
        )}

        {activeTab === 'settings' && (
          <section className="grid gap-4 xl:grid-cols-[1fr_1fr]">
            <Panel title="System Settings" icon={SlidersHorizontal} loading={loading.settings} error={error.settings}>
              <div className="grid gap-3">
                <StatusLine label="Master Admin access is restricted to master_admin role" ok />
                <StatusLine label="Company and portal settings require audited content permission" ok />
                <StatusLine label="Existing JSG SMILE portal records are preserved" ok />
                <StatusLine label="Financial and audit records are read-only in this surface" ok />
                <Button
                  type="button"
                  className="h-9 rounded-md bg-[#12335f] text-xs font-black text-white hover:bg-[#0d274b]"
                  onClick={() => setEditor({ type: 'company', mode: 'edit', record: portalSettings?.company || companies.items[0] || {} })}
                >
                  <SlidersHorizontal className="mr-2 h-4 w-4" />
                  Update Portal Settings
                </Button>
              </div>
            </Panel>
            <Panel title="Configured Portal" icon={Building2} loading={loading.settings} error={error.settings}>
              <div className="grid gap-3">
                <Detail label="Portal display name" value={portalSettings?.company?.portalDisplayName} />
                <Detail label="Company name" value={portalSettings?.company?.name} />
                <Detail label="Short name" value={portalSettings?.company?.shortName} />
                <Detail label="District" value={portalSettings?.company?.district} />
                <Detail label="State" value={portalSettings?.company?.state} />
                <Detail label="Last updated" value={portalSettings?.company?.updatedAt} />
              </div>
            </Panel>
          </section>
        )}

        {activeTab === 'security' && (
          <section className="grid gap-4 xl:grid-cols-[1fr_1fr]">
            <MetricStrip summary={security?.summary} labels={[
              ['failedLogins', 'Failed logins'],
              ['suspiciousActions', 'Suspicious actions'],
              ['openFraudAlerts', 'Open fraud alerts'],
              ['roleChanges', 'Role changes'],
              ['fileAccessEvents', 'File access events'],
              ['paymentActions', 'Payment actions']
            ]} />
            <Panel title="System Health" icon={FileSearch} loading={loading.systemHealth} error={error.systemHealth}>
              <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
                <div className="grid gap-2">
                  {Object.entries(systemHealth?.checks || {}).map(([key, value]) => (
                    <StatusLine key={key} label={`${labelize(key)}: ${formatCell(value)}`} ok={String(value).toLowerCase() === 'ok' || String(value).toLowerCase() === 'available' || String(value).toLowerCase() === 'configured'} />
                  ))}
                </div>
                <div className="grid gap-2">
                  <Detail label="Overall status" value={systemHealth?.status} />
                  <Detail label="API latency" value={systemHealth?.latencyMs != null ? `${systemHealth.latencyMs} ms` : '-'} />
                  <Detail label="Failed API calls" value={systemHealth?.counts?.failedApiCalls ?? 0} />
                  <Detail label="Pending webhooks" value={systemHealth?.counts?.pendingWebhooks ?? 0} />
                  <Detail label="Last checked" value={formatDate(systemHealth?.generatedAt)} />
                </div>
              </div>
            </Panel>
            <Panel title="Security Controls" icon={ShieldCheck} loading={loading.security} error={error.security}>
              <div className="grid gap-2">
                {Object.entries(security?.controls || {}).map(([key, value]) => (
                  <StatusLine key={key} label={String(value)} ok />
                ))}
              </div>
            </Panel>
            <Panel title="Safe Action Policy" icon={AlertTriangle}>
              <SafetyNotice text="Master Admin records use archive, suspend, and restore actions with mandatory reasons and audit logging. Operational history is preserved." />
            </Panel>
          </section>
        )}
        {exportDialog && (
          <ExportDialog
            dialog={exportDialog}
            busy={exporting}
            onCancel={() => setExportDialog(null)}
            onConfirm={handleExportSubmit}
          />
        )}
        {actionDialog && (
          <ActionDialog
            dialog={actionDialog}
            busy={mutating}
            onCancel={() => setActionDialog(null)}
            onConfirm={runAction}
          />
        )}
        {editor && (
          <EntityEditor
            editor={editor}
            companies={companies.items}
            organizations={organizations.items}
            busy={mutating}
            onCancel={() => setEditor(null)}
            onSave={saveEditor}
            emailTemplateAvailableVars={emailTemplateAvailableVars}
          />
        )}
        <AdminNoticeCircularModal
          open={isNoticeModalOpen}
          onClose={() => setIsNoticeModalOpen(false)}
          onSuccess={refreshActive}
        />
      </div>
    </div>
  );
}

function Toolbar({
  tab,
  filters,
  updateFilter,
  resetFilters,
  viewMode,
  setViewMode,
  selects
}: {
  tab: FilterId;
  filters: Record<string, string>;
  updateFilter: (tab: FilterId, key: string, value: string) => void;
  resetFilters: (tab: FilterId) => void;
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  selects?: Array<[string, string, string[]]>;
}) {
  const activeFilters = Object.entries(filters).filter(([, value]) => value);
  return (
    <div className="sticky top-0 z-10 rounded-md border border-slate-200 bg-white p-3 shadow-sm">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="grid flex-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
          <SearchInput value={filters.search || ''} onChange={value => updateFilter(tab, 'search', value)} placeholder="Search..." />
          {selects?.map(([key, label, options]) => (
            <select key={key} value={filters[key] || ''} onChange={event => updateFilter(tab, key, event.target.value)} className="h-10 rounded-md border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 outline-none focus:border-[#12335f]">
              <option value="">{label}</option>
              {options.map(option => <option key={option} value={option}>{labelize(option)}</option>)}
            </select>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => resetFilters(tab)} className="h-10 rounded-md text-xs font-black">
            <RotateCcw className="mr-2 h-4 w-4" />
            Reset
          </Button>
          <ViewToggle viewMode={viewMode} onChange={setViewMode} />
        </div>
      </div>
      {activeFilters.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {activeFilters.map(([key, value]) => (
            <span key={key} className="rounded-full bg-[#12335f]/10 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-[#12335f]">
              {labelize(key)}: {labelize(value)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function SearchInput({ value, onChange, placeholder, icon: Icon = Search }: { value: string; onChange: (value: string) => void; placeholder: string; icon?: any }) {
  return (
    <div className="relative">
      <Icon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input value={value} onChange={event => onChange(event.target.value)} placeholder={placeholder} className="h-10 w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 text-sm font-semibold outline-none focus:border-[#12335f]" />
    </div>
  );
}

function ViewToggle({ viewMode, onChange }: { viewMode: ViewMode; onChange: (mode: ViewMode) => void }) {
  return (
    <div className="inline-flex h-10 overflow-hidden rounded-md border border-slate-200 bg-white">
      <button type="button" onClick={() => onChange('list')} className={cn('px-3', viewMode === 'list' ? 'bg-[#12335f] text-white' : 'text-slate-500')}>
        <List className="h-4 w-4" />
      </button>
      <button type="button" onClick={() => onChange('grid')} className={cn('px-3', viewMode === 'grid' ? 'bg-[#12335f] text-white' : 'text-slate-500')}>
        <Grid2X2 className="h-4 w-4" />
      </button>
    </div>
  );
}

function PaginatedTable<T extends Record<string, any>>({
  title,
  icon: Icon,
  rows,
  columns,
  total,
  page,
  pageSize,
  loading,
  error,
  sort,
  onSort,
  onPageChange,
  onPageSizeChange,
  viewMode,
  actions
}: {
  title: string;
  icon: any;
  rows: T[];
  columns: Array<[string, string] | [string, string, (row: T) => React.ReactNode]>;
  total: number;
  page: number;
  pageSize: number;
  loading?: boolean;
  error?: string | null;
  sort: { field: string; direction: SortDirection };
  onSort: (field: string) => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  viewMode: ViewMode;
  actions?: (row: T) => React.ReactNode;
}) {
  const dataTableColumns = useMemo<ColumnDef<T>[]>(() => {
    const cols: ColumnDef<T>[] = columns.map(([field, label, renderer]) => ({
      key: field,
      header: label,
      sortable: true,
      sortKey: field,
      cell: (row: T) => {
        if (renderer) return (renderer as any)(row);
        const rawVal = valueAt(row, field);
        const formatted = formatCell(rawVal);
        const titleText = typeof formatted === 'string' ? formatted : undefined;
        return (
          <span className="truncate block max-w-[140px] sm:max-w-[180px] md:max-w-[220px]" title={titleText}>
            {formatted}
          </span>
        );
      }
    }));

    if (actions) {
      cols.push({
        key: 'actions',
        header: 'Actions',
        align: 'right',
        cellClassName: 'text-right whitespace-nowrap',
        headerClassName: 'text-right',
        cell: (row: T) => (
          <div className="flex justify-end items-center">{actions(row)}</div>
        )
      });
    }

    return cols;
  }, [columns, actions]);

  if (viewMode === 'grid') {
    return (
      <Panel title={title} icon={Icon} loading={loading} error={error}>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rows.map(row => (
            <article key={row.id || JSON.stringify(row)} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md">
              <div className="space-y-2">
                {columns.slice(0, 5).map(([field, label, renderer]) => (
                  <Detail key={field} label={label} value={renderer ? (renderer as any)(row) : formatCell(valueAt(row, field))} />
                ))}
              </div>
              {actions && (
                <div className="mt-3 flex items-center justify-end border-t border-slate-100 pt-2.5">
                  {actions(row)}
                </div>
              )}
            </article>
          ))}
          {rows.length === 0 && <EmptyState />}
        </div>
        <Pagination page={page} pageSize={pageSize} total={total} onPageChange={onPageChange} onPageSizeChange={onPageSizeChange} pageSizeOptions={pageSizeOptions} />
      </Panel>
    );
  }

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-3 bg-slate-50/50">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-[#12335f]" />
          <h2 className="text-sm font-black text-slate-900">{title}</h2>
        </div>
        {loading && <Loader2 className="h-4 w-4 animate-spin text-[#12335f]" />}
      </div>
      <DataTable<T>
        data={rows}
        columns={dataTableColumns}
        keyExtractor={(item, index) => item.id ?? index}
        showSrNo={true}
        isLoading={loading}
        error={error}
        sortKey={sort.field}
        sortDirection={sort.direction}
        onSort={onSort}
        page={page}
        pageSize={pageSize}
        total={total}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
        pageSizeOptions={pageSizeOptions}
      />
    </section>
  );
}

function Panel({ title, icon: Icon, children, loading, error }: { title: string; icon: any; children: React.ReactNode; loading?: boolean; error?: string | null }) {
  return (
    <section className="group rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-lg shadow-slate-200/50 backdrop-blur-md transition-all duration-300 hover:shadow-xl hover:shadow-slate-300/60">
      <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#12335f] to-[#1e4985] text-white shadow-md shadow-[#12335f]/20 transition-transform duration-300 group-hover:scale-105">
            <Icon className="h-4 w-4" />
          </div>
          <h2 className="text-sm font-black tracking-tight text-slate-900">{title}</h2>
        </div>
        {loading && <Loader2 className="h-4 w-4 animate-spin text-[#12335f]" />}
      </div>
      {error ? <ErrorState message={error} /> : children}
    </section>
  );
}

const KpiCard = memo(function KpiCard({ label, value, subtext, icon: Icon, tone, loading, onClick }: { label: string; value: number; subtext: string; icon: any; tone: string; loading?: boolean; onClick?: () => void }) {
  const tones: Record<string, { bg: string; iconBg: string; text: string; shadow: string }> = {
    blue: {
      bg: 'from-sky-500/5 via-indigo-500/5 to-transparent border-sky-200/60',
      iconBg: 'bg-gradient-to-br from-[#12335f] to-indigo-700 text-white shadow-indigo-500/25',
      text: 'text-[#12335f]',
      shadow: 'hover:shadow-indigo-500/10'
    },
    green: {
      bg: 'from-emerald-500/5 via-teal-500/5 to-transparent border-emerald-200/60',
      iconBg: 'bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-emerald-500/25',
      text: 'text-emerald-700',
      shadow: 'hover:shadow-emerald-500/10'
    },
    amber: {
      bg: 'from-amber-500/5 via-orange-500/5 to-transparent border-amber-200/60',
      iconBg: 'bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-amber-500/25',
      text: 'text-amber-700',
      shadow: 'hover:shadow-amber-500/10'
    },
    red: {
      bg: 'from-rose-500/5 via-red-500/5 to-transparent border-rose-200/60',
      iconBg: 'bg-gradient-to-br from-rose-600 to-red-700 text-white shadow-rose-500/25',
      text: 'text-rose-700',
      shadow: 'hover:shadow-rose-500/10'
    }
  };
  const currentTone = tones[tone] || tones.blue;

  return (
    <Card
      onClick={onClick}
      className={cn(
        'group relative overflow-hidden rounded-2xl border bg-gradient-to-br p-4 shadow-md backdrop-blur-sm transition-all duration-300 hover:-translate-y-1.5 hover:shadow-xl',
        onClick && 'cursor-pointer hover:border-[#12335f]/50 hover:ring-2 hover:ring-[#12335f]/10',
        currentTone.bg,
        currentTone.shadow
      )}
    >
      <CardContent className="p-0">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">{label}</p>
            <p className={cn('mt-2 text-2xl sm:text-3xl font-black tracking-tight', loading ? 'text-slate-300' : 'text-slate-900')}>
              {loading ? '...' : value.toLocaleString('en-IN')}
            </p>
          </div>
          <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-lg transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3', currentTone.iconBg)}>
            <Icon className="h-5 w-5" />
          </div>
        </div>
        <div className="mt-3 flex items-center gap-1.5 border-t border-slate-100/80 pt-2.5">
          <span className="h-1.5 w-1.5 rounded-full bg-slate-400 animate-pulse" />
          <p title={subtext} className="text-[11px] font-medium text-slate-500 truncate">{subtext}</p>
        </div>
      </CardContent>
    </Card>
  );
});

const QueueCard = memo(function QueueCard({
  label,
  value,
  detail,
  icon: Icon,
  tone,
  onClick
}: {
  label: string;
  value: number;
  detail: string;
  icon: any;
  tone: string;
  onClick: () => void;
}) {
  const tones: Record<string, string> = {
    blue: 'bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-indigo-500/30',
    green: 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-emerald-500/30',
    amber: 'bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-amber-500/30',
    red: 'bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-rose-500/30'
  };
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-sm backdrop-blur-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#12335f]/40 hover:shadow-xl hover:shadow-slate-200/80"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">{label}</p>
          <p className="mt-1.5 text-2xl font-black tracking-tight text-slate-900">{value.toLocaleString('en-IN')}</p>
        </div>
        <div className={cn('flex h-10 w-10 items-center justify-center rounded-xl shadow-md transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6', tones[tone] || tones.blue)}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
        <p title={detail} className="text-xs font-medium text-slate-600 line-clamp-1">{detail}</p>
        <ArrowRight className="h-4 w-4 shrink-0 text-[#12335f] transition-transform duration-300 group-hover:translate-x-1" />
      </div>
    </button>
  );
});

function HealthPill({ label, value }: { label: string; value?: string | null }) {
  const ok = String(value || '').toLowerCase() === 'ok';
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
      <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">{label}</p>
      <p className={cn('mt-1 text-sm font-black uppercase', ok ? 'text-emerald-700' : 'text-amber-700')}>
        {value ? formatCell(value) : 'Checking'}
      </p>
    </div>
  );
}

const MetricStrip = memo(function MetricStrip({ summary, labels }: { summary?: Record<string, number>; labels: Array<[string, string]> }) {
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7">
      {labels.map(([key, label]) => {
        const val = summary?.[key] ?? 0;
        return (
          <div
            key={key}
            className="group relative flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-[#12335f]/30 hover:shadow-md"
          >
            <div className="flex items-center justify-between gap-1">
              <p
                title={label}
                className="truncate text-[11px] font-bold uppercase tracking-wider text-slate-500 group-hover:text-slate-700"
              >
                {label}
              </p>
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300 group-hover:bg-[#12335f] transition-colors" />
            </div>
            <p className="mt-2 text-xl font-black tracking-tight text-[#12335f]">
              {Number(val).toLocaleString('en-IN')}
            </p>
          </div>
        );
      })}
    </div>
  );
});

const RecordShortcutGrid = memo(function RecordShortcutGrid({
  title,
  icon: Icon,
  links
}: {
  title: string;
  icon: any;
  links: Array<[string, string, number, string]>;
}) {
  return (
    <Panel title={title} icon={Icon}>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
        {links.map(([label, href, count, description]) => (
          <a
            key={label}
            href={href}
            className="rounded-md border border-slate-200 bg-slate-50 p-4 transition hover:border-[#12335f]/30 hover:bg-white"
          >
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">{label}</p>
            <p className="mt-2 text-2xl font-black text-[#12335f]">{count ?? 0}</p>
            <p className="mt-2 text-xs font-semibold leading-5 text-slate-500">{description}</p>
          </a>
        ))}
      </div>
    </Panel>
  );
});

function ExportCard({
  label,
  count,
  onExport
}: {
  label: string;
  count: number;
  onExport: () => void;
}) {
  return (
    <article className="group relative flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-emerald-300/80 hover:shadow-lg hover:shadow-emerald-950/5">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200/60 shadow-sm transition-transform duration-200 group-hover:scale-105">
              <FileSpreadsheet className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-black text-slate-900 group-hover:text-[#12335f] transition-colors" title={label}>{label}</h3>
              <p className="text-[11px] font-medium text-slate-500">Live database records</p>
            </div>
          </div>
          <span className="shrink-0 inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-black text-slate-700 border border-slate-200/60">
            {count.toLocaleString('en-IN')}
          </span>
        </div>
        <div className="mt-3 flex items-center gap-1.5 rounded-lg bg-emerald-50/50 border border-emerald-100 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
          <span className="truncate">Format: Microsoft Excel (.xlsx)</span>
        </div>
      </div>
      <Button
        type="button"
        onClick={onExport}
        className="mt-4 h-9 w-full rounded-xl bg-[#12335f] text-xs font-black text-white shadow-sm transition-all duration-200 hover:bg-[#0d274b] hover:shadow-md"
      >
        <Download className="mr-2 h-4 w-4 text-emerald-400" />
        Download Excel (.xlsx)
      </Button>
    </article>
  );
}

function ExportDialog({
  dialog,
  busy,
  onCancel,
  onConfirm
}: {
  dialog: { module: string; label: string; count: number };
  busy: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim() || reason.trim().length < 4) {
      setError('Audit reason must be at least 4 characters describing the purpose of export.');
      return;
    }
    setError('');
    onConfirm(reason.trim());
  };

  return (
    <ModalShell title={`Export ${dialog.label} (Microsoft Excel)`} onCancel={onCancel}>
      <div className="space-y-4">
        <div className="rounded-xl border border-blue-200/80 bg-blue-50/70 p-3.5 text-xs text-blue-900">
          <div className="flex items-center gap-2 font-bold text-[#12335f]">
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            <span>Collectorate Jharsuguda Governance Export</span>
          </div>
          <p className="mt-1 leading-relaxed text-blue-800">
            Exporting operational records from the master database requires mandatory audit justification. This download will be permanently logged with your identity, IP, and timestamp.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Dataset</span>
            <p className="text-sm font-black text-slate-900">{dialog.label}</p>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Format & Scope</span>
            <p className="flex items-center gap-1.5 text-sm font-bold text-emerald-700">
              <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
              Excel (.xlsx) &bull; {dialog.count.toLocaleString('en-IN')} records
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">
                Reason for Export <span className="text-red-500">*</span>
              </span>
              <span className="text-[11px] font-semibold text-slate-400">Min 4 chars</span>
            </div>
            <textarea
              required
              rows={3}
              value={reason}
              onChange={e => {
                setReason(e.target.value);
                if (error && e.target.value.trim().length >= 4) setError('');
              }}
              placeholder="e.g. Quarterly audit review for Collectorate Jharsuguda, departmental reconciliation, compliance inspection..."
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'export-reason-error' : undefined}
              className={cn(
                'mt-1.5 w-full rounded-xl border p-3 text-sm text-slate-800 shadow-sm outline-none transition focus:ring-2 focus:ring-[#12335f]/20',
                error ? 'border-red-400 focus:border-red-500' : 'border-slate-200 focus:border-[#12335f]'
              )}
            />
            {error && (
              <p id="export-reason-error" className="mt-1 text-xs font-semibold text-red-600">
                {error}
              </p>
            )}
          </label>

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={onCancel}
              className="h-10 rounded-xl text-xs font-bold"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={busy || reason.trim().length < 4}
              className="h-10 rounded-xl bg-[#12335f] text-xs font-black text-white hover:bg-[#0d274b] shadow-sm disabled:opacity-50"
            >
              {busy ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Generating Excel (.xlsx)...
                </>
              ) : (
                <>
                  <Download className="mr-2 h-4 w-4 text-emerald-400" />
                  Download Excel (.xlsx)
                </>
              )}
            </Button>
          </div>
        </form>
      </div>
    </ModalShell>
  );
}

function CompanyDetailTabs({
  company,
  reports,
  onOpenTab,
  onEdit
}: {
  company: Company | null;
  reports: any;
  onOpenTab: (tab: TabId) => void;
  onEdit: () => void;
}) {
  const detailTabs: Array<[string, TabId, string, number | string | undefined]> = [
    ['Overview', 'organizations', 'Tenant profile and status', company?.isActive ? 'Active' : 'Review'],
    ['Branding', 'branding', 'Logo, homepage, colors', company?.logoUrl ? 'Logo set' : 'No logo'],
    ['Features', 'features', 'Company feature flags', company?._count?.features],
    ['Users', 'users', 'Assigned tenant users', company?._count?.users],
    ['Organizations', 'organizations', 'Tenant organizations', company?._count?.organizations],
    ['Procurement Data', 'procurement', 'Tenders, RFQs, bids', reports?.procurementBids ?? reports?.tenders],
    ['Payments', 'payments', 'Invoices, payments, escrow', reports?.payments],
    ['Reports', 'exports', 'CSV exports and documents', reports?.documents],
    ['Audit Logs', 'audit', 'Critical action trail', reports?.auditLogs],
    ['Settings', 'settings', 'Portal settings and policy', company?.updatedAt ? formatDate(company.updatedAt) : undefined]
  ];

  return (
    <Panel title="Selected Company Detail" icon={Building2}>
      <div className="grid gap-4 lg:grid-cols-[0.85fr_1.15fr]">
        <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
          <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Company / Tenant</p>
          <p className="mt-2 text-lg font-black text-slate-900">{company?.portalDisplayName || company?.name || 'No company selected'}</p>
          <div className="mt-3 grid gap-2">
            <Detail label="District portal" value={company?.name} />
            <Detail label="Short name" value={company?.shortName} />
            <Detail label="Location" value={[company?.district, company?.state].filter(Boolean).join(', ')} />
            <Detail label="Status" value={company?.isActive ? 'Active' : 'Review'} />
          </div>
          <Button type="button" variant="outline" className="mt-4 h-9 rounded-md text-xs font-black" onClick={onEdit} disabled={!company}>
            <Eye className="mr-2 h-4 w-4" />
            Edit Company
          </Button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
          {detailTabs.map(([label, tab, description, value]) => (
            <button
              key={label}
              type="button"
              onClick={() => onOpenTab(tab)}
              className="rounded-md border border-slate-200 bg-white p-3 text-left transition hover:border-[#12335f]/30 hover:bg-slate-50"
            >
              <p className="text-xs font-black text-slate-900">{label}</p>
              <p className="mt-1 min-h-8 text-[11px] font-semibold leading-4 text-slate-500">{description}</p>
              <p className="mt-2 text-sm font-black text-[#12335f]">{value ?? '-'}</p>
            </button>
          ))}
        </div>
      </div>
    </Panel>
  );
}

type ActionMenuItem = {
  label: string;
  icon?: any;
  onClick: () => void;
  variant?: 'default' | 'primary' | 'success' | 'warning' | 'info' | 'danger' | 'critical';
  title?: string;
  hidden?: boolean;
} | { divider: true; hidden?: boolean };

function ActionDropdownMenu({
  label,
  items,
  triggerVariant = 'icon'
}: {
  label: string;
  items: ActionMenuItem[];
  triggerVariant?: 'icon' | 'button';
}) {
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ top?: number; bottom?: number; right: number } | null>(null);

  const updatePosition = useCallback(() => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    if ((rect.width === 0 && rect.height === 0) || buttonRef.current.offsetParent === null) {
      setCoords(null);
      return;
    }
    const menuEstimatedHeight = 260;
    const shouldOpenUp = rect.bottom + menuEstimatedHeight > window.innerHeight && rect.top > menuEstimatedHeight;

    setCoords({
      top: shouldOpenUp ? undefined : rect.bottom + 4,
      bottom: shouldOpenUp ? window.innerHeight - rect.top + 4 : undefined,
      right: Math.max(8, window.innerWidth - rect.right),
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();

    const handleScroll = (e: Event) => {
      if (menuRef.current && menuRef.current.contains(e.target as Node)) return;
      setIsOpen(false);
    };

    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (
        menuRef.current && !menuRef.current.contains(e.target as Node) &&
        buttonRef.current && !buttonRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        buttonRef.current?.focus();
      }
    };

    window.addEventListener('scroll', handleScroll, { capture: true, passive: true });
    window.addEventListener('resize', updatePosition);
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('scroll', handleScroll, { capture: true });
      window.removeEventListener('resize', updatePosition);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, updatePosition]);

  const visibleItems = items.filter(item => !item.hidden);
  if (visibleItems.length === 0) return null;

  return (
    <div className="relative inline-flex items-center">
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Actions for ${label}`}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen(!isOpen);
        }}
        className={cn(
          "inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-xs transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#12335f]/20 active:bg-slate-100",
          triggerVariant === 'button' ? "h-8 px-2.5 text-xs font-bold gap-1.5" : "h-8 w-8"
        )}
      >
        <MoreVertical className="h-4 w-4" />
        {triggerVariant === 'button' && <span>Actions</span>}
      </button>

      {isOpen && coords && typeof document !== 'undefined' && createPortal(
        <div
          ref={menuRef}
          role="menu"
          aria-label={`Actions for ${label}`}
          className="fixed z-[99999] min-w-[200px] max-w-[260px] rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xl ring-1 ring-black/5 flex flex-col gap-0.5 text-left animate-in fade-in zoom-in-95 duration-100"
          style={{
            top: coords.top !== undefined ? `${coords.top}px` : undefined,
            bottom: coords.bottom !== undefined ? `${coords.bottom}px` : undefined,
            right: `${coords.right}px`,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {visibleItems.map((item, idx) => {
            if ('divider' in item) {
              return <div key={`divider-${idx}`} className="my-1 border-t border-slate-100" />;
            }

            const IconComponent = item.icon;
            const variantStyles = {
              default: "text-slate-700 hover:bg-slate-100 hover:text-slate-950",
              primary: "text-[#12335f] hover:bg-[#12335f]/10 font-bold",
              success: "text-emerald-700 hover:bg-emerald-50 hover:text-emerald-900 font-medium",
              warning: "text-amber-700 hover:bg-amber-50 hover:text-amber-900 font-medium",
              info: "text-blue-700 hover:bg-blue-50 hover:text-blue-900 font-medium",
              danger: "text-red-600 hover:bg-red-50 hover:text-red-800 font-medium",
              critical: "text-red-700 bg-red-50/70 hover:bg-red-100 hover:text-red-900 font-bold border border-red-200/50"
            }[item.variant || 'default'];

            return (
              <button
                key={`${item.label}-${idx}`}
                type="button"
                role="menuitem"
                title={item.title || item.label}
                onClick={(e) => {
                  e.stopPropagation();
                  setIsOpen(false);
                  item.onClick();
                }}
                className={cn(
                  "flex items-center gap-2.5 w-full px-3 py-2 text-xs rounded-lg transition-colors text-left",
                  variantStyles
                )}
              >
                {IconComponent && <IconComponent className="h-4 w-4 shrink-0" />}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>,
        document.body
      )}
    </div>
  );
}

const EntityActions = memo(function EntityActions({
  label,
  active,
  onEdit,
  onActivate,
  onSuspend,
  onDelete,
  onArchive,
  onCascadeDelete
}: {
  label: string;
  active: boolean;
  onEdit: () => void;
  onActivate: () => void;
  onSuspend?: () => void;
  onDelete?: () => void;
  onArchive: () => void;
  onCascadeDelete?: () => void;
}) {
  const items: ActionMenuItem[] = [
    { label: 'Edit', icon: Eye, onClick: onEdit, variant: 'primary', title: `Edit ${label}` },
    { label: active ? 'Deactivate' : 'Restore', icon: Power, onClick: onActivate, variant: active ? 'warning' : 'success', title: active ? `Deactivate ${label}` : `Restore ${label}` },
    ...(onSuspend ? [{ label: 'Suspend', icon: Archive, onClick: onSuspend, variant: 'warning' as const, title: `Suspend ${label}` }] : []),
    { divider: true },
    { label: 'Archive', icon: Archive, onClick: onArchive, variant: 'default', title: `Archive ${label}` },
    ...(onDelete ? [{ label: 'Delete', icon: Trash2, onClick: onDelete, variant: 'danger' as const, title: `Delete ${label}` }] : []),
    ...(onCascadeDelete ? [{ label: 'Delete Permanently', icon: Trash2, onClick: onCascadeDelete, variant: 'critical' as const, title: `Delete Permanently ${label}` }] : [])
  ];

  return <ActionDropdownMenu label={label} items={items} />;
});

const OrganizationActions = memo(function OrganizationActions({
  org,
  onEdit,
  onActivate,
  onSuspend,
  onArchive,
  onClose,
  onRestore,
  onAllowGstReuse,
  onRevokeGstReuse,
  onCascadeDelete
}: {
  org: Organization;
  onEdit: () => void;
  onActivate: () => void;
  onSuspend: () => void;
  onArchive: () => void;
  onClose: () => void;
  onRestore: () => void;
  onAllowGstReuse: () => void;
  onRevokeGstReuse: () => void;
  onCascadeDelete: () => void;
}) {
  const status = org.verificationStatus;
  const isClosedOrArchived = status === 'CLOSED' || status === 'ARCHIVED';
  const label = org.organizationName || 'organization';

  const items: ActionMenuItem[] = [
    { label: 'Edit Details', icon: Eye, onClick: onEdit, variant: 'primary', title: `Edit ${label}` },
    ...(!isClosedOrArchived && status !== 'REJECTED' ? [
      { label: 'Close Organization', icon: Power, onClick: onClose, variant: 'warning' as const, title: `Close ${label}` }
    ] : []),
    ...(!isClosedOrArchived ? [
      { label: 'Suspend Organization', icon: Archive, onClick: onSuspend, variant: 'warning' as const, title: `Suspend ${label}` }
    ] : []),
    ...(isClosedOrArchived ? [
      { label: 'Restore Organization', icon: RotateCcw, onClick: onRestore, variant: 'success' as const, title: `Restore ${label}` }
    ] : []),
    ...(isClosedOrArchived && !org.gstReuseAllowed ? [
      { label: 'Allow GST Reuse', icon: CheckCircle2, onClick: onAllowGstReuse, variant: 'info' as const, title: `Allow GST Reuse for ${label}` }
    ] : []),
    ...(isClosedOrArchived && org.gstReuseAllowed ? [
      { label: 'Revoke GST Reuse', icon: AlertTriangle, onClick: onRevokeGstReuse, variant: 'warning' as const, title: `Revoke GST Reuse for ${label}` }
    ] : []),
    { divider: true },
    ...(status !== 'ARCHIVED' ? [
      { label: 'Archive Organization', icon: Archive, onClick: onArchive, variant: 'default' as const, title: `Archive ${label}` }
    ] : []),
    { label: 'Delete Permanently', icon: Trash2, onClick: onCascadeDelete, variant: 'critical', title: `Permanently Delete ${label}` }
  ];

  return <ActionDropdownMenu label={label} items={items} />;
});

const UserActions = memo(function UserActions(props: {
  label: string;
  active: boolean;
  onEdit: () => void;
  onActivate: () => void;
  onDelete?: () => void;
  onArchive: () => void;
  onCascadeDelete?: () => void;
  onInvite: () => void;
  onResetPassword: () => void;
  isLocked?: boolean;
  onUnlock?: () => void;
}) {
  const { label, active, onEdit, onActivate, onArchive, onDelete, onCascadeDelete, onInvite, onResetPassword, isLocked, onUnlock } = props;

  const items: ActionMenuItem[] = [
    { label: 'Edit Profile', icon: Eye, onClick: onEdit, variant: 'primary', title: `Edit ${label}` },
    { label: active ? 'Deactivate User' : 'Reactivate User', icon: Power, onClick: onActivate, variant: active ? 'warning' : 'success', title: active ? `Deactivate ${label}` : `Activate ${label}` },
    ...(isLocked && onUnlock ? [
      { label: 'Unlock Account', icon: Unlock, onClick: onUnlock, variant: 'success' as const, title: `Unlock Account for ${label}` }
    ] : []),
    { label: 'Send Invite', icon: UserPlus, onClick: onInvite, variant: 'info', title: `Send Email Invite to ${label}` },
    { label: 'Reset Password', icon: KeyRound, onClick: onResetPassword, variant: 'warning', title: `Reset Password for ${label}` },
    { divider: true },
    { label: 'Archive User', icon: Archive, onClick: onArchive, variant: 'default', title: `Archive ${label}` },
    ...(onDelete ? [{ label: 'Delete User', icon: Trash2, onClick: onDelete, variant: 'danger' as const, title: `Delete ${label}` }] : []),
    ...(onCascadeDelete ? [{ label: 'Delete Permanently', icon: Trash2, onClick: onCascadeDelete, variant: 'critical' as const, title: `Permanently Delete ${label}` }] : [])
  ];

  return <ActionDropdownMenu label={label} items={items} />;
});

const MarketplaceStatusActions = memo(function MarketplaceStatusActions({
  entity,
  row,
  openAction
}: {
  entity: 'marketplaceProduct' | 'marketplaceService';
  row: MarketplaceProductRecord | MarketplaceServiceRecord;
  openAction: (dialog: NonNullable<ActionDialogState>) => void;
}) {
  const label = row.name || 'listing';
  const isActive = row.status === 'ACTIVE';

  const items: ActionMenuItem[] = [
    { label: 'Approve Listing', icon: CheckCircle2, onClick: () => openAction({ entity, action: 'activate', id: row.id, label, status: 'ACTIVE' }), variant: 'success' },
    { label: isActive ? 'Hide Listing' : 'Restore Listing', icon: Power, onClick: () => openAction({ entity, action: isActive ? 'hide' : 'restore', id: row.id, label, status: isActive ? 'INACTIVE' : 'ACTIVE' }), variant: isActive ? 'warning' : 'success' },
    { divider: true },
    { label: 'Archive Listing', icon: Archive, onClick: () => openAction({ entity, action: 'archive', id: row.id, label, status: 'ARCHIVED', danger: true }), variant: 'danger' }
  ];

  return <ActionDropdownMenu label={label} items={items} />;
});

const OrderStatusActions = memo(function OrderStatusActions({
  row,
  openAction
}: {
  row: OrderRecord;
  openAction: (dialog: NonNullable<ActionDialogState>) => void;
}) {
  const label = row.poNumber || row.title || 'order';

  const items: ActionMenuItem[] = [
    { label: 'Mark in Fulfillment', icon: Truck, onClick: () => openAction({ entity: 'order', action: 'markInFulfillment', id: row.id, label, status: 'in_fulfillment' }), variant: 'primary' },
    { label: 'Close Order', icon: CheckCircle2, onClick: () => openAction({ entity: 'order', action: 'close', id: row.id, label, status: 'closed' }), variant: 'success' },
    { divider: true },
    { label: 'Cancel Order', icon: Archive, onClick: () => openAction({ entity: 'order', action: 'cancel', id: row.id, label, status: 'cancelled', danger: true }), variant: 'danger' }
  ];

  return <ActionDropdownMenu label={label} items={items} />;
});

const PaymentStatusActions = memo(function PaymentStatusActions({
  row,
  openAction
}: {
  row: PaymentRecord;
  openAction: (dialog: NonNullable<ActionDialogState>) => void;
}) {
  const label = row.referenceId || `payment ${row.id}`;

  const items: ActionMenuItem[] = [
    { label: 'Mark as Success', icon: CheckCircle2, onClick: () => openAction({ entity: 'payment', action: 'markSuccess', id: row.id, label, status: 'success', danger: true }), variant: 'success' },
    { label: 'Put on Hold', icon: Power, onClick: () => openAction({ entity: 'payment', action: 'hold', id: row.id, label, status: 'on_hold', danger: true }), variant: 'warning' },
    { divider: true },
    { label: 'Mark as Failed', icon: AlertTriangle, onClick: () => openAction({ entity: 'payment', action: 'markFailed', id: row.id, label, status: 'failed', danger: true }), variant: 'danger' }
  ];

  return <ActionDropdownMenu label={label} items={items} />;
});

const EscrowStatusActions = memo(function EscrowStatusActions({
  row,
  openAction
}: {
  row: EscrowRecord;
  openAction: (dialog: NonNullable<ActionDialogState>) => void;
}) {
  const label = row.paymentTransaction?.referenceId || row.purchaseOrder?.poNumber || `escrow ${row.id}`;

  const items: ActionMenuItem[] = [
    { label: 'Release Escrow', icon: CheckCircle2, onClick: () => openAction({ entity: 'escrow', action: 'release', id: row.id, label, status: 'released', danger: true }), variant: 'success' },
    { label: 'Hold Escrow', icon: Power, onClick: () => openAction({ entity: 'escrow', action: 'hold', id: row.id, label, status: 'frozen', danger: true }), variant: 'warning' },
    { divider: true },
    { label: 'Raise Dispute', icon: AlertTriangle, onClick: () => openAction({ entity: 'escrow', action: 'markDispute', id: row.id, label, status: 'dispute', danger: true }), variant: 'danger' }
  ];

  return <ActionDropdownMenu label={label} items={items} />;
});

const DocumentActions = memo(function DocumentActions({ row }: { row: DocumentRecord }) {
  const openDocument = async () => {
    try {
      await openFileAsset(row, row.originalName || 'Document');
    } catch (err: any) {
      toast.error(err.message || 'Unable to open document');
    }
  };
  return (
    <Button type="button" variant="outline" className="h-8 rounded-lg px-2.5 text-xs font-semibold" onClick={openDocument}>
      <Eye className="mr-1.5 h-3.5 w-3.5" />
      Open
    </Button>
  );
});

const InvoiceStatusActions = memo(function InvoiceStatusActions({
  row,
  openAction
}: {
  row: InvoiceRecord;
  openAction: (dialog: NonNullable<ActionDialogState>) => void;
}) {
  const label = row.invoiceNumber || `invoice ${row.id}`;

  const items: ActionMenuItem[] = [
    { label: 'Review Invoice', icon: Eye, onClick: () => openAction({ entity: 'invoice', action: 'review', id: row.id, label, status: 'under_review' }), variant: 'primary' },
    { label: 'Approve Invoice', icon: CheckCircle2, onClick: () => openAction({ entity: 'invoice', action: 'approve', id: row.id, label, status: 'approved', danger: true }), variant: 'success' },
    { divider: true },
    { label: 'Reject Invoice', icon: AlertTriangle, onClick: () => openAction({ entity: 'invoice', action: 'reject', id: row.id, label, status: 'rejected', danger: true }), variant: 'danger' }
  ];

  return <ActionDropdownMenu label={label} items={items} />;
});

function ActionDialog({
  dialog,
  busy,
  onCancel,
  onConfirm
}: {
  dialog: NonNullable<ActionDialogState>;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (reason: string, confirmPhrase?: string) => void;
}) {
  const [reason, setReason] = useState('');
  const [confirmPhrase, setConfirmPhrase] = useState('');
  const isEmailTest = dialog.entity === 'email' && dialog.action === 'test';
  const isCascadeDelete = dialog.action === 'cascadeDelete';

  const canSubmit = isEmailTest
    ? /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(reason)
    : isCascadeDelete
      ? reason.trim().length >= 4 && confirmPhrase === 'DELETE PERMANENTLY'
      : reason.trim().length >= 4;

  return (
    <ModalShell title={`${labelize(dialog.action)} ${dialog.label}`} onCancel={onCancel}>
      <SafetyNotice text={isCascadeDelete ? "WARNING: This is a highly destructive permanent action. All related users, profiles, and data will be deleted." : "This sensitive action will be recorded in the audit log."} />
      
      <label className="grid gap-1 text-xs font-black uppercase tracking-wider text-slate-500">
        {isEmailTest ? 'Test recipient email' : 'Reason'}
        <textarea
          value={reason}
          onChange={event => setReason(event.target.value)}
          rows={isEmailTest ? 1 : 4}
          className="min-h-10 rounded-md border border-slate-200 p-3 text-sm font-semibold normal-case tracking-normal text-slate-800 outline-none focus:border-[#12335f]"
          placeholder={isEmailTest ? 'admin@example.com' : 'Required audit reason'}
        />
      </label>

      {isCascadeDelete && (
        <label className="mt-4 grid gap-1 text-xs font-black uppercase tracking-wider text-slate-500">
          Confirm Phrase (Type "DELETE PERMANENTLY")
          <input
            type="text"
            value={confirmPhrase}
            onChange={event => setConfirmPhrase(event.target.value)}
            className="h-10 rounded-md border border-slate-200 px-3 text-sm font-semibold normal-case tracking-normal text-slate-800 outline-none focus:border-[#12335f]"
            placeholder='DELETE PERMANENTLY'
          />
        </label>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end mt-4">
        <Button type="button" variant="outline" className="h-10 rounded-md text-xs font-black" onClick={onCancel}>Cancel</Button>
        <Button
          type="button"
          disabled={!canSubmit || busy}
          className={`h-10 rounded-md text-xs font-black text-white ${isCascadeDelete ? 'bg-red-600 hover:bg-red-700' : 'bg-red-600 hover:bg-red-700'}`}
          onClick={() => onConfirm(reason.trim(), confirmPhrase)}
        >
          {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Confirm
        </Button>
      </div>
    </ModalShell>
  );
}

const formatDocLabel = (doc: any) => {
  const nameUpper = String(doc.originalName || '').toUpperCase();
  const typeUpper = String(doc.documentType || '').toUpperCase();

  // First priority: inspect original file name for exact document match
  if (nameUpper.includes('PAN')) return 'PAN_COPY';
  if (nameUpper.includes('GST')) return 'GST_CERTIFICATE';
  if (nameUpper.includes('UDYAM')) return 'UDYAM_CERTIFICATE';
  if (nameUpper.includes('PASSBOOK') || nameUpper.includes('CHEQUE') || nameUpper.includes('BANK') || nameUpper.includes('STATEMENT') || nameUpper.includes('SBI')) return 'BANK_PASSBOOK';
  if (nameUpper.includes('ADHAR') || nameUpper.includes('AADHAAR') || nameUpper.includes('ADDRESS')) return 'ADDRESS_PROOF';
  if (nameUpper.includes('ITR') || nameUpper.includes('FINANCIAL') || nameUpper.includes('TAX') || nameUpper.includes('AUDIT') || nameUpper.includes('TURNOVER')) return 'FINANCIAL_AUDIT';
  if (nameUpper.includes('INCORPORATION')) return 'INCORPORATION_CERTIFICATE';
  if (nameUpper.includes('NSIC')) return 'NSIC_CERTIFICATE';
  if (nameUpper.includes('DIPP') || nameUpper.includes('STARTUP')) return 'DIPP_CERTIFICATE';

  // Second priority: inspect documentType string
  if (typeUpper.includes('PAN')) return 'PAN_COPY';
  if (typeUpper.includes('GST')) return 'GST_CERTIFICATE';
  if (typeUpper.includes('UDYAM')) return 'UDYAM_CERTIFICATE';
  if (typeUpper.includes('PASSBOOK') || typeUpper.includes('CHEQUE') || typeUpper.includes('BANK')) return 'BANK_PASSBOOK';
  if (typeUpper.includes('ADHAR') || typeUpper.includes('AADHAAR') || typeUpper.includes('ADDRESS')) return 'ADDRESS_PROOF';
  if (typeUpper.includes('INCORPORATION')) return 'INCORPORATION_CERTIFICATE';
  if (typeUpper.includes('NSIC')) return 'NSIC_CERTIFICATE';
  if (typeUpper.includes('DIPP')) return 'DIPP_CERTIFICATE';

  return (typeUpper || 'DOCUMENT').replace(/[\s-]+/g, '_');
};


function OrganizationDocumentManager({ organizationId }: { organizationId: number }) {
  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [docType, setDocType] = useState('PAN');
  const [reason, setReason] = useState('');
  const [remarks, setRemarks] = useState('');

  // Target document for dedicated direct replacement modal
  const [replacingDoc, setReplacingDoc] = useState<any | null>(null);
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [replaceReason, setReplaceReason] = useState('');

  // Target document for dedicated removal modal
  const [deletingDoc, setDeletingDoc] = useState<any | null>(null);
  const [deleteDocReason, setDeleteDocReason] = useState('');
  const [deletingDocLoading, setDeletingDocLoading] = useState(false);

  const fetchDocs = useCallback(async () => {
    if (!organizationId) return;
    setLoading(true);
    try {
      const authToken = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
      const headers: Record<string, string> = authToken ? { Authorization: `Bearer ${authToken}` } : {};
      const res = await api.fetch(`/api/master-admin/organizations/${organizationId}/documents`, { headers });
      const body = await res.json();
      const docList = Array.isArray(body.data?.documents)
        ? body.data.documents
        : Array.isArray(body.documents)
        ? body.documents
        : [];
      setDocuments(docList);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    fetchDocs();
  }, [fetchDocs]);

  const handleUpload = async () => {
    if (!file) return toast.error('Please select a document file to upload.');
    if (!reason.trim()) return toast.error('Audit reason is required for document upload.');

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('documentType', docType);
      formData.append('reason', reason);
      formData.append('remarks', remarks || `Uploaded by Master Admin: ${reason}`);

      const authToken = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
      const res = await api.fetch(`/api/master-admin/organizations/${organizationId}/documents/upload`, {
        method: 'POST',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
        body: formData
      });

      const body = await res.json();
      if (res.ok && body.success) {
        toast.success(body.message || 'Document uploaded successfully!');
        setFile(null);
        setReason('');
        setRemarks('');
        fetchDocs();
      } else {
        toast.error(body.message || 'Upload failed.');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Error uploading document.');
    } finally {
      setUploading(false);
    }
  };

  const handleExecuteReplace = async () => {
    if (!replacingDoc) return;
    if (!replaceFile) return toast.error('Please select a replacement file.');
    if (!replaceReason.trim()) return toast.error('Audit reason is required for replacing document.');

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', replaceFile);
      formData.append('documentType', replacingDoc.documentType || 'OTHER');
      if (replacingDoc.id) formData.append('replaceDocId', String(replacingDoc.id));
      if (replacingDoc.fileAssetId) formData.append('replaceFileAssetId', String(replacingDoc.fileAssetId));
      formData.append('reason', replaceReason);
      formData.append('remarks', `Replaced existing file (${replacingDoc.originalName}): ${replaceReason}`);


      const authToken = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
      const res = await api.fetch(`/api/master-admin/organizations/${organizationId}/documents/upload`, {
        method: 'POST',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
        body: formData
      });

      const body = await res.json();
      if (res.ok && body.success) {
        toast.success(`Successfully replaced document "${replacingDoc.originalName || replacingDoc.documentType}"!`);
        setReplacingDoc(null);
        setReplaceFile(null);
        setReplaceReason('');
        fetchDocs();
      } else {
        toast.error(body.message || 'Replacement failed.');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Error replacing document.');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingDoc) return;
    if (!deleteDocReason.trim() || deleteDocReason.trim().length < 4) {
      return toast.error('Audit reason (at least 4 characters) is required to remove a document.');
    }

    setDeletingDocLoading(true);
    try {
      const authToken = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
      const res = await api.fetch(`/api/master-admin/organizations/${organizationId}/documents/${deletingDoc.id}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {})
        },
        body: JSON.stringify({ reason: deleteDocReason.trim() })
      });
      if (res.ok) {
        toast.success('Document removed.');
        setDeletingDoc(null);
        setDeleteDocReason('');
        fetchDocs();
      } else {
        toast.error('Failed to remove document.');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Error removing document.');
    } finally {
      setDeletingDocLoading(false);
    }
  };

  const openReplaceModal = (doc: any) => {
    setReplacingDoc(doc);
    setReplaceFile(null);
    setReplaceReason(`Replacing file: ${doc.originalName || doc.documentType}`);
  };

  return (
    <div id="admin-doc-upload-utility-container" className="col-span-full space-y-4 rounded-xl border border-[#12335f]/20 bg-[#12335f]/5 p-4 my-2">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-black uppercase tracking-wider text-[#12335f] flex items-center gap-2">
          <FileText className="h-4 w-4 text-[#12335f]" /> Submitted Verification Documents
        </h4>
        <span className="text-[10px] font-extrabold text-slate-500 bg-white px-2.5 py-1 rounded-lg border border-slate-200 shadow-xs">{documents.length} document(s)</span>
      </div>

      {/* Upload Box */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs">
        <p className="text-[11px] font-black text-slate-800 uppercase tracking-wide">Upload New Document on Behalf of Organization:</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="text-[10px] font-extrabold uppercase text-slate-500 block mb-1">Doc Type</label>
            <select value={docType} onChange={e => setDocType(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-[#12335f]">
              <option value="PAN">PAN Card</option>
              <option value="GST">GST Certificate</option>
              <option value="AADHAAR">Aadhaar Copy</option>
              <option value="MSME_UDYAM">MSME / Udyam Certificate</option>
              <option value="BANK_CHEQUE">Bank Cancelled Cheque / Passbook</option>
              <option value="INCORPORATION_CERTIFICATE">Incorporation Certificate</option>
              <option value="OTHER">Other / Supporting Doc</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] font-extrabold uppercase text-slate-500 block mb-1">Select File *</label>
            <input type="file" onChange={e => setFile(e.target.files?.[0] || null)} className="h-9 w-full text-xs text-slate-700 file:mr-2 file:h-full file:rounded-md file:border-0 file:bg-[#12335f] file:px-2.5 file:text-xs file:font-bold file:text-white hover:file:bg-[#0d274b]" />
          </div>
          <div>
            <label className="text-[10px] font-extrabold uppercase text-slate-500 block mb-1">Audit Reason *</label>
            <input value={reason} onChange={e => setReason(e.target.value)} placeholder="Reason for admin upload..." className="h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-800 outline-none focus:border-[#12335f]" />
          </div>
        </div>
        <div className="flex items-center justify-end pt-1">
          <Button type="button" disabled={uploading || !file || !reason.trim()} onClick={handleUpload} className="h-8.5 rounded-lg bg-[#12335f] px-4 text-xs font-bold text-white hover:bg-[#0d274b] shadow-xs">
            {uploading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Upload className="mr-1.5 h-3.5 w-3.5" />}
            Upload Document
          </Button>
        </div>
      </div>

      {/* Existing Documents List */}
      {loading ? (
        <div className="flex justify-center p-6 bg-white rounded-xl border border-slate-200">
          <Loader2 className="h-6 w-6 animate-spin text-[#12335f]" />
        </div>
      ) : documents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center">
          <FileText className="mx-auto h-8 w-8 text-slate-300 mb-2" />
          <p className="text-xs font-bold text-slate-600">No uploaded documents found for this organization.</p>
          <p className="text-[10px] text-slate-400 mt-1">Upload a document above on behalf of the organization.</p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          {documents.map((doc: any) => (
            <div key={doc.id || doc.fileAssetId} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs transition-all hover:border-[#12335f]/40 hover:shadow-md">
              <div>
                {/* Header: Upper Doc Type & Yellow Verified Badge */}
                <div className="flex items-center justify-between mb-1.5 gap-2">
                  <h5 className="text-xs font-black uppercase tracking-wider text-slate-800 truncate" title={formatDocLabel(doc)}>
                    {formatDocLabel(doc)}
                  </h5>
                  <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[9px] font-extrabold text-amber-600 border border-amber-200/60 uppercase tracking-wide">
                    {doc.verificationStatus || 'VERIFIED'}
                  </span>
                </div>

                {/* Filename */}
                <p className="text-xs font-bold text-slate-900 truncate" title={doc.originalName}>
                  {doc.originalName || 'Document File'}
                </p>

                {/* Uploaded Date */}
                <p className="text-[10px] font-medium text-slate-400 mt-0.5">
                  Uploaded: {doc.uploadedAt ? formatDate(doc.uploadedAt) : '—'}
                </p>
              </div>

              {/* Actions */}
              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                <button
                  type="button"
                  onClick={() => openFileAsset(doc, doc.originalName || doc.documentType)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#12335f] hover:text-blue-700 transition-colors"
                >
                  <Eye className="h-3.5 w-3.5 text-[#12335f]" />
                  View Document
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openReplaceModal(doc)}
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 hover:text-amber-800 bg-amber-50 px-2 py-1 rounded-md transition-colors"
                    title="Replace Document"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Replace
                  </button>
                  {doc.isUserUploaded === false ? (
                    <button
                      type="button"
                      onClick={() => { setDeletingDoc(doc); setDeleteDocReason(''); }}
                      className="inline-flex items-center justify-center text-slate-400 hover:text-red-600 p-1 rounded transition-colors"
                      title="Remove Extra Admin Document"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="inline-flex items-center justify-center text-slate-200 cursor-not-allowed p-1 rounded"
                      title="User onboarding document (Cannot be deleted, can only be replaced)"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}

                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Direct Replace Document Modal */}

      {replacingDoc && (
        <ModalShell title={`Replace Document: ${replacingDoc.originalName || replacingDoc.documentType}`} onCancel={() => setReplacingDoc(null)}>
          <div className="space-y-4 p-1">
            <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
              <p className="font-bold">Replacing file: <span className="font-extrabold underline">{replacingDoc.originalName || replacingDoc.documentType}</span></p>
              <p className="text-[11px] text-amber-700 mt-0.5">Select a new document file below to overwrite and update this document.</p>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Replacement File *</label>
              <input
                type="file"
                onChange={e => setReplaceFile(e.target.files?.[0] || null)}
                className="h-10 w-full text-xs text-slate-700 border border-slate-200 rounded-lg p-1 file:mr-3 file:h-full file:rounded-md file:border-0 file:bg-[#12335f] file:px-3 file:text-xs file:font-bold file:text-white hover:file:bg-[#0d274b]"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Audit Reason *</label>
              <input
                value={replaceReason}
                onChange={e => setReplaceReason(e.target.value)}
                placeholder="Reason for replacing document..."
                className="h-9.5 w-full rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-800 outline-none focus:border-[#12335f]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <Button type="button" variant="outline" onClick={() => setReplacingDoc(null)} className="h-9 rounded-lg text-xs font-semibold">
                Cancel
              </Button>
              <Button type="button" disabled={uploading || !replaceFile || !replaceReason.trim()} onClick={handleExecuteReplace} className="h-9 rounded-lg bg-[#12335f] text-xs font-bold text-white hover:bg-[#0d274b]">
                {uploading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1.5 h-3.5 w-3.5" />}
                Confirm Replace
              </Button>
            </div>
          </div>
        </ModalShell>
      )}

      {deletingDoc && (
        <ModalShell title={`Remove Document: ${deletingDoc.originalName || deletingDoc.documentType}`} onCancel={() => setDeletingDoc(null)}>
          <div className="space-y-4">
            <p className="text-xs text-slate-600">
              Are you sure you want to remove document <strong className="text-slate-900">{deletingDoc.originalName || deletingDoc.documentType}</strong>? This administrative action will be recorded in the audit trail.
            </p>
            <div>
              <label htmlFor="doc-delete-audit-reason" className="block text-xs font-bold text-slate-700 mb-1">
                Audit Reason <span className="text-red-500">*</span>
              </label>
              <textarea
                id="doc-delete-audit-reason"
                value={deleteDocReason}
                onChange={e => setDeleteDocReason(e.target.value)}
                rows={3}
                placeholder="State the compliance or administrative reason for removing this document..."
                className="w-full rounded-md border border-slate-300 p-2 text-xs focus:border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <Button type="button" variant="outline" className="h-9 rounded-lg text-xs font-semibold" onClick={() => setDeletingDoc(null)} disabled={deletingDocLoading}>
                Cancel
              </Button>
              <Button
                type="button"
                className="h-9 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
                onClick={handleDeleteConfirm}
                disabled={deletingDocLoading || !deleteDocReason.trim() || deleteDocReason.trim().length < 4}
              >
                {deletingDocLoading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Trash2 className="mr-1.5 h-3.5 w-3.5" />}
                Confirm Removal
              </Button>
            </div>
          </div>
        </ModalShell>
      )}
    </div>
  );


}

const sanitizeEmailHtml = (dirty: string): string => {
  if (!dirty) return '';
  return dirty
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
    .replace(/<object\b[^<]*(?:(?!<\/object>)<[^<]*)*<\/object>/gi, '')
    .replace(/<embed\b[^<]*(?:(?!<\/embed>)<[^<]*)*<\/embed>/gi, '')
    .replace(/\son\w+\s*=\s*(['"]).*?\1/gi, '')
    .replace(/\son\w+\s*=\s*[^\s>]+/gi, '')
    .replace(/href\s*=\s*(['"])javascript:.*?\1/gi, 'href="#"');
};

function EntityEditor({
  editor,
  companies,
  organizations,
  busy,
  onCancel,
  onSave,
  emailTemplateAvailableVars = []
}: {
  editor: NonNullable<EditorState>;
  companies: Company[];
  organizations: Organization[];
  busy: boolean;
  onCancel: () => void;
  onSave: (values: Record<string, any>) => void;
  emailTemplateAvailableVars?: string[];
}) {
  const record = editor.record || {};
  const [values, setValues] = useState<Record<string, any>>({
    companyName: record.name || '',
    shortName: record.shortName || '',
    portalDisplayName: record.portalDisplayName || '',
    logoUrl: record.logoUrl || '',
    contactEmail: record.contactEmail || '',
    contactPhone: record.contactPhone || '',
    address: record.address || '',
    homepageContent: record.homepageContent || '',
    aboutContent: record.aboutContent || '',
    footerContent: record.footerContent || '',
    grievanceContent: record.grievanceContent || '',
    procurementPolicy: record.procurementPolicy || '',
    isActive: record.isActive ?? true,
    organizationName: record.organizationName || '',
    organizationType: record.organizationType || 'MSME',
    gstin: record.gstin || '',
    panNumber: record.panNumber || record.pan || '',
    contactPersonName: record.contactPersonName || record.contactPerson || '',
    email: record.email || record.users?.[0]?.email || '',
    mobile: record.mobile || record.phone || record.users?.[0]?.mobile || '',
    addressLine1: record.addressLine1 || record.address || record.sellerProfiles?.[0]?.offices?.[0]?.addressLine1 || record.buyerProfiles?.[0]?.address || '',
    state: record.state || record.sellerProfiles?.[0]?.offices?.[0]?.state || record.buyerProfiles?.[0]?.state || '',
    district: record.district || record.sellerProfiles?.[0]?.offices?.[0]?.district || record.buyerProfiles?.[0]?.city || '',
    pincode: record.pincode || record.sellerProfiles?.[0]?.offices?.[0]?.pincode || record.buyerProfiles?.[0]?.pincode || '',
    verificationStatus: record.verificationStatus || 'PENDING',
    companyId: record.companyId || (editor.type === 'organization' ? companies[0]?.id : '') || '',
    name: record.name || '',
    role: record.role || 'buyer',
    accountStatus: record.accountStatus || 'ACTIVE',
    organizationId: record.organizationId || record.organization?.id || '',
    host: record.host || '',
    port: record.port || 587,
    secure: Boolean(record.secure),
    username: record.username || record.user || '',
    password: '',
    fromEmail: record.fromEmail || '',
    fromName: record.fromName || 'JsgSmile Portal',
    replyToEmail: record.replyToEmail || '',
    emailEnabled: record.emailEnabled ?? true,
    subject: record.subject || '',
    htmlBody: record.htmlBody || '',
    textBody: record.textBody || '',
    reason: ''
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (key: string, value: any) => {
    setValues(prev => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors(prev => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };
  
  const [editorMode, setEditorMode] = useState<'visual' | 'code'>('visual');
  const [focusedField, setFocusedField] = useState<'subject' | 'htmlBody' | 'textBody'>('htmlBody');

  const insertVariable = (variable: string) => {
    if (focusedField === 'htmlBody' && editorMode === 'visual') {
      const selection = window.getSelection();
      if (selection && selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        const visualEl = document.getElementById('field-htmlBody-visual');
        if (visualEl && visualEl.contains(range.commonAncestorContainer)) {
          range.deleteContents();
          const node = document.createTextNode(`{{${variable}}}`);
          range.insertNode(node);
          range.setStartAfter(node);
          range.collapse(true);
          selection.removeAllRanges();
          selection.addRange(range);
          set('htmlBody', visualEl.innerHTML);
          return;
        }
      }
      const visualEl = document.getElementById('field-htmlBody-visual');
      if (visualEl) {
        visualEl.innerHTML += `{{${variable}}}`;
        set('htmlBody', visualEl.innerHTML);
      }
      return;
    }

    const inputEl = document.getElementById(`field-${focusedField}`) as HTMLInputElement | HTMLTextAreaElement | null;
    if (inputEl) {
      const start = inputEl.selectionStart || 0;
      const end = inputEl.selectionEnd || 0;
      const text = inputEl.value;
      const before = text.substring(0, start);
      const after = text.substring(end, text.length);
      const newValue = before + `{{${variable}}}` + after;
      set(focusedField, newValue);

      setTimeout(() => {
        inputEl.focus();
        inputEl.selectionStart = inputEl.selectionEnd = start + variable.length + 4;
      }, 50);
    } else {
      set(focusedField, (values[focusedField] || '') + `{{${variable}}}`);
    }
  };

  const compilePreviewHtml = (html: string) => {
    if (!html) return '';
    let preview = html;
    const basePortalUrl = (typeof window !== 'undefined' && window.location.origin && !window.location.origin.includes('localhost'))
      ? window.location.origin
      : (process.env.NEXT_PUBLIC_APP_URL || 'https://jsgsmile.in');

    const mockVars: Record<string, string> = {
      userName: 'Sri Alok Sharma',
      userEmail: 'alok.sharma@example.gov.in',
      organizationName: 'Jharsuguda Engineering Works MSME',
      portalName: 'JSG SMILE Procurement Portal',
      companyName: 'Collectorate Jharsuguda',
      actionUrl: `${basePortalUrl}/dashboard/procurement`,
      supportEmail: 'nodal-msme@jharsuguda.odisha.gov.in',
      loginUrl: `${basePortalUrl}/login`,
      invoiceNumber: 'INV-2026-0042',
      orderNumber: 'PO-2026-9812',
      orderTitle: 'Direct Purchase of Industrial Components',
      orderDescription: 'your direct purchase order',
      tenderTitle: 'Procurement of High-Grade Steel Cables',
      bidReference: 'JSG-TND/2026/09/88',
      amount: '4,50,000',
      currency: 'INR',
      dueDate: '15th July 2026',
      currentDate: formatDate(new Date()),
      otp: '982741'
    };

    for (const [key, val] of Object.entries(mockVars)) {
      const regex = new RegExp(`{{\\s*${key}\\s*}}`, 'g');
      preview = preview.replace(regex, val);
    }
    return preview;
  };

  const title = `${editor.mode === 'create' ? 'Add' : 'Edit'} ${labelize(editor.type)}`;
  const validateAndSave = () => {
    const nextErrors: Record<string, string> = {};
    const nextValues = { ...values };

    const reasonVal = String(values.reason || '').trim();
    if (!reasonVal) {
      nextErrors.reason = 'Audit reason is required.';
    }

    if (editor.type === 'organization') {
      const orgNameVal = String(values.organizationName || '').trim();
      if (!orgNameVal) {
        nextErrors.organizationName = 'Organization name is required.';
      } else {
        nextValues.organizationName = orgNameVal;
      }

      if (values.gstin) {
        const gstErr = validateOptionalField('gst', values.gstin);
        if (gstErr) nextErrors.gstin = gstErr;
        else nextValues.gstin = String(values.gstin).trim().toUpperCase();
      }

      if (values.panNumber) {
        const panErr = validateOptionalField('pan', values.panNumber);
        if (panErr) nextErrors.panNumber = panErr;
        else nextValues.panNumber = String(values.panNumber).trim().toUpperCase();
      }

      if (values.email) {
        const emailErr = validateOptionalField('email', values.email);
        if (emailErr) nextErrors.email = emailErr;
        else nextValues.email = String(values.email).trim();
      }

      if (values.mobile) {
        const mobClean = sanitizeIndianMobileInput(values.mobile);
        const mobErr = validateOptionalIndianMobile(mobClean, 'Mobile');
        if (mobErr) nextErrors.mobile = mobErr;
        else nextValues.mobile = mobClean;
      }

      if (values.pincode) {
        const pinErr = validateOptionalField('pincode', values.pincode);
        if (pinErr) nextErrors.pincode = pinErr;
        else nextValues.pincode = String(values.pincode).trim();
      }
    }

    if (editor.type === 'user') {
      const nameVal = String(values.name || '').trim();
      const nameErr = validatePersonName(nameVal, 'Name');
      if (nameErr) nextErrors.name = nameErr;
      else nextValues.name = sanitizePersonNameInput(nameVal).trim().replace(/\s+/g, ' ');

      const emailVal = String(values.email || '').trim();
      if (!emailVal) {
        nextErrors.email = 'Email is required.';
      } else {
        const emailErr = validateOptionalField('email', emailVal);
        if (emailErr) nextErrors.email = emailErr;
        else nextValues.email = emailVal;
      }

      if (values.mobile) {
        const mobClean = sanitizeIndianMobileInput(values.mobile);
        const mobErr = validateOptionalIndianMobile(mobClean, 'Mobile');
        if (mobErr) nextErrors.mobile = mobErr;
        else nextValues.mobile = mobClean;
      }

      if (values.role === 'admin' || values.role === 'master_admin') {
        nextValues.organizationId = '';
      }
    }

    if (editor.type === 'company') {
      const compNameVal = String(values.companyName || '').trim();
      if (!compNameVal) nextErrors.companyName = 'Company name is required.';
      if (values.contactEmail) {
        const emailErr = validateOptionalField('email', values.contactEmail);
        if (emailErr) nextErrors.contactEmail = emailErr;
      }
    }

    if (editor.type === 'email') {
      if (!String(values.host || '').trim()) nextErrors.host = 'SMTP host is required.';
      if (!values.port || isNaN(Number(values.port)) || Number(values.port) < 1 || Number(values.port) > 65535) {
        nextErrors.port = 'Port must be a valid number (1-65535).';
      }
      if (!String(values.fromEmail || '').trim()) {
        nextErrors.fromEmail = 'From email is required.';
      } else {
        const emailErr = validateOptionalField('email', values.fromEmail);
        if (emailErr) nextErrors.fromEmail = emailErr;
      }
    }

    if (editor.type === 'emailTemplate') {
      if (!String(values.name || '').trim()) nextErrors.name = 'Template name is required.';
      if (!String(values.subject || '').trim()) nextErrors.subject = 'Subject line is required.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      toast.error('Please fix the validation errors before saving.');
      return;
    }

    onSave(nextValues);
  };

  return (
    <ModalShell title={title} onCancel={onCancel} wide>
      <div className="grid gap-3 md:grid-cols-2">
        {editor.type === 'organization' && (
          <>
            <FormField label="Organization name" value={values.organizationName} onChange={value => set('organizationName', value)} error={errors.organizationName} required />
            <SelectField label="Type" value={values.organizationType} onChange={value => set('organizationType', value)} options={['MSME', 'PRIVATE_LIMITED', 'PUBLIC_LIMITED', 'LLP', 'PARTNERSHIP', 'PROPRIETORSHIP', 'GOVERNMENT', 'PSU', 'STARTUP']} />
            <FormField label="GSTN" value={values.gstin} onChange={value => set('gstin', value)} error={errors.gstin} autoUppercase maxLength={15} placeholder="e.g. 21BBNC00988B1DE" />
            <FormField label="PAN" value={values.panNumber} onChange={value => set('panNumber', value)} error={errors.panNumber} autoUppercase maxLength={10} placeholder="e.g. BBNC00988B" />
            <FormField label="Email" value={values.email} onChange={value => set('email', value)} error={errors.email} inputMode="email" placeholder="e.g. org@example.com" />
            <FormField label="Mobile" value={values.mobile} onChange={value => set('mobile', sanitizeIndianMobileInput(value))} error={errors.mobile} inputMode="numeric" maxLength={10} placeholder="e.g. 9876543210" />
            <FormField label="Address" value={values.addressLine1} onChange={value => set('addressLine1', value)} />
            <FormField label="State" value={values.state} onChange={value => set('state', value)} />
            <FormField label="District" value={values.district} onChange={value => set('district', value)} />
            <FormField label="Pincode" value={values.pincode} onChange={value => set('pincode', value)} error={errors.pincode} inputMode="numeric" maxLength={6} placeholder="e.g. 768201" />
            <SelectField label="Verification" value={values.verificationStatus} onChange={value => set('verificationStatus', value)} options={['PENDING', 'UNDER_REVIEW', 'VERIFIED', 'REJECTED', 'SUSPENDED']} />

            {record.id && (
              <OrganizationDocumentManager organizationId={record.id} />
            )}
          </>
        )}
        {editor.type === 'user' && (
          <>
            <FormField label="Name" value={values.name} onChange={value => set('name', sanitizePersonNameInput(value))} error={errors.name} maxLength={100} required />
            <FormField label="Email" value={values.email} onChange={value => set('email', value)} error={errors.email} inputMode="email" required />
            <FormField label="Mobile" value={values.mobile} onChange={value => set('mobile', sanitizeIndianMobileInput(value))} error={errors.mobile} inputMode="numeric" maxLength={10} />
            <SelectField
              label="Role"
              value={values.role}
              onChange={value => {
                set('role', value);
                if (value === 'admin' || value === 'master_admin') {
                  set('organizationId', '');
                }
              }}
              options={['buyer', 'seller', 'shg', 'admin', 'master_admin']}
            />
            <SelectField label="Status" value={values.accountStatus} onChange={value => set('accountStatus', value)} options={['PENDING', 'ACTIVE', 'BLOCKED', 'SUSPENDED', 'DELETED']} />
            {values.role !== 'admin' && values.role !== 'master_admin' && (
              <OrganizationSelectField organizations={organizations} value={values.organizationId} onChange={value => set('organizationId', value)} />
            )}
            {editor.mode === 'create' && <FormField label="Temporary password" value={values.password} onChange={value => set('password', value)} placeholder="Auto-generated if blank" />}
          </>
        )}
        {editor.type === 'email' && (
          <>
            <FormField label="SMTP host" value={values.host} onChange={value => set('host', value)} error={errors.host} required />
            <FormField label="SMTP port" value={values.port} onChange={value => set('port', value)} error={errors.port} required />
            <FormField label="Username" value={values.username} onChange={value => set('username', value)} />
            <FormField label="New password" value={values.password} onChange={value => set('password', value)} placeholder="Leave blank to keep existing" />
            <FormField label="From email" value={values.fromEmail} onChange={value => set('fromEmail', value)} error={errors.fromEmail} required />
            <FormField label="From name" value={values.fromName} onChange={value => set('fromName', value)} />
            <FormField label="Reply-to email" value={values.replyToEmail} onChange={value => set('replyToEmail', value)} />
            <ToggleField label="Email enabled" value={Boolean(values.emailEnabled)} onChange={value => set('emailEnabled', value)} />
          </>
        )}
        {editor.type === 'emailTemplate' && (
          <>
            {/* Left Column: Editor Controls */}
            <div className="space-y-4">
              <FormField 
                label="Template name" 
                value={values.name} 
                onChange={value => set('name', value)} 
                error={errors.name}
                required 
              />
              
              <label className="grid gap-1 text-xs font-black uppercase tracking-wider text-slate-500">
                Subject Line *
                <input 
                  id="field-subject"
                  value={values.subject ?? ''} 
                  onChange={event => set('subject', event.target.value)} 
                  onFocus={() => setFocusedField('subject')}
                  placeholder="e.g. Welcome to {{portalName}}, {{userName}}!"
                  className={cn(
                    "h-10 rounded-md border px-3 text-sm font-semibold normal-case tracking-normal text-slate-800 outline-none transition-all",
                    errors.subject ? "border-red-400 focus:border-red-500 focus:ring-1 focus:ring-red-500 bg-red-50/20" : "border-slate-200 focus:border-[#12335f]"
                  )}
                />
                {errors.subject && <span className="text-[11px] font-medium normal-case tracking-normal text-red-600">{errors.subject}</span>}
              </label>

              <label className="grid gap-1 text-xs font-black uppercase tracking-wider text-slate-500">
                HTML Template Body
                <div className="mb-1 flex items-center gap-2">
                  <button
                    type="button"
                    className={`rounded px-2 py-0.5 text-[10px] font-bold ${editorMode === 'visual' ? 'bg-[#12335f] text-white' : 'bg-slate-100 text-slate-600'}`}
                    onClick={() => setEditorMode('visual')}
                  >
                    Visual Editor
                  </button>
                  <button
                    type="button"
                    className={`rounded px-2 py-0.5 text-[10px] font-bold ${editorMode === 'code' ? 'bg-[#12335f] text-white' : 'bg-slate-100 text-slate-600'}`}
                    onClick={() => setEditorMode('code')}
                  >
                    Raw HTML
                  </button>
                </div>
                {editorMode === 'visual' ? (
                  <div
                    id="field-htmlBody-visual"
                    contentEditable
                    suppressContentEditableWarning
                    className="w-full rounded-md border border-slate-200 bg-white p-3 text-sm font-medium normal-case text-slate-800 outline-none focus:border-[#12335f] min-h-[140px] max-h-[220px] overflow-y-auto"
                    onFocus={() => setFocusedField('htmlBody')}
                    onBlur={e => set('htmlBody', e.currentTarget.innerHTML)}
                    dangerouslySetInnerHTML={{ __html: sanitizeEmailHtml(values.htmlBody || '') }}
                  />
                ) : (
                  <textarea
                    id="field-htmlBody"
                    className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-mono text-slate-800 outline-none focus:border-[#12335f] min-h-[140px] max-h-[220px] resize-y"
                    value={values.htmlBody || ''}
                    onFocus={() => setFocusedField('htmlBody')}
                    onChange={e => set('htmlBody', e.target.value)}
                    placeholder="<html><body><h1>Hello {{userName}}</h1><p>Your account has been created.</p></body></html>"
                  />
                )}
              </label>

              <label className="grid gap-1 text-xs font-black uppercase tracking-wider text-slate-500">
                Plain Text Fallback
                <textarea
                  id="field-textBody"
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-semibold normal-case tracking-normal text-slate-800 outline-none focus:border-[#12335f] min-h-[80px] resize-y"
                  value={values.textBody || ''}
                  onFocus={() => setFocusedField('textBody')}
                  onChange={e => set('textBody', e.target.value)}
                  placeholder="Hello {{userName}}, your account has been created."
                />
              </label>

              <ToggleField label="Active" value={Boolean(values.isActive ?? true)} onChange={value => set('isActive', value)} />
            </div>

            {/* Right Column: Preview & Variables */}
            <div className="space-y-4 flex flex-col h-full justify-between">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">Smart Live Preview</label>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2 shadow-inner">
                  <iframe
                    title="Template preview"
                    srcDoc={compilePreviewHtml(values.htmlBody || '<p style="color: #64748b; font-style: italic; text-align: center; margin-top: 40px;">Write template content to preview...</p>')}
                    className="w-full border-0 min-h-[300px] max-h-[380px] bg-white rounded-md"
                    sandbox=""
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">Available Variables</label>
                <p className="mb-2 text-[10px] text-slate-400">Click to insert directly into active field ({focusedField}) at cursor position:</p>
                <div className="flex flex-wrap gap-1.5 max-h-[140px] overflow-y-auto p-1 border border-slate-100 rounded-lg bg-slate-50/50">
                  {emailTemplateAvailableVars.map(v => (
                    <button
                      key={v}
                      type="button"
                      className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-semibold text-slate-600 hover:bg-[#12335f] hover:text-white hover:border-[#12335f] transition-all duration-150"
                      onClick={() => insertVariable(v)}
                    >
                      {`{{${v}}}`}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
      <FormField label="Audit reason" value={values.reason} onChange={value => set('reason', value)} error={errors.reason} required placeholder="Enter a brief reason for audit records" />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" className="h-10 rounded-md text-xs font-black" onClick={onCancel}>Cancel</Button>
        <Button type="button" disabled={busy} className="h-10 rounded-md bg-[#12335f] text-xs font-black text-white hover:bg-[#0d274b] disabled:opacity-50" onClick={validateAndSave}>
          {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Save
        </Button>
      </div>
    </ModalShell>
  );
}

function ModalShell({ title, children, onCancel, wide }: { title: string; children: React.ReactNode; onCancel: () => void; wide?: boolean }) {
  const modalScrollRef = useRef<HTMLElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    const scrollEl = modalScrollRef.current;
    const containerEl = containerRef.current;
    if (!scrollEl || !containerEl) return;

    const handleWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) {
        if (target.scrollHeight > target.clientHeight) return;
      }
      e.stopPropagation();
      e.preventDefault();
      scrollEl.scrollTop += e.deltaY;
    };

    containerEl.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      containerEl.removeEventListener('wheel', handleWheel);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onCancel]);

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="master-admin-modal-title"
      className="fixed inset-0 z-50 flex items-end bg-slate-950/45 p-0 sm:items-center sm:justify-center sm:p-4"
      onClick={onCancel}
    >
      <FocusTrap onEscape={onCancel} className={cn('w-full flex justify-center', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}>
        <section
          ref={modalScrollRef}
          tabIndex={-1}
          className="max-h-[92vh] w-full overflow-y-auto rounded-t-md bg-white p-4 shadow-xl sm:rounded-md overscroll-contain focus:outline-none"
          onClick={e => e.stopPropagation()}
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id="master-admin-modal-title" className="text-base font-black text-slate-950">{title}</h2>
            <Button type="button" variant="outline" className="h-8 rounded-md px-2 text-xs font-black" onClick={onCancel} aria-label="Close dialog">Close</Button>
          </div>
          <div className="space-y-4">{children}</div>
        </section>
      </FocusTrap>
    </div>
  );
}

type InputMode = 'none' | 'text' | 'tel' | 'url' | 'email' | 'numeric' | 'decimal' | 'search';

function FormField({
  label,
  value,
  onChange,
  placeholder,
  required,
  inputMode,
  maxLength,
  error,
  autoUppercase
}: {
  label: string;
  value: any;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  inputMode?: InputMode;
  maxLength?: number;
  error?: string;
  autoUppercase?: boolean;
}) {
  return (
    <label className="grid gap-1 text-xs font-black uppercase tracking-wider text-slate-500">
      {label}{required ? ' *' : ''}
      <input
        value={value ?? ''}
        onChange={event => {
          const val = autoUppercase ? event.target.value.toUpperCase() : event.target.value;
          onChange(val);
        }}
        placeholder={placeholder}
        inputMode={inputMode}
        maxLength={maxLength}
        className={cn(
          "h-10 rounded-md border px-3 text-sm font-semibold normal-case tracking-normal text-slate-800 outline-none transition-all",
          error ? "border-red-400 focus:border-red-500 focus:ring-1 focus:ring-red-500 bg-red-50/20" : "border-slate-200 focus:border-[#12335f]"
        )}
      />
      {error && <span className="text-[11px] font-medium normal-case tracking-normal text-red-600">{error}</span>}
    </label>
  );
}

function SelectField({ label, value, onChange, options }: { label: string; value: any; onChange: (value: string) => void; options: string[] }) {
  return (
    <label className="grid gap-1 text-xs font-black uppercase tracking-wider text-slate-500">
      {label}
      <select value={value ?? ''} onChange={event => onChange(event.target.value)} className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold normal-case tracking-normal text-slate-800 outline-none focus:border-[#12335f]">
        {options.map(option => <option key={option} value={option}>{labelize(option)}</option>)}
      </select>
    </label>
  );
}

function CompanySelectField({ companies, value, onChange }: { companies: Company[]; value: any; onChange: (value: string) => void }) {
  return (
    <label className="grid gap-1 text-xs font-black uppercase tracking-wider text-slate-500">
      Company
      <select value={value ?? ''} onChange={event => onChange(event.target.value)} className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold normal-case tracking-normal text-slate-800 outline-none focus:border-[#12335f]">
        <option value="">No company</option>
        {companies.map(company => <option key={company.id} value={company.id}>{company.portalDisplayName || company.name}</option>)}
      </select>
    </label>
  );
}

function OrganizationSelectField({ organizations, value, onChange }: { organizations: Organization[]; value: any; onChange: (value: string) => void }) {
  return (
    <label className="grid gap-1 text-xs font-black uppercase tracking-wider text-slate-500">
      Organization
      <select value={value ?? ''} onChange={event => onChange(event.target.value)} className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold normal-case tracking-normal text-slate-800 outline-none focus:border-[#12335f]">
        <option value="">No organization</option>
        {organizations.map(org => <option key={org.id} value={org.id}>{org.organizationName}</option>)}
      </select>
    </label>
  );
}

function ToggleField({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex h-10 items-center justify-between rounded-md border border-slate-200 px-3 text-xs font-black uppercase tracking-wider text-slate-500">
      {label}
      <input type="checkbox" checked={value} onChange={event => onChange(event.target.checked)} className="h-4 w-4" />
    </label>
  );
}

function SafeActions({ onAction, label }: { onAction: (label: string) => void; label: string }) {
  return (
    <>
      <Button type="button" variant="outline" className="h-8 rounded-md px-2 text-[10px] font-black" onClick={() => toast.info(`Open detail view for ${label}.`)}>
        <Eye className="mr-1 h-3 w-3" />
        View
      </Button>
      <Button type="button" variant="outline" className="h-8 rounded-md px-2 text-[10px] font-black text-amber-700" onClick={() => onAction(`Suspend/archive ${label}`)}>
        <Archive className="mr-1 h-3 w-3" />
        Archive
      </Button>
    </>
  );
}

function SafetyNotice({ text = 'This action may affect historical records. Use archive, suspend, or restore so operational history is preserved.' }: { text?: string }) {
  return (
    <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold leading-5 text-amber-900">
      <AlertTriangle className="mr-2 inline h-4 w-4" />
      {text}
    </div>
  );
}

function CompanySelect({ companies, value, onChange }: { companies: Company[]; value: number | null; onChange: (id: number) => void }) {
  return (
    <select value={value || ''} onChange={event => onChange(Number(event.target.value))} className="h-10 min-w-64 rounded-md border border-slate-200 bg-white px-3 text-sm font-bold text-slate-700 outline-none focus:border-[#12335f]">
      {companies.map(company => <option key={company.id} value={company.id}>{company.portalDisplayName || company.name}</option>)}
    </select>
  );
}

const Detail = memo(function Detail({ label, value }: { label: string; value: unknown }) {
  return (
    <div>
      <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">{label}</p>
      <p title={formatCell(value)} className="mt-0.5 truncate text-sm font-bold text-slate-800">{formatCell(value)}</p>
    </div>
  );
});

const StatusLine = memo(function StatusLine({ label, ok }: { label: string; ok: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-md border border-slate-100 bg-slate-50 px-3 py-2">
      <span className="text-xs font-bold text-slate-700">{label}</span>
      <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-black uppercase tracking-wider', ok ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700')}>
        <CheckCircle2 className="h-3 w-3" />
        {ok ? 'Ready' : 'Review'}
      </span>
    </div>
  );
});

function SimpleList({ rows, primary, secondary, meta }: { rows: any[]; primary: string; secondary: string; meta: string }) {
  if (!rows.length) return <EmptyState />;
  return (
    <div className="divide-y divide-slate-100">
      {rows.map((row, index) => (
        <div key={row.id || index} className="flex items-center justify-between gap-3 py-3">
          <div>
            <p className="text-sm font-black text-slate-900">{formatCell(row[primary])}</p>
            <p className="text-xs font-semibold text-slate-500">{formatCell(row[secondary])}</p>
          </div>
          <p className="shrink-0 text-xs font-bold text-slate-400">{formatCell(row[meta])}</p>
        </div>
      ))}
    </div>
  );
}

function EmptyState() {
  return <div className="px-4 py-8 text-center text-sm font-bold text-slate-500">No records found for the current filters.</div>;
}

function ErrorState({ message }: { message: string }) {
  return <div className="rounded-md border border-red-100 bg-red-50 px-4 py-3 text-sm font-bold text-red-700">{message}</div>;
}

const endpoint = (path: string, params: Record<string, string | number | undefined>) => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value));
  }
  const value = query.toString();
  return value ? `${path}?${value}` : path;
};

const valueAt = (row: any, path: string) => path.split('.').reduce((value, key) => value?.[key], row);

const formatCell = (value: unknown) => {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) return value.slice(0, 10);
  if (typeof value === 'number') return Number.isFinite(value) ? value.toLocaleString('en-IN') : '-';
  if (value == null || value === '') return '-';
  if (typeof value === 'object') {
    const anyValue = value as any;
    return anyValue.organizationName || anyValue.name || anyValue.email || JSON.stringify(value);
  }
  return String(value).replace(/_/g, ' ');
};

const labelize = (value: string) => value.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\b\w/g, char => char.toUpperCase());

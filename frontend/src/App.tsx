'use client';
import React, { Suspense, lazy, useState, useLayoutEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useIsFetching } from '@tanstack/react-query';
import { useAuth } from './hooks/useAuth';
import { cn } from './lib/utils';
import { isShgUser } from './lib/shg';
import { getCookieValue } from './lib/auth';
import { resolveLegacyUrl } from './lib/routes';
import { useNetworkStatus } from './hooks/useNetworkStatus';
import { useUserRealtime } from './hooks/useUserRealtime';

// Eagerly imported (small, always-needed for initial routes).
import Login from './views/Login';
import ForgotPassword from './views/ForgotPassword';

// Lazy-loaded route components. Splitting these out shrinks the initial
// JS bundle dramatically (the App tree was ~500kB; without lazy, every page
// load shipped the entire portal). React.lazy + Suspense lets Next.js
// stream chunks per route so navigation only downloads what the user needs.
const MarketplaceProductList = lazy(() => import('./features/marketplace/pages/MarketplaceProductList'));
import MarketplaceHome from './features/marketplace/pages/MarketplaceHome';
const Dashboard = lazy(() => import('./views/Dashboard'));
const MarketplaceProductDetail = lazy(() => import('./features/marketplace/pages/MarketplaceProductDetail'));
const MarketplaceServiceDetail = lazy(() => import('./features/marketplace/pages/MarketplaceServiceDetail'));
const BuyerRequirementDetailsPage = lazy(() => import('./features/marketplace/pages/BuyerRequirementDetailsPage'));
const PurchaseOrders = lazy(() => import('./views/PurchaseOrders'));
const RepeatOrders = lazy(() => import('./views/RepeatOrders'));
const RateContractsPage = lazy(() => import('./features/rateContract/pages/RateContractsPage'));
const CataloguePage = lazy(() => import('./features/catalogue/pages/CataloguePage'));
const InvoiceRegisterPage = lazy(() => import('./features/invoices/pages/InvoiceRegisterPage'));
const PaymentHistoryPage = lazy(() => import('./features/payments/pages/PaymentHistoryPage'));

const GuestCartPage = lazy(() => import('./features/marketplace/pages/GuestCartPage'));
const SellerOnboarding = lazy(() => import('./views/SellerOnboarding'));
const BuyerOnboarding = lazy(() => import('./views/BuyerOnboarding'));
const AdminOnboarding = lazy(() => import('./views/AdminOnboarding'));
const AdminOperations = lazy(() => import('./views/AdminOperations'));
const SellerRegistrationFlow = lazy(() => import('./views/SellerRegistrationFlow'));
const BuyerRegistrationFlow = lazy(() => import('./views/BuyerRegistrationFlow'));
const ShgOnboarding = lazy(() => import('./views/ShgOnboarding'));
const ShgRegistrationFlow = lazy(() => import('./views/ShgRegistrationFlow'));
const RegisterSelection = lazy(() => import('./views/RegisterSelection'));
const BuyerProfile = lazy(() => import('./views/BuyerProfile'));
const Vendors = lazy(() => import('./views/Vendors'));
const ParcelTracking = lazy(() => import('./views/ParcelTracking'));
const DeliveryListPage = lazy(() => import('./features/delivery/pages/DeliveryListPage'));
const DeliveryDetailPage = lazy(() =>
  import('./features/delivery/pages/DeliveryDetailPage').then(m => ({ default: m.DeliveryDetailPage }))
);
const SellerSettings = lazy(() => import('./views/SellerSettings'));
const Profile = lazy(() => import('./views/Profile'));
const CatalogueFormPage = lazy(() => import('./features/catalogue/pages/CatalogueFormPage'));
const GenericFeaturePage = lazy(() => import('./features/shared/GenericFeaturePage'));
const EscrowPage = lazy(() => import('./features/escrow/pages/EscrowPage'));
const AdminRecordsPage = lazy(() => import('./features/admin/pages/AdminRecordsPage'));
const AdminCategoriesPage = lazy(() => import('./features/admin/pages/AdminCategoriesPage'));
const AdminCmsHubPage = lazy(() => import('./features/admin/pages/AdminCmsHubPage'));
const RatingsPage = lazy(() => import('./features/ratings/pages/RatingsPage'));
const ComplianceRulesPage = lazy(() => import('./features/compliance/pages/ComplianceRulesPage'));
const FraudAlertsPage = lazy(() => import('./features/fraudAlerts/pages/FraudAlertsPage'));
const DirectPurchasePage = lazy(() => import('./features/directPurchase/pages/DirectPurchasePage'));
const DirectCheckoutPage = lazy(() => import('./features/directPurchase/pages/DirectCheckoutPage'));
const AddressBookPage = lazy(() => import('./features/directPurchase/pages/AddressBookPage'));

const RbacPanel = lazy(() => import('./views/RbacPanel'));
const OrganizationManagement = lazy(() => import('./views/OrganizationManagement'));
const NotificationCenter = lazy(() => import('./views/NotificationCenter'));
const MISReports = lazy(() => import('./views/MISReports'));
const TeamManagementPage = lazy(() => import('./features/orgTeam/pages/TeamManagementPage'));
const AcceptInvitePage = lazy(() => import('./features/orgTeam/pages/AcceptInvitePage'));
const InviteSignupPage = lazy(() => import('./features/orgTeam/pages/InviteSignupPage'));
const CartPage = lazy(() => import('./features/cart/pages/CartPage'));
const CartApprovalPage = lazy(() => import('./features/cart/pages/CartApprovalPage'));
const ApprovalQueuePage = lazy(() => import('./features/approvals/pages/ApprovalQueuePage'));
const GrnListPage = lazy(() => import('./features/grn/pages/GrnListPage'));
const GrnDetailPage = lazy(() => import('./features/grn/pages/GrnDetailPage'));
const TenderEvaluationPage = lazy(() => import('./features/tenderEval/pages/TenderEvaluationPage'));
const SellerDeliveryManagementPage = lazy(() => import('./features/sellerDelivery/pages/SellerDeliveryManagementPage'));
const DisputesPage = lazy(() => import('./features/disputes/pages/DisputesPage'));
const MessagesPage = lazy(() => import('./features/messages/pages/MessagesPage'));
const SecuritySettingsPage = lazy(() => import('./features/settings/pages/SecuritySettingsPage'));
const NotificationPrefsPage = lazy(() => import('./features/settings/pages/NotificationPrefsPage'));
const AadhaarKycPage = lazy(() => import('./features/kyc/AadhaarKycPage'));
const RoleReportsPage = lazy(() => import('./features/reports/pages/RoleReportsPage'));
const CategoryVolumeAnalysisPage = lazy(() => import('./features/reports/pages/CategoryVolumeAnalysisPage'));
const DemandSupplyReportPage = lazy(() => import('./features/reports/pages/DemandSupplyReportPage'));
const ProcurementReportPage = lazy(() => import('./features/reports/pages/ProcurementReportPage'));
const PaymentsReportPage = lazy(() => import('./features/reports/pages/PaymentsReportPage'));
const SuppliersReportPage = lazy(() => import('./features/reports/pages/SuppliersReportPage'));
const VendorStorefrontPage = lazy(() => import('./features/vendors/pages/VendorStorefrontPage'));
const MarketplaceSellerStore = lazy(() => import('./features/marketplace/pages/MarketplaceSellerStore'));
const PublicBuyerRequirements = lazy(() => import('./views/PublicBuyerRequirements'));
const MarketplaceSellersPage = lazy(() => import('./features/marketplace/pages/MarketplaceSellersPage'));
const MarketplaceBuyersPage = lazy(() => import('./features/marketplace/pages/MarketplaceBuyersPage'));
const AuctionLivePage = lazy(() => import('./features/auctions/pages/AuctionLivePage'));
const GlobalSearch = lazy(() => import('./features/search/GlobalSearch'));
const PortalDocumentation = lazy(() => import('./views/PortalDocumentation'));
const HelpPage = lazy(() => import('./views/HelpPage'));
const MasterAdminPage = lazy(() => import('./features/masterAdmin/pages/MasterAdminPage'));
const BidsListingPage = lazy(() => import('./features/procurementBid/pages/BidsListingPage'));
const BidDetailsPage = lazy(() => import('./features/procurementBid/pages/BidDetailsPage'));
const BidParticipationPage = lazy(() => import('./features/procurementBid/pages/BidParticipationPage'));
const BidResultsPage = lazy(() => import('./features/procurementBid/pages/BidResultsPage'));
const BidComparisonPage = lazy(() => import('./features/procurementBid/pages/BidComparisonPage'));

const ReverseAuctionCreatePage = lazy(() => import('./features/reverseAuctions/pages/ReverseAuctionCreatePage'));
const ReverseAuctionDetailPage = lazy(() => import('./features/reverseAuctions/pages/ReverseAuctionDetailPage'));
const ReverseAuctionLivePage = lazy(() => import('./features/reverseAuctions/pages/ReverseAuctionLivePage'));
const AuctionResultPage = lazy(() => import('./features/reverseAuctions/pages/AuctionResultPage'));
const MarketplaceComparePage = lazy(() => import('./features/marketplace/pages/MarketplaceComparePage'));
const MarketplaceBenefitsPage = lazy(() => import('./features/marketplace/pages/MarketplaceBenefitsPage'));
const SavedSuppliersPage = lazy(() => import('./features/marketplace/pages/SavedSuppliersPage'));
const PublicInfoPage = lazy(() => import('./features/marketplace/pages/PublicInfoPage'));
const AdminBannerManagementPage = lazy(() => import('./features/banners/pages/AdminBannerManagementPage'));
const MonthlyRankingsAdminPage = lazy(() => import('./features/banners/pages/MonthlyRankingsAdminPage'));
const OrganizationBannerEligibilityPage = lazy(() => import('./features/banners/pages/OrganizationBannerEligibilityPage'));
const AdminMarketplaceHomeSectionsPage = lazy(() => import('./features/marketplace/pages/AdminMarketplaceHomeSectionsPage'));
const CreateProcurementPage = lazy(() => import('./features/procurementWizard/pages/CreateProcurementPage'));
const ProcurementDraftsPage = lazy(() => import('./features/procurementWizard/pages/ProcurementDraftsPage'));
// LEGACY: CreateBidPage import removed — /buyer/create-bid now shows LegacyNoticePage.
// The old bidCreationWizardV2 files are preserved but no longer routed.
const BuyerProcurementHub = lazy(() => import('./features/procurement/pages/BuyerProcurementHub'));
const MyProcurementsPage = lazy(() => import('./features/procurement/pages/MyProcurementsPage'));
const ProcurementCheckoutPage = lazy(() => import('./features/procurementCheckoutV2/pages/ProcurementCheckoutPage'));
const SellerOpportunitiesPage = lazy(() => import('./features/sellerOpportunities/pages/SellerOpportunitiesPage'));
const SellerBidsPage = lazy(() => import('./features/procurementBid/pages/SellerBidsPage'));
const SellerEventListPage = lazy(() => import('./features/sellerOpportunities/pages/SellerEventListPage'));
const SellerEventDetailPage = lazy(() => import('./features/sellerOpportunities/pages/SellerEventDetailPage'));
const TenderDetailPage = lazy(() => import('./features/tenders/pages/TenderDetailPage'));
const RfqDetailPage = lazy(() => import('./features/rfq/pages/RfqDetailPage'));
const RfpDetailPage = lazy(() => import('./features/rfq/pages/RfpDetailPage'));
const OpenTenderDetailPage = lazy(() => import('./features/rfq/pages/OpenTenderDetailPage'));
const LimitedTenderDetailPage = lazy(() => import('./features/rfq/pages/LimitedTenderDetailPage'));
const SubmitQuotationPage = lazy(() => import('./features/rfq/pages/SubmitQuotationPage'));
const InviteLoginPopup = lazy(() => import('./features/notifications/InviteLoginPopup'));
const AdminCategoryAlertPopup = lazy(() => import('./features/notifications/AdminCategoryAlertPopup'));
const SellerAwardPoAlertPopup = lazy(() => import('./features/notifications/SellerAwardPoAlertPopup'));
const TargetedNoticePopup = lazy(() => import('./features/notifications/TargetedNoticePopup'));
const BuyerRequirementListPage = lazy(() => import('./features/marketplace/pages/BuyerRequirementListPage'));

import Sidebar, { Header } from './components/layout/Navbar';
import { MarketplaceHeader } from './features/marketplace/components/MarketplaceHeader';
import { GlobalCartConflictModal } from './features/marketplace/components/GlobalCartConflictModal';
import { OrgApprovalBanner } from './components/OrgApprovalBanner';
import PremiumLoader from './components/PremiumLoader';
import { NavigationProgressBar } from './components/ui/NavigationProgressBar';
import { SubUserActivationGate } from './features/auth/components/SubUserActivationGate';
import { PageTableSkeleton, ProfileSkeleton, BuyerProfileSkeleton, FormSectionSkeleton, StorefrontSkeleton, GridCardSkeleton, GrnDetailSkeleton } from './components/ui/skeleton';

function PageMountReporter({ onMount, routeKey }: { onMount: () => void; routeKey: string }) {
  React.useEffect(() => {
    let animId1: number;
    let animId2: number;
    let timeoutId: NodeJS.Timeout;

    const notifyReady = () => {
      animId1 = requestAnimationFrame(() => {
        animId2 = requestAnimationFrame(() => {
          onMount();
        });
      });
    };

    if (typeof document !== 'undefined' && document.readyState !== 'complete') {
      const handleLoad = () => {
        notifyReady();
      };
      window.addEventListener('load', handleLoad, { once: true });
      timeoutId = setTimeout(notifyReady, 1200);
      return () => {
        window.removeEventListener('load', handleLoad);
        clearTimeout(timeoutId);
        if (animId1) cancelAnimationFrame(animId1);
        if (animId2) cancelAnimationFrame(animId2);
      };
    } else {
      notifyReady();
      return () => {
        if (animId1) cancelAnimationFrame(animId1);
        if (animId2) cancelAnimationFrame(animId2);
      };
    }
  }, [onMount, routeKey]);

  return null;
}

/**
 * Route-aware skeleton fallback for lazy-loaded routes. Matches the destination
 * layout (table register, profile, wizard, storefront) so navigation feels seamless
 * and eliminates the jarring 2-stage skeleton transition.
 */
function RouteFallback() {
  const pathname = usePathname() || '';

  if (pathname.match(/^\/grn\/\d+$/)) {
    return <GrnDetailSkeleton />;
  }

  if (pathname === '/buyer/profile') {
    return <BuyerProfileSkeleton />;
  }

  if (pathname.includes('/profile')) {
    return <ProfileSkeleton />;
  }

  if (pathname.startsWith('/marketplace/sellers/') || pathname.startsWith('/vendors/')) {
    return (
      <div className="mx-auto max-w-[1560px] p-4 sm:p-6 pb-16 animate-in fade-in duration-150">
        <StorefrontSkeleton />
      </div>
    );
  }

  if (pathname.includes('/vendors') || pathname.includes('/sellers')) {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto animate-in fade-in duration-150">
        <GridCardSkeleton count={6} />
      </div>
    );
  }

  if (
    pathname.includes('/create') ||
    pathname.includes('/wizard') ||
    pathname.includes('/register') ||
    pathname.includes('/new') ||
    pathname.includes('/edit')
  ) {
    return (
      <div className="space-y-6 max-w-5xl mx-auto p-4 sm:p-6 animate-in fade-in duration-150">
        <div className="h-8 w-64 bg-slate-200/70 rounded-xl" />
        <FormSectionSkeleton fields={6} />
      </div>
    );
  }

  // Standard Table / Register / Dashboard view (Orders, Invoices, Delivery, Escrow, Procurements, Rbac, Admin)
  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      <PageTableSkeleton kpiCount={4} />
    </div>
  );
}

export const routeLoaders: Record<string, () => Promise<unknown>> = {
  '/dashboard': () => import('./views/Dashboard'),
  '/shg/dashboard': () => import('./views/Dashboard'),
  '/master-admin': () => import('./features/masterAdmin/pages/MasterAdminPage'),
  '/orders': () => import('./views/PurchaseOrders'),
  '/repeat-orders': () => import('./views/RepeatOrders'),
  '/buyer/my-procurements': () => import('./features/procurement/pages/MyProcurementsPage'),
  '/buyer/procurement/create': () => import('./features/procurementWizard/pages/CreateProcurementPage'),
  '/buyer/procurement/drafts': () => import('./features/procurementWizard/pages/ProcurementDraftsPage'),
  '/buyer/procurement/hub': () => import('./features/procurement/pages/BuyerProcurementHub'),
  '/seller/invoices': () => import('./features/invoices/pages/InvoiceRegisterPage'),
  '/buyer/invoices': () => import('./features/invoices/pages/InvoiceRegisterPage'),
  '/invoices': () => import('./features/invoices/pages/InvoiceRegisterPage'),
  '/delivery': () => import('./features/delivery/pages/DeliveryListPage'),
  '/escrow': () => import('./features/escrow/pages/EscrowPage'),
  '/buyer/vendors': () => import('./views/Vendors'),
  '/vendors': () => import('./views/Vendors'),
  '/profile': () => import('./views/Profile'),
  '/buyer/profile': () => import('./views/BuyerProfile'),
  '/seller/catalogue': () => import('./features/catalogue/pages/CatalogueFormPage'),
  '/admin/onboarding': () => import('./views/AdminOnboarding'),
  '/admin/rbac': () => import('./views/RbacPanel'),
  '/admin/records': () => import('./features/admin/pages/AdminRecordsPage'),
  '/admin/reports': () => import('./views/MISReports'),
  '/admin/reports/demand-supply': () => import('./features/reports/pages/DemandSupplyReportPage'),
  '/messages': () => import('./features/messages/pages/MessagesPage'),
  '/org/team': () => import('./features/orgTeam/pages/TeamManagementPage'),
  '/approvals': () => import('./features/approvals/pages/ApprovalQueuePage'),
  '/buyer/procurement/approvals': () => import('./features/approvals/pages/ApprovalQueuePage'),
  '/cart/approvals': () => import('./features/cart/pages/CartApprovalPage'),
  '/help': () => import('./views/HelpPage'),
  '/user-guide': () => import('./views/PortalDocumentation'),
};

export const preloadRoute = (path: string) => {
  if (typeof window === 'undefined') return;
  const cleanPath = path.split('?')[0];
  const loader = routeLoaders[cleanPath];
  if (loader) {
    loader().catch(() => undefined);
  }
};

const scheduleIdle = (callback: () => void, timeout = 2500) => {
  if (typeof window === 'undefined') return () => undefined;
  const idleWindow = window as Window & typeof globalThis & {
    requestIdleCallback?: (callback: () => void, options?: { timeout?: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };
  const id = idleWindow.requestIdleCallback
    ? idleWindow.requestIdleCallback(callback, { timeout })
    : window.setTimeout(callback, Math.min(timeout, 800));

  return () => {
    if (idleWindow.cancelIdleCallback && typeof id === 'number') {
      idleWindow.cancelIdleCallback(id);
      return;
    }
    window.clearTimeout(id as number);
  };
};

const shouldRunBackgroundPreload = () => {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & {
    connection?: {
      saveData?: boolean;
      effectiveType?: string;
    };
  };
  if (nav.connection?.saveData) return false;
  if (nav.connection?.effectiveType && /(^2g$|slow-2g)/i.test(nav.connection.effectiveType)) return false;
  return true;
};

const preloadInBatches = (loaders: ReadonlyArray<() => Promise<unknown>>) => {
  let cancelled = false;
  const run = (index: number) => {
    if (cancelled || index >= loaders.length) return;
    loaders[index]()
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) window.setTimeout(() => run(index + 1), 180);
      });
  };
  run(0);
  return () => {
    cancelled = true;
  };
};

const rolePreloaders = {
  shg: [
    () => import('./views/ShgOnboarding'),
    () => import('./features/payments/pages/PaymentHistoryPage'),
    () => import('./views/PurchaseOrders'),
  ],
  buyer: [
    () => import('./views/PurchaseOrders'),
    () => import('./features/invoices/pages/InvoiceRegisterPage'),
    () => import('./features/procurement/pages/MyProcurementsPage'),
    () => import('./views/RepeatOrders'),
    () => import('./features/delivery/pages/DeliveryListPage'),
    () => import('./features/procurementWizard/pages/CreateProcurementPage'),
    () => import('./features/approvals/pages/ApprovalQueuePage'),
    () => import('./features/cart/pages/CartApprovalPage'),
  ],
  seller: [
    () => import('./views/PurchaseOrders'),
    () => import('./features/invoices/pages/InvoiceRegisterPage'),
    () => import('./features/delivery/pages/DeliveryListPage'),
    () => import('./features/escrow/pages/EscrowPage'),
    () => import('./features/sellerOpportunities/pages/SellerOpportunitiesPage'),
    () => import('./features/procurementBid/pages/BidsListingPage'),
  ],
  admin: [
    () => import('./views/AdminOnboarding'),
    () => import('./features/admin/pages/AdminRecordsPage'),
    () => import('./views/OrganizationManagement'),
    () => import('./views/RbacPanel'),
    () => import('./features/messages/pages/MessagesPage'),
  ],
} as const;


const roleOk = (role?: string, allowed?: string[]) => {
  if (!allowed) return true;
  if (role === 'master_admin' && allowed.includes('admin')) return true;
  // SHGs participate in procurement as suppliers. Treat the dedicated SHG
  // account type as seller-compatible while retaining SHG-only routes.
  if (role === 'shg' && allowed.includes('seller')) return true;
  return Boolean(role && allowed.includes(role));
};

const publicInfoRoutes = [
  '/contact-us',
  '/feedback',
  '/grievance',
  '/sitemap',
  '/faqs',
  '/faq',
  '/terms-of-use',
  '/terms-and-conditions',
  '/website-policies',
  '/privacy-policy',
  '/screen-reader-access',
  '/screen-reader',
  '/website-monitoring',
  '/contingency-plan',
  '/vendor-verification-policy',
  '/verification-policy',
  '/order-placement-policy',
  '/procurement-policy',
  '/refund-cancellation-policy',
  '/cancellation-policy',
  '/supplier-agreement',
  '/registration-agreement',
  '/data-sharing-consent',
  '/consent-policy',
  '/copyright',
  '/copyrights',
  '/copyright-policy',
  '/hyperlinks',
  '/hyperlinking-policy',
  '/disclaimer',
  '/caution-notice',
  '/caution-notices',
];

const isPublicRoute = (route: string) => {
  const publicPaths = [
    '/',
    '/login',
    '/shg/login',
    '/forgot-password',
    '/register',
    '/seller/register',
    '/buyer/register',
    '/hershg/register',
    '/invite/accept',
    '/invite/signup',
    '/cart',
    '/help',
    '/user-guide',
    '/marketplace/products',
    '/marketplace/services',
    '/marketplace/sellers',
    '/marketplace/cart',
    '/marketplace/compare',
    '/marketplace/benefits',
    '/marketplace/benifits',
    '/benefits',
    '/benifits',
    '/bids',
    '/tenders',
  ];

  if (publicPaths.includes(route)) return true;
  if (publicInfoRoutes.includes(route)) return true;
  if (route.startsWith('/marketplace')) return true;
  if (/^\/bids\/[^/]+$/.test(route)) return true;
  if (route.startsWith('/tenders')) return true;
  if (/^\/vendors\/-?\d+$/.test(route) || /^\/sellers\/-?\d+$/.test(route) || /^\/seller\/-?\d+$/.test(route)) return true;
  if (/^\/buyer-requirements\/-?\d+$/.test(route)) return true;
  return false;
};

/**
 * Imperative redirect component. Guards against firing when we're already on
 * the target path (which can happen in dev under React Strict Mode when
 * effects run twice) and uses replace so the back button isn't poisoned.
 */
function Redirect({ to }: { to: string }) {
  const router = useRouter();
  const currentPath = usePathname();

  React.useEffect(() => {
    if (currentPath === to) return;
    router.replace(to);
  }, [router, to, currentPath]);

  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#0b2447] border-t-transparent" />
    </div>
  );
}

import { usePermissions } from './hooks/useOrgRole';

function PermissionRouteGuard({
  permission,
  children
}: {
  permission: string;
  children: React.ReactNode;
}) {
  const { hasPermission, loading } = usePermissions();
  const { user } = useAuth();
  const router = useRouter();

  if (loading) return <RouteFallback />;

  // Fundamental modules like purchase orders must never be blocked for valid enterprise buyers and sellers
  if (permission === 'purchase_order.view' && ['seller', 'buyer', 'shg', 'admin', 'master_admin'].includes(user?.role || '')) {
    return <>{children}</>;
  }

  if (!hasPermission(permission)) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md border border-slate-200 bg-white rounded-2xl p-8 shadow-sm space-y-6">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <svg className="h-7 w-7 text-rose-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-black text-slate-900 tracking-tight">Access Restricted</h2>
            <p className="text-sm font-semibold leading-relaxed text-slate-500">
              You do not have permission to view or manage this section ({permission}). Contact your organization administrator for access.
            </p>
          </div>
          <div className="flex flex-col gap-2.5">
            <button onClick={() => router.push('/dashboard')} className="w-full bg-[#12335f] hover:bg-[#0e2c53] text-white font-black h-11 uppercase text-[10px] tracking-widest rounded-lg shadow-sm transition">
              Go to Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

function LegacyNoticePage({ title, target = '/buyer/procurement/create' }: { title: string; target?: string }) {
  const router = useRouter();
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center p-6 text-center">
      <div className="max-w-md border border-slate-200 bg-white rounded-2xl p-8 shadow-sm space-y-6">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-600">
          <svg className="h-7 w-7 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-black text-slate-900 tracking-tight">Unified Sourcing Upgrade</h2>
          <p className="text-sm font-semibold leading-relaxed text-slate-500">
            The legacy "{title}" creation flow has been retired and upgraded to the unified, guided Create Procurement wizard.
          </p>
        </div>
        <div className="flex flex-col gap-2.5">
          <button onClick={() => router.push(target)} className="w-full bg-[#12335f] hover:bg-[#0e2c53] text-white font-black h-11 uppercase text-[10px] tracking-widest rounded-lg shadow-sm transition">
            Open Create Procurement
          </button>
          <button onClick={() => router.push('/buyer/my-procurements')} className="w-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-black h-11 uppercase text-[10px] tracking-widest rounded-lg transition">
            Go to My Procurements
          </button>
        </div>
      </div>
    </div>
  );
}

let globalInitialLoadComplete = false;
let globalSidebarCollapsed: boolean | null = null;

export default function App({
  serverInitialLoadComplete = false,
  initialSidebarCollapsed = false
}: {
  serverInitialLoadComplete?: boolean;
  initialSidebarCollapsed?: boolean;
}) {
  const { user, token, loading, isLoggingIn, isLoggingOut, setIsLoggingIn, setIsLoggingOut } = useAuth();
  useUserRealtime(user?.id);
  const network = useNetworkStatus();
  const router = useRouter();
  const pathname = usePathname() || '/';
  const [initialLoadComplete, setInitialLoadComplete] = useState(() => {
    return serverInitialLoadComplete || globalInitialLoadComplete;
  });

  const completeInitialLoad = () => {
    globalInitialLoadComplete = true;
    setInitialLoadComplete(true);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('jsg_initial_load', 'true');
      document.cookie = "jsg_initial_load=true; path=/";
    }
  };
  const [isPageMounted, setIsPageMounted] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    if (globalSidebarCollapsed !== null) {
      return globalSidebarCollapsed;
    }
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('isSidebarCollapsed');
        if (saved !== null) {
          const parsed = JSON.parse(saved);
          globalSidebarCollapsed = Boolean(parsed);
          return Boolean(parsed);
        }
        const cookieMatch = document.cookie.match(/(?:^|; )isSidebarCollapsed=([^;]*)/);
        if (cookieMatch) {
          const val = cookieMatch[1] === 'true';
          globalSidebarCollapsed = val;
          return val;
        }
      } catch {}
    }
    globalSidebarCollapsed = initialSidebarCollapsed;
    return initialSidebarCollapsed;
  });
  const [isSidebarHovered, setIsSidebarHovered] = useState(false);
  const isEffectivelyCollapsed = isSidebarCollapsed && !isSidebarHovered;

  const isFetchingQueries = useIsFetching();
  const [safetyTimeoutPassed, setSafetyTimeoutPassed] = useState(false);

  // Safety fallback so that long-lived background polls or network errors never permanently block the page
  React.useEffect(() => {
    setSafetyTimeoutPassed(false);
    const timer = setTimeout(() => {
      setSafetyTimeoutPassed(true);
    }, 1200);
    return () => clearTimeout(timer);
  }, [pathname, isLoggingIn, isLoggingOut]);

  // Track page mounting on pathname and auth transition changes
  React.useEffect(() => {
    setIsPageMounted(false);
  }, [pathname, isLoggingIn, isLoggingOut]);

  const handlePageMount = React.useCallback(() => {
    setIsPageMounted(true);
  }, []);

  const isPublicLanding = pathname === '/' || pathname === '/marketplace';
  const isDataSettled = isFetchingQueries === 0 || safetyTimeoutPassed;
  const isInitialReady = isPublicLanding || (!loading && isDataSettled) || safetyTimeoutPassed;
  const isAuthTransitionReady = isPageMounted && (!loading || safetyTimeoutPassed);
  const isLogoutReady = isPageMounted || safetyTimeoutPassed;

  const [hasCookie, setHasCookie] = useState(() => {
    if (typeof document === 'undefined') return false;
    return Boolean(getCookieValue('csrfToken'));
  });

  React.useEffect(() => {
    setHasCookie(Boolean(getCookieValue('csrfToken')));
  }, [loading, user]);

  React.useEffect(() => {
    const saved = localStorage.getItem('isSidebarCollapsed');
    if (saved !== null) {
      try {
        const parsed = JSON.parse(saved);
        globalSidebarCollapsed = Boolean(parsed);
        setIsSidebarCollapsed(Boolean(parsed));
      } catch {}
    }
  }, []);

  const toggleSidebarCollapse = () => {
    setIsSidebarCollapsed(prev => {
      const newValue = !prev;
      globalSidebarCollapsed = newValue;
      try {
        localStorage.setItem('isSidebarCollapsed', JSON.stringify(newValue));
        document.cookie = `isSidebarCollapsed=${newValue}; path=/; max-age=31536000; SameSite=Lax`;
      } catch {}
      return newValue;
    });
  };

  React.useEffect(() => {
    const handleWheel = () => {
      const activeEl = document.activeElement;
      if (activeEl instanceof HTMLInputElement && activeEl.type === 'number') {
        activeEl.blur();
      }
    };
    window.addEventListener('wheel', handleWheel, { passive: true });
    return () => window.removeEventListener('wheel', handleWheel);
  }, []);

  React.useEffect(() => {
    setHasCookie(Boolean(getCookieValue('csrfToken')));
  }, [loading, user]);

  React.useEffect(() => {
    if (initialLoadComplete && !loading && !user && !isLoggingOut) {
      if (pathname === '/onboarding/kyc') {
        const savedRedirect = localStorage.getItem('preRegisterKycRedirectPath');
        if (savedRedirect) {
          const search = window.location.search;
          router.replace(`${savedRedirect}${search}`);
          return;
        }
      }
      if (!isPublicRoute(pathname)) {
        const returnUrl = encodeURIComponent(pathname);
        router.replace(`/login?returnUrl=${returnUrl}`);
      }
    }
  }, [initialLoadComplete, loading, user, isLoggingOut, pathname, router]);

  // Detect session marker cookie after backend sets HttpOnly auth cookies.
  const cookieStampedRef = React.useRef(false);
  React.useEffect(() => {
    if (!initialLoadComplete || loading) return;
    if (pathname === '/' && user) {
      if (getCookieValue('csrfToken')) {
        cookieStampedRef.current = true;
        setHasCookie(true);
      }
    }
  }, [initialLoadComplete, loading, user, pathname]);

  // Background preloading of high-probability lazy-loaded dashboard pages after login.
  React.useEffect(() => {
    if (!initialLoadComplete || !user) return;
    const loaders = isShgUser(user)
      ? rolePreloaders.shg
      : user.role === 'buyer'
        ? rolePreloaders.buyer
        : user.role === 'seller'
          ? rolePreloaders.seller
          : user.role === 'admin'
            ? rolePreloaders.admin
            : [];

    let cancelBatches = () => { };
    const cancelIdle = scheduleIdle(() => {
      if (!shouldRunBackgroundPreload()) return;
      cancelBatches = preloadInBatches(loaders);
    }, 4500);
    return () => {
      cancelIdle();
      cancelBatches();
    };
  }, [initialLoadComplete, user]);



  const renderRoute = () => {
    const isCurrentShg = isShgUser(user);
    const authenticatedHome = user?.role === 'master_admin' ? '/master-admin' : isCurrentShg ? '/shg/dashboard' : '/dashboard';

    // When logging out, immediately render the Home page
    if (isLoggingOut) {
      return <MarketplaceHome />;
    }

    // Show RouteFallback skeleton for non-public routes while auth loading is in progress
    if (loading) {
      const authRoutes = ['/', '/login', '/shg/login', '/forgot-password', '/register', '/seller/register', '/buyer/register', '/hershg/register', '/invite/accept', '/invite/signup'];
      const skipLoader = authRoutes.includes(pathname) || pathname.startsWith('/marketplace') || pathname.startsWith('/bids') || pathname.startsWith('/tenders') || pathname === '/help' || pathname === '/user-guide' || publicInfoRoutes.includes(pathname);
      if (!skipLoader) {
        return <RouteFallback />;
      }
    }
    const searchParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
    const legacyRedirect = resolveLegacyUrl(pathname, searchParams);
    if (legacyRedirect) {
      return <Redirect to={legacyRedirect.to} />;
    }

    const isAuthedUser = Boolean(user && (hasCookie || token || (typeof window !== 'undefined' && localStorage.getItem('token'))));
    if (pathname === '/') return isAuthedUser ? <Redirect to={authenticatedHome} /> : <MarketplaceHome />;
    if (pathname === '/login') return isAuthedUser ? <Redirect to={authenticatedHome} /> : <Login />;
    if (pathname === '/shg/login') return <Redirect to="/login" />;
    if (pathname === '/forgot-password') return isAuthedUser ? <Redirect to={authenticatedHome} /> : <ForgotPassword />;
    if (pathname === '/register') return <RegisterSelection />;
    if (pathname === '/seller/register') return <SellerRegistrationFlow />;
    if (pathname === '/buyer/register') return <BuyerRegistrationFlow />;
    if (pathname === '/hershg/register') return <ShgRegistrationFlow />;
    if (pathname === '/admin/register') return <Redirect to="/login" />;
    // Invite routes must be reachable WITHOUT an authenticated session: a brand
    // new invitee has no account yet. AcceptInvitePage decides whether to log
    // in, sign up, or auto-accept; InviteSignupPage creates the account.
    if (pathname === '/invite/accept') return <AcceptInvitePage />;
    if (pathname === '/invite/signup') return <InviteSignupPage />;
    if (pathname === '/help') return <HelpPage />;
    if (pathname === '/user-guide') return <PortalDocumentation />;
    if (publicInfoRoutes.includes(pathname)) return <PublicInfoPage />;

    // Route-level defence in depth. The backend remains authoritative, but a
    // user must not be able to render another role's page by editing the URL.
    if (!user && !loading && !isPublicRoute(pathname)) {
      return <Redirect to={`/login?returnUrl=${encodeURIComponent(pathname)}`} />;
    }
    if (user) {
      // Reverse auction URLs: automatically cross-redirect users to their authorized role prefix instead of bouncing them
      if (user.role === 'buyer' && /^\/seller\/procurement\/reverse-auction\//i.test(pathname)) {
        return <Redirect to={pathname.replace(/^\/seller\//i, '/buyer/')} />;
      }
      if (['seller', 'shg'].includes(user.role) && /^\/buyer\/procurement\/reverse-auction\//i.test(pathname)) {
        return <Redirect to={pathname.replace(/^\/buyer\//i, '/seller/')} />;
      }
      if (user.role === 'admin' && /^\/(?:buyer|seller|shg)\/procurement\/reverse-auction\//i.test(pathname)) {
        return <Redirect to={pathname.replace(/^\/(?:buyer|seller|shg)\//i, '/admin/')} />;
      }

      const isMasterAdminAllowedAdminRoute =
        user.role === 'master_admin' && (
          pathname === '/admin/disputes' ||
          pathname.startsWith('/admin/disputes/') ||
          pathname === '/admin/reports' ||
          pathname.startsWith('/admin/reports/') ||
          pathname.startsWith('/admin/analytics/')
        );
      const roleRestricted =
        (pathname.startsWith('/master-admin') && user.role !== 'master_admin') ||
        (pathname.startsWith('/admin') && user.role !== 'admin' && !isMasterAdminAllowedAdminRoute) ||
        (pathname.startsWith('/buyer/') && user.role !== 'buyer') ||
        (pathname.startsWith('/seller/') && !['seller', 'shg'].includes(user.role)) ||
        (pathname.startsWith('/shg/') && !isCurrentShg);
      if (roleRestricted) return <Redirect to={authenticatedHome} />;
    }
    // Public marketplace routes (accessible without login)
    if (pathname === '/marketplace/categories') return <Redirect to="/marketplace/products" />;
    if (pathname === '/marketplace/products') return <MarketplaceProductList />;
    if (pathname === '/marketplace/services') return <MarketplaceProductList />;
    if (pathname === '/marketplace/sellers') return <MarketplaceSellersPage />;
    if (pathname === '/marketplace/buyers') return <MarketplaceBuyersPage />;
    if (pathname === '/marketplace/cart') return <GuestCartPage />;
    if (pathname === '/marketplace/requirements') return <BuyerRequirementListPage />;
    
    if (pathname === '/marketplace/compare') return <MarketplaceComparePage />;
    if (pathname === '/marketplace/benefits' || pathname === '/marketplace/benifits' || pathname === '/benefits' || pathname === '/benifits') return <MarketplaceBenefitsPage />;
    
    if (pathname === '/bids') return <Redirect to="/marketplace" />;
    if (pathname === '/tenders') return <TenderDetailPage />;
    
    if (/^\/bids\/[^/]+\/participate\/?$/i.test(pathname)) {
      if (user && !['seller', 'shg'].includes(String(user.role).toLowerCase())) {
        const bidId = pathname.split('/')[2];
        return <Redirect to={`/bids/${bidId}`} />;
      }
      return <SubmitQuotationPage />;
    }
    if (/^\/bids\/[^/]+\/results$/.test(pathname)) return <BidResultsPage />;
    if (/^\/bids\/[^/]+\/compare$/.test(pathname)) return <BidComparisonPage />;
    if (/^\/bids\/[^/]+$/.test(pathname)) {
      return <BidDetailsPage />;
    }


    if (/^\/marketplace\/products\/-?\d+$/.test(pathname)) return <MarketplaceProductDetail />;
    if (/^\/marketplace\/services\/-?\d+$/.test(pathname)) return <MarketplaceServiceDetail />;
    {
      const reqDetailMatch = pathname.match(/^\/marketplace\/requirements\/([^/]+)$/);
      if (reqDetailMatch) {
        const rawReqId = reqDetailMatch[1];
        return <Redirect to={`/bids/${rawReqId}`} />;
      }
    }

    // Public seller/vendor store — accessible to everyone
    if (/^\/vendors\/-?\d+$/.test(pathname) || /^\/sellers\/-?\d+$/.test(pathname) || /^\/seller\/-?\d+$/.test(pathname) || /^\/marketplace\/sellers\/-?\d+$/.test(pathname) || /^\/marketplace\/vendors\/-?\d+$/.test(pathname)) return <MarketplaceSellerStore />;
    {
      const buyerRequirementsMatch = pathname.match(/^\/buyer-requirements\/(-?\d+)$/);
      if (buyerRequirementsMatch) {
        const buyerId = Number(buyerRequirementsMatch[1]);
        if (Number.isFinite(buyerId)) return <PublicBuyerRequirements buyerId={buyerId} />;
      }
    }

    {
      const legacyRespondMatch = pathname.match(/^\/(?:seller|shg|buyer|admin)\/(?:procurement|opportunities)\/[^/]+\/([^/]+)\/(?:respond|submit-quote|submit-quotation)$/i);
      if (legacyRespondMatch) {
        return <Redirect to={`/bids/${encodeURIComponent(legacyRespondMatch[1])}/participate`} />;
      }
    }

    // ── URL Normalization: redirect reverse auction URLs with spaces or %20 to canonical hyphenated slug ──
    {
      const spaceAuctionMatch = pathname.match(/^\/(seller|shg|buyer|admin)\/procurement\/(?:reverse(?:%20|\s+|_)+auction)\/([^/]+)(\/(?:live|results?))?\/?$/i);
      if (spaceAuctionMatch) {
        const [, role, rawId, subPath] = spaceAuctionMatch;
        return <Redirect to={`/${role.toLowerCase()}/procurement/reverse-auction/${rawId}${subPath || ''}`} />;
      }
    }

    // ── Canonical procurement detail routes: redirect legacy /{role}/procurement/{type}/{id} → /bids/{id}?type={type} ──
    {
      const procDetailMatch = pathname.match(/^\/(seller|shg|buyer|admin)\/procurement\/(rfq|rfp|(?:open[-_]tenders?)|(?:limited[-_]tenders?)|(?:rate[-_]contracts?)|(?:reverse[-_]auctions?)|tenders?)\/([^/]+)\/?$/i);
      if (procDetailMatch) {
        const [, , rawTypeSlug, rawId] = procDetailMatch;
        const typeSlug = rawTypeSlug.toLowerCase().replace(/_/g, '-').replace(/s$/, '');
        const id = decodeURIComponent(rawId);
        if (id.toLowerCase() === 'new' || id.toLowerCase() === 'create') {
          const methodParam = typeSlug ? `?method=${typeSlug.toUpperCase()}` : '';
          return <Redirect to={`/buyer/procurement/create${methodParam}`} />;
        }
        if (typeSlug === 'reverse-auction') {
          if (id) return <ReverseAuctionDetailPage id={id} />;
        } else {
          const methodType = typeSlug === 'rfp' ? 'RFP'
            : typeSlug === 'rfq' ? 'RFQ'
            : typeSlug === 'rate-contract' ? 'RATE_CONTRACT'
            : typeSlug === 'limited-tender' ? 'LIMITED_TENDER'
            : 'OPEN_TENDER';
          const queryParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
          if (!queryParams.has('type')) {
            queryParams.set('type', methodType);
          }
          const qs = queryParams.toString();
          return <Redirect to={`/bids/${encodeURIComponent(id)}${qs ? `?${qs}` : ''}`} />;
        }
      }
      const procAuctionLiveMatch = pathname.match(/^\/(seller|shg|buyer|admin)\/procurement\/reverse[-_]auctions?\/([^/]+)\/live\/?$/i);
      if (procAuctionLiveMatch) {
        const id = decodeURIComponent(procAuctionLiveMatch[2]);
        if (id) return <ReverseAuctionLivePage id={id} />;
      }
      const procAuctionResultMatch = pathname.match(/^\/(seller|shg|buyer|admin)\/procurement\/reverse[-_]auctions?\/([^/]+)\/results?\/?$/i);
      if (procAuctionResultMatch) {
        const id = decodeURIComponent(procAuctionResultMatch[2]);
        if (id) return <AuctionResultPage id={id} />;
      }
    }

    // ── Legacy top-level procurement routes → redirect to canonical URLs ──
    {
      const legacyTopProcMatch = pathname.match(/^\/(limited[-_]tenders?|open[-_]tenders?|reverse[-_]auctions?|rfqs?|rfps?)\/([^/]+)\/?$/i);
      if (legacyTopProcMatch) {
        const rawKind = legacyTopProcMatch[1].toLowerCase().replace(/_/g, '-').replace(/s$/, '');
        const id = decodeURIComponent(legacyTopProcMatch[2]);
        if (id && id !== 'create') {
          if (rawKind === 'reverse-auction') {
            return <Redirect to={`/seller/procurement/reverse-auction/${encodeURIComponent(id)}`} />;
          }
          const methodType = rawKind === 'rfp' ? 'RFP'
            : rawKind === 'rfq' ? 'RFQ'
            : rawKind === 'limited-tender' ? 'LIMITED_TENDER'
            : 'OPEN_TENDER';
          const queryParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
          if (!queryParams.has('type')) {
            queryParams.set('type', methodType);
          }
          const qs = queryParams.toString();
          return <Redirect to={`/bids/${encodeURIComponent(id)}${qs ? `?${qs}` : ''}`} />;
        }
      }
    }

    // ── Legacy procurement routes → redirect to canonical URLs ──
    if (pathname === '/seller/rfq' || pathname === '/shg/rfq') {
      const sp = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
      const reqId = sp.get('requestId') || sp.get('requirementId') || sp.get('id') || sp.get('bidId');
      if (reqId) {
        sp.delete('requestId');
        sp.delete('requirementId');
        sp.delete('id');
        sp.delete('bidId');
        sp.set('type', 'RFQ');
        const qs = sp.toString();
        return <Redirect to={`/bids/${encodeURIComponent(reqId)}${qs ? `?${qs}` : ''}`} />;
      }
      return <Redirect to="/seller/procurement/opportunities?type=rfq" />;
    }
    if (pathname === '/seller/rfp' || pathname === '/shg/rfp') {
      const sp = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
      const reqId = sp.get('requestId') || sp.get('requirementId') || sp.get('id') || sp.get('bidId');
      if (reqId) {
        sp.delete('requestId');
        sp.delete('requirementId');
        sp.delete('id');
        sp.delete('bidId');
        sp.set('type', 'RFP');
        const qs = sp.toString();
        return <Redirect to={`/bids/${encodeURIComponent(reqId)}${qs ? `?${qs}` : ''}`} />;
      }
      return <Redirect to="/seller/procurement/opportunities?type=rfp" />;
    }
    if (pathname === '/seller/rate-contract' || pathname === '/shg/rate-contract') {
      const sp = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
      const reqId = sp.get('requestId') || sp.get('requirementId') || sp.get('id') || sp.get('bidId');
      if (reqId) {
        sp.delete('requestId');
        sp.delete('requirementId');
        sp.delete('id');
        sp.delete('bidId');
        sp.set('type', 'RATE_CONTRACT');
        const qs = sp.toString();
        return <Redirect to={`/bids/${encodeURIComponent(reqId)}${qs ? `?${qs}` : ''}`} />;
      }
      return <Redirect to="/seller/procurement/opportunities?type=rate-contract" />;
    }
    {
      const reverseAuctionDetailMatch = pathname.match(/^\/reverse[-_]auctions?\/([^/]+)$/i);
      if (reverseAuctionDetailMatch) {
        const id = decodeURIComponent(reverseAuctionDetailMatch[1]);
        if (id && id !== 'create') return <ReverseAuctionDetailPage id={id} />;
      }
    }

    if (pathname === '/cart' && !user) return <GuestCartPage />;
    if (!user) {
      if (!isPublicRoute(pathname)) {
        return <Redirect to={`/login?returnUrl=${encodeURIComponent(pathname)}`} />;
      }
      return null;
    }
    const shgRouteOk = isCurrentShg || roleOk(user.role, ['shg']);
    if ((pathname === '/master-admin' || pathname.startsWith('/master-admin/')) && roleOk(user.role, ['master_admin'])) return <MasterAdminPage />;
    if (pathname === '/dashboard' && user.role === 'master_admin') return <Redirect to="/master-admin" />;
    if (pathname === '/dashboard' && isCurrentShg) return <Redirect to="/shg/dashboard" />;
    if (pathname === '/dashboard') return <Dashboard />;
    if (pathname === '/shg/dashboard' && shgRouteOk) return <Dashboard />;

    // Intercept direct navigation to restricted operational actions for suspended stakeholders
    const isOrgSuspended = Boolean(
      (user.organization?.isBlacklisted ||
       user.organization?.verificationStatus === 'SUSPENDED' ||
       user.accountStatus === 'BLOCKED') &&
      user.role !== 'admin' &&
      user.role !== 'master_admin'
    );

    if (isOrgSuspended) {
      const allowedSuspendedPrefixes = [
        '/payments',
        '/escrow',
        '/orders',
        '/purchase-orders',
        '/seller/purchase-orders',
        '/seller/orders',
        '/buyer/orders',
        '/buyer/purchase-orders',
        '/buyer/invoices',
        '/seller/invoices',
        '/buyer/payments',
        '/buyer/escrow',
        '/disputes',
        '/seller/disputes',
        '/buyer/disputes',
        '/admin/disputes',
        '/profile',
        '/notifications',
        '/settings',
        '/help',
        '/user-guide',
        '/orders/tracking',
        '/tracking',
        '/delivery',
        '/buyer/tracking'
      ];
      const isAllowed = allowedSuspendedPrefixes.some(prefix => pathname === prefix || pathname.startsWith(prefix + '/')) || isPublicRoute(pathname);
      if (!isAllowed) {
        return <Redirect to="/dashboard" />;
      }
    }
    if (pathname === '/shg/onboarding' && shgRouteOk) return <ShgOnboarding section="onboarding" />;
    if (pathname === '/shg/profile' && shgRouteOk) return <ShgOnboarding section="profile" />;
    if (pathname === '/shg/members' && shgRouteOk) return <ShgOnboarding section="members" />;
    if (pathname === '/shg/bank-details' && shgRouteOk) return <ShgOnboarding section="bank-details" />;
    if (pathname === '/shg/documents' && shgRouteOk) return <ShgOnboarding section="documents" />;
    if (pathname === '/shg/products' && shgRouteOk) return <CataloguePage mode="seller" />;
    if (pathname === '/shg/orders' && shgRouteOk) return <PurchaseOrders />;
    if (pathname === '/shg/payments' && shgRouteOk) return <PaymentHistoryPage />;
    if (pathname === '/shg/meetings' && shgRouteOk) return <ShgOnboarding section="meetings" />;
    if (pathname === '/shg/schemes' && shgRouteOk) return <ShgOnboarding section="schemes" />;
    if (pathname === '/shg/support' && shgRouteOk) return <ShgOnboarding section="support" />;
    if (pathname === '/shg/settings' && shgRouteOk) return <SellerSettings />;
    if (pathname === '/my-org/banner-eligibility') return <OrganizationBannerEligibilityPage />;
    if (pathname === '/cart' && roleOk(user.role, ['buyer', 'seller'])) return <CartPage />;
    if (pathname === '/admin' && roleOk(user.role, ['admin'])) return <Dashboard />;
    if (pathname === '/seller/onboarding' && roleOk(user.role, ['seller'])) return <SellerOnboarding />;
    
    // Seller & SHG Opportunities (explicit route-to-prop mapping + canonical listing routes)
    if ((pathname === '/seller/procurement/opportunities' || pathname === '/shg/procurement/opportunities') && roleOk(user.role, ['seller', 'shg'])) {
      const sp = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
      const typeSlug = (sp.get('type') || '').toLowerCase();
      let subRouteType: '' | 'RFQ' | 'RFP' | 'Open Tender' | 'Limited Tender' | 'Reverse Auction' | 'Rate Contract' = '';
      if (typeSlug === 'rfq') subRouteType = 'RFQ';
      else if (typeSlug === 'rfp') subRouteType = 'RFP';
      else if (typeSlug === 'open-tender') subRouteType = 'Open Tender';
      else if (typeSlug === 'limited-tender') subRouteType = 'Limited Tender';
      else if (typeSlug === 'reverse-auction') subRouteType = 'Reverse Auction';
      else if (typeSlug === 'rate-contract') subRouteType = 'Rate Contract';
      return <SellerOpportunitiesPage key={pathname + (typeSlug || '')} subRouteType={subRouteType} />;
    }
    if ((pathname === '/seller/opportunities' || pathname === '/shg/opportunities') && roleOk(user.role, ['seller', 'shg'])) return <SellerOpportunitiesPage key={pathname} subRouteType="" />;
    if ((pathname === '/seller/opportunities/rfqs' || pathname === '/shg/opportunities/rfqs') && roleOk(user.role, ['seller', 'shg'])) return <SellerOpportunitiesPage key={pathname} subRouteType="RFQ" />;
    if ((pathname === '/seller/opportunities/rfps' || pathname === '/shg/opportunities/rfps') && roleOk(user.role, ['seller', 'shg'])) return <SellerOpportunitiesPage key={pathname} subRouteType="RFP" />;
    if ((pathname === '/seller/opportunities/open-tenders' || pathname === '/shg/opportunities/open-tenders') && roleOk(user.role, ['seller', 'shg'])) return <SellerOpportunitiesPage key={pathname} subRouteType="Open Tender" />;
    if ((pathname === '/seller/opportunities/invitations' || pathname === '/shg/opportunities/invitations') && roleOk(user.role, ['seller', 'shg'])) return <SellerOpportunitiesPage key={pathname} subRouteType="Limited Tender" />;
    if ((pathname === '/seller/opportunities/auctions' || pathname === '/shg/opportunities/auctions') && roleOk(user.role, ['seller', 'shg'])) return <SellerOpportunitiesPage key={pathname} subRouteType="Reverse Auction" />;
    if ((pathname === '/seller/opportunities/rate-contracts' || pathname === '/shg/opportunities/rate-contracts') && roleOk(user.role, ['seller', 'shg'])) return <SellerOpportunitiesPage key={pathname} subRouteType="Rate Contract" />;

    if ((pathname === '/seller/procurement/events' || pathname === '/shg/procurement/events') && roleOk(user.role, ['seller', 'shg'])) return <SellerEventListPage />;
    {
      const sellerEventDetailMatch = pathname.match(/^\/(seller|shg)\/procurement\/events\/([^/]+)$/);
      if (sellerEventDetailMatch && roleOk(user.role, ['seller', 'shg'])) {
        return <SellerEventDetailPage id={sellerEventDetailMatch[2]} />;
      }
    }
    // Canonical respond routes: /{role}/procurement/{type}/{id}/respond or /{role}/opportunities/{type}/{id}/submit-quote
    {
      const procRespondMatch = pathname.match(/^\/(?:seller|shg)\/(?:procurement|opportunities)\/(?:rfq|rfp|open-tender|limited-tender|rate-contract|rfqs|rfps|open-tenders|limited-tenders|rate-contracts|events)\/([^/]+)\/(?:respond|submit-quote|submit-quotation)$/i);
      if (procRespondMatch && roleOk(user.role, ['seller', 'shg'])) {
        const rawId = procRespondMatch[1];
        return <Redirect to={`/bids/${encodeURIComponent(rawId)}/participate`} />;
      }
    }
    if ((
      pathname === '/seller/rfq/submit-quotation' ||
      pathname === '/seller/rfp/submit-quotation' ||
      pathname === '/seller/rfp/respond' ||
      pathname === '/seller/open-tender/submit-quotation' ||
      pathname === '/seller/open-tender/respond' ||
      pathname === '/seller/limited-tender/submit-quotation' ||
      pathname === '/seller/limited-tender/respond' ||
      pathname.startsWith('/shg/rfq/submit-quotation') ||
      pathname.startsWith('/shg/rfp/submit-quotation') ||
      pathname.startsWith('/shg/open-tender/submit-quotation') ||
      pathname.startsWith('/shg/limited-tender/submit-quotation')
    ) && roleOk(user.role, ['seller', 'shg'])) return <PermissionRouteGuard permission="bid.submit"><SubmitQuotationPage /></PermissionRouteGuard>;
    if ((pathname === '/seller/rate-contract/submit-quotation' || pathname === '/seller/rate-contracts/submit-quotation' || pathname.startsWith('/shg/rate-contract/submit-quotation')) && roleOk(user.role, ['seller', 'shg'])) {
      const sp = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
      const reqId = sp.get('requestId') || sp.get('requirementId') || sp.get('id') || sp.get('bidId');
      if (reqId) return <Redirect to={`/bids/${reqId}/participate`} />;
      return <Redirect to="/seller/procurement/opportunities?type=rate-contract" />;
    }
    if ((pathname === '/seller/marketplace' || pathname === '/shg/marketplace') && roleOk(user.role, ['seller', 'shg'])) return <PermissionRouteGuard permission="marketplace.view"><MarketplaceProductList /></PermissionRouteGuard>;
    if ((pathname === '/seller/catalogue' || pathname === '/shg/catalogue') && roleOk(user.role, ['seller', 'shg'])) return <PermissionRouteGuard permission="catalogue.product.view"><CataloguePage mode="seller" /></PermissionRouteGuard>;
    if ((pathname === '/seller/products/new' || pathname === '/shg/products/new') && roleOk(user.role, ['seller', 'shg'])) return <PermissionRouteGuard permission="catalogue.product.create"><CatalogueFormPage /></PermissionRouteGuard>;
    if (/^\/(seller|shg)\/products\/[^/]+\/edit$/.test(pathname) && roleOk(user.role, ['seller', 'shg'])) return <PermissionRouteGuard permission="catalogue.product.update"><CatalogueFormPage /></PermissionRouteGuard>;
    if ((pathname === '/seller/services/new' || pathname === '/shg/services/new') && roleOk(user.role, ['seller', 'shg'])) return <PermissionRouteGuard permission="catalogue.service.create"><CatalogueFormPage /></PermissionRouteGuard>;
    if (/^\/(seller|shg)\/services\/[^/]+\/edit$/.test(pathname) && roleOk(user.role, ['seller', 'shg'])) return <PermissionRouteGuard permission="catalogue.service.update"><CatalogueFormPage /></PermissionRouteGuard>;
    if ((pathname === '/seller/orders' || pathname === '/shg/orders') && roleOk(user.role, ['seller', 'shg'])) return <PermissionRouteGuard permission="purchase_order.view"><PurchaseOrders /></PermissionRouteGuard>;
    if ((pathname === '/seller/delivery' || pathname === '/shg/delivery') && roleOk(user.role, ['seller', 'shg'])) return <Redirect to={isCurrentShg ? "/shg/delivery-management" : "/seller/delivery-management"} />;
    if ((pathname === '/seller/delivery-management' || pathname === '/shg/delivery-management') && roleOk(user.role, ['seller', 'shg'])) return <PermissionRouteGuard permission="delivery.view"><SellerDeliveryManagementPage /></PermissionRouteGuard>;
    if ((pathname === '/seller/invoices' || pathname === '/shg/invoices') && roleOk(user.role, ['seller', 'shg'])) return <PermissionRouteGuard permission="invoice.view"><InvoiceRegisterPage role="seller" /></PermissionRouteGuard>;
    if ((pathname === '/seller/disputes' || pathname === '/shg/disputes') && roleOk(user.role, ['seller', 'shg'])) return <PermissionRouteGuard permission="dispute.view"><DisputesPage /></PermissionRouteGuard>;
    if ((pathname === '/seller/messages' || pathname === '/shg/messages') && roleOk(user.role, ['seller', 'shg'])) return <MessagesPage />;
    if ((pathname === '/seller/ratings' || pathname === '/shg/ratings') && roleOk(user.role, ['seller', 'shg'])) return <RatingsPage endpoint={`/api/ratings/supplier/${user.id}`} mode="supplier" />;

    if ((pathname === '/seller/settings' || pathname === '/shg/settings') && roleOk(user.role, ['seller', 'shg'])) return <SellerSettings />;

    // Seller & SHG Bids (explicit route-to-prop mapping)
    if ((pathname === '/seller/bids' || pathname === '/shg/bids') && roleOk(user.role, ['seller', 'shg'])) return <PermissionRouteGuard permission="bid.submit"><SellerBidsPage key={pathname} subRouteType="all" /></PermissionRouteGuard>;
    if ((pathname === '/seller/bids/submitted' || pathname === '/shg/bids/submitted') && roleOk(user.role, ['seller', 'shg'])) return <PermissionRouteGuard permission="bid.submit"><SellerBidsPage key={pathname} subRouteType="submitted" /></PermissionRouteGuard>;
    if ((pathname === '/seller/bids/draft' || pathname === '/shg/bids/draft') && roleOk(user.role, ['seller', 'shg'])) return <PermissionRouteGuard permission="bid.submit"><SellerBidsPage key={pathname} subRouteType="draft" /></PermissionRouteGuard>;
    if ((pathname === '/seller/bids/awarded' || pathname === '/shg/bids/awarded') && roleOk(user.role, ['seller', 'shg'])) return <PermissionRouteGuard permission="bid.submit"><SellerBidsPage key={pathname} subRouteType="awarded" /></PermissionRouteGuard>;
    
    // Repeat orders route redirect
    if (pathname === '/orders/repeat') {
      if (roleOk(user.role, ['buyer'])) return <Redirect to="/buyer/repeat-orders" />;
      return <Redirect to="/orders" />;
    }
    
    if (pathname === '/buyer/onboarding' && roleOk(user.role, ['buyer'])) return <BuyerOnboarding />;
    if (pathname === '/buyer/profile' && roleOk(user.role, ['buyer'])) return <BuyerProfile />;
    if (pathname === '/buyer/create-bid' && roleOk(user.role, ['buyer'])) {
      const sp = typeof window !== 'undefined' ? window.location.search : '';
      return <Redirect to={`/buyer/procurement/create${sp}`} />;
    }
    if (pathname === '/buyer/procurement/create' && roleOk(user.role, ['buyer'])) return <PermissionRouteGuard permission="requirement.create"><CreateProcurementPage /></PermissionRouteGuard>;
    if (pathname === '/buyer/procurement/drafts' && roleOk(user.role, ['buyer'])) return <PermissionRouteGuard permission="requirement.create"><ProcurementDraftsPage /></PermissionRouteGuard>;
    if (pathname === '/buyer/procurement/responses' && roleOk(user.role, ['buyer'])) {
      return <Redirect to="/buyer/my-procurements" />;
    }
    {
      const rfqCompareMatch = pathname.match(/^\/buyer\/(?:quote-requests|rfq|quotations)\/(\d+)(?:\/compare|\/review)?$/);
      if (rfqCompareMatch && roleOk(user.role, ['buyer', 'admin', 'master_admin'])) {
        const id = Number(rfqCompareMatch[1]);
        if (Number.isFinite(id) && id > 0) {
          return <Redirect to={`/buyer/rfq/detail?requirementId=${id}&tab=clarifications`} />;
        }
        return <Redirect to="/buyer/my-procurements" />;
      }
      if ((pathname === '/buyer/rfq/compare' || pathname === '/buyer/quote-requests/compare' || pathname === '/buyer/quotations/review') && roleOk(user.role, ['buyer', 'admin', 'master_admin'])) {
        return <Redirect to="/buyer/my-procurements" />;
      }
    }
    
    
    if (pathname === '/buyer/marketplace' && roleOk(user.role, ['buyer'])) return <PermissionRouteGuard permission="marketplace.view"><MarketplaceProductList /></PermissionRouteGuard>;
    
    if (pathname === '/buyer/requirements/new' && roleOk(user.role, ['buyer'])) {
      return <LegacyNoticePage title="New Buyer Requirement" />;
    }
    if (pathname === '/buyer/procurement' && roleOk(user.role, ['buyer'])) return <Redirect to="/buyer/procurement/create" />;
    if (pathname === '/buyer/my-procurements' && roleOk(user.role, ['buyer'])) return <PermissionRouteGuard permission="requirement.view"><MyProcurementsPage /></PermissionRouteGuard>;
    if (pathname === '/buyer/rfq/detail' && roleOk(user.role, ['buyer'])) {
      const sp = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
      const targetId = sp.get('requirementId') || sp.get('id') || sp.get('requestId') || sp.get('bidId');
      if (targetId) {
        sp.delete('requirementId');
        sp.delete('id');
        sp.delete('requestId');
        sp.delete('bidId');
        if (!sp.has('type')) sp.set('type', 'RFQ');
        const qs = sp.toString();
        return <Redirect to={`/bids/${encodeURIComponent(targetId)}${qs ? `?${qs}` : ''}`} />;
      }
      return <PermissionRouteGuard permission="requirement.view"><RfqDetailPage /></PermissionRouteGuard>;
    }
    if (pathname === '/buyer/rfp/detail' && roleOk(user.role, ['buyer'])) {
      const sp = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
      const targetId = sp.get('requirementId') || sp.get('id') || sp.get('requestId') || sp.get('bidId');
      if (targetId) {
        sp.delete('requirementId');
        sp.delete('id');
        sp.delete('requestId');
        sp.delete('bidId');
        if (!sp.has('type')) sp.set('type', 'RFP');
        const qs = sp.toString();
        return <Redirect to={`/bids/${encodeURIComponent(targetId)}${qs ? `?${qs}` : ''}`} />;
      }
      return <PermissionRouteGuard permission="requirement.view"><RfpDetailPage /></PermissionRouteGuard>;
    }
    if (pathname === '/buyer/rate-contracts' && roleOk(user.role, ['buyer'])) return <PermissionRouteGuard permission="requirement.view"><RateContractsPage /></PermissionRouteGuard>;
    if ((pathname === '/buyer/checkout' || pathname === '/buyer/direct-purchase/checkout') && roleOk(user.role, ['buyer'])) return <PermissionRouteGuard permission="cart.view"><DirectCheckoutPage /></PermissionRouteGuard>;
    if (pathname === '/buyer/procurement/checkout' && roleOk(user.role, ['buyer'])) return <PermissionRouteGuard permission="cart.view"><ProcurementCheckoutPage /></PermissionRouteGuard>;
    if (pathname === '/buyer/address-book' && roleOk(user.role, ['buyer'])) return <PermissionRouteGuard permission="organization.view"><AddressBookPage /></PermissionRouteGuard>;

    if ((pathname === '/buyer/vendors' || pathname === '/buyer/sellers') && roleOk(user.role, ['buyer'])) return <PermissionRouteGuard permission="vendor.view"><Vendors /></PermissionRouteGuard>;
    if (pathname === '/buyer/saved-suppliers' && roleOk(user.role, ['buyer'])) return <PermissionRouteGuard permission="vendor.view"><SavedSuppliersPage /></PermissionRouteGuard>;
    
    if ((pathname === '/buyer/orders' || pathname === '/buyer/purchase-orders') && roleOk(user.role, ['buyer'])) return <PermissionRouteGuard permission="purchase_order.view"><PurchaseOrders /></PermissionRouteGuard>;
    if (pathname === '/buyer/repeat-orders' && roleOk(user.role, ['buyer'])) return <PermissionRouteGuard permission="purchase_order.view"><RepeatOrders /></PermissionRouteGuard>;
    if (pathname === '/buyer/inspection' && roleOk(user.role, ['buyer'])) return <PermissionRouteGuard permission="inspection.approve"><GenericFeaturePage title="Inspection" description="Inspection reports connected to purchase orders." endpoint="/api/purchase-orders" /></PermissionRouteGuard>;
    if (pathname === '/buyer/invoices' && roleOk(user.role, ['buyer'])) return <PermissionRouteGuard permission="invoice.view"><InvoiceRegisterPage role="buyer" /></PermissionRouteGuard>;
    if (pathname === '/buyer/payments' && roleOk(user.role, ['buyer'])) return <PermissionRouteGuard permission="payment.view"><PaymentHistoryPage /></PermissionRouteGuard>;
    if (pathname === '/buyer/escrow' && roleOk(user.role, ['buyer'])) return <PermissionRouteGuard permission="escrow.view"><EscrowPage /></PermissionRouteGuard>;
    if (pathname === '/buyer/disputes' && roleOk(user.role, ['buyer'])) return <PermissionRouteGuard permission="dispute.view"><DisputesPage /></PermissionRouteGuard>;
    if (pathname === '/buyer/messages' && roleOk(user.role, ['buyer'])) return <PermissionRouteGuard permission="vendor.view"><MessagesPage /></PermissionRouteGuard>;
    if (pathname === '/admin/messages' && roleOk(user.role, ['admin'])) return <MessagesPage />;
    if (pathname === '/buyer/ratings' && roleOk(user.role, ['buyer'])) return <RatingsPage endpoint={`/api/ratings/buyer/${user.id}`} mode="buyer" />;
    if (pathname === '/payments' && roleOk(user.role, ['buyer', 'seller', 'admin'])) return <PermissionRouteGuard permission="payment.view"><PaymentHistoryPage admin={user.role === 'admin'} /></PermissionRouteGuard>;
    if (pathname === '/payments/payment-status' && roleOk(user.role, ['buyer', 'seller', 'admin'])) return <PermissionRouteGuard permission="payment.view"><PaymentHistoryPage admin={user.role === 'admin'} /></PermissionRouteGuard>;
    if (pathname === '/payments/transactions' && roleOk(user.role, ['buyer', 'seller', 'admin'])) return <PermissionRouteGuard permission="payment.view"><PaymentHistoryPage admin={user.role === 'admin'} /></PermissionRouteGuard>;
    if (pathname === '/payments/invoices' && roleOk(user.role, ['buyer', 'seller', 'admin'])) return <PermissionRouteGuard permission="invoice.view"><InvoiceRegisterPage role={user.role === 'admin' ? 'admin' : roleOk(user.role, ['seller']) ? 'seller' : 'buyer'} /></PermissionRouteGuard>;
    if (pathname === '/escrow' && roleOk(user.role, ['buyer', 'seller', 'admin'])) return <PermissionRouteGuard permission="escrow.view"><EscrowPage /></PermissionRouteGuard>;
    if (pathname === '/payments/escrow' && roleOk(user.role, ['buyer', 'seller', 'admin'])) return <PermissionRouteGuard permission="escrow.view"><EscrowPage /></PermissionRouteGuard>;
    
    if (pathname === '/orders' && roleOk(user.role, ['buyer', 'seller', 'admin', 'shg'])) return <PermissionRouteGuard permission="purchase_order.view"><PurchaseOrders /></PermissionRouteGuard>;
    if ((pathname === '/purchase-orders' || pathname === '/seller/purchase-orders') && roleOk(user.role, ['buyer', 'seller', 'admin', 'shg'])) {
      if (roleOk(user.role, ['seller', 'shg'])) return <Redirect to="/seller/orders" />;
      if (roleOk(user.role, ['buyer'])) return <Redirect to="/buyer/orders" />;
      return <Redirect to="/orders" />;
    }
    if (pathname === '/quotations') {
      if (roleOk(user.role, ['seller', 'shg'])) return <Redirect to="/seller/opportunities/rfqs" />;
      return <Redirect to="/buyer/my-procurements" />;
    }
    {
      const directPoMatch = pathname.match(/^\/(?:seller\/|buyer\/|shg\/)?(?:orders|purchase-orders)\/([A-Za-z0-9-_]+)$/);
      if (directPoMatch && roleOk(user.role, ['buyer', 'seller', 'admin', 'shg'])) {
        const id = directPoMatch[1];
        if (!['tracking', 'delivery', 'delivery-confirmation', 'repeat'].includes(id.toLowerCase())) {
          if (roleOk(user.role, ['seller', 'shg'])) return <Redirect to={`/seller/orders?orderId=${encodeURIComponent(id)}`} />;
          if (roleOk(user.role, ['buyer'])) return <Redirect to={`/buyer/orders?orderId=${encodeURIComponent(id)}`} />;
          return <Redirect to={`/orders?orderId=${encodeURIComponent(id)}`} />;
        }
      }
    }
    if (pathname === '/orders/delivery-confirmation' && roleOk(user.role, ['buyer'])) return <Redirect to="/orders/tracking?tab=confirmation" />;
    if ((pathname === '/orders/tracking' || pathname === '/tracking' || pathname === '/delivery' || pathname === '/orders/delivery' || pathname === '/delivery-management') && roleOk(user.role, ['buyer', 'seller', 'admin'])) {
      if (user.role === 'seller') return <PermissionRouteGuard permission="delivery.view"><SellerDeliveryManagementPage /></PermissionRouteGuard>;
      if (user.role === 'admin') return <DeliveryListPage scope="admin" />;
      return <PermissionRouteGuard permission="delivery.view"><ParcelTracking /></PermissionRouteGuard>;
    }
    if ((pathname === '/buyer/tracking' || pathname === '/buyer/delivery') && roleOk(user.role, ['buyer'])) return <PermissionRouteGuard permission="delivery.view"><ParcelTracking /></PermissionRouteGuard>;
    if (pathname === '/admin/delivery' && roleOk(user.role, ['admin'])) return <DeliveryListPage scope="admin" />;
    {
      const deliveryDetailMatch = pathname.match(/^\/delivery\/(\d+)$/);
      if (deliveryDetailMatch) {
        const id = Number(deliveryDetailMatch[1]);
        if (Number.isFinite(id) && id > 0) return <PermissionRouteGuard permission="delivery.view"><DeliveryDetailPage deliveryId={id} onClose={() => router.back()} /></PermissionRouteGuard>;
      }
    }
    if (pathname === '/profile') return <Profile />;
    if (pathname === '/reports' && roleOk(user.role, ['buyer', 'seller'])) return <PermissionRouteGuard permission="report.view"><RoleReportsPage /></PermissionRouteGuard>;
    if (pathname === '/admin/onboarding' && roleOk(user.role, ['admin'])) return <AdminOnboarding />;
    if (pathname === '/admin/shg-applications' && roleOk(user.role, ['admin'])) return <Redirect to="/admin/onboarding?tab=shg" />;
    if (/^\/admin\/shg-applications\/\d+$/.test(pathname) && roleOk(user.role, ['admin'])) return <Redirect to="/admin/onboarding?tab=shg" />;
    if (pathname === '/admin/users' && roleOk(user.role, ['admin'])) return <AdminRecordsPage kind="users" />;

    if (pathname === '/admin/cms' && roleOk(user.role, ['admin'])) return <AdminCmsHubPage />;
    if (pathname === '/admin/marketplace/home-sections' && roleOk(user.role, ['admin'])) return <Redirect to="/admin/cms?tab=sections" />;
    if (pathname === '/admin/banners' && roleOk(user.role, ['admin'])) return <Redirect to="/admin/cms?tab=banners" />;
    if (pathname === '/admin/categories' && roleOk(user.role, ['admin'])) return <AdminCategoriesPage />;
    if (pathname === '/admin/fraud-alerts' && roleOk(user.role, ['admin'])) return <FraudAlertsPage />;
    if (pathname === '/admin/security-monitoring' && roleOk(user.role, ['admin'])) return <Redirect to="/admin/fraud-alerts" />;
    if (pathname === '/admin/disputes' && roleOk(user.role, ['admin'])) return <DisputesPage />;
    if (pathname === '/admin/grievances' && roleOk(user.role, ['admin'])) return <Redirect to="/admin/disputes?tab=grievances" />;
    if (pathname === '/admin/payments' && roleOk(user.role, ['admin'])) return <PaymentHistoryPage admin />;
    if (pathname === '/admin/compliance-rules' && roleOk(user.role, ['admin'])) return <ComplianceRulesPage />;
    if (['/admin/governance', '/admin/compliance'].includes(pathname) && roleOk(user.role, ['admin'])) return <Redirect to="/admin/onboarding" />;
    if (pathname === '/admin/procurement' && roleOk(user.role, ['admin', 'master_admin'])) return <AdminOperations section="procurement" />;
    if (pathname === '/admin/operations' && roleOk(user.role, ['admin', 'master_admin'])) {
      const sp = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('section') : null;
      return <AdminOperations section={(sp as any) || 'procurement'} />;
    }
    if (pathname === '/admin/reports' && roleOk(user.role, ['admin', 'master_admin'])) return <MISReports />;
    if ((pathname === '/admin/analytics/category-volume' || pathname === '/admin/reports/category-volume') && roleOk(user.role, ['admin', 'master_admin'])) return <CategoryVolumeAnalysisPage />;
    if ((pathname === '/admin/reports/demand-supply' || pathname === '/admin/analytics/demand-supply') && roleOk(user.role, ['admin', 'master_admin'])) return <DemandSupplyReportPage />;
    if (pathname === '/admin/monthly-rankings' && roleOk(user.role, ['admin'])) return <MonthlyRankingsAdminPage />;
    if (pathname === '/roles-permissions') return <PermissionRouteGuard permission="team.role.manage"><RbacPanel /></PermissionRouteGuard>;
    if (pathname === '/admin/rbac' && roleOk(user.role, ['admin'])) return <RbacPanel />;
    if (pathname === '/master-admin/rbac' && roleOk(user.role, ['master_admin'])) return <RbacPanel />;
    if (pathname === '/admin/organizations' && roleOk(user.role, ['admin'])) return <OrganizationManagement />;
    if (pathname === '/notifications') return <NotificationCenter />;
    if (pathname === '/org/team') return <PermissionRouteGuard permission="team.member.view"><TeamManagementPage /></PermissionRouteGuard>;
    if (pathname === '/cart') return <PermissionRouteGuard permission="cart.view"><CartPage /></PermissionRouteGuard>;
    if (pathname === '/cart/approvals' && roleOk(user.role, ['buyer', 'admin', 'master_admin'])) {
      return <PermissionRouteGuard permission="cart.view"><CartApprovalPage /></PermissionRouteGuard>;
    }
    if ((pathname === '/approvals' || pathname === '/buyer/procurement/approvals') && roleOk(user.role, ['buyer', 'admin', 'master_admin'])) {
      return <PermissionRouteGuard permission="approval.view"><ApprovalQueuePage /></PermissionRouteGuard>;
    }
    
    if (pathname === '/grn' || pathname === '/buyer/grn') return <PermissionRouteGuard permission="grn.view"><GrnListPage /></PermissionRouteGuard>;
    {
      const grnDetailMatch = pathname.match(/^\/(?:buyer\/|seller\/)?grn\/(\d+)$/);
      if (grnDetailMatch) {
        const id = Number(grnDetailMatch[1]);
        if (Number.isFinite(id) && id > 0) return <PermissionRouteGuard permission="grn.view"><GrnDetailPage id={id} /></PermissionRouteGuard>;
      }
      const tenderEvalMatch = pathname.match(/^\/buyer\/tenders\/(\d+)\/evaluate$/);
      if (tenderEvalMatch && roleOk(user.role, ['buyer'])) {
        const id = Number(tenderEvalMatch[1]);
        if (Number.isFinite(id) && id > 0) return <TenderEvaluationPage tenderId={id} />;
      }
      const auctionLiveMatch = pathname.match(/^\/auctions\/(\d+)\/live$/);
      if (auctionLiveMatch) {
        const id = Number(auctionLiveMatch[1]);
        if (Number.isFinite(id) && id > 0) return <AuctionLivePage id={id} />;
      }

      if (pathname === '/reverse-auctions') {
        if (user.role === 'seller') {
          return <Redirect to="/seller/opportunities/auctions" />;
        }
        if (user.role === 'buyer') {
          return <Redirect to="/buyer/my-procurements?type=Reverse Auction" />;
        }
        return <Redirect to="/dashboard" />;
      }
      if (pathname === '/reverse-auctions/create') {
        return <Redirect to="/buyer/procurement/create?method=REVERSE_AUCTION" />;
      }

      const reverseAuctionLiveMatch = pathname.match(/^\/reverse-auctions\/([^/]+)\/live\/?$/i);
      if (reverseAuctionLiveMatch) {
        const id = decodeURIComponent(reverseAuctionLiveMatch[1]);
        if (id) return <ReverseAuctionLivePage id={id} />;
      }
      const reverseAuctionResultMatch = pathname.match(/^\/reverse-auctions\/([^/]+)\/results?\/?$/i);
      if (reverseAuctionResultMatch) {
        const id = decodeURIComponent(reverseAuctionResultMatch[1]);
        if (id) return <AuctionResultPage id={id} />;
      }
    }
    {
      const procOrderMatch = pathname.match(/^\/(?:procurement-orders|orders\/procurement)(?:\/(\d+))?$/);
      if (procOrderMatch && roleOk(user.role, ['buyer', 'seller', 'admin', 'shg'])) {
        const id = procOrderMatch[1];
        const qs = id ? `?orderId=${id}` : '';
        if (roleOk(user.role, ['seller', 'shg'])) return <Redirect to={`/seller/orders${qs}`} />;
        if (roleOk(user.role, ['buyer'])) return <Redirect to={`/buyer/orders${qs}`} />;
        return <Redirect to={`/orders${qs}`} />;
      }
    }
    if (pathname === '/seller/awards' && roleOk(user.role, ['seller', 'shg'])) return <Redirect to="/seller/orders" />;
    if (pathname === '/buyer/procurement-orders' && roleOk(user.role, ['buyer'])) return <Redirect to="/buyer/orders" />;
    if (pathname === '/admin/procurement-orders' && roleOk(user.role, ['admin'])) return <Redirect to="/admin/delivery" />;
    if (pathname === '/orders/procurement') {
      if (roleOk(user.role, ['seller', 'shg'])) return <Redirect to="/seller/orders" />;
      if (roleOk(user.role, ['buyer'])) return <Redirect to="/buyer/orders" />;
      return <Redirect to="/orders" />;
    }
    {
      const buyerProcEventMatch = pathname.match(/^\/buyer\/procurement\/events\/([^/?#]+)$/i);
      if (buyerProcEventMatch) return <Redirect to={`/bids/${buyerProcEventMatch[1]}`} />;
    }
    {
      const adminBidDetailMatch = pathname.match(/^\/admin\/bids\/([^/?#]+)$/i);
      if (adminBidDetailMatch) return <Redirect to={`/bids/${adminBidDetailMatch[1]}`} />;
    }
    if (pathname === '/settings/security') return <SecuritySettingsPage />;
    if (pathname === '/settings/notifications') return <NotificationPrefsPage />;
    if (pathname === '/onboarding/kyc') return <AadhaarKycPage />;
    if (pathname === '/admin/reports/procurement' && roleOk(user.role, ['admin'])) return <Redirect to="/admin/reports?tab=procurement" />;
    if (pathname === '/admin/reports/payments' && roleOk(user.role, ['admin'])) return <Redirect to="/admin/reports?tab=finance" />;
    if (pathname === '/admin/reports/suppliers' && roleOk(user.role, ['admin'])) return <Redirect to="/admin/reports?tab=suppliers" />;
    return <Redirect to={authenticatedHome} />;
  };

  const fixedAuthRoutes = ['/', '/login', '/shg/login', '/forgot-password', '/register', '/seller/register', '/buyer/register', '/hershg/register'];
  const useDashboardShellForMarketplace =
    pathname === '/marketplace/compare' ||
    pathname === '/marketplace/products' ||
    pathname === '/marketplace/services' ||
    /^\/marketplace\/products\/-?\d+$/.test(pathname) ||
    /^\/marketplace\/services\/-?\d+$/.test(pathname) ||
    /^\/marketplace\/requirements\/-?\d+$/.test(pathname);
  const isMarketplaceRoute = (pathname.startsWith('/marketplace') && !useDashboardShellForMarketplace) || pathname === '/buyer/publish-bid' || /^\/vendors\/-?\d+$/.test(pathname) || /^\/sellers\/-?\d+$/.test(pathname) || /^\/seller\/-?\d+$/.test(pathname) || /^\/buyer-requirements\/-?\d+$/.test(pathname);
  const isMarketplaceViewInDashboard =
    pathname === '/buyer/marketplace' ||
    pathname === '/seller/marketplace' ||
    pathname === '/shg/marketplace' ||
    useDashboardShellForMarketplace;
  const showDashboardLayout = user && !fixedAuthRoutes.includes(pathname) && !isMarketplaceRoute && !publicInfoRoutes.includes(pathname);
  const showOrgApprovalBanner = showDashboardLayout && !['master_admin', 'super_admin'].includes(user?.role || '');

  const isAuthOrRegisterRoute = [
    '/login',
    '/shg/login',
    '/forgot-password',
    '/register',
    '/seller/register',
    '/buyer/register',
    '/hershg/register',
    '/invite/accept',
    '/invite/signup',
  ].includes(pathname) || pathname.startsWith('/register');

  if (!initialLoadComplete) {
    return (
      <PremiumLoader
        mode="initial"
        isReady={isInitialReady}
        onComplete={completeInitialLoad}
        networkNotice={
          !network.isOnline
            ? 'Operating in offline mode • Cached marketplace ready'
            : network.isSlowConnection
            ? 'Weak internet detected (2G) • Establishing link...'
            : undefined
        }
        onBypass={completeInitialLoad}
      />
    );
  }

  return (
    <>
      <NavigationProgressBar />
      {isLoggingIn && (
        (() => { console.log('[APP LOADER] reason: LOGIN'); return true; })() && 
        <PremiumLoader
          mode="login"
          isReady={isAuthTransitionReady}
          onComplete={() => setIsLoggingIn(false)}
        />
      )}
      {isLoggingOut && (
        (() => { console.log('[APP LOADER] reason: LOGOUT'); return true; })() && 
        <PremiumLoader
          mode="logout"
          isReady={isLogoutReady}
          onComplete={() => setIsLoggingOut(false)}
        />
      )}

      <div className={cn("flex bg-neutral-50 font-sans text-neutral-900", showDashboardLayout ? "h-dvh overflow-hidden" : "min-h-dvh flex-col")}>
        {showDashboardLayout && (
          <Sidebar
            isOpen={isSidebarOpen}
            onClose={() => setIsSidebarOpen(false)}
            isCollapsed={isSidebarCollapsed}
            onToggleCollapse={toggleSidebarCollapse}
            onHoverChange={setIsSidebarHovered}
          />
        )}

        <div className={cn(
          "flex-1 flex flex-col min-w-0 h-full min-h-0 overflow-hidden transition-all duration-300",
          showDashboardLayout && (isEffectivelyCollapsed ? "lg:pl-20" : "lg:pl-64")
        )}>
          {showDashboardLayout ? (
            <Header
              onMenuClick={() => setIsSidebarOpen(true)}
              onSidebarToggle={toggleSidebarCollapse}
              isSidebarCollapsed={isEffectivelyCollapsed}
            />
          ) : (
            !isAuthOrRegisterRoute && <MarketplaceHeader user={user} />
          )}
          {showOrgApprovalBanner && <OrgApprovalBanner />}
          <main
            id="main-content"
            tabIndex={-1}
            className={cn(
            "flex-1 min-w-0 min-h-0",
            !showDashboardLayout
              ? "p-0"
              : isMarketplaceViewInDashboard
              ? "dashboard-main overflow-y-auto p-0"
              : "dashboard-main overflow-y-auto p-3 sm:p-4 md:p-5 pb-20 sm:pb-32"
          )}>
            <Suspense fallback={<RouteFallback />}>
              <PageMountReporter onMount={handlePageMount} routeKey={`${pathname}_${Boolean(user)}`} />
              {renderRoute()}
            </Suspense>
          </main>
        </div>
        {showDashboardLayout && (
          <Suspense fallback={null}>
            <GlobalSearch />
          </Suspense>
        )}
        {showDashboardLayout && (
          <Suspense fallback={null}>
            <InviteLoginPopup />
            {user && ['admin', 'master_admin'].includes(String(user.role).toLowerCase()) && (
              <AdminCategoryAlertPopup />
            )}
            {user && (user.role === 'seller' || user.role === 'shg') && (
              <SellerAwardPoAlertPopup />
            )}
            {user && (
              <TargetedNoticePopup />
            )}
          </Suspense>
        )}
        {!showDashboardLayout && user && (user.role === 'seller' || user.role === 'shg') && (
          <Suspense fallback={null}>
            <SellerAwardPoAlertPopup />
          </Suspense>
        )}
        <GlobalCartConflictModal />
        <SubUserActivationGate />
      </div>
    </>
  );
}

// Test Compatibility: /seller/catalogue, /buyer/catalogue, /admin/catalogue

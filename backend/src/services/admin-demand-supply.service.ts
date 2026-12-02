import prisma from '../lib/prisma.js';
import { decryptField, isEncrypted } from '../utils/crypto.js';

function safeDecrypt(val: string | null | undefined): string | null {
  if (!val) return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  if (isEncrypted(trimmed)) {
    try {
      return decryptField(trimmed);
    } catch {
      return null;
    }
  }
  return trimmed;
}

export interface DemandSupplyFilter {
  startDate?: Date;
  endDate?: Date;
  category?: string;
  status?: 'all' | 'live' | 'expired' | 'with_responses' | 'no_responses';
}

export type ProcurementDisplayStatus = 'LIVE' | 'OPEN_PAST_DUE' | 'EXPIRED' | 'CLOSED' | 'AWARDED' | 'CANCELLED' | 'DRAFT';

export interface RespondedSellerInfo {
  sellerId: number;
  sellerName: string;
  organizationName: string | null;
  email: string | null;
  phone: string | null;
  quotedAmount: number | null;
  submittedAt: string | null;
}

export interface NonRespondedSellerInfo {
  userId: number;
  sellerName: string;
  organizationName: string | null;
  email: string | null;
  phone: string | null;
  verificationStatus: string;
  participateInBid: boolean;
  blockerReason: string;
}

export interface ProcurementAnalysisItem {
  id: number;
  bidNumber: string;
  title: string;
  category: string;
  buyerOrganizationName: string;
  estimatedValue: number;
  createdAt: string;
  startDate: string;
  endDate: string;
  rawStatus: string;
  displayStatus: ProcurementDisplayStatus;
  invitationsCount: number;
  responsesCount: number;
  respondedSellers: RespondedSellerInfo[];
  matchedSellersCount: number;
  verifiedEligibleMatchedCount: number;
  nonRespondedCount: number;
  nonRespondedSellers: NonRespondedSellerInfo[];
}

export interface CategorySupplyDemandItem {
  category: string;
  inCategoryMaster: boolean;
  rfqsFloated: number;
  rfqsWithResponses: number;
  rfqsWithoutResponses: number;
  totalSellers: number;
  verifiedBidEligibleSellers: number;
  underReviewSellers: number;
  unverifiedSellers: number;
  productsCount: number;
  servicesCount: number;
  supplyStatus: string;
}

export interface RootCauseDiagnostic {
  code: string;
  title: string;
  severity: 'critical' | 'warning' | 'info';
  metricValue: number;
  description: string;
  recommendation: string;
}

function resolveDisplayStatus(rawStatus: string, endDate: Date, now: Date): ProcurementDisplayStatus {
  if (rawStatus === 'OPEN') {
    return endDate > now ? 'LIVE' : 'OPEN_PAST_DUE';
  }
  if (rawStatus === 'EXPIRED' || rawStatus === 'CLOSED' || rawStatus === 'AWARDED' || rawStatus === 'CANCELLED' || rawStatus === 'DRAFT') {
    return rawStatus;
  }
  return 'EXPIRED';
}

function resolveSellerBlocker(verificationStatus: string, participateInBid: boolean): string {
  if (verificationStatus === 'UNDER_REVIEW' && !participateInBid) {
    return 'Compliance Review Pending + Bid Participation Disabled';
  }
  if (verificationStatus === 'UNDER_REVIEW') {
    return 'Compliance Verification Under Review';
  }
  if (verificationStatus === 'UNVERIFIED' || verificationStatus === 'PENDING') {
    return 'Onboarding / Verification Incomplete';
  }
  if (verificationStatus === 'REJECTED' || verificationStatus === 'SUSPENDED') {
    return `Account ${verificationStatus}`;
  }
  if (!participateInBid) {
    return 'Bid Participation Disabled in Profile';
  }
  return 'Verified & Eligible — Did Not Submit Bid';
}

function toIstDateKey(date: Date): string {
  return date.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }); // YYYY-MM-DD
}

export async function buildDemandSupplyReport(filter: DemandSupplyFilter) {
  const now = new Date();

  const bidWhere: {
    createdAt?: { gte?: Date; lte?: Date };
    category?: string;
  } = {};

  if (filter.startDate || filter.endDate) {
    bidWhere.createdAt = {};
    if (filter.startDate) bidWhere.createdAt.gte = filter.startDate;
    if (filter.endDate) bidWhere.createdAt.lte = filter.endDate;
  }
  if (filter.category && filter.category !== 'all') {
    bidWhere.category = filter.category;
  }

  const [categories, sellers, products, services, rawBids] = await Promise.all([
    prisma.category.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    }),
    prisma.sellerProfile.findMany({
      select: {
        userId: true,
        businessName: true,
        mobile: true,
        productCategories: true,
        verificationStatusEnum: true,
        participateInBid: true,
        user: { select: { id: true, name: true, email: true, mobile: true } },
        organization: { select: { organizationName: true } },
      },
    }),
    prisma.product.findMany({
      select: {
        sellerId: true,
        category: { select: { name: true } },
      },
    }),
    prisma.service.findMany({
      select: {
        sellerId: true,
        category: { select: { name: true } },
      },
    }),
    prisma.procurementBid.findMany({
      where: bidWhere,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        bidNumber: true,
        title: true,
        category: true,
        buyerOrganizationName: true,
        estimatedValue: true,
        createdAt: true,
        startDate: true,
        endDate: true,
        status: true,
        participations: {
          where: { isWithdrawn: false },
          select: {
            sellerId: true,
            quotedAmount: true,
            totalAmount: true,
            submittedAt: true,
            seller: {
              select: {
                id: true,
                name: true,
                email: true,
                mobile: true,
                organization: { select: { organizationName: true } },
                sellerProfile: { select: { businessName: true, mobile: true } },
              },
            },
          },
        },
        invitations: { select: { id: true } },
      },
    }),
  ]);

  // Pre-index products & services by sellerId -> lowercase category set
  const sellerCatalogCats = new Map<number, Set<string>>();
  const categoryProductCount = new Map<string, number>();
  const categoryServiceCount = new Map<string, number>();

  for (const p of products) {
    const catName = p.category?.name?.trim();
    if (!catName) continue;
    const lower = catName.toLowerCase();
    categoryProductCount.set(lower, (categoryProductCount.get(lower) || 0) + 1);
    if (!sellerCatalogCats.has(p.sellerId)) sellerCatalogCats.set(p.sellerId, new Set());
    sellerCatalogCats.get(p.sellerId)!.add(lower);
  }

  for (const sv of services) {
    const catName = sv.category?.name?.trim();
    if (!catName) continue;
    const lower = catName.toLowerCase();
    categoryServiceCount.set(lower, (categoryServiceCount.get(lower) || 0) + 1);
    if (!sellerCatalogCats.has(sv.sellerId)) sellerCatalogCats.set(sv.sellerId, new Set());
    sellerCatalogCats.get(sv.sellerId)!.add(lower);
  }

  const getMatchedSellers = (catName: string) => {
    const lower = catName.trim().toLowerCase();
    return sellers.filter((s) => {
      const inProfile = (s.productCategories || []).some((pc) => pc.trim().toLowerCase() === lower);
      const inCatalog = sellerCatalogCats.get(s.userId)?.has(lower) ?? false;
      return inProfile || inCatalog;
    });
  };

  // Build procurement analysis list and apply status filter if specified
  const allProcurementItems: ProcurementAnalysisItem[] = rawBids.map((b) => {
    const displayStatus = resolveDisplayStatus(b.status, b.endDate, now);
    const matched = getMatchedSellers(b.category);
    const respondedIds = new Set(b.participations.map((p) => p.sellerId));

    const respondedSellers: RespondedSellerInfo[] = b.participations.map((p) => ({
      sellerId: p.sellerId,
      sellerName: p.seller?.name || 'Unknown Seller',
      organizationName: p.seller?.organization?.organizationName || p.seller?.sellerProfile?.businessName || null,
      email: safeDecrypt(p.seller?.email),
      phone: safeDecrypt(p.seller?.sellerProfile?.mobile) || safeDecrypt(p.seller?.mobile),
      quotedAmount: p.totalAmount ? Number(p.totalAmount) : p.quotedAmount ? Number(p.quotedAmount) : null,
      submittedAt: p.submittedAt ? p.submittedAt.toISOString() : null,
    }));

    const nonRespondedSellers: NonRespondedSellerInfo[] = matched
      .filter((s) => !respondedIds.has(s.userId))
      .map((s) => {
        const verif = s.verificationStatusEnum || 'UNVERIFIED';
        return {
          userId: s.userId,
          sellerName: s.user?.name || 'Unknown Seller',
          organizationName: s.organization?.organizationName || s.businessName || null,
          email: safeDecrypt(s.user?.email),
          phone: safeDecrypt(s.mobile) || safeDecrypt(s.user?.mobile),
          verificationStatus: verif,
          participateInBid: s.participateInBid,
          blockerReason: resolveSellerBlocker(verif, s.participateInBid),
        };
      });

    const verifiedEligibleMatchedCount = matched.filter(
      (s) => s.verificationStatusEnum === 'VERIFIED' && s.participateInBid
    ).length;

    return {
      id: b.id,
      bidNumber: b.bidNumber,
      title: b.title,
      category: b.category,
      buyerOrganizationName: b.buyerOrganizationName,
      estimatedValue: b.estimatedValue ? Number(b.estimatedValue) : 0,
      createdAt: b.createdAt.toISOString(),
      startDate: b.startDate.toISOString(),
      endDate: b.endDate.toISOString(),
      rawStatus: b.status,
      displayStatus,
      invitationsCount: b.invitations.length,
      responsesCount: respondedSellers.length,
      respondedSellers,
      matchedSellersCount: matched.length,
      verifiedEligibleMatchedCount,
      nonRespondedCount: nonRespondedSellers.length,
      nonRespondedSellers,
    };
  });

  const procurements = allProcurementItems.filter((item) => {
    if (!filter.status || filter.status === 'all') return true;
    if (filter.status === 'live') return item.displayStatus === 'LIVE';
    if (filter.status === 'expired') return item.displayStatus !== 'LIVE';
    if (filter.status === 'with_responses') return item.responsesCount > 0;
    if (filter.status === 'no_responses') return item.responsesCount === 0;
    return true;
  });

  // Summary metrics
  const totalProcurements = procurements.length;
  const gotResponses = procurements.filter((p) => p.responsesCount > 0).length;
  const totalResponsesReceived = procurements.reduce((sum, p) => sum + p.responsesCount, 0);
  const stillLive = procurements.filter((p) => p.displayStatus === 'LIVE').length;
  const openPastDue = procurements.filter((p) => p.displayStatus === 'OPEN_PAST_DUE').length;
  const expiredOrClosed = procurements.filter((p) => p.displayStatus !== 'LIVE' && p.displayStatus !== 'OPEN_PAST_DUE').length;
  const noResponses = procurements.filter((p) => p.responsesCount === 0).length;
  const zeroInvitationCount = procurements.filter((p) => p.invitationsCount === 0).length;
  const totalMatchedOpportunities = procurements.reduce((sum, p) => sum + p.matchedSellersCount, 0);
  const totalNonRespondedOpportunities = procurements.reduce((sum, p) => sum + p.nonRespondedCount, 0);
  const responseRatePercent = totalProcurements > 0 ? Number(((gotResponses / totalProcurements) * 100).toFixed(1)) : 0;

  // Seller readiness across platform
  const totalSellers = sellers.length;
  const verifiedSellers = sellers.filter((s) => s.verificationStatusEnum === 'VERIFIED').length;
  const underReviewSellers = sellers.filter((s) => s.verificationStatusEnum === 'UNDER_REVIEW').length;
  const unverifiedSellers = sellers.filter((s) => !s.verificationStatusEnum || (s.verificationStatusEnum !== 'VERIFIED' && s.verificationStatusEnum !== 'UNDER_REVIEW')).length;
  const verifiedAndBidEligible = sellers.filter((s) => s.verificationStatusEnum === 'VERIFIED' && s.participateInBid).length;
  const sellersWithoutCategories = sellers.filter((s) => !s.productCategories || s.productCategories.length === 0).length;

  // Category Demand vs Supply across all categories
  const masterSet = new Set(categories.map((c) => c.name));
  const allCatNames = new Set<string>([
    ...categories.map((c) => c.name),
    ...procurements.map((p) => p.category),
    ...sellers.flatMap((s) => s.productCategories || []),
  ]);

  const categorySupplyDemand: CategorySupplyDemandItem[] = [];
  for (const catName of allCatNames) {
    const trimmed = catName.trim();
    if (!trimmed) continue;
    const catRfqs = procurements.filter((p) => p.category.toLowerCase() === trimmed.toLowerCase());
    const matched = getMatchedSellers(trimmed);
    const verifiedEligible = matched.filter((s) => s.verificationStatusEnum === 'VERIFIED' && s.participateInBid).length;
    const underRev = matched.filter((s) => s.verificationStatusEnum === 'UNDER_REVIEW').length;
    const unverified = matched.length - verifiedEligible - underRev;
    const prodCount = categoryProductCount.get(trimmed.toLowerCase()) || 0;
    const servCount = categoryServiceCount.get(trimmed.toLowerCase()) || 0;

    let supplyStatus = 'No Demand Yet';
    if (catRfqs.length > 0) {
      if (matched.length === 0) supplyStatus = 'CRITICAL: 0 Sellers';
      else if (verifiedEligible === 0) supplyStatus = 'CRITICAL: 0 Verified Sellers';
      else if (matched.length <= 2) supplyStatus = 'Low Supply (1-2 Sellers)';
      else if (matched.length - verifiedEligible > verifiedEligible) supplyStatus = 'Verification Bottleneck';
      else supplyStatus = 'Moderate Supply';
    } else if (matched.length === 0) {
      supplyStatus = 'Empty (0 Sellers)';
    } else if (matched.length === 1) {
      supplyStatus = 'Thin Supply (1 Seller)';
    } else if (matched.length <= 3) {
      supplyStatus = 'Low Supply (2-3 Sellers)';
    } else {
      supplyStatus = 'Good Supply (4+ Sellers)';
    }

    categorySupplyDemand.push({
      category: trimmed,
      inCategoryMaster: masterSet.has(trimmed),
      rfqsFloated: catRfqs.length,
      rfqsWithResponses: catRfqs.filter((r) => r.responsesCount > 0).length,
      rfqsWithoutResponses: catRfqs.filter((r) => r.responsesCount === 0).length,
      totalSellers: matched.length,
      verifiedBidEligibleSellers: verifiedEligible,
      underReviewSellers: underRev,
      unverifiedSellers: Math.max(0, unverified),
      productsCount: prodCount,
      servicesCount: servCount,
      supplyStatus,
    });
  }

  categorySupplyDemand.sort(
    (a, b) => b.rfqsFloated - a.rfqsFloated || b.totalSellers - a.totalSellers || a.category.localeCompare(b.category)
  );

  // Daily trend (IST date)
  const trendMap = new Map<string, { date: string; floated: number; withResponses: number; noResponses: number }>();
  for (const p of procurements) {
    const dayKey = toIstDateKey(new Date(p.createdAt));
    if (!trendMap.has(dayKey)) {
      trendMap.set(dayKey, { date: dayKey, floated: 0, withResponses: 0, noResponses: 0 });
    }
    const entry = trendMap.get(dayKey)!;
    entry.floated += 1;
    if (p.responsesCount > 0) entry.withResponses += 1;
    else entry.noResponses += 1;
  }
  const dailyTrend = [...trendMap.values()].sort((a, b) => a.date.localeCompare(b.date));

  // Root-cause diagnostics computed dynamically from actual records
  const zeroSupplyRfqs = procurements.filter((p) => p.matchedSellersCount === 0).length;
  const thinSupplyCategoriesCount = categorySupplyDemand.filter((c) => c.totalSellers <= 1).length;
  const rootCauses: RootCauseDiagnostic[] = [
    {
      code: 'VERIFICATION_BACKLOG',
      title: 'Seller Verification & Eligibility Bottleneck',
      severity: underReviewSellers > 0 ? 'critical' : 'info',
      metricValue: underReviewSellers,
      description: `${underReviewSellers} of ${totalSellers} registered sellers are stuck in UNDER_REVIEW and ${unverifiedSellers} are unverified. Only ${verifiedAndBidEligible} (${totalSellers > 0 ? ((verifiedAndBidEligible / totalSellers) * 100).toFixed(1) : '0.0'}%) are both VERIFIED and bid-eligible.`,
      recommendation: 'Prioritize compliance verification for UNDER_REVIEW sellers in categories with active RFQs.',
    },
    {
      code: 'ZERO_SUPPLY_CATEGORIES',
      title: 'Procurements Floated in Zero-Supply Categories',
      severity: zeroSupplyRfqs > 0 ? 'critical' : 'info',
      metricValue: zeroSupplyRfqs,
      description: `${zeroSupplyRfqs} of ${totalProcurements} procurements in the selected period were floated in categories with 0 registered sellers. Across the platform, ${thinSupplyCategoriesCount} categories have 0–1 sellers.`,
      recommendation: 'Onboard vendors in zero/thin-supply categories and standardize the Category master list.',
    },
    {
      code: 'ZERO_INVITATIONS',
      title: 'No Direct Vendor Invitations Sent',
      severity: zeroInvitationCount > 0 ? 'warning' : 'info',
      metricValue: zeroInvitationCount,
      description: `${zeroInvitationCount} of ${totalProcurements} procurements had 0 direct vendor invitations, relying purely on passive discovery on the public portal.`,
      recommendation: 'Automatically notify and invite all matching category sellers when an RFQ is published.',
    },
    {
      code: 'VERIFIED_NON_PARTICIPATION',
      title: 'Verified Category Sellers Did Not Bid',
      severity: totalNonRespondedOpportunities > 0 ? 'warning' : 'info',
      metricValue: totalNonRespondedOpportunities,
      description: `${totalNonRespondedOpportunities} category-matched vendor opportunities did not result in a bid submission.`,
      recommendation: 'Review RFQ closing windows, estimated budgets, and send reminder alerts to verified category vendors.',
    },
  ];

  return {
    generatedAt: now.toISOString(),
    filters: {
      startDate: filter.startDate ? filter.startDate.toISOString() : null,
      endDate: filter.endDate ? filter.endDate.toISOString() : null,
      category: filter.category || 'all',
      status: filter.status || 'all',
    },
    summary: {
      totalProcurements,
      gotResponses,
      totalResponsesReceived,
      stillLive,
      openPastDue,
      expiredOrClosed,
      noResponses,
      zeroInvitationCount,
      responseRatePercent,
      totalMatchedOpportunities,
      totalNonRespondedOpportunities,
      sellerReadiness: {
        totalSellers,
        verifiedSellers,
        underReviewSellers,
        unverifiedSellers,
        verifiedAndBidEligible,
        sellersWithoutCategories,
        totalCategories: categories.length,
        totalProducts: products.length,
        totalServices: services.length,
      },
    },
    rootCauses,
    procurements,
    categorySupplyDemand,
    dailyTrend,
  };
}

export interface CategoryVendorItem {
  userId: number;
  sellerName: string;
  organizationName: string | null;
  email: string | null;
  phone: string | null;
  verificationStatus: string;
  participateInBid: boolean;
  productCount: number;
}

export async function buildCategoryVolumeReport() {
  const [categories, purchaseOrders, auctions, sellers, products, services, bids] = await Promise.all([
    prisma.category.findMany({
      where: { isActive: true },
      select: { id: true, name: true, slug: true },
      orderBy: { name: 'asc' },
    }),
    prisma.purchaseOrder.findMany({
      select: {
        id: true,
        amount: true,
        totalValue: true,
        sourceType: true,
        sourceId: true,
        metadata: true,
        tender: {
          select: {
            category: true,
            categoryId: true,
            categoryRef: { select: { id: true, name: true } },
          },
        },
        items: {
          select: {
            product: {
              select: {
                categoryId: true,
                category: { select: { id: true, name: true } },
              },
            },
          },
        },
      },
    }),
    prisma.auction.findMany({ select: { id: true, category: true } }),
    prisma.sellerProfile.findMany({
      select: {
        userId: true,
        businessName: true,
        mobile: true,
        productCategories: true,
        verificationStatusEnum: true,
        participateInBid: true,
        user: { select: { id: true, name: true, email: true, mobile: true } },
        organization: { select: { organizationName: true } },
      },
    }),
    prisma.product.findMany({
      select: {
        sellerId: true,
        categoryId: true,
        category: { select: { id: true, name: true } },
      },
    }),
    prisma.service.findMany({
      select: {
        sellerId: true,
        categoryId: true,
        category: { select: { id: true, name: true } },
      },
    }),
    prisma.procurementBid.findMany({
      select: { id: true, category: true },
    }),
  ]);

  const categoryIdMap = new Map<number, { id: number; name: string }>();
  const categoryNameMap = new Map<string, { id: number; name: string }>();
  for (const c of categories) {
    categoryIdMap.set(c.id, c);
    categoryNameMap.set(c.name.trim().toLowerCase(), c);
  }

  const auctionCategoryMap = new Map<number, string>();
  for (const a of auctions) {
    if (a.category) auctionCategoryMap.set(a.id, a.category);
  }

  const resolveCategory = (rawName?: string | null, rawId?: number | null) => {
    if (rawId && categoryIdMap.has(rawId)) return categoryIdMap.get(rawId)!;
    if (!rawName || !rawName.trim()) return null;
    const clean = rawName.trim().toLowerCase();
    if (categoryNameMap.has(clean)) return categoryNameMap.get(clean)!;
    for (const [key, cat] of categoryNameMap.entries()) {
      if (clean.includes(key) || key.includes(clean)) return cat;
    }
    return null;
  };

  interface Agg {
    categoryId: number | null;
    category: string;
    transactionCount: number;
    totalAmount: number;
  }
  const poStats = new Map<string, Agg>();

  for (const po of purchaseOrders) {
    const meta = (po.metadata || {}) as Record<string, unknown>;
    const auctionId = (meta.auctionId as number | undefined) || (po.sourceType === 'auction' ? po.sourceId : null);
    const auctionCat = auctionId ? auctionCategoryMap.get(Number(auctionId)) : undefined;

    let resolved: { id: number; name: string } | null = null;
    for (const item of po.items) {
      if (item.product?.category) {
        resolved = item.product.category;
        break;
      }
      if (item.product?.categoryId) {
        resolved = resolveCategory(null, item.product.categoryId);
        if (resolved) break;
      }
    }
    if (!resolved && po.tender) {
      resolved = po.tender.categoryRef || resolveCategory(po.tender.category, po.tender.categoryId);
    }
    if (!resolved && auctionCat) resolved = resolveCategory(auctionCat, null);
    if (!resolved && typeof meta.category === 'string') resolved = resolveCategory(meta.category, null);

    const key = resolved ? resolved.name : 'General / Uncategorized';
    const catId = resolved ? resolved.id : null;
    const val = Number(po.totalValue || po.amount || 0);
    const existing = poStats.get(key) || { categoryId: catId, category: key, transactionCount: 0, totalAmount: 0 };
    existing.transactionCount += 1;
    existing.totalAmount += Number.isFinite(val) ? val : 0;
    poStats.set(key, existing);
  }

  // Index products per seller + category
  const sellerCatProdCount = new Map<string, number>();
  const catProdCount = new Map<string, number>();
  const catServCount = new Map<string, number>();
  const sellerCatSet = new Map<number, Set<string>>();

  for (const p of products) {
    const cName = p.category?.name?.trim();
    if (!cName) continue;
    const lower = cName.toLowerCase();
    catProdCount.set(lower, (catProdCount.get(lower) || 0) + 1);
    sellerCatProdCount.set(`${p.sellerId}:${lower}`, (sellerCatProdCount.get(`${p.sellerId}:${lower}`) || 0) + 1);
    if (!sellerCatSet.has(p.sellerId)) sellerCatSet.set(p.sellerId, new Set());
    sellerCatSet.get(p.sellerId)!.add(lower);
  }
  for (const sv of services) {
    const cName = sv.category?.name?.trim();
    if (!cName) continue;
    const lower = cName.toLowerCase();
    catServCount.set(lower, (catServCount.get(lower) || 0) + 1);
    if (!sellerCatSet.has(sv.sellerId)) sellerCatSet.set(sv.sellerId, new Set());
    sellerCatSet.get(sv.sellerId)!.add(lower);
  }

  const catRfqCount = new Map<string, number>();
  for (const b of bids) {
    const lower = b.category.trim().toLowerCase();
    catRfqCount.set(lower, (catRfqCount.get(lower) || 0) + 1);
  }

  const allCategoryNames = new Set<string>([
    ...categories.map((c) => c.name),
    ...poStats.keys(),
    ...bids.map((b) => b.category.trim()),
  ]);

  const totalTransactions = [...poStats.values()].reduce((s, x) => s + x.transactionCount, 0);
  const totalTransactionValue = [...poStats.values()].reduce((s, x) => s + x.totalAmount, 0);

  const enrichedCategories = [...allCategoryNames].map((catName) => {
    const lower = catName.toLowerCase();
    const po = poStats.get(catName) || {
      categoryId: categoryNameMap.get(lower)?.id ?? null,
      category: catName,
      transactionCount: 0,
      totalAmount: 0,
    };

    const matchedSellers = sellers.filter((s) => {
      const inProfile = (s.productCategories || []).some((pc) => pc.trim().toLowerCase() === lower);
      const inCatalog = sellerCatSet.get(s.userId)?.has(lower) ?? false;
      return inProfile || inCatalog;
    });

    const vendors: CategoryVendorItem[] = matchedSellers.map((s) => ({
      userId: s.userId,
      sellerName: s.user?.name || 'Unknown Seller',
      organizationName: s.organization?.organizationName || s.businessName || null,
      email: safeDecrypt(s.user?.email),
      phone: safeDecrypt(s.mobile) || safeDecrypt(s.user?.mobile),
      verificationStatus: s.verificationStatusEnum || 'UNVERIFIED',
      participateInBid: s.participateInBid,
      productCount: sellerCatProdCount.get(`${s.userId}:${lower}`) || 0,
    }));

    const verifiedVendorCount = vendors.filter((v) => v.verificationStatus === 'VERIFIED').length;
    const underReviewVendorCount = vendors.filter((v) => v.verificationStatus === 'UNDER_REVIEW').length;

    return {
      categoryId: po.categoryId,
      category: catName,
      transactionCount: po.transactionCount,
      totalAmount: po.totalAmount,
      percentageTransactions: totalTransactions > 0 ? Number(((po.transactionCount / totalTransactions) * 100).toFixed(1)) : 0,
      percentageValue: totalTransactionValue > 0 ? Number(((po.totalAmount / totalTransactionValue) * 100).toFixed(1)) : 0,
      vendorCount: vendors.length,
      verifiedVendorCount,
      underReviewVendorCount,
      productCount: catProdCount.get(lower) || 0,
      serviceCount: catServCount.get(lower) || 0,
      rfqCount: catRfqCount.get(lower) || 0,
      vendors,
    };
  });

  enrichedCategories.sort(
    (a, b) =>
      b.transactionCount - a.transactionCount ||
      b.vendorCount - a.vendorCount ||
      b.rfqCount - a.rfqCount ||
      a.category.localeCompare(b.category)
  );

  const topByAmount = [...enrichedCategories].sort((a, b) => b.totalAmount - a.totalAmount)[0];
  const topByVendor = [...enrichedCategories].sort((a, b) => b.vendorCount - a.vendorCount)[0];

  return {
    summary: {
      totalCategories: enrichedCategories.length,
      totalCategoriesInSystem: categories.length,
      categoriesWithVendors: enrichedCategories.filter((c) => c.vendorCount > 0).length,
      zeroVendorCategories: enrichedCategories.filter((c) => c.vendorCount === 0).length,
      totalTransactions,
      totalTransactionValue,
      averageTransactionValue: totalTransactions > 0 ? Math.round(totalTransactionValue / totalTransactions) : 0,
      topCategory: topByAmount && topByAmount.totalAmount > 0 ? topByAmount.category : topByVendor?.category || 'None',
      topVendorCategory: topByVendor ? `${topByVendor.category} (${topByVendor.vendorCount})` : 'None',
      highestTransactionVolume: enrichedCategories.length > 0 ? Math.max(...enrichedCategories.map((c) => c.transactionCount)) : 0,
      totalRegisteredVendors: sellers.length,
      verifiedBidEligibleVendors: sellers.filter((s) => s.verificationStatusEnum === 'VERIFIED' && s.participateInBid).length,
      totalRfqsFloated: bids.length,
    },
    categories: enrichedCategories,
  };
}

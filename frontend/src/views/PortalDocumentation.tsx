'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  FileText,
  Gavel,
  HelpCircle,
  Lock,
  PackageCheck,
  Pause,
  Play,
  Printer,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingCart,
  Truck,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { isShgUser } from '../lib/shg';
import { DocumentPreviewModal } from '../components/DocumentPreviewModal';
import type { DocumentPreview } from '../lib/files';
import { cn } from '../lib/utils';
import { MarketplaceFooter } from '../features/marketplace/components/MarketplaceFooter';

type RoleKey = 'buyer' | 'seller' | 'shg' | 'admin';
type ScopeKey = RoleKey | 'all';
type SectionTabId = 'workflows' | 'procurement';

interface RoleGuide {
  id: RoleKey;
  shortLabel: string;
  title: string;
  subtitle: string;
}

interface ProcurementMethod {
  id: 'direct' | 'rfq' | 'era' | 'tender' | 'rfp' | 'rate_contract';
  method: string;
  badge: string;
  bestFor: string;
  reachAndPackets: string;
  evaluationAndCycle: string;
  sellerEligibility: string;
  shgEligibility: string;
  buyerSteps: string[];
  supplierSteps: string[];
  shgSteps: string[];
  example: string;
}

interface LifecycleStage {
  id: string;
  step: number;
  code: string;
  title: string;
  actor: string;
  sla: string;
  summary: string;
  invariantNote: string;
  sellerActionLabel?: string;
  buyerActionLabel?: string;
  shgActionLabel?: string;
  sellerGuidance: string;
  buyerGuidance: string;
  shgGuidance: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface PdfManualItem {
  id: string;
  chapter: string;
  title: string;
  summary: string;
  pagesLabel: string;
  primaryRole: RoleKey | 'common';
  roles: RoleKey[];
  category: string;
  path: string;
}

const USER_GUIDE_PDF_MANUALS: PdfManualItem[] = [
  {
    id: 'uploading-products-seller-catalogue',
    chapter: '01',
    title: 'Uploading Products in My Catalogue',
    summary: '4-step wizard covering product info, HSN/SAC, GST calculation, photos, and publishing.',
    pagesLabel: '5 Pages • Steps 1–9',
    primaryRole: 'seller',
    roles: ['seller'],
    category: 'Catalogue',
    path: '/docs/manuals/uploading-products-seller-catalogue.pdf',
  },
  {
    id: 'shg-catalogue-and-marketplace-upload',
    chapter: '01',
    title: 'SHG Catalogue & Marketplace Upload',
    summary: 'Step-by-step SHG product listing, HSN/SAC, pricing, media upload, and marketplace visibility.',
    pagesLabel: '5 Pages • Steps 1–9',
    primaryRole: 'shg',
    roles: ['shg'],
    category: 'SHG Catalogue',
    path: '/docs/manuals/shg-catalogue-and-marketplace-upload.pdf',
  },
  {
    id: 'products-information-edit-option',
    chapter: '02',
    title: 'Editing Product Information',
    summary: 'Update existing product details, attributes, GST rates, and technical specifications.',
    pagesLabel: '3 Pages • Steps 1–5',
    primaryRole: 'seller',
    roles: ['seller', 'shg'],
    category: 'Catalogue',
    path: '/docs/manuals/products-information-edit-option.pdf',
  },
  {
    id: 'remove-products-from-marketplace',
    chapter: '03',
    title: 'Disabling & Removing Marketplace Products',
    summary: 'Disable active listings from My Catalogue and verify INACTIVE status on marketplace.',
    pagesLabel: '3 Pages • Steps 1–5',
    primaryRole: 'seller',
    roles: ['seller', 'shg'],
    category: 'Catalogue',
    path: '/docs/manuals/remove-products-from-marketplace.pdf',
  },
  {
    id: 'buyer-procurement-guide',
    chapter: '01',
    title: 'Buyer Procurement Creation Guide',
    summary: 'Complete walkthrough of the 10-step procurement wizard, RFQ/RFP/Tender & e-RA publishing.',
    pagesLabel: 'Full Guide',
    primaryRole: 'buyer',
    roles: ['buyer'],
    category: 'Procurement',
    path: '/docs/manuals/buyer-procurement-guide.pdf',
  },
  {
    id: 'add-extra-delivery-address',
    chapter: '02',
    title: 'Adding Extra Delivery Addresses',
    summary: 'Add consignee locations, GST state codes, place of supply, and set primary address.',
    pagesLabel: '3 Pages • Steps 1–6',
    primaryRole: 'buyer',
    roles: ['buyer'],
    category: 'Administration',
    path: '/docs/manuals/add-extra-delivery-address.pdf',
  },
  {
    id: 'chat-with-sellers-guide',
    chapter: '03',
    title: 'Chatting with Sellers & Quote Requests',
    summary: 'Search verified suppliers, send quote inquiries, and open direct portal chat threads.',
    pagesLabel: '4 Pages • Steps 1–7',
    primaryRole: 'buyer',
    roles: ['buyer'],
    category: 'Messaging',
    path: '/docs/manuals/chat-with-sellers-guide.pdf',
  },
  {
    id: 'stamp-and-signatures-guide',
    chapter: '04',
    title: 'Official Stamp & Authorized Signature Setup',
    summary: 'Upload organization round stamp and authorized signatory image for POs and invoices.',
    pagesLabel: '3 Pages • Steps 1–6',
    primaryRole: 'common',
    roles: ['buyer', 'seller', 'shg'],
    category: 'Org Branding',
    path: '/docs/manuals/stamp-and-signatures-guide.pdf',
  },
  {
    id: 'user-roles-and-sub-users',
    chapter: '05',
    title: 'Team Management & Sub-User Roles',
    summary: 'Invite organization team members, assign RBAC role permissions, and send login credentials.',
    pagesLabel: '4 Pages • Steps 1–5',
    primaryRole: 'common',
    roles: ['buyer', 'seller', 'shg', 'admin'],
    category: 'Team & RBAC',
    path: '/docs/manuals/user-roles-and-sub-users.pdf',
  },
  {
    id: 'disputes-resolution-guide',
    chapter: '06',
    title: 'Raising & Resolving PO Disputes',
    summary: 'Submit Purchase Order disputes, attach supporting evidence, and notify the counterparty.',
    pagesLabel: '3 Pages • Steps 1–5',
    primaryRole: 'common',
    roles: ['buyer', 'seller', 'shg', 'admin'],
    category: 'Disputes',
    path: '/docs/manuals/disputes-resolution-guide.pdf',
  },
];

const SECTION_TABS: Array<{ id: SectionTabId; label: string; shortLabel: string }> = [
  { id: 'workflows', label: 'User Guide & PDF Manuals', shortLabel: 'User Guide & PDFs' },
  { id: 'procurement', label: 'Procurement Methods & Lifecycle', shortLabel: 'Procurement & Lifecycle' },
];

const METHOD_ORDER_BY_SCOPE: Record<ScopeKey, ProcurementMethod['id'][]> = {
  seller: ['direct', 'rfq', 'era', 'tender', 'rfp', 'rate_contract'],
  shg: ['direct', 'rfq', 'rate_contract', 'tender', 'rfp', 'era'],
  buyer: ['direct', 'rfq', 'tender', 'rfp', 'era', 'rate_contract'],
  admin: ['tender', 'rfq', 'rfp', 'era', 'rate_contract', 'direct'],
  all: ['direct', 'rfq', 'tender', 'rfp', 'era', 'rate_contract'],
};

const PROCUREMENT_METHODS: ProcurementMethod[] = [
  {
    id: 'direct',
    method: 'Direct Purchase (Catalogue & Cart)',
    badge: '0–1 Day • Urgent / Standard',
    bestFor: 'Immediate operational requirements fulfilled directly from verified MSME & SHG catalogues.',
    reachAndPackets: 'Catalogued verified suppliers • Instant cart requisition with single-vendor PO generation',
    evaluationAndCycle: 'Published unit rate + GST • CFA approval -> Direct PO (PO-DP-XXXXXX)',
    sellerEligibility: 'Active DIC-approved MSME profile, Penny-Drop verified bank & active SKU stock/HSN.',
    shgEligibility: 'DIC-verified SHG profile with published cluster items and joint SHG bank details.',
    buyerSteps: ['Search marketplace catalogue', 'Add items to cart', 'Pick Address Book consignee', 'Route CFA approval', 'Generate Direct PO'],
    supplierSteps: ['Keep catalogue pricing & stock updated', 'Accept Direct PO', 'Dispatch with E-Way Bill & Challan', 'Submit GST invoice post-GRN'],
    shgSteps: ['Keep SHG product stock & unit rate active', 'Accept Direct PO on /shg/orders', 'Dispatch cluster batch', 'Track direct payout on /shg/payments'],
    example: 'Plant maintenance orders emergency welding rods from a verified local MSME with same-day CFA sign-off.',
  },
  {
    id: 'rfq',
    method: 'RFQ (Request for Quotation)',
    badge: '5–7 Days • Competitive Quotes',
    bestFor: 'Defined goods, hardware, and safety consumables needing competitive landed-cost quotes.',
    reachAndPackets: 'Open to district MSMEs/SHGs or invited pool • Single or Two-Packet (Cover 1 + Cover 2)',
    evaluationAndCycle: 'Lowest Landed Cost (L1 = Base + GST + Freight) • 100% single-winner award',
    sellerEligibility: 'Zero EMD • Valid GSTIN, Udyam & category capability match.',
    shgEligibility: 'Zero EMD • Relaxed turnover/prior-experience criteria for Mission Shakti / NRLM SHGs.',
    buyerSteps: ['Create RFQ in 10-step wizard', 'Publish to eligible suppliers', 'Answer pre-bid queries', 'Compare landed quotes', 'Award 100% to L1'],
    supplierSteps: ['Inspect RFQ specs & BOQ', 'Post clarification if needed', 'Submit Cover 1 + Cover 2 quote', 'Accept Award & PO sequentially'],
    shgSteps: ['Browse preferential RFQs on /shg/opportunities', 'Submit zero-EMD quote (with CRP support)', 'Accept Award & PO', 'Coordinate cluster delivery'],
    example: 'Buyer issues an RFQ for 500 ISI safety helmets; 4 MSMEs quote and 100% goes to lowest landed L1.',
  },
  {
    id: 'era',
    method: 'Dynamic Reverse Auction (e-RA)',
    badge: '1–3 Days • Live Price Discovery',
    bestFor: 'Standardized bulk commodities and packaging where live downward bidding drives best value.',
    reachAndPackets: 'Pre-qualified bidders auto-enrolled • Anonymized live console showing only L1 & own rank',
    evaluationAndCycle: 'Decremental live bids • 5-min Anti-Sniping extension • Dynamic L1 locked at 00:00:00',
    sellerEligibility: 'Zero EMD • Pre-qualified initial quote sets your starting ceiling.',
    shgEligibility: 'Zero EMD • Eligible after initial technical qualification on standard bulk lots.',
    buyerSteps: ['Set ceiling, min decrement & duration', 'Monitor live anonymized leaderboard', 'Close auction', 'Award dynamic L1'],
    supplierSteps: ['Join live console from initial bid', 'Track anonymized L1 & own rank', 'Place compliant decremental bids', 'Accept final L1 Award & PO'],
    shgSteps: ['Qualify initial technical lot', 'Monitor live anonymized rate with CRP', 'Submit lower decremental rate if viable', 'Accept L1 Award & PO'],
    example: 'A bid in the final 2 minutes triggers the 5-minute anti-sniping timer so every qualified MSME has fair response time.',
  },
  {
    id: 'tender',
    method: 'Open / Limited Tender',
    badge: '10–45 Days • Capital & High Value',
    bestFor: 'High-value public NIT procurement (Open) or pre-vetted specialized fabricators (Limited).',
    reachAndPackets: 'Mandatory Two-Packet with cryptographic Cover 2 Technical Bias Lock until 100% Cover 1 scrutiny',
    evaluationAndCycle: 'Cover 1 technical gate -> Unseal qualified Cover 2 -> Comparative Statement L1',
    sellerEligibility: 'Zero EMD & Zero PBG • Upload Cover 1 ISO/technical proofs + sealed Cover 2 commercial bid.',
    shgEligibility: 'Zero EMD & Zero PBG • Preferential MSME/SHG consideration with relaxed turnover norms.',
    buyerSteps: ['Publish NIT / invite pool', 'Issue corrigenda if required', 'Complete 100% Cover 1 scrutiny', 'Sanction CS L1', 'Sequential Award & PO'],
    supplierSteps: ['Download NIT & spec sheets', 'Upload Cover 1 proofs + locked Cover 2', 'Respond to clarifications', 'Accept Award & PO if L1'],
    shgSteps: ['Review reserved/preferential NIT', 'Upload SHG docs in Cover 1 + sealed price', 'Respond to DIC/buyer queries', 'Accept Award & PO'],
    example: 'Disqualified Cover 2 commercial bids remain cryptographically locked; qualified L1 wins 100% with Zero PBG.',
  },
  {
    id: 'rfp',
    method: 'RFP (Request for Proposal)',
    badge: '14–21 Days • Services & Works',
    bestFor: 'Turnkey maintenance, engineering services, catering, housekeeping, and consulting.',
    reachAndPackets: 'Mandatory Two-Packet (Cover 1 Technical Methodology + Cover 2 Commercial Bid)',
    evaluationAndCycle: 'QCBS (e.g. 70% Technical + 30% Financial) or Technical Gate + L1',
    sellerEligibility: 'Zero EMD • Service credentials, manpower/SLA plan in Cover 1 + milestone pricing in Cover 2.',
    shgEligibility: 'Zero EMD • Ideal for SHG facility catering, tailoring, cleaning & agro-service contracts.',
    buyerSteps: ['Define SOW & QCBS weights', 'Publish RFP', 'Score Cover 1 proposals', 'Unseal qualified Cover 2', 'Award milestone contract'],
    supplierSteps: ['Review SOW & QCBS rubric', 'Submit Cover 1 methodology & team proofs', 'Submit sealed Cover 2 price', 'Deliver SLA milestones'],
    shgSteps: ['Review service scope & SLA checklist', 'Submit SHG capability & staffing plan', 'Submit sealed rate schedule', 'Deliver & log service milestones'],
    example: 'Buyer scores technical maintenance methodology 70% and financial quote 30% with milestone escrow releases.',
  },
  {
    id: 'rate_contract',
    method: 'L1 Comparison & Rate Contract',
    badge: '10–20 Days • Standing Supply',
    bestFor: '1–2 year annual rate agreements and 4-item catalogue comparisons for recurring consumables.',
    reachAndPackets: 'Open or limited pool • Fixed unit-rate schedule for periodic drawal POs',
    evaluationAndCycle: 'Lowest unit landed rate (L1) per schedule item • Standing drawal POs',
    sellerEligibility: 'Zero EMD • Commit fixed unit rate, HSN/GST & lead-time SLA across contract tenure.',
    shgEligibility: 'Zero EMD • Predictable monthly drawal orders for SHG uniforms, stationery, or consumables.',
    buyerSteps: ['Compare up to 4 SKUs or float RC', 'Verify specs & lead time', 'Approve L1 unit rate', 'Issue periodic drawal POs'],
    supplierSteps: ['Quote sustainable unit rate & SLA', 'Accept Rate Contract award', 'Fulfil drawal POs on demand', 'Invoice per approved GRN'],
    shgSteps: ['Bid annual unit rate for cluster goods', 'Accept standing Rate Contract', 'Fulfil monthly drawal batches', 'Track direct bank settlements'],
    example: 'District hospital locks a 12-month Rate Contract for consumables and raises monthly drawal POs at fixed L1 rates.',
  },
];

const LIFECYCLE_STAGES: LifecycleStage[] = [
  {
    id: 'award-offered',
    step: 1,
    code: 'AWARD_OFFERED',
    title: 'Offer L1 Award',
    actor: 'Buyer / CFA',
    sla: 'Sequential Gate 1',
    summary: 'Buyer sanctions and offers 100% of the contract to the evaluated L1 bidder. No PO is created yet.',
    invariantNote: 'Standby bidders (L2, L3) stay in QUALIFIED standby status — never prematurely rejected.',
    buyerActionLabel: 'Offer Award',
    buyerGuidance: 'Sanction Comparative Statement and send Award Offer to L1. Standby L2/L3 stay ready in case L1 declines.',
    sellerGuidance: 'You receive an Award Offer notification. Review BOQ, pricing, and delivery schedule before accepting.',
    shgGuidance: 'SHG President/Secretary receives the Award Offer notification and verifies cluster capacity.',
    icon: Gavel,
  },
  {
    id: 'award-accepted',
    step: 2,
    code: 'AWARD_ACCEPTED',
    title: 'Accept Award',
    actor: 'Seller / SHG',
    sla: 'Instant Fallback Protected',
    summary: 'Winning MSME or SHG formally accepts the contract award terms on the portal.',
    invariantNote: 'If L1 declines, the buyer can immediately offer the award to L2 without re-tendering.',
    sellerActionLabel: 'Accept Award',
    shgActionLabel: 'Accept Award',
    sellerGuidance: 'Open My Bids / Orders and click Accept Award to trigger formal Purchase Order compilation.',
    shgGuidance: 'Open /shg/orders and confirm Accept Award with cluster lead-time readiness.',
    buyerGuidance: 'Await L1 acceptance; if declined, click Offer to Next Qualified (L2) without re-advertising.',
    icon: BadgeCheck,
  },
  {
    id: 'po-generated',
    step: 3,
    code: 'PO_GENERATED',
    title: 'Issue Formal PO',
    actor: 'Buyer / PO Engine',
    sla: 'Zero PBG • 5% Retention',
    summary: 'Formal Purchase Order (PO-YYYY-XXXXXX) is issued with BOQ, consignee Address Book gate, and statutory clauses.',
    invariantNote: 'PBG is waived (Zero PBG); 5% invoice retention and milestone clauses apply automatically.',
    buyerActionLabel: 'Issue PO',
    buyerGuidance: 'Verify consignee Address Book details and issue the compiled PO to the winning supplier.',
    sellerGuidance: 'Inspect the generated PO PDF, consignee gate address, HSN/GST breakdown, and delivery milestones.',
    shgGuidance: 'Verify batch schedule, consignee delivery address, and zero-PBG terms on the compiled PO.',
    icon: FileText,
  },
  {
    id: 'po-accepted',
    step: 4,
    code: 'PO_ACCEPTED',
    title: 'Accept Purchase Order',
    actor: 'Seller / SHG',
    sla: 'Standby Closure Trigger',
    summary: 'Winning supplier accepts the PO, locking delivery commitments and closing standby bids cleanly.',
    invariantNote: 'Only after PO acceptance do standby bidders transition to NOT_SELECTED with closing notices.',
    sellerActionLabel: 'Accept PO',
    shgActionLabel: 'Accept PO',
    sellerGuidance: 'Formally accept the PO so dispatch tracking unlocks and production/fulfillment begins.',
    shgGuidance: 'Accept the collective PO on /shg/orders to lock cluster production milestones.',
    buyerGuidance: 'Once supplier accepts the PO, standby bidders close automatically and shipment tracking begins.',
    icon: CheckCircle2,
  },
  {
    id: 'dispatch-prc',
    step: 5,
    code: 'DISPATCH & PRC',
    title: 'Dispatch & Gate PRC',
    actor: 'Supplier -> Consignee',
    sla: 'E-Way Bill & Challan',
    summary: 'Supplier logs LR/vehicle details, E-Way Bill, and Delivery Challan; buyer gate issues Provisional Receipt (PRC).',
    invariantNote: 'Every transit milestone (CREATED -> SELLER_ACCEPTED -> DISPATCHED -> DELIVERED) is timestamped.',
    sellerActionLabel: 'Dispatch & E-Way Bill',
    shgActionLabel: 'Cluster Dispatch',
    sellerGuidance: 'Update dispatch status, upload E-Way Bill & Challan in Delivery Management, and confirm gate arrival.',
    shgGuidance: 'Log cluster dispatch consignment and delivery challan details to receive gate PRC.',
    buyerGuidance: 'Receiving gate verifies physical arrival and issues Provisional Receipt Certificate (PRC).',
    icon: Truck,
  },
  {
    id: 'grn-48h',
    step: 6,
    code: 'GRN (48h SLA)',
    title: '48h Inspection & GRN',
    actor: 'Buyer Consignee',
    sla: 'Mandatory 48-Hour SLA',
    summary: 'Buyer consignee inspects goods within 48 hours of gate arrival, recording Accepted and Rejected units.',
    invariantNote: 'Short or damaged quantities auto-compute adjusted payables and generate a digital Debit Note.',
    buyerActionLabel: '48h GRN',
    buyerGuidance: 'Complete physical inspection within 48 hours on /grn, enter accepted/rejected counts, and sign off GRN.',
    sellerGuidance: 'Track the 48-hour GRN countdown; download the approved GRN certificate to unlock GST invoicing.',
    shgGuidance: 'Monitor 48-hour GRN verification on /shg/orders; approved GRN unlocks direct settlement billing.',
    icon: PackageCheck,
  },
  {
    id: 'tax-invoice',
    step: 7,
    code: 'TAX_INVOICE',
    title: 'Submit GST / Bill Invoice',
    actor: 'Seller / SHG',
    sla: 'Linked to Approved GRN',
    summary: 'Supplier submits GST tax invoice (IRN, QR, HSN/SAC) or SHG bill strictly matched to accepted GRN units.',
    invariantNote: 'Three-way PO-GRN-Invoice matching prevents billing discrepancies and speeds up finance clearance.',
    sellerActionLabel: 'Dispatch & Invoice',
    shgActionLabel: 'Submit Bill / Invoice',
    sellerGuidance: 'Raise GST Tax Invoice against the approved GRN on /seller/invoices with IRN/HSN details.',
    shgGuidance: 'Submit bill/invoice linked to accepted GRN quantity for direct Finance processing.',
    buyerGuidance: 'Verify three-way PO -> GRN -> Invoice match before initiating corporate payout or escrow release.',
    icon: FileCheck2,
  },
  {
    id: 'settlement-45d',
    step: 8,
    code: 'SETTLEMENT (45d)',
    title: '45-Day Direct Payment',
    actor: 'Buyer Finance -> Supplier',
    sla: 'Max 45 Days (MSMED Act)',
    summary: 'Settled directly via Rail A (verified offline NEFT/RTGS/UTR slip) or Rail B (2FA OTP Digital Escrow release).',
    invariantNote: 'MSMED Act Section 15/16 enforces a 45-day ceiling with 3x RBI Bank Rate interest alerts if overdue.',
    sellerActionLabel: '45-Day Payment',
    shgActionLabel: 'Direct Bank Payout',
    buyerActionLabel: 'Release Escrow',
    sellerGuidance: 'Confirm UTR reference or escrow settlement in Payments and download settled voucher (<= 45 days).',
    shgGuidance: 'Verify direct bank credit into the joint SHG savings account on /shg/payments with zero intermediary fees.',
    buyerGuidance: 'Upload verified NEFT/RTGS UTR slip or authorize 2FA OTP escrow release within 45 days of GRN.',
    icon: CreditCard,
  },
];

function buildRoleGuides(isMasterAdmin: boolean): RoleGuide[] {
  return [
    {
      id: 'seller',
      shortLabel: 'Seller (MSME)',
      title: 'Seller / MSME Supplier',
      subtitle: 'Zero-EMD bidding, flat-category catalogue, sequential Award/PO acceptance, dispatch & 45-day payouts.',
    },
    {
      id: 'shg',
      shortLabel: 'SHG Federation',
      title: 'Women SHG Producer Federation',
      subtitle: 'Mission Shakti / NRLM / OLM onboarding, cluster storefront, preferential tenders & direct SHG payouts.',
    },
    {
      id: 'buyer',
      shortLabel: 'Buyer',
      title: 'Buyer / Institutional Procurer',
      subtitle: '10-step procurement wizard, Technical Bias Lock scrutiny, L1 award, 48h GRN & 45-day escrow settlement.',
    },
    {
      id: 'admin',
      shortLabel: isMasterAdmin ? 'Master Admin' : 'Admin / DIC',
      title: isMasterAdmin ? 'Master Admin & System Governance' : 'District Administrator / DIC Officer',
      subtitle: 'KYB scrutiny, flat-category & RBAC governance, anti-fraud telemetry, dispute arbitration & district MIS.',
    },
  ];
}
function canAccessHref(href: string, user: any, isShg: boolean): boolean {
  const clean = href.split('?')[0];
  const publicPaths = [
    '/register',
    '/buyer/register',
    '/seller/register',
    '/hershg/register',
    '/help',
    '/user-guide',
    '/marketplace/products',
    '/marketplace/services',
    '/marketplace/compare',
    '/marketplace/benefits',
  ];
  if (publicPaths.includes(clean)) return true;

  if (!user) return clean === '/login';
  if (clean === '/login') return false;

  const role = String(user.role || '').toLowerCase();
  if (clean.startsWith('/master-admin')) return role === 'master_admin';
  if (clean.startsWith('/admin')) {
    return role === 'admin' || (role === 'master_admin' && clean === '/admin/disputes');
  }
  if (clean.startsWith('/buyer/')) return role === 'buyer';
  if (clean.startsWith('/shg/')) return role === 'shg' || isShg;
  if (clean === '/seller/onboarding') return role === 'seller' && !isShg;
  if (clean.startsWith('/seller/')) return role === 'seller' || role === 'shg' || isShg;

  if (['/cart', '/cart/approvals'].includes(clean)) return role === 'buyer';
  if (clean === '/approvals') return ['buyer', 'admin', 'master_admin'].includes(role);
  if (['/orders', '/grn'].includes(clean)) return ['buyer', 'seller', 'shg', 'admin'].includes(role);
  if (clean === '/payments' || clean.startsWith('/payments/') || clean === '/escrow') {
    return ['buyer', 'seller', 'shg', 'admin'].includes(role);
  }
  if (clean === '/reports') return ['buyer', 'seller', 'shg'].includes(role);
  if (['/org/team', '/dashboard', '/settings/notifications', '/profile'].includes(clean)) return true;

  return false;
}

function roleLabelForPath(href: string): string {
  const clean = href.split('?')[0];
  if (clean.startsWith('/master-admin')) return 'Master Admin screen';
  if (clean.startsWith('/admin')) return 'Admin screen';
  if (clean.startsWith('/buyer/') || clean === '/cart' || clean === '/approvals') return 'Buyer Portal screen';
  if (clean.startsWith('/shg/')) return 'SHG Portal screen';
  if (clean.startsWith('/seller/')) return 'Seller screen';
  return 'Authenticated screen';
}

function isStagePrimaryForScope(stage: LifecycleStage, scope: ScopeKey): boolean {
  if (scope === 'seller') return Boolean(stage.sellerActionLabel);
  if (scope === 'buyer') return Boolean(stage.buyerActionLabel);
  if (scope === 'shg') return Boolean(stage.shgActionLabel);
  return true;
}

function getStageBadgeForScope(stage: LifecycleStage, scope: ScopeKey): string | null {
  if (scope === 'seller') return stage.sellerActionLabel || null;
  if (scope === 'buyer') return stage.buyerActionLabel || null;
  if (scope === 'shg') return stage.shgActionLabel || null;
  return null;
}

function getStageGuidanceForScope(stage: LifecycleStage, scope: ScopeKey): string {
  if (scope === 'seller') return stage.sellerGuidance;
  if (scope === 'buyer') return stage.buyerGuidance;
  if (scope === 'shg') return stage.shgGuidance;
  return stage.summary;
}

function getStageActionHref(stageId: string, scope: ScopeKey, isMasterAdmin: boolean): { href: string; label: string } | null {
  if (scope === 'seller') {
    if (stageId === 'award-offered' || stageId === 'award-accepted') return { href: '/seller/bids', label: 'Open My Bids' };
    if (stageId === 'po-generated' || stageId === 'po-accepted') return { href: '/orders', label: 'Manage Purchase Orders' };
    if (stageId === 'dispatch-prc') return { href: '/seller/delivery-management', label: 'Delivery Management' };
    if (stageId === 'grn-48h') return { href: '/grn', label: 'Track GRN Status' };
    if (stageId === 'tax-invoice') return { href: '/seller/invoices', label: 'Submit GST Invoice' };
    if (stageId === 'settlement-45d') return { href: '/payments/transactions', label: 'View Payments' };
  }
  if (scope === 'shg') {
    if (stageId === 'award-offered' || stageId === 'award-accepted' || stageId === 'po-generated' || stageId === 'po-accepted') {
      return { href: '/shg/orders', label: 'Open SHG Orders' };
    }
    if (stageId === 'dispatch-prc' || stageId === 'grn-48h') return { href: '/shg/orders', label: 'Track Dispatch & GRN' };
    if (stageId === 'tax-invoice' || stageId === 'settlement-45d') return { href: '/shg/payments', label: 'View SHG Payouts' };
  }
  if (scope === 'buyer') {
    if (stageId === 'award-offered' || stageId === 'award-accepted') return { href: '/buyer/my-procurements', label: 'My Procurements' };
    if (stageId === 'po-generated' || stageId === 'po-accepted') return { href: '/orders', label: 'Purchase Orders' };
    if (stageId === 'dispatch-prc' || stageId === 'grn-48h') return { href: '/grn', label: 'Inspect & Issue GRN' };
    if (stageId === 'tax-invoice' || stageId === 'settlement-45d') return { href: '/buyer/payments', label: 'Payments & Escrow' };
  }
  if (scope === 'admin') {
    if (stageId === 'dispatch-prc' || stageId === 'grn-48h') {
      return { href: isMasterAdmin ? '/master-admin/orders' : '/admin/delivery', label: 'Delivery Oversight' };
    }
    return { href: isMasterAdmin ? '/master-admin' : '/admin/reports', label: isMasterAdmin ? 'Master Console' : 'District MIS Reports' };
  }
  return null;
}

export default function PortalDocumentation() {
  const { user } = useAuth();
  const isShg = isShgUser(user);
  const isMasterAdmin = user?.role === 'master_admin';

  const detectedRole: RoleKey | null = useMemo(() => {
    if (!user) return null;
    if (user.role === 'admin' || user.role === 'master_admin') return 'admin';
    if (user.role === 'shg' || isShg) return 'shg';
    if (user.role === 'seller') return 'seller';
    if (user.role === 'buyer') return 'buyer';
    return null;
  }, [user, isShg]);

  // Strict locking: Seller, Buyer, SHG never switch roles; only Guest and Admin/Master Admin can switch perspectives.
  const canSwitchScope = !user || detectedRole === 'admin';

  const [selectedScope, setSelectedScope] = useState<ScopeKey>(() => {
    if (!user) return 'buyer';
    if (detectedRole === 'admin') return 'admin';
    return detectedRole || 'buyer';
  });
  const [activeSection, setActiveSection] = useState<SectionTabId>('workflows');
  const [procurementSubView, setProcurementSubView] = useState<'methods' | 'lifecycle'>('methods');
  const [query, setQuery] = useState('');
  const [manualCategory, setManualCategory] = useState<string>('all');
  const [selectedMethodId, setSelectedMethodId] = useState<ProcurementMethod['id']>('direct');
  const [selectedStageId, setSelectedStageId] = useState<string>(() => {
    if (detectedRole === 'seller' || detectedRole === 'shg') return 'award-accepted';
    return LIFECYCLE_STAGES[0].id;
  });
  const [isFlowPlaying, setIsFlowPlaying] = useState(true);
  const [isFlowHovered, setIsFlowHovered] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<DocumentPreview | null>(null);

  const hasManuallySelectedScopeRef = useRef(false);
  const sectionTabRefs = useRef<Record<SectionTabId, HTMLButtonElement | null>>({
    workflows: null,
    procurement: null,
  });

  useEffect(() => {
    if (detectedRole && !hasManuallySelectedScopeRef.current) {
      setSelectedScope(detectedRole);
      setSelectedMethodId(METHOD_ORDER_BY_SCOPE[detectedRole][0]);
      if (detectedRole === 'seller' || detectedRole === 'shg') {
        setSelectedStageId('award-accepted');
      } else {
        setSelectedStageId(LIFECYCLE_STAGES[0].id);
      }
    }
  }, [detectedRole]);

  // Effective scope enforces strict role isolation for non-admin logged-in users
  const effectiveScope: ScopeKey = useMemo(() => {
    if (detectedRole && detectedRole !== 'admin') return detectedRole;
    return selectedScope;
  }, [detectedRole, selectedScope]);

  const activeWorkflowRole: RoleKey = effectiveScope === 'all' ? 'admin' : effectiveScope;

  const roleGuides = useMemo(() => buildRoleGuides(isMasterAdmin), [isMasterAdmin]);

  const currentRoleGuide = useMemo(
    () => roleGuides.find((guide) => guide.id === activeWorkflowRole) || roleGuides[0],
    [roleGuides, activeWorkflowRole]
  );

  const normalizedQuery = query.trim().toLowerCase();

  // Intelligently role-filtered & sorted PDF User Guide Manuals
  const roleScopedPdfManuals = useMemo(() => {
    const roleMatched =
      effectiveScope === 'all' || effectiveScope === 'admin'
        ? USER_GUIDE_PDF_MANUALS
        : USER_GUIDE_PDF_MANUALS.filter((m) => m.roles.includes(effectiveScope));

    return [...roleMatched].sort((a, b) => {
      if (effectiveScope !== 'all') {
        const aPrimary = a.primaryRole === effectiveScope ? 0 : a.primaryRole === 'common' ? 2 : 1;
        const bPrimary = b.primaryRole === effectiveScope ? 0 : b.primaryRole === 'common' ? 2 : 1;
        if (aPrimary !== bPrimary) return aPrimary - bPrimary;
      }
      return a.chapter.localeCompare(b.chapter);
    });
  }, [effectiveScope]);

  const manualCategories = useMemo(() => {
    const cats = Array.from(new Set(roleScopedPdfManuals.map((m) => m.category)));
    return ['all', ...cats];
  }, [roleScopedPdfManuals]);

  const filteredPdfManuals = useMemo(() => {
    const byCategory =
      manualCategory === 'all'
        ? roleScopedPdfManuals
        : roleScopedPdfManuals.filter((m) => m.category === manualCategory);

    if (!normalizedQuery) return byCategory;
    return byCategory.filter((m) =>
      `${m.chapter} ${m.title} ${m.summary} ${m.category} ${m.pagesLabel}`
        .toLowerCase()
        .includes(normalizedQuery)
    );
  }, [roleScopedPdfManuals, manualCategory, normalizedQuery]);

  const workflowsMatchCount = filteredPdfManuals.length;

  // Intelligently sorted & scoped Procurement Methods for Tab 2
  const orderedProcurementMethods = useMemo(() => {
    const order = METHOD_ORDER_BY_SCOPE[effectiveScope];
    const map = new Map(PROCUREMENT_METHODS.map((item) => [item.id, item]));
    return order.map((id) => map.get(id)).filter((item): item is ProcurementMethod => Boolean(item));
  }, [effectiveScope]);

  const filteredProcurementMethods = useMemo(() => {
    if (!normalizedQuery) return orderedProcurementMethods;
    return orderedProcurementMethods.filter((flow) => {
      const scopedSteps =
        effectiveScope === 'buyer'
          ? flow.buyerSteps.join(' ')
          : effectiveScope === 'seller'
            ? `${flow.supplierSteps.join(' ')} ${flow.sellerEligibility}`
            : effectiveScope === 'shg'
              ? `${flow.shgSteps.join(' ')} ${flow.shgEligibility}`
              : `${flow.buyerSteps.join(' ')} ${flow.supplierSteps.join(' ')} ${flow.shgSteps.join(' ')}`;
      return `${flow.method} ${flow.badge} ${flow.bestFor} ${flow.reachAndPackets} ${flow.evaluationAndCycle} ${flow.example} ${scopedSteps}`
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [orderedProcurementMethods, effectiveScope, normalizedQuery]);

  const filteredLifecycleStages = useMemo(() => {
    if (!normalizedQuery) return LIFECYCLE_STAGES;
    return LIFECYCLE_STAGES.filter((stage) =>
      `${stage.code} ${stage.title} ${stage.actor} ${stage.sla} ${stage.summary} ${stage.invariantNote} ${getStageGuidanceForScope(stage, effectiveScope)}`
        .toLowerCase()
        .includes(normalizedQuery)
    );
  }, [normalizedQuery, effectiveScope]);

  const procurementMatchCount = filteredProcurementMethods.length + filteredLifecycleStages.length;

  const selectedMethod = useMemo(
    () =>
      filteredProcurementMethods.find((flow) => flow.id === selectedMethodId) ||
      filteredProcurementMethods[0] ||
      orderedProcurementMethods[0],
    [filteredProcurementMethods, orderedProcurementMethods, selectedMethodId]
  );

  const selectedStage = useMemo(
    () =>
      filteredLifecycleStages.find((stage) => stage.id === selectedStageId) ||
      filteredLifecycleStages[0] ||
      LIFECYCLE_STAGES[0],
    [filteredLifecycleStages, selectedStageId]
  );

  useEffect(() => {
    if (
      activeSection !== 'procurement' ||
      procurementSubView !== 'lifecycle' ||
      !isFlowPlaying ||
      isFlowHovered ||
      filteredLifecycleStages.length <= 1
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setSelectedStageId((prevId) => {
        const currentIdx = filteredLifecycleStages.findIndex((s) => s.id === prevId);
        const nextIdx = currentIdx >= 0 ? (currentIdx + 1) % filteredLifecycleStages.length : 0;
        return filteredLifecycleStages[nextIdx].id;
      });
    }, 3500);
    return () => window.clearInterval(timer);
  }, [activeSection, procurementSubView, isFlowPlaying, isFlowHovered, filteredLifecycleStages]);

  const matchCountByTab: Record<SectionTabId, number> = {
    workflows: workflowsMatchCount,
    procurement: procurementMatchCount,
  };

  const handleSelectScope = useCallback((scope: ScopeKey) => {
    hasManuallySelectedScopeRef.current = true;
    setSelectedScope(scope);
    setManualCategory('all');
    setSelectedMethodId(METHOD_ORDER_BY_SCOPE[scope][0]);
    if (scope === 'seller' || scope === 'shg') {
      setSelectedStageId('award-accepted');
    } else {
      setSelectedStageId(LIFECYCLE_STAGES[0].id);
    }
  }, []);

  const handleSectionKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
      let nextIndex: number | null = null;
      if (e.key === 'ArrowRight') nextIndex = (currentIndex + 1) % SECTION_TABS.length;
      else if (e.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + SECTION_TABS.length) % SECTION_TABS.length;
      else if (e.key === 'Home') nextIndex = 0;
      else if (e.key === 'End') nextIndex = SECTION_TABS.length - 1;
      if (nextIndex !== null) {
        e.preventDefault();
        const nextTab = SECTION_TABS[nextIndex].id;
        setActiveSection(nextTab);
        sectionTabRefs.current[nextTab]?.focus();
      }
    },
    []
  );

  const handleSearchChange = useCallback((value: string) => {
    setQuery(value);
  }, []);

  const handlePrintGuide = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  }, []);

  const dashboardHomeHref = isMasterAdmin ? '/master-admin' : isShg ? '/shg/dashboard' : '/dashboard';

  const activeBadgeLabel = useMemo(() => {
    if (detectedRole === 'admin') return isMasterAdmin ? 'Master Admin' : 'Admin / DIC';
    if (detectedRole === 'shg') return 'SHG Federation';
    if (detectedRole === 'seller') return 'Seller (MSME)';
    if (detectedRole === 'buyer') return 'Buyer';
    return `Preview: ${currentRoleGuide.shortLabel}`;
  }, [detectedRole, isMasterAdmin, currentRoleGuide.shortLabel]);

  const headerTitle = useMemo(() => {
    if (effectiveScope === 'all') return 'Enterprise Procurement Operating Guide';
    return `${currentRoleGuide.shortLabel} Operating Guide`;
  }, [effectiveScope, currentRoleGuide.shortLabel]);

  const headerSubtitle = useMemo(() => {
    if (effectiveScope === 'all') {
      return 'Complete reference across Buyer, Seller, SHG & Admin manuals, procurement methods & lifecycle.';
    }
    return currentRoleGuide.subtitle;
  }, [effectiveScope, currentRoleGuide.subtitle]);

  const renderActionControl = (href: string, label: string, variant: 'primary' | 'subtle' = 'subtle') => {
    const allowed = canAccessHref(href, user, isShg);
    if (allowed) {
      return (
        <Link
          href={href}
          className={cn(
            'portal-3d-btn inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f] focus-visible:ring-offset-1',
            variant === 'primary'
              ? 'bg-[#12335f] text-white hover:bg-[#0b2447]'
              : 'border border-slate-200 bg-white text-[#12335f] hover:border-[#12335f]/40 hover:bg-slate-50'
          )}
        >
          <span>{label}</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      );
    }

    if (!user) {
      return (
        <Link
          href={`/login?returnUrl=${encodeURIComponent(href)}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-900 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b2447]"
          title={`Sign in to open ${href}`}
        >
          <Lock className="h-3 w-3 text-slate-600" aria-hidden="true" />
          <span>Sign in: {label}</span>
        </Link>
      );
    }

    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
        title={`${label} is available under ${roleLabelForPath(href)} (${href})`}
      >
        <Lock className="h-3 w-3 text-slate-600" aria-hidden="true" />
        <span>{roleLabelForPath(href)}</span>
      </span>
    );
  };

  const scopeOptions: Array<{ id: ScopeKey; label: string }> = useMemo(() => {
    if (detectedRole === 'admin') {
      return [
        { id: 'admin', label: isMasterAdmin ? 'Master Admin' : 'Admin' },
        { id: 'buyer', label: 'Buyer' },
        { id: 'seller', label: 'Seller' },
        { id: 'shg', label: 'SHG' },
        { id: 'all', label: 'All' },
      ];
    }
    return [
      { id: 'buyer', label: 'Buyer' },
      { id: 'seller', label: 'Seller' },
      { id: 'shg', label: 'SHG' },
      { id: 'admin', label: 'Admin' },
    ];
  }, [detectedRole, isMasterAdmin]);

  const primaryRoleAction = useMemo(() => {
    if (effectiveScope === 'buyer') return { href: '/buyer/procurement/create', label: 'Open 10-Step Wizard' };
    if (effectiveScope === 'seller') return { href: '/seller/opportunities', label: 'Browse Live Events' };
    if (effectiveScope === 'shg') return { href: '/shg/opportunities', label: 'SHG Opportunities' };
    if (effectiveScope === 'admin') {
      return {
        href: isMasterAdmin ? '/master-admin' : '/admin/onboarding',
        label: isMasterAdmin ? 'Master Console' : 'Admin Onboarding',
      };
    }
    return { href: '/marketplace/products', label: 'Explore Marketplace' };
  }, [effectiveScope, isMasterAdmin]);

  return (
    <>
      <div
        className={cn(
          'space-y-4',
          user ? 'w-full pb-6' : 'mx-auto max-w-[1440px] px-4 pt-4 pb-10 sm:px-6 lg:px-8'
        )}
      >
        {/* 1. Compact Portal-Native Header Bar */}
        <section
          aria-labelledby="user-guide-hero-heading"
          className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#12335f] to-indigo-900 px-4 py-3.5 text-white shadow-sm sm:px-6 sm:py-4"
        >
          <div className="pointer-events-none absolute right-0 top-0 h-full w-1/3 bg-gradient-to-l from-white/10 to-transparent" />
          <div className="relative z-10 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-200">
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                  JSG Smile User Guide
                </span>
                <span className="inline-flex items-center gap-1 rounded-md border border-white/20 bg-white/10 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
                  <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {activeBadgeLabel}
                </span>
              </div>
              <h1
                id="user-guide-hero-heading"
                className="font-heading text-lg font-extrabold tracking-tight text-white sm:text-xl"
              >
                {headerTitle}
              </h1>
              <p className="truncate text-xs sm:text-sm font-medium text-indigo-100/85" title={headerSubtitle}>
                {headerSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
              <div className="relative w-full sm:w-64 lg:w-72">
                <label htmlFor="guide-quick-search" className="sr-only">
                  Search user guide manuals, procurement methods, and lifecycle stages
                </label>
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                  aria-hidden="true"
                />
                <input
                  id="guide-quick-search"
                  type="search"
                  value={query}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  placeholder="Search manuals, RFQ, GRN..."
                  className="h-9 w-full rounded-lg border border-white/20 bg-white pl-9 pr-8 text-sm font-medium text-slate-900 placeholder:text-slate-500 focus:border-indigo-300 focus:outline-none focus:ring-2 focus:ring-white/40"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => handleSearchChange('')}
                    aria-label="Clear guide search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handlePrintGuide}
                className="portal-3d-btn inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3.5 text-xs sm:text-sm font-bold text-[#12335f] hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>Print Guide</span>
              </button>

              <Link
                href="/help"
                className="portal-3d-btn inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3.5 text-xs sm:text-sm font-semibold text-white hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <HelpCircle className="h-4 w-4 text-indigo-200" aria-hidden="true" />
                <span>Help &amp; Policies</span>
              </Link>

              {user && (
                <Link
                  href={dashboardHomeHref}
                  className="portal-3d-btn inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3.5 text-xs sm:text-sm font-semibold text-white hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <span>Dashboard</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              )}
            </div>
          </div>
        </section>

        {/* 2. Sub-header: Role Switcher (Guest & Admin ONLY) + Single-Row Tab Bar & Primary Action */}
        <div className="space-y-2.5 print:hidden">
          {canSwitchScope && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-2xs">
              <span className="text-sm font-bold text-[#12335f]">
                {detectedRole === 'admin' ? 'Perspective Filter:' : 'Preview Role Guide:'}
              </span>
              <div
                className="flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label={detectedRole === 'admin' ? 'Select admin perspective' : 'Preview stakeholder guide'}
              >
                {scopeOptions.map((opt) => {
                  const isSelected = effectiveScope === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => handleSelectScope(opt.id)}
                      className={cn(
                        'rounded-lg px-3 py-1.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]',
                        isSelected
                          ? 'bg-[#12335f] text-white shadow-xs'
                          : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-[#12335f]/40 hover:text-[#12335f]'
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xs">
            <div
              role="tablist"
              aria-label="User guide sections"
              className="flex items-center gap-1 overflow-x-auto"
            >
              {SECTION_TABS.map((tab, index) => {
                const isActive = activeSection === tab.id;
                const label =
                  tab.id === 'workflows' && canSwitchScope ? tab.shortLabel : tab.label;
                const matchCount = matchCountByTab[tab.id];
                return (
                  <button
                    key={tab.id}
                    ref={(el) => {
                      sectionTabRefs.current[tab.id] = el;
                    }}
                    id={`guide-tab-${tab.id}`}
                    role="tab"
                    type="button"
                    aria-selected={isActive}
                    aria-controls={`guide-panel-${tab.id}`}
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => setActiveSection(tab.id)}
                    onKeyDown={(e) => handleSectionKeyDown(e, index)}
                    className={cn(
                      'inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]',
                      isActive
                        ? 'portal-3d-btn bg-[#12335f] text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-[#12335f]'
                    )}
                  >
                    <span>{label}</span>
                    <span
                      className={cn(
                        'inline-flex min-w-[22px] items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-bold',
                        isActive
                          ? 'bg-white/20 text-white'
                          : matchCount > 0
                            ? 'bg-slate-100 text-slate-700'
                            : 'bg-slate-100 text-slate-500'
                      )}
                    >
                      {matchCount}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-2 px-1">
              {renderActionControl(primaryRoleAction.href, primaryRoleAction.label, 'primary')}
            </div>
          </div>

          {normalizedQuery && (
            <div
              aria-live="polite"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-2.5 text-sm font-semibold text-[#12335f]"
            >
              <span>
                Search results for <strong className="font-bold">&ldquo;{query}&rdquo;</strong>:{' '}
                {workflowsMatchCount} manuals, {procurementMatchCount} methods/stages.
              </span>
              <button
                type="button"
                onClick={() => handleSearchChange('')}
                className="font-bold text-[#12335f] underline hover:text-indigo-900"
              >
                Clear search
              </button>
            </div>
          )}
        </div>

        {/* TAB 1 (DEFAULT): User Guide & Illustrated PDF Manuals */}
        <section
          id="guide-panel-workflows"
          role="tabpanel"
          aria-labelledby="guide-tab-workflows"
          className={cn(
            'portal-panel-enter space-y-4',
            activeSection !== 'workflows' && 'hidden print:block'
          )}
        >
          {/* Illustrated Step-by-Step PDF Manuals Shelf */}
          <div className="rounded-2xl border border-slate-200 border-b-4 border-b-slate-300 bg-white p-4 shadow-[0_10px_24px_-10px_rgba(18,51,95,0.1)] sm:p-5">
            <div className="flex flex-col gap-3 border-b border-slate-100 pb-3.5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#12335f]/10 text-[#12335f]">
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-heading text-base font-bold text-slate-900 sm:text-lg">
                    Illustrated Step-by-Step PDF Manuals
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600">
                    Visual screenshot walkthroughs tailored for {effectiveScope === 'all' ? 'all portal roles' : currentRoleGuide.shortLabel}. Preview directly in-portal or save offline.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 print:hidden">
                {manualCategories.map((cat) => {
                  const isActiveCat = manualCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={isActiveCat}
                      onClick={() => setManualCategory(cat)}
                      className={cn(
                        'rounded-lg px-2.5 py-1 text-xs sm:text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]',
                        isActiveCat
                          ? 'portal-3d-btn bg-[#12335f] text-white'
                          : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-[#12335f]/35 hover:text-[#12335f]'
                      )}
                    >
                      {cat === 'all' ? `All (${roleScopedPdfManuals.length})` : cat}
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredPdfManuals.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm font-semibold text-slate-700">
                No PDF manuals match your filter.{' '}
                <button
                  type="button"
                  onClick={() => {
                    setManualCategory('all');
                    handleSearchChange('');
                  }}
                  className="font-bold text-[#12335f] underline"
                >
                  Reset filters
                </button>
              </div>
            ) : (
              <div className="mt-4 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {filteredPdfManuals.map((manual, idx) => {
                  const isRolePrimary = manual.primaryRole === effectiveScope;
                  return (
                    <article
                      key={manual.id}
                      className={cn(
                        'portal-3d-card flex flex-col justify-between rounded-xl border border-b-[3px] bg-white p-4',
                        isRolePrimary ? 'border-slate-200 border-b-[#12335f]/40 ring-1 ring-[#12335f]/10' : 'border-slate-200 border-b-slate-300'
                      )}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 rounded-md bg-[#12335f] px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-white">
                            Manual {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                            {manual.category}
                          </span>
                        </div>
                        <h3 className="font-heading text-sm sm:text-base font-bold leading-snug text-slate-900">
                          {manual.title}
                        </h3>
                        <p className="text-xs sm:text-sm leading-relaxed text-slate-600">
                          {manual.summary}
                        </p>
                      </div>

                      <div className="mt-3.5 space-y-2.5 border-t border-slate-200/80 pt-3">
                        <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                          <span>{manual.pagesLabel}</span>
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-bold uppercase text-[#12335f]">
                            PDF
                          </span>
                        </div>
                        <div className="flex items-center gap-2 print:hidden">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewDoc({
                                label: manual.title,
                                url: manual.path,
                                mode: 'pdf',
                              })
                            }
                            className="portal-3d-btn inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#12335f] px-3 py-1.5 text-xs sm:text-sm font-bold text-white hover:bg-[#0b2447] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]"
                          >
                            <Eye className="h-4 w-4 text-indigo-200" aria-hidden="true" />
                            <span>Preview</span>
                          </button>
                          <a
                            href={manual.path}
                            download
                            className="portal-3d-btn inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs sm:text-sm font-semibold text-slate-800 hover:border-[#12335f]/40 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]"
                            aria-label={`Download ${manual.title}`}
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Save</span>
                          </a>
                          <a
                            href={manual.path}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="portal-3d-btn inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:border-[#12335f]/40 hover:text-[#12335f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]"
                            aria-label={`Open ${manual.title} in new tab`}
                            title="Open in new tab"
                          >
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* TAB 2: Split-Pane Procurement Methods & Lifecycle Reader */}
        <section
          id="guide-panel-procurement"
          role="tabpanel"
          aria-labelledby="guide-tab-procurement"
          className={cn(
            'portal-panel-enter rounded-2xl border border-slate-200 border-b-4 border-b-slate-300 bg-white p-4 shadow-[0_10px_24px_-10px_rgba(18,51,95,0.1)] sm:p-5',
            activeSection !== 'procurement' && 'hidden print:block print:mt-6'
          )}
        >
          {/* Sub-view switcher + Portal Guarantees pill */}
          <div className="flex flex-col gap-3 border-b border-slate-200 pb-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div
              className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1"
              role="group"
              aria-label="Procurement guide view"
            >
              <button
                type="button"
                aria-pressed={procurementSubView === 'methods'}
                onClick={() => setProcurementSubView('methods')}
                className={cn(
                  'inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]',
                  procurementSubView === 'methods'
                    ? 'bg-[#12335f] text-white shadow-xs'
                    : 'text-slate-600 hover:text-[#12335f]'
                )}
              >
                <ShoppingCart
                  className={cn('h-4 w-4', procurementSubView === 'methods' ? 'text-indigo-200' : 'text-slate-500')}
                  aria-hidden="true"
                />
                <span>Procurement Methods ({filteredProcurementMethods.length})</span>
              </button>
              <button
                type="button"
                aria-pressed={procurementSubView === 'lifecycle'}
                onClick={() => setProcurementSubView('lifecycle')}
                className={cn(
                  'inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]',
                  procurementSubView === 'lifecycle'
                    ? 'bg-[#12335f] text-white shadow-xs'
                    : 'text-slate-600 hover:text-[#12335f]'
                )}
              >
                <Clock
                  className={cn('h-4 w-4', procurementSubView === 'lifecycle' ? 'text-indigo-200' : 'text-slate-500')}
                  aria-hidden="true"
                />
                <span>Order-to-Payment Lifecycle ({filteredLifecycleStages.length})</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-600">
              <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-emerald-800">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Zero EMD &amp; Zero PBG
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[#12335f]">
                100% Single L1 • 45-Day MSMED Act
              </span>
            </div>
          </div>

          {procurementSubView === 'methods' ? (
            filteredProcurementMethods.length === 0 ? (
              <div className="mt-5 rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm font-medium text-slate-600">
                No procurement methods match &ldquo;{query}&rdquo;.
              </div>
            ) : (
              <div className="mt-4 grid items-stretch gap-5 lg:grid-cols-[330px_1fr] xl:grid-cols-[360px_1fr]">
                {/* Left Chapter List + Portal Guarantees Card */}
                <div className="flex flex-col justify-between gap-4">
                  <nav aria-label="Procurement methods list" className="space-y-2.5">
                    <div className="flex items-center justify-between px-1 pb-0.5">
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Select a Method
                      </p>
                      <span className="text-xs font-semibold text-slate-500">
                        {filteredProcurementMethods.length} Total
                      </span>
                    </div>
                    {filteredProcurementMethods.map((flow, idx) => {
                      const isSelected = selectedMethod?.id === flow.id;
                      return (
                        <button
                          key={flow.id}
                          type="button"
                          onClick={() => setSelectedMethodId(flow.id)}
                          aria-current={isSelected ? 'true' : undefined}
                          className={cn(
                            'flex w-full items-start gap-3 rounded-xl border border-b-[3px] p-3 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]',
                            isSelected
                              ? 'portal-3d-active border-indigo-500/60 border-b-indigo-950 bg-gradient-to-br from-[#12335f] to-indigo-900 text-white'
                              : 'portal-3d-card border-slate-200 border-b-slate-300 bg-white text-slate-900 hover:border-[#12335f]/40 hover:border-b-[#12335f]'
                          )}
                        >
                          <span
                            className={cn(
                              'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold',
                              isSelected ? 'bg-white text-[#12335f]' : 'bg-[#12335f]/10 text-[#12335f]'
                            )}
                          >
                            {idx + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className={cn('text-sm font-bold leading-snug', isSelected ? 'text-white' : 'text-slate-900')}>
                              {flow.method}
                            </p>
                            <p className={cn('mt-0.5 text-xs font-medium', isSelected ? 'text-indigo-100/85' : 'text-slate-500')}>
                              {flow.badge}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </nav>

                  <div className="rounded-xl border border-b-4 border-indigo-950/60 bg-gradient-to-br from-[#12335f] to-indigo-900 p-4 text-white shadow-[0_8px_20px_-6px_rgba(18,51,95,0.35)]">
                    <p className="text-xs font-bold uppercase tracking-wider text-indigo-200">
                      Non-Negotiable Portal Rules
                    </p>
                    <ul className="mt-2.5 space-y-2 text-xs sm:text-sm text-indigo-100/95">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                        <span>Zero EMD &amp; zero participation fee</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                        <span>100% single L1 award (no splitting)</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                        <span>48h GRN inspection &amp; 45-day payout SLA</span>
                      </li>
                    </ul>
                  </div>
                </div>

                {/* Right Reading Pane (3D Elevated + Smooth Switch Animation) */}
                {selectedMethod && (
                  <article
                    key={selectedMethod.id}
                    className="portal-panel-enter flex flex-col justify-between rounded-2xl border border-slate-200 border-b-4 border-b-slate-300 bg-gradient-to-b from-slate-50/70 to-white p-5 sm:p-6 space-y-5 shadow-[0_12px_28px_-10px_rgba(18,51,95,0.14)]"
                  >
                    <div className="space-y-4">
                      {/* Method Title Header */}
                      <div className="flex flex-col gap-2 border-b border-slate-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md bg-[#12335f] px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-white shadow-2xs">
                              {selectedMethod.badge}
                            </span>
                            <span className="rounded-md border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                              Method {filteredProcurementMethods.findIndex((m) => m.id === selectedMethod.id) + 1} of {filteredProcurementMethods.length}
                            </span>
                          </div>
                          <h2 className="font-heading text-base font-bold text-slate-900 sm:text-lg">
                            {selectedMethod.method}
                          </h2>
                          <p className="text-xs sm:text-sm leading-relaxed text-slate-600">
                            {selectedMethod.bestFor}
                          </p>
                        </div>
                      </div>

                      {/* 3-Column Scannable 3D Key Facts */}
                      <div className="grid gap-3 md:grid-cols-3">
                        <div className="portal-3d-card rounded-xl border border-slate-200 border-b-[3px] border-b-slate-300 bg-white p-3.5 space-y-1">
                          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                            Packets &amp; Reach
                          </p>
                          <p className="text-sm font-medium leading-relaxed text-slate-800">
                            {selectedMethod.reachAndPackets}
                          </p>
                        </div>
                        <div className="portal-3d-card rounded-xl border border-slate-200 border-b-[3px] border-b-slate-300 bg-white p-3.5 space-y-1">
                          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                            Evaluation Rule
                          </p>
                          <p className="text-sm font-medium leading-relaxed text-slate-800">
                            {selectedMethod.evaluationAndCycle}
                          </p>
                        </div>
                        <div className="portal-3d-card rounded-xl border border-emerald-200 border-b-[3px] border-b-emerald-400/80 bg-gradient-to-b from-emerald-50/70 to-white p-3.5 space-y-1">
                          <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                            {effectiveScope === 'shg'
                              ? 'SHG Eligibility'
                              : effectiveScope === 'buyer'
                                ? 'Buyer Controls'
                                : 'Seller Eligibility'}
                          </p>
                          <p className="text-sm font-medium leading-relaxed text-emerald-950">
                            {effectiveScope === 'shg'
                              ? selectedMethod.shgEligibility
                              : effectiveScope === 'buyer'
                                ? 'Single-L1 award • Zero PAC gating • Mandatory Address Book consignee'
                                : selectedMethod.sellerEligibility}
                          </p>
                        </div>
                      </div>

                      {/* Balanced 2-Column Steps + Example/Guardrail */}
                      {effectiveScope === 'all' || effectiveScope === 'admin' ? (
                        <div className="space-y-4">
                          <div className="grid gap-4 md:grid-cols-2">
                            <div className="portal-3d-card rounded-xl border border-slate-200 border-b-[3px] border-b-slate-300 bg-white p-4">
                              <h3 className="mb-3 font-heading text-xs font-bold uppercase tracking-wider text-[#12335f]">
                                Buyer Steps
                              </h3>
                              <ol className="space-y-2.5 text-sm leading-6 text-slate-700">
                                {selectedMethod.buyerSteps.map((s, i) => (
                                  <li key={s} className="flex items-start gap-2.5">
                                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-[#12335f]">
                                      {i + 1}
                                    </span>
                                    <span>{s}</span>
                                  </li>
                                ))}
                              </ol>
                            </div>
                            <div className="portal-3d-card rounded-xl border border-slate-200 border-b-[3px] border-b-slate-300 bg-white p-4">
                              <h3 className="mb-3 font-heading text-xs font-bold uppercase tracking-wider text-[#12335f]">
                                Seller / SHG Steps
                              </h3>
                              <ol className="space-y-2.5 text-sm leading-6 text-slate-700">
                                {selectedMethod.supplierSteps.map((s, i) => (
                                  <li key={s} className="flex items-start gap-2.5">
                                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#12335f] text-xs font-bold text-white">
                                      {i + 1}
                                    </span>
                                    <span>{s}</span>
                                  </li>
                                ))}
                              </ol>
                            </div>
                          </div>
                          <div className="portal-3d-card rounded-xl border border-slate-200 border-l-4 border-l-[#12335f] border-b-[3px] border-b-slate-300 bg-white px-4 py-3 text-sm leading-6 text-slate-700">
                            <span className="font-bold text-[#12335f]">Real-World Example: </span>
                            {selectedMethod.example}
                          </div>
                        </div>
                      ) : (
                        <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
                          <div className="portal-3d-card rounded-xl border border-slate-200 border-b-[3px] border-b-slate-300 bg-white p-4 sm:p-5">
                            <h3 className="mb-3 font-heading text-xs font-bold uppercase tracking-wider text-[#12335f]">
                              {effectiveScope === 'buyer'
                                ? 'Step-by-Step Buyer Execution'
                                : effectiveScope === 'shg'
                                  ? 'Step-by-Step SHG Participation'
                                  : 'Step-by-Step Seller Participation'}
                            </h3>
                            <ol className="space-y-2.5 text-sm leading-6 text-slate-700">
                              {(effectiveScope === 'buyer'
                                ? selectedMethod.buyerSteps
                                : effectiveScope === 'shg'
                                  ? selectedMethod.shgSteps
                                  : selectedMethod.supplierSteps
                              ).map((s, i) => (
                                <li key={s} className="flex items-start gap-3">
                                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#12335f] text-xs font-bold text-white shadow-2xs">
                                    {i + 1}
                                  </span>
                                  <span className="font-medium text-slate-800">{s}</span>
                                </li>
                              ))}
                            </ol>
                          </div>

                          <div className="flex flex-col justify-between gap-3">
                            <div className="portal-3d-card rounded-xl border border-slate-200 border-l-4 border-l-[#12335f] border-b-[3px] border-b-slate-300 bg-white p-4 text-slate-700">
                              <p className="text-xs font-bold uppercase tracking-wider text-[#12335f]">
                                Real-World Portal Example
                              </p>
                              <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                                {selectedMethod.example}
                              </p>
                            </div>
                            <div className="portal-3d-card rounded-xl border border-slate-200 border-b-[3px] border-b-slate-300 bg-gradient-to-br from-indigo-50/50 to-white p-4 space-y-2">
                              <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                                Ready to Act?
                              </p>
                              <p className="text-sm text-slate-600">
                                Jump straight to your live workspace for this procurement method.
                              </p>
                              <div className="pt-1 print:hidden">
                                {renderActionControl(primaryRoleAction.href, primaryRoleAction.label, 'primary')}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Prev / Next Method Navigation */}
                    <div className="flex items-center justify-between border-t border-slate-200 pt-4 print:hidden">
                      {(() => {
                        const idx = filteredProcurementMethods.findIndex((m) => m.id === selectedMethod.id);
                        const prev = idx > 0 ? filteredProcurementMethods[idx - 1] : null;
                        const next = idx >= 0 && idx < filteredProcurementMethods.length - 1 ? filteredProcurementMethods[idx + 1] : null;
                        return (
                          <>
                            <button
                              type="button"
                              disabled={!prev}
                              onClick={() => prev && setSelectedMethodId(prev.id)}
                              className="portal-3d-btn rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-700 hover:border-[#12335f]/35 hover:text-[#12335f] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
                            >
                              ← {prev ? prev.method : 'First Method'}
                            </button>
                            <button
                              type="button"
                              disabled={!next}
                              onClick={() => next && setSelectedMethodId(next.id)}
                              className="portal-3d-btn rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-700 hover:border-[#12335f]/35 hover:text-[#12335f] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
                            >
                              {next ? next.method : 'Last Method'} →
                            </button>
                          </>
                        );
                      })()}
                    </div>
                  </article>
                )}
              </div>
            )
          ) : filteredLifecycleStages.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm font-medium text-slate-600">
              No lifecycle stages match &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <div className="mt-3 space-y-3">
              {/* Compact Continuous 3D Flow Controls + Progress Bar */}
              <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2 sm:flex-row sm:items-center sm:justify-between print:hidden">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-[#12335f] px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-white shadow-2xs">
                    <span
                      className={cn(
                        'h-2 w-2 rounded-full',
                        isFlowPlaying && !isFlowHovered ? 'bg-emerald-400 animate-pulse' : 'bg-indigo-300'
                      )}
                      aria-hidden="true"
                    />
                    {isFlowPlaying ? (isFlowHovered ? 'Paused (Hover)' : 'Live 3D Flow') : 'Paused'}
                  </span>
                  <div className="text-sm font-bold text-slate-900">
                    Stage {selectedStage.step}/{filteredLifecycleStages.length}:{' '}
                    <span className="font-semibold text-slate-600">{selectedStage.title}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="hidden sm:flex items-center mr-1">
                    <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#12335f] to-indigo-600 transition-all duration-500"
                        style={{
                          width: `${Math.round((selectedStage.step / Math.max(filteredLifecycleStages.length, 1)) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsFlowPlaying((p) => !p)}
                    aria-pressed={isFlowPlaying}
                    className="portal-3d-btn inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs sm:text-sm font-bold text-[#12335f] hover:border-[#12335f]/40 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]"
                  >
                    {isFlowPlaying ? (
                      <>
                        <Pause className="h-3.5 w-3.5 text-[#12335f]" aria-hidden="true" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                        <span>Play</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStageId(filteredLifecycleStages[0].id);
                      setIsFlowPlaying(true);
                    }}
                    className="portal-3d-btn inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs sm:text-sm font-bold text-slate-700 hover:border-[#12335f]/40 hover:text-[#12335f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]"
                    title="Restart from Stage 1"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Restart</span>
                  </button>
                </div>
              </div>

              {/* 3D Continuous 2x4 Flow Pipeline with Animated SVG Flow Arrows */}
              <nav
                aria-label="Order-to-payment lifecycle stages"
                onMouseEnter={() => setIsFlowHovered(true)}
                onMouseLeave={() => setIsFlowHovered(false)}
                className="space-y-2"
              >
                {[0, 4]
                  .map((start) => filteredLifecycleStages.slice(start, start + 4))
                  .filter((row) => row.length > 0)
                  .map((rowStages, rowIndex) => (
                    <React.Fragment key={rowIndex}>
                      {rowIndex > 0 && (
                        /* Continuous Row-to-Row Bridge Connector (Stage 4 -> Stage 5) */
                        <div className="hidden lg:flex items-center justify-center" aria-hidden="true">
                          <div className="flex w-full items-center gap-3 px-6">
                            <div className="h-[2px] flex-1 bg-gradient-to-r from-transparent via-slate-300 to-[#12335f]/40" />
                            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50/70 px-3 py-0.5 text-xs font-bold text-[#12335f] shadow-2xs">
                              <span>PO Accepted</span>
                              <svg width="42" height="12" viewBox="0 0 42 12" fill="none" className="shrink-0">
                                <path
                                  d="M2 6H35"
                                  stroke="#12335f"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  className="lifecycle-flow-line"
                                />
                                <path
                                  d="M32 2L39 6L32 10"
                                  stroke="#4f46e5"
                                  strokeWidth="2.2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                              <span>Fulfillment &amp; Settlement</span>
                            </div>
                            <div className="h-[2px] flex-1 bg-gradient-to-r from-[#12335f]/40 via-slate-300 to-transparent" />
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:flex lg:items-stretch lg:gap-0">
                        {rowStages.map((stage, idxInRow) => {
                          const isSelected = selectedStage.id === stage.id;
                          const isCompleted = stage.step < selectedStage.step;
                          const actionBadge = getStageBadgeForScope(stage, effectiveScope);
                          const StageIcon = stage.icon;
                          const hasNextInRow = idxInRow < rowStages.length - 1;

                          return (
                            <React.Fragment key={stage.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedStageId(stage.id);
                                  setIsFlowPlaying(false);
                                }}
                                aria-current={isSelected ? 'true' : undefined}
                                className={cn(
                                  'group relative flex flex-1 flex-col justify-between rounded-xl border px-3 py-2.5 text-left transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]',
                                  isSelected
                                    ? '-translate-y-1 border-indigo-500/60 border-b-4 border-b-indigo-950 bg-gradient-to-br from-[#12335f] to-indigo-900 text-white shadow-[0_6px_0_0_#1e1b4b,0_14px_24px_-8px_rgba(18,51,95,0.4)]'
                                    : isCompleted
                                      ? 'border-emerald-300 border-b-[3px] border-b-emerald-500/80 bg-gradient-to-b from-white to-emerald-50/40 text-slate-900 shadow-[0_4px_0_0_rgba(16,185,129,0.15),0_8px_14px_-6px_rgba(15,23,42,0.08)] hover:-translate-y-0.5'
                                      : 'border-slate-200 border-b-[3px] border-b-slate-300 bg-gradient-to-b from-white to-slate-50/90 text-slate-800 shadow-[0_4px_0_0_rgba(148,163,184,0.2),0_8px_14px_-6px_rgba(15,23,42,0.07)] hover:-translate-y-0.5 hover:border-[#12335f]/40 hover:border-b-[#12335f]'
                                )}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5">
                                    <span
                                      className={cn(
                                        'inline-flex h-5 min-w-[22px] items-center justify-center rounded-md px-1.5 text-xs font-bold shadow-2xs',
                                        isSelected
                                          ? 'bg-white text-[#12335f]'
                                          : isCompleted
                                            ? 'bg-emerald-600 text-white'
                                            : 'bg-[#12335f]/10 text-[#12335f]'
                                      )}
                                    >
                                      {stage.step}
                                    </span>
                                    <StageIcon
                                      className={cn(
                                        'h-3.5 w-3.5 shrink-0',
                                        isSelected
                                          ? 'text-indigo-200'
                                          : isCompleted
                                            ? 'text-emerald-700'
                                            : 'text-slate-500 group-hover:text-[#12335f]'
                                      )}
                                      aria-hidden="true"
                                    />
                                  </div>

                                  {actionBadge ? (
                                    <span
                                      className={cn(
                                        'truncate rounded px-1.5 py-0.5 text-[11px] font-bold uppercase',
                                        isSelected
                                          ? 'bg-white/15 text-emerald-300'
                                          : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                      )}
                                    >
                                      Action
                                    </span>
                                  ) : isCompleted ? (
                                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                                  ) : null}
                                </div>

                                <div className="mt-1.5">
                                  <p
                                    className={cn(
                                      'text-sm font-bold leading-snug',
                                      isSelected ? 'text-white' : 'text-slate-900'
                                    )}
                                  >
                                    {stage.title}
                                  </p>
                                  <p
                                    className={cn(
                                      'mt-0.5 truncate text-xs font-medium',
                                      isSelected ? 'text-indigo-100/85' : 'text-slate-500'
                                    )}
                                  >
                                    {stage.sla}
                                  </p>
                                </div>
                              </button>

                              {hasNextInRow && (
                                <div
                                  className="hidden lg:flex w-8 shrink-0 items-center justify-center"
                                  aria-hidden="true"
                                >
                                  <svg width="30" height="20" viewBox="0 0 30 20" fill="none">
                                    <rect
                                      x="1"
                                      y="7"
                                      width="19"
                                      height="6"
                                      rx="3"
                                      fill={isSelected || isCompleted ? '#12335f' : '#e2e8f0'}
                                      opacity="0.16"
                                    />
                                    <path
                                      d="M2 10H23"
                                      stroke={isSelected || isCompleted ? '#4f46e5' : '#64748b'}
                                      strokeWidth="2.2"
                                      strokeLinecap="round"
                                      className="lifecycle-flow-line"
                                    />
                                    <path
                                      d="M20 5L27 10L20 15"
                                      stroke={isSelected || isCompleted ? '#12335f' : '#64748b'}
                                      strokeWidth="2.2"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    />
                                  </svg>
                                </div>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </div>
                    </React.Fragment>
                  ))}
              </nav>

              {/* Compact, Readable Stage Reader Card (3D Elevated) */}
              <article
                key={selectedStage.id}
                className="portal-panel-enter rounded-2xl border border-slate-200 border-b-4 border-b-slate-300 bg-gradient-to-b from-slate-50/70 to-white p-4 space-y-3 shadow-[0_10px_24px_-10px_rgba(18,51,95,0.14)]"
              >
                <div className="flex flex-col gap-2.5 border-b border-slate-200 pb-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-[#12335f] px-2.5 py-0.5 font-mono text-xs font-bold text-white">
                        Stage {selectedStage.step} • {selectedStage.code}
                      </span>
                      <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                        Actor: {selectedStage.actor}
                      </span>
                      <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                        SLA: {selectedStage.sla}
                      </span>
                    </div>
                    <h2 className="font-heading text-base font-bold text-slate-900 sm:text-lg">
                      {selectedStage.title}
                    </h2>
                    <p className="text-xs sm:text-sm leading-relaxed text-slate-700">
                      {selectedStage.summary}
                    </p>
                  </div>

                  {(() => {
                    const stageLink = getStageActionHref(selectedStage.id, effectiveScope, isMasterAdmin);
                    return stageLink ? (
                      <div className="shrink-0 print:hidden">
                        {renderActionControl(stageLink.href, stageLink.label, 'primary')}
                      </div>
                    ) : null;
                  })()}
                </div>

                <div className="grid gap-3 lg:grid-cols-2">
                  <div className="portal-3d-card rounded-xl border border-slate-200 border-l-4 border-l-indigo-600 border-b-[3px] border-b-slate-300 bg-white p-3.5 space-y-1">
                    <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-[#12335f]">
                      Guidance for {effectiveScope === 'all' ? 'All Portal Roles' : currentRoleGuide.shortLabel}
                    </h3>
                    <p className="text-xs sm:text-sm font-normal leading-relaxed text-slate-700">
                      {getStageGuidanceForScope(selectedStage, effectiveScope)}
                    </p>
                  </div>

                  <div className="portal-3d-card rounded-xl border border-slate-200 border-l-4 border-l-[#12335f] border-b-[3px] border-b-slate-300 bg-white p-3.5 space-y-1">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#12335f]">
                      Mandatory Compliance Rule
                    </p>
                    <p className="text-xs sm:text-sm font-normal leading-relaxed text-slate-700">
                      {selectedStage.invariantNote}
                    </p>
                  </div>
                </div>

                {/* Prev / Next Stage Navigation */}
                <div className="flex items-center justify-between border-t border-slate-200 pt-2.5 print:hidden">
                  {(() => {
                    const idx = filteredLifecycleStages.findIndex((s) => s.id === selectedStage.id);
                    const prev = idx > 0 ? filteredLifecycleStages[idx - 1] : null;
                    const next = idx >= 0 && idx < filteredLifecycleStages.length - 1 ? filteredLifecycleStages[idx + 1] : null;
                    return (
                      <>
                        <button
                          type="button"
                          disabled={!prev}
                          onClick={() => prev && setSelectedStageId(prev.id)}
                          className="portal-3d-btn rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs sm:text-sm font-bold text-slate-700 hover:border-[#12335f]/35 hover:text-[#12335f] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
                        >
                          ← {prev ? `Stage ${prev.step}: ${prev.title}` : 'Start'}
                        </button>
                        <button
                          type="button"
                          disabled={!next}
                          onClick={() => next && setSelectedStageId(next.id)}
                          className="portal-3d-btn rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs sm:text-sm font-bold text-slate-700 hover:border-[#12335f]/35 hover:text-[#12335f] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
                        >
                          {next ? `Stage ${next.step}: ${next.title}` : 'Complete'} →
                        </button>
                      </>
                    );
                  })()}
                </div>
              </article>
            </div>
          )}
        </section>
      </div>

      {!user && <MarketplaceFooter />}

      <DocumentPreviewModal
        previewDocument={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />
    </>
  );
}

'use client';

import React, { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Building2,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ClipboardList,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  FileText,
  Headphones,
  HelpCircle,
  Landmark,
  Layers,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Scale,
  Search,
  ShieldCheck,
  ShoppingCart,
  Store,
  Users,
  X
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { isShgUser } from '../lib/shg';
import { DocumentPreviewModal } from '../components/DocumentPreviewModal';
import type { DocumentPreview } from '../lib/files';
import { toast } from 'sonner';
import { cn } from '../lib/utils';
import { preloadRoute } from '../App';
import { MarketplaceFooter } from '../features/marketplace/components/MarketplaceFooter';

type RoleCategory = 'buyer' | 'seller' | 'shg' | 'admin';
type WorkspaceTab = 'sop' | 'faqs' | 'vault' | 'support';
type DocCategory = 'all' | 'prerequisites' | 'governance' | 'commercial';
type FaqCategory =
  | 'all'
  | 'buyer'
  | 'seller'
  | 'shg'
  | 'admin'
  | 'tenders'
  | 'auctions'
  | 'grn'
  | 'escrow'
  | 'disputes';

interface SopStep {
  title: string;
  description: string;
  prerequisites: string[];
  actionLabel: string;
  actionHref: string;
  masterAdminHref?: string;
}

interface SopWorkflow {
  id: RoleCategory;
  name: string;
  badgeLabel: string;
  overview: string;
  steps: SopStep[];
}

interface QuickActionCard {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  href: string;
  text: string;
  badge: string;
  roleTag?: RoleCategory;
}

interface OfficialDocItem {
  id: string;
  name: string;
  category: string;
  filterGroup: Exclude<DocCategory, 'all'>;
  roleTag?: RoleCategory;
  description: string;
  path: string;
}

interface FaqItem {
  id: string;
  category: Exclude<FaqCategory, 'all'>;
  categoryLabel: string;
  question: string;
  answer: string;
}

interface SupportDesk {
  id: string;
  title: string;
  subtitle: string;
  location: string;
  phone: string;
  scope: string;
  roleAffinity?: RoleCategory;
  icon: React.ComponentType<{ className?: string }>;
  iconBoxClass: string;
}

const ROLE_OPTIONS: { id: RoleCategory; label: string }[] = [
  { id: 'buyer', label: 'Buyer' },
  { id: 'seller', label: 'Seller' },
  { id: 'shg', label: 'SHG' },
  { id: 'admin', label: 'Admin' }
];

const SOP_WORKFLOWS: SopWorkflow[] = [
  {
    id: 'buyer',
    name: 'Buyer Procurement Flow',
    badgeLabel: 'Buyer / Procurer',
    overview:
      'Onboard institutional entities, launch compliant procurements, issue sequential Purchase Orders, record 48-hour GRNs, and settle MSME invoices within 45 days.',
    steps: [
      {
        title: 'Organization Registration & Verification',
        description:
          'Submit GSTIN, entity PAN, authorized signatory mandate, and shipping address book for District Administration clearance.',
        prerequisites: ['GSTIN Certificate', 'Entity PAN', 'Signatory Mandate'],
        actionLabel: 'Buyer Profile',
        actionHref: '/buyer/profile'
      },
      {
        title: 'Procurement Creation & BOQ Specs',
        description:
          'Choose Direct Purchase, RFQ, RFP, Open/Limited Tender, Rate Contract, or Reverse Auction using flat categories.',
        prerequisites: ['Technical Specs', 'Budget Approval', 'Delivery Location'],
        actionLabel: 'Create Procurement',
        actionHref: '/buyer/procurement/create'
      },
      {
        title: 'Supplier Responses & Clarifications',
        description:
          'Review incoming quotations and bids from verified district MSMEs and SHGs inside portal messaging.',
        prerequisites: ['Published Requirement', 'In-App Messaging'],
        actionLabel: 'My Procurements',
        actionHref: '/buyer/my-procurements'
      },
      {
        title: 'Evaluation, Sequential Award & PO',
        description:
          'Evaluate L1 landed cost without award splitting. Offer award sequentially and compile the PO after acceptance.',
        prerequisites: ['L1 Statement', 'CFA Approval', 'Award Acceptance'],
        actionLabel: 'Purchase Orders',
        actionHref: '/buyer/orders'
      },
      {
        title: 'GRN & Physical Inspection (48-Hr SLA)',
        description:
          'Issue a Provisional Receipt Certificate (PRC), inspect against PO specs, and finalize the digital GRN within 48 hours.',
        prerequisites: ['Delivery Challan', 'Inspection Check', 'E-Way Bill'],
        actionLabel: 'Manage GRN',
        actionHref: '/grn'
      },
      {
        title: 'Invoice Clearance & 45-Day Settlement',
        description:
          'Verify GST invoices against approved GRNs and release 2FA escrow or upload verified bank UTR slips within 45 days.',
        prerequisites: ['GST Tax Invoice', 'Approved GRN', 'UTR / 2FA OTP'],
        actionLabel: 'Buyer Payments',
        actionHref: '/buyer/payments'
      }
    ]
  },
  {
    id: 'seller',
    name: 'Seller / MSME Participation Flow',
    badgeLabel: 'Seller / MSME',
    overview:
      'Verify Udyam and GSTIN credentials, list flat-category products, bid with Zero EMD, fulfill sequential POs, and track 45-day direct settlements.',
    steps: [
      {
        title: 'MSME Onboarding & Udyam Linking',
        description:
          'Link active Udyam Registration, PAN, and GSTIN, configure capacity, and complete Penny-Drop bank validation.',
        prerequisites: ['Udyam Certificate', 'GSTIN & PAN', 'Bank Mandate'],
        actionLabel: 'Seller Settings',
        actionHref: '/seller/settings'
      },
      {
        title: 'Catalogue & Capability Listing',
        description:
          'Publish products and services under flat categories with HSN/SAC codes, BIS/ISO tags, pricing, and lead times.',
        prerequisites: ['Tech Sheets', 'HSN / SAC Codes', 'Quality Certs'],
        actionLabel: 'My Catalogue',
        actionHref: '/seller/catalogue'
      },
      {
        title: 'Opportunity Radar & Zero-EMD Bidding',
        description:
          'Bid on live RFQs, RFPs, Tenders, and Reverse Auctions with Zero EMD and Zero participation fees.',
        prerequisites: ['Eligibility Check', 'Two-Cover Bid', 'Declarations'],
        actionLabel: 'Live Opportunities',
        actionHref: '/seller/opportunities'
      },
      {
        title: 'Award Acceptance, PO Sign-Off & Dispatch',
        description:
          'Accept sequential award and compiled PO, then record vehicle, E-Way Bill, and courier details on dispatch.',
        prerequisites: ['Signed PO', 'Dispatch Challan', 'E-Way Bill'],
        actionLabel: 'Seller Orders',
        actionHref: '/seller/orders'
      },
      {
        title: 'GST Invoicing & GRN Tracking',
        description:
          'Submit GST tax invoices linked to accepted GRN quantities and track inspection sign-offs or debit notes.',
        prerequisites: ['GST Invoice (IRN/QR)', 'Approved GRN'],
        actionLabel: 'Seller Invoices',
        actionHref: '/seller/invoices'
      },
      {
        title: 'Direct Settlement & MSMED Protection',
        description:
          'Receive direct bank credit via escrow release or verified corporate RTGS/NEFT within 45 days (MSMED Act Sec 15).',
        prerequisites: ['Verified Bank', 'GRN & Invoice Match'],
        actionLabel: 'Payment Status',
        actionHref: '/payments/transactions'
      }
    ]
  },
  {
    id: 'shg',
    name: 'SHG Producer Federation Flow',
    badgeLabel: 'SHG Federation',
    overview:
      'Verify NRLM/Mission Shakti credentials, showcase cluster products, participate in reserved tenders with Zero EMD, and receive direct SHG bank payouts.',
    steps: [
      {
        title: 'SHG Verification & HerSHG Onboarding',
        description:
          'Submit NRLM/OLM affiliation ID, SHG resolution, and president/secretary KYC for DIC and Mission Shakti approval.',
        prerequisites: ['SHG Resolution', 'NRLM / OLM ID', 'Office-Bearer KYC'],
        actionLabel: 'SHG Onboarding Hub',
        actionHref: '/shg/onboarding'
      },
      {
        title: 'Cluster Storefront & Product Showcase',
        description:
          'Publish handloom, handicraft, food-processed, and institutional cluster products with batch quantities and pricing.',
        prerequisites: ['Product Specs', 'Cluster Tag', 'Sample Photos'],
        actionLabel: 'SHG Catalogue',
        actionHref: '/shg/catalogue'
      },
      {
        title: 'Preferential Tenders & Zero-Fee Bidding',
        description:
          'Bid on reserved SHG procurement opportunities with relaxed turnover norms and Zero EMD / Zero PBG.',
        prerequisites: ['SHG Standing Cert', 'Unit Rate Quote'],
        actionLabel: 'SHG Opportunities',
        actionHref: '/shg/opportunities'
      },
      {
        title: 'Cluster Fulfilment & Consolidated Dispatch',
        description:
          'Accept awarded Purchase Orders, coordinate collective packaging, and log dispatch milestones for buyers.',
        prerequisites: ['PO Acceptance', 'Packaging Slip', 'Dispatch Info'],
        actionLabel: 'SHG Orders',
        actionHref: '/shg/orders'
      },
      {
        title: 'Direct SHG Bank Transfer & Receipts',
        description:
          'Receive verified payments directly into the collective SHG savings bank account after buyer GRN confirmation.',
        prerequisites: ['Verified SHG Bank', 'Buyer GRN Sign-Off'],
        actionLabel: 'SHG Payments',
        actionHref: '/shg/payments'
      },
      {
        title: 'Federation Profile & Roster Settings',
        description:
          'Keep SHG member rosters, bank mandates, and coordinator contacts current so tender alerts and payouts never stall.',
        prerequisites: ['Member Roster', 'Bank Mandate'],
        actionLabel: 'SHG Settings',
        actionHref: '/shg/settings'
      }
    ]
  },
  {
    id: 'admin',
    name: 'District Administrator & Oversight Flow',
    badgeLabel: 'Admin / Nodal',
    overview:
      'Vet stakeholder KYB/KYC dossiers, track delivery and 45-day MSMED payment SLAs, arbitrate disputes, and export District MIS compliance audits.',
    steps: [
      {
        title: 'Entity Due Diligence & Stakeholder Approval',
        description:
          'Scrutinize buyer, seller, and SHG onboarding applications, validate PAN/GSTIN/Udyam/NRLM, and log audit remarks.',
        prerequisites: ['KYC / KYB Dossier', 'Tax Validation', 'District Scope'],
        actionLabel: 'Onboarding Approvals',
        actionHref: '/admin/onboarding',
        masterAdminHref: '/master-admin/organizations'
      },
      {
        title: 'Monitoring Delivery, GRN & Payment SLAs',
        description:
          'Monitor district dispatches, flag overdue GRNs beyond 48 hours, and track invoices nearing the 45-day cap.',
        prerequisites: ['Order Telemetry', 'GRN & SLA Queue'],
        actionLabel: 'Delivery Oversight',
        actionHref: '/admin/delivery',
        masterAdminHref: '/master-admin/orders'
      },
      {
        title: 'Dispute Mediation & Escrow Arbitration',
        description:
          'Inspect in-platform messaging dossiers, hold conciliation hearings within 7 working days, and issue escrow directives.',
        prerequisites: ['Evidence Dossier', 'In-App Audit Trail'],
        actionLabel: 'Disputes Desk',
        actionHref: '/admin/disputes',
        masterAdminHref: '/admin/disputes'
      },
      {
        title: 'District MIS Reporting & Statutory Audits',
        description:
          'Export digitally traceable spend analytics, MSME & SHG share reports, and compliance logs for collectorate review.',
        prerequisites: ['Date & Method Filters', 'Audit Logs'],
        actionLabel: 'MIS Reports',
        actionHref: '/admin/reports',
        masterAdminHref: '/master-admin/exports'
      }
    ]
  }
];

const DOCUMENTATION_STANDARDS = [
  {
    title: 'Flat Categories & Technical Clarity',
    category: 'BOQ',
    icon: CheckSquare,
    summary: 'Single-tier flat categories (Zero Sub-Categories), measurable IS/BIS/ISO specs, and clear FOR destination delivery terms.'
  },
  {
    title: 'Zero EMD, Zero PBG & 45-Day MSMED',
    category: 'Statutory',
    icon: Scale,
    summary: '100% single L1 award (Zero Splitting), Zero EMD/PBG for MSMEs & SHGs, and 45-day statutory payment ceiling (3x RBI rate penalty).'
  },
  {
    title: 'Immutable In-Platform Messaging',
    category: 'Audit',
    icon: MessageSquare,
    summary: 'All pre-bid queries and dispute logs must stay inside Portal Messages; external chats are inadmissible in arbitration.'
  },
  {
    title: 'DPDPA 2023 & Aadhaar Masking',
    category: 'Privacy',
    icon: ShieldCheck,
    summary: 'Aadhaar is masked to final 4 digits, 2FA OTPs must stay private, and entity names on PAN, GSTIN, and Udyam must match identically.'
  }
];

const OFFICIAL_DOCUMENTS: OfficialDocItem[] = [
  {
    id: 'buyer-prereq',
    name: 'Buyer Onboarding Pre-Requisites',
    category: 'Buyer Checklist',
    filterGroup: 'prerequisites',
    roleTag: 'buyer',
    description: 'Mandatory institutional documents, GSTIN/PAN verification norms, and signatory mandates required for Buyer onboarding.',
    path: '/docs/Buyer_Onboarding_Pre_Requisites.pdf'
  },
  {
    id: 'seller-prereq',
    name: 'Seller Onboarding Pre-Requisites',
    category: 'Seller Checklist',
    filterGroup: 'prerequisites',
    roleTag: 'seller',
    description: 'Complete MSME onboarding checklist covering Udyam Registration, GSTIN, PAN, and Penny-Drop bank validation.',
    path: '/docs/Seller_Onboarding_Pre_Requisites.pdf'
  },
  {
    id: 'shg-prereq',
    name: 'SHG Onboarding Pre-Requisites',
    category: 'SHG Checklist',
    filterGroup: 'prerequisites',
    roleTag: 'shg',
    description: 'Simplified pre-requisite checklist for Women SHGs and HerSHG federations including NRLM/OLM ID and group resolution.',
    path: '/docs/SHG_Onboarding_Pre_Requisites.pdf'
  },
  {
    id: 'terms',
    name: 'Terms & Conditions',
    category: 'Portal Governance',
    filterGroup: 'governance',
    description: 'Master platform operating terms, stakeholder rights, obligations, and institutional governance framework.',
    path: '/docs/Terms_and_Conditions.pdf'
  },
  {
    id: 'privacy',
    name: 'Privacy Policy — JSG Smile',
    category: 'Data Protection',
    filterGroup: 'governance',
    description: 'DPDPA 2023 guidelines on personal data handling, Aadhaar masking, encryption, and institutional privacy.',
    path: '/docs/Privacy_Policy_JSG_Smile.pdf'
  },
  {
    id: 'consent',
    name: 'Data Sharing Consent Agreement',
    category: 'Consent & KYC',
    filterGroup: 'governance',
    description: 'Consent charter authorizing statutory validation against GSTN, Udyam, PAN, and banking verification APIs.',
    path: '/docs/Data_Sharing_Consent_Agreement.pdf'
  },
  {
    id: 'verification',
    name: 'Vendor Verification Policy',
    category: 'Compliance Audit',
    filterGroup: 'governance',
    description: 'Due diligence criteria, KYB document matrices, and re-validation standards for supplier approval.',
    path: '/docs/Vendor_Verification_Policy.pdf'
  },
  {
    id: 'supplier-agreement',
    name: 'MSME & Supplier Participation Agreement',
    category: 'Vendor Participation',
    filterGroup: 'commercial',
    description: 'Code of conduct, performance obligations, and MSMED Act statutory protections for registered suppliers.',
    path: '/docs/MSME_Registration_Supplier_Participation_Agreement.pdf'
  },
  {
    id: 'procurement-policy',
    name: 'Order Placement & Procurement Policy',
    category: 'Procurement Rules',
    filterGroup: 'commercial',
    description: 'Operating rules for L1 evaluation, sequential PO issuance, Zero EMD/PBG norms, and SHG preferences.',
    path: '/docs/Order_Placement_Procurement_Policy.pdf'
  },
  {
    id: 'cancellation-policy',
    name: 'Order Cancellation & Refund Policy',
    category: 'Commercial Rules',
    filterGroup: 'commercial',
    description: 'Provisions governing order cancellation, bid withdrawal penalties, short-delivery adjustments, and escrow refunds.',
    path: '/docs/Order_Cancellation_Refund_Policy.pdf'
  }
];

const FAQS: FaqItem[] = [
  {
    id: 'faq-buyer-methods',
    category: 'buyer',
    categoryLabel: 'Buyer',
    question: 'Which procurement methods can Buyers launch from the Create Procurement wizard?',
    answer:
      'Buyers can choose from 6 compliant sourcing methods: Direct Purchase (urgent low-value catalogue buying without PAC gating), L1 Comparison, Request for Quotation (RFQ), Request for Proposal (RFP), Open/Limited Tender, and Dynamic Reverse Auction (e-RA). All methods enforce flat single-tier categories and 100% single L1 award.'
  },
  {
    id: 'faq-buyer-award-fallback',
    category: 'buyer',
    categoryLabel: 'Buyer',
    question: 'What happens if an evaluated L1 supplier declines a Buyer award offer?',
    answer:
      'Under the Sequential Award & PO Lifecycle invariant, competing qualified bidders (L2, L3) stay in standby status until the winning bidder accepts both the award and the formal Purchase Order. If L1 declines, the buyer can immediately offer the award to L2 without re-advertising the tender.'
  },
  {
    id: 'faq-seller-emd',
    category: 'seller',
    categoryLabel: 'Seller',
    question: 'Do MSME Sellers have to pay any EMD, tender fee, or PBG?',
    answer:
      'No. JSG SMILE enforces Zero EMD (Earnest Money Deposit) and Zero PBG (Performance Bank Guarantee) across all tenders, RFQs, and reverse auctions. Verified MSMEs with active Udyam certificates participate at zero upfront fee, with contract assurance handled through milestones and 5% retention where applicable.'
  },
  {
    id: 'faq-seller-onboarding',
    category: 'seller',
    categoryLabel: 'Seller',
    question: 'Why was my MSME Seller onboarding verification returned or delayed?',
    answer:
      'The most common cause is a mismatch between the legal entity name or registered address on your PAN, GSTIN, and Udyam Registration Certificate, or an unreadable cancelled cheque for Penny-Drop verification. Ensure all identifiers match identically and re-upload clear PDFs from Seller Settings.'
  },
  {
    id: 'faq-seller-twocover',
    category: 'seller',
    categoryLabel: 'Seller',
    question: 'How do Two-Cover (Technical + Financial) bids and Bias Lock work for Sellers?',
    answer:
      'For RFPs and Tenders, Sellers upload Technical credentials in Cover 1 and Financial unit pricing in Cover 2. Cover 2 remains cryptographically sealed until the buyer committee completes 100% Cover 1 technical scrutiny; disqualified bids never have their prices unsealed.'
  },
  {
    id: 'faq-shg-participation',
    category: 'shg',
    categoryLabel: 'SHG',
    question: 'How do Women Self Help Groups (SHGs) participate in reserved tenders at Zero EMD?',
    answer:
      'SHGs verified with NRLM/OLM credentials under HerSHG publish products in the SHG Catalogue (/shg/catalogue) and bid in /shg/opportunities with Zero EMD, Zero PBG, and relaxed turnover/prior-experience norms across reserved institutional procurement.'
  },
  {
    id: 'faq-shg-payouts',
    category: 'shg',
    categoryLabel: 'SHG',
    question: 'Where are SHG order payments credited and how are they tracked?',
    answer:
      'Payments are settled directly into the verified collective SHG savings bank account via corporate bank transfer or digital escrow milestone release—with zero third-party intermediaries. SHG coordinators can inspect transaction references and receipts in /shg/payments.'
  },
  {
    id: 'faq-admin-oversight',
    category: 'admin',
    categoryLabel: 'Admin',
    question: 'What controls do District Nodal Officers and Admins have over fraud and compliance?',
    answer:
      'District Admins review KYB/KYC dossiers (/admin/onboarding), monitor fraud heuristics such as shared-IP bidding or ±40% price outliers (/admin/fraud-alerts), enforce flat-category governance, audit delayed deliveries/GRNs (/admin/delivery), arbitrate disputes (/admin/disputes), and export district MIS reports (/admin/reports).'
  },
  {
    id: 'faq-admin-master-split',
    category: 'admin',
    categoryLabel: 'Admin',
    question: 'How do Master Admin and District Admin operational screens differ?',
    answer:
      'District Admins operate district-level onboarding approvals (/admin/onboarding), delivery telemetry (/admin/delivery), and MIS reports (/admin/reports). Master Admins oversee platform-wide organizations (/master-admin/organizations), orders (/master-admin/orders), exports (/master-admin/exports), and shared arbitration at /admin/disputes.'
  },
  {
    id: 'faq-tenders-splitting',
    category: 'tenders',
    categoryLabel: 'Tenders',
    question: 'Can a Tender or RFQ award be split across L1 and L2 suppliers?',
    answer:
      'No. Under the Zero Award Splitting invariant, 100% of the evaluated procurement quantity is awarded to the single Lowest Landed Cost (L1) technically qualified bidder. Partial splitting and post-unsealing counter-negotiations with L2 are disabled.'
  },
  {
    id: 'faq-auctions-sniping',
    category: 'auctions',
    categoryLabel: 'Reverse Auctions',
    question: 'How does the Dynamic Reverse Auction (e-RA) prevent last-second sniping and collusion?',
    answer:
      'The live auction room masks all competitor identities—suppliers only see the current market L1 rate, their own rank, and the minimum allowed decrement. If any valid lower bid is submitted within the final 5 minutes, an anti-sniping rule automatically extends the auction clock by 5 minutes.'
  },
  {
    id: 'faq-grn-48h',
    category: 'grn',
    categoryLabel: 'GRN',
    question: 'How does the 48-hour Goods Receipt Note (GRN) protect both Buyers and Suppliers?',
    answer:
      'Upon delivery, the buyer issues a Provisional Receipt Certificate (PRC), conducts physical inspection against PO specs, and records accepted vs. rejected quantities in a digital GRN (/grn) within 48 hours. Accepted GRN quantities immediately validate the supplier’s tax invoice while any shortage generates an automatic Debit Note.'
  },
  {
    id: 'faq-escrow-45day',
    category: 'escrow',
    categoryLabel: 'Escrow',
    question: 'What is the statutory payment timeline and how do Escrow & Offline UTR rails work?',
    answer:
      'Under Section 15 of the MSMED Act 2006, buyers must clear accepted MSME invoices within 45 days of GRN acceptance; overdue balances attract compound interest at 3x the RBI Bank Rate. Settlements run either via Digital Milestone Escrow (unlocked at GRN and released via 2FA OTP) or Verified Offline Corporate Settlement (NEFT/RTGS slip with unique UTR audit).'
  },
  {
    id: 'faq-disputes-resolution',
    category: 'disputes',
    categoryLabel: 'Disputes',
    question: 'How do I escalate a quality, delivery, or payment dispute for arbitration?',
    answer:
      'Open the Disputes desk from your portal sidebar (or the Public Grievance Portal if unauthenticated), reference the Purchase Order ID, and attach photos, weighment slips, or GRN records. All conciliation messages stay in-platform; unresolved tickets escalate to the District Nodal Officer for binding arbitration within 7 working days.'
  }
];

const SHARED_FAQ_CATEGORIES: Exclude<FaqCategory, 'all'>[] = [
  'tenders',
  'auctions',
  'grn',
  'escrow',
  'disputes'
];

const FAQ_CATEGORY_LABELS: Record<FaqCategory, string> = {
  all: 'All Topics',
  buyer: 'Buyer',
  seller: 'Seller',
  shg: 'SHG',
  admin: 'Admin',
  tenders: 'Tenders',
  auctions: 'Reverse Auctions',
  grn: 'GRN',
  escrow: 'Escrow',
  disputes: 'Disputes'
};

const DOC_FILTER_CHIPS: { id: DocCategory; label: string }[] = [
  { id: 'all', label: 'All Documents' },
  { id: 'prerequisites', label: 'Onboarding Pre-Requisites' },
  { id: 'governance', label: 'Governance & Legal' },
  { id: 'commercial', label: 'Procurement & Commercial' }
];

const SUPPORT_DESKS: SupportDesk[] = [
  {
    id: 'secretariat',
    title: 'District Secretariat',
    subtitle: 'District Collectorate, Jharsuguda',
    location: 'Collectorate Campus, Jharsuguda, Odisha — 768201',
    phone: '+91 (06645) 272-100 / 1800-345-7111',
    scope: 'Buyer entity clearance, statutory oversight & collectorate arbitration',
    roleAffinity: 'buyer',
    icon: Building2,
    iconBoxClass: 'bg-[#12335f] text-indigo-200'
  },
  {
    id: 'dic',
    title: 'MSME Facilitation Desk (DIC)',
    subtitle: 'District Industries Centre',
    location: 'DIC Office, Industrial Estate, Jharsuguda — 768203',
    phone: '1800-345-7111 (Ext. 201)',
    scope: 'Udyam linking, Seller KYB audits, GST/PAN matching & catalogue help',
    roleAffinity: 'seller',
    icon: Store,
    iconBoxClass: 'bg-emerald-900 text-emerald-100'
  },
  {
    id: 'hershg',
    title: 'HerSHG Enterprise Desk',
    subtitle: 'Mission Shakti & WSHG Linkages',
    location: 'DRDA Building, Collectorate Complex, Jharsuguda',
    phone: '1800-345-7111 (Ext. 305)',
    scope: 'SHG onboarding, NRLM verification, reserved tenders & payouts',
    roleAffinity: 'shg',
    icon: Users,
    iconBoxClass: 'bg-amber-900 text-amber-100'
  }
];

function resolveStepHref(step: SopStep, userRole?: string): string {
  if (userRole === 'master_admin' && step.masterAdminHref) {
    return step.masterAdminHref;
  }
  return step.actionHref;
}

function canAccessWorkflowLinks(
  user: { role?: string } | null | undefined,
  isShg: boolean,
  perspective: RoleCategory
): boolean {
  if (!user) return false;
  if (perspective === 'admin') return user.role === 'admin' || user.role === 'master_admin';
  if (perspective === 'shg') return user.role === 'shg' || isShg;
  if (perspective === 'seller') return user.role === 'seller' && !isShg;
  return user.role === 'buyer';
}

function getGrievanceHref(user: { role?: string } | null | undefined, isShg: boolean): string {
  if (!user) return '/grievance';
  if (user.role === 'admin' || user.role === 'master_admin') return '/admin/disputes';
  if (user.role === 'shg' || isShg) return '/shg/disputes';
  if (user.role === 'seller') return '/seller/disputes';
  return '/buyer/disputes';
}

function buildQuickActions(
  user: { role?: string } | null | undefined,
  isShg: boolean,
  perspective: RoleCategory
): QuickActionCard[] {
  if (!user) {
    return [
      {
        icon: Building2,
        title: 'Register as Buyer',
        href: '/buyer/register',
        text: 'Enterprise & institutional L1 / tender procurement.',
        badge: 'Buyer',
        roleTag: 'buyer'
      },
      {
        icon: Store,
        title: 'Register as Seller / MSME',
        href: '/seller/register',
        text: 'Link Udyam & GSTIN to bid at Zero EMD.',
        badge: 'Seller',
        roleTag: 'seller'
      },
      {
        icon: Users,
        title: 'Register as SHG (HerSHG)',
        href: '/hershg/register',
        text: 'Enroll Women SHGs for reserved procurement quotas.',
        badge: 'SHG',
        roleTag: 'shg'
      },
      {
        icon: ShoppingCart,
        title: 'Explore Marketplace',
        href: '/marketplace/products',
        text: 'Browse verified local MSME and SHG catalogues.',
        badge: 'Marketplace'
      }
    ];
  }

  if (perspective === 'admin') {
    if (user.role === 'master_admin') {
      return [
        {
          icon: ShieldCheck,
          title: 'Master Console',
          href: '/master-admin',
          text: 'Platform security, RBAC governance, and district configs.',
          badge: 'Master Control'
        },
        {
          icon: Building2,
          title: 'Organizations',
          href: '/master-admin/organizations',
          text: 'Inspect registered buyers, MSMEs, and SHG federations.',
          badge: 'Directory'
        },
        {
          icon: AlertTriangle,
          title: 'Disputes & Grievances',
          href: '/admin/disputes',
          text: 'Arbitrate escalated disputes and oversee escrow holds.',
          badge: 'Arbitration'
        },
        {
          icon: FileText,
          title: 'Exports & Audit Data',
          href: '/master-admin/exports',
          text: 'Generate platform MIS exports and audit registers.',
          badge: 'MIS Exports'
        }
      ];
    }

    return [
      {
        icon: ShieldCheck,
        title: 'Stakeholder Approvals',
        href: '/admin/onboarding',
        text: 'Vet buyer, seller, and SHG KYC/KYB onboarding dossiers.',
        badge: 'DIC Desk'
      },
      {
        icon: Layers,
        title: 'Delivery Oversight',
        href: '/admin/delivery',
        text: 'Monitor dispatches and 48-hour GRN SLA compliance.',
        badge: 'Telemetry'
      },
      {
        icon: AlertTriangle,
        title: 'Disputes & Grievances',
        href: '/admin/disputes',
        text: 'Arbitrate formal disputes and issue escrow directives.',
        badge: 'Arbitration'
      },
      {
        icon: FileCheck2,
        title: 'District MIS Reports',
        href: '/admin/reports',
        text: 'Analyze MSME & SHG spend share and 45-day payment SLAs.',
        badge: 'MIS Reports'
      }
    ];
  }

  if (perspective === 'shg') {
    return [
      {
        icon: Users,
        title: 'SHG Dashboard',
        href: '/shg/dashboard',
        text: 'Federation status, live tenders, and payout alerts.',
        badge: 'SHG Home'
      },
      {
        icon: ClipboardList,
        title: 'SHG Opportunities',
        href: '/shg/opportunities',
        text: 'Reserved public tenders with Zero EMD & quotas.',
        badge: 'Preferential'
      },
      {
        icon: Store,
        title: 'SHG Catalogue',
        href: '/shg/catalogue',
        text: 'Manage handloom, handicraft, and cluster listings.',
        badge: 'Storefront'
      },
      {
        icon: CheckCircle2,
        title: 'SHG Orders & Payouts',
        href: '/shg/orders',
        text: 'Accept POs, log dispatch, and track SHG bank credits.',
        badge: 'Fulfilment'
      }
    ];
  }

  if (perspective === 'seller') {
    return [
      {
        icon: ClipboardList,
        title: 'Live Opportunities',
        href: '/seller/opportunities',
        text: 'RFQs, RFPs, Tenders, and Reverse Auctions at Zero EMD.',
        badge: 'Opportunities'
      },
      {
        icon: FileText,
        title: 'My Bids & Quotations',
        href: '/seller/bids',
        text: 'Submit Two-Cover bids and accept sequential awards.',
        badge: 'Bidding Desk'
      },
      {
        icon: Store,
        title: 'Catalogue & Products',
        href: '/seller/catalogue',
        text: 'Manage flat-category items with HSN/SAC & lead times.',
        badge: 'My Catalogue'
      },
      {
        icon: Landmark,
        title: 'Invoices & Settlements',
        href: '/payments/transactions',
        text: 'Track approved GRNs and 45-day MSMED settlements.',
        badge: 'Payments'
      }
    ];
  }

  return [
    {
      icon: ClipboardList,
      title: 'Create Procurement',
      href: '/buyer/procurement/create',
      text: 'Launch Direct Purchase, RFQ, RFP, Tender, or e-RA.',
      badge: 'Wizard'
    },
    {
      icon: ShoppingCart,
      title: 'Purchase Orders',
      href: '/buyer/orders',
      text: 'Track sequential award acceptance and vendor POs.',
      badge: 'Orders Desk'
    },
    {
      icon: CheckSquare,
      title: 'GRN & Inspection',
      href: '/grn',
      text: 'Issue PRCs and finalize digital GRNs within 48 hours.',
      badge: '48-Hr SLA'
    },
    {
      icon: Landmark,
      title: 'Payments & Escrow',
      href: '/buyer/payments',
      text: 'Verify GST invoices, UTR slips, or 2FA escrow release.',
      badge: 'Settlements'
    }
  ];
}

export default function HelpPage() {
  const { user } = useAuth();
  const isShg = isShgUser(user);

  const detectedRole: RoleCategory | null = useMemo(() => {
    if (!user) return null;
    if (user.role === 'admin' || user.role === 'master_admin') return 'admin';
    if (user.role === 'shg' || isShg) return 'shg';
    if (user.role === 'seller') return 'seller';
    if (user.role === 'buyer') return 'buyer';
    return null;
  }, [user, isShg]);

  const canSwitchPerspective = !user || detectedRole === 'admin';
  const [selectedPerspective, setSelectedPerspective] = useState<RoleCategory | null>(null);

  const activeRole: RoleCategory = useMemo(() => {
    if (!canSwitchPerspective && detectedRole) return detectedRole;
    return selectedPerspective ?? detectedRole ?? 'buyer';
  }, [canSwitchPerspective, detectedRole, selectedPerspective]);

  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState<WorkspaceTab>('sop');
  const [searchQuery, setSearchQuery] = useState('');
  const [docCategory, setDocCategory] = useState<DocCategory>('all');
  const [faqCategory, setFaqCategory] = useState<FaqCategory>('all');
  const [expandedFaqId, setExpandedFaqId] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<DocumentPreview | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const workspaceTabRefs = useRef<Record<WorkspaceTab, HTMLButtonElement | null>>({
    sop: null,
    faqs: null,
    vault: null,
    support: null
  });
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopy = useCallback((text: string, key: string, label: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => undefined);
    }
    setCopiedKey(key);
    toast.success(`${label} copied to clipboard`);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => setCopiedKey(null), 2500);
  }, []);

  const roleBadgeLabel = useMemo(() => {
    if (!user) return `Guest • Previewing ${ROLE_OPTIONS.find(r => r.id === activeRole)?.label}`;
    if (user.role === 'master_admin') return 'Master Admin';
    if (user.role === 'admin') return 'District Admin (DIC)';
    if (user.role === 'shg' || isShg) return 'SHG Federation';
    if (user.role === 'seller') return 'Seller / MSME';
    return 'Buyer / Procurer';
  }, [user, isShg, activeRole]);

  const handleSelectPerspective = useCallback((role: RoleCategory) => {
    setSelectedPerspective(role);
    setFaqCategory('all');
    setExpandedFaqId(null);
  }, []);

  const currentWorkflow = useMemo(() => {
    return SOP_WORKFLOWS.find(w => w.id === activeRole) || SOP_WORKFLOWS[0];
  }, [activeRole]);

  const canOpenActiveWorkflowLinks = useMemo(
    () => canAccessWorkflowLinks(user, isShg, activeRole),
    [user, isShg, activeRole]
  );

  const quickCards = useMemo(
    () => buildQuickActions(user, isShg, activeRole),
    [user, isShg, activeRole]
  );

  // Strict role-scoped Onboarding Pre-Requisite PDFs shown in SOP & Vault
  const scopedPreReqDocs = useMemo(() => {
    const allPreReqs = OFFICIAL_DOCUMENTS.filter(d => d.filterGroup === 'prerequisites');
    if (activeRole === 'admin') return allPreReqs;
    return allPreReqs.filter(d => d.roleTag === activeRole);
  }, [activeRole]);

  // Strict role-scoped + sorted Document Vault
  const roleScopedDocuments = useMemo(() => {
    const docs = OFFICIAL_DOCUMENTS.filter(doc => {
      if (doc.filterGroup !== 'prerequisites') return true;
      if (activeRole === 'admin') return true;
      return doc.roleTag === activeRole;
    });

    return [...docs].sort((a, b) => {
      const aMatch = a.roleTag === activeRole ? 0 : a.filterGroup === 'prerequisites' ? 1 : 2;
      const bMatch = b.roleTag === activeRole ? 0 : b.filterGroup === 'prerequisites' ? 1 : 2;
      return aMatch - bMatch;
    });
  }, [activeRole]);

  // Strict role-scoped + relevance-sorted FAQs
  const roleScopedFaqs = useMemo(() => {
    const isAdminUser = detectedRole === 'admin';
    const visible = FAQS.filter(faq => {
      if (isAdminUser && activeRole === 'admin') return true;
      if (faq.category === activeRole) return true;
      return SHARED_FAQ_CATEGORIES.includes(faq.category);
    });

    const priorityOrder: Record<Exclude<FaqCategory, 'all'>, number> = {
      buyer: activeRole === 'buyer' ? 0 : 6,
      seller: activeRole === 'seller' ? 0 : 7,
      shg: activeRole === 'shg' ? 0 : 8,
      admin: activeRole === 'admin' ? 0 : 9,
      tenders: 1,
      auctions: 2,
      grn: 3,
      escrow: 4,
      disputes: 5
    };

    return [...visible].sort((a, b) => priorityOrder[a.category] - priorityOrder[b.category]);
  }, [detectedRole, activeRole]);

  // Role-scoped FAQ filter chips
  const visibleFaqChips = useMemo(() => {
    const isAdminFull = detectedRole === 'admin' && activeRole === 'admin';
    const allowedCats: FaqCategory[] = isAdminFull
      ? ['all', 'admin', 'buyer', 'seller', 'shg', ...SHARED_FAQ_CATEGORIES]
      : ['all', activeRole, ...SHARED_FAQ_CATEGORIES];

    return allowedCats.map(id => ({ id, label: FAQ_CATEGORY_LABELS[id] }));
  }, [detectedRole, activeRole]);

  const effectiveFaqCategory = useMemo(() => {
    return visibleFaqChips.some(c => c.id === faqCategory) ? faqCategory : 'all';
  }, [visibleFaqChips, faqCategory]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredSteps = useMemo(() => {
    if (!normalizedQuery) return currentWorkflow.steps;
    return currentWorkflow.steps.filter(step =>
      `${step.title} ${step.description} ${step.prerequisites.join(' ')}`
        .toLowerCase()
        .includes(normalizedQuery)
    );
  }, [currentWorkflow.steps, normalizedQuery]);

  const sopPreReqMatches = useMemo(() => {
    if (!normalizedQuery) return scopedPreReqDocs;
    return scopedPreReqDocs.filter(doc =>
      `${doc.name} ${doc.category} ${doc.description}`.toLowerCase().includes(normalizedQuery)
    );
  }, [scopedPreReqDocs, normalizedQuery]);

  const filteredDocs = useMemo(() => {
    return roleScopedDocuments.filter(doc => {
      const matchesGroup = docCategory === 'all' || doc.filterGroup === docCategory;
      if (!matchesGroup) return false;
      if (!normalizedQuery) return true;
      return `${doc.name} ${doc.category} ${doc.description}`
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [roleScopedDocuments, docCategory, normalizedQuery]);

  const filteredFaqs = useMemo(() => {
    return roleScopedFaqs.filter(faq => {
      const matchesCat = effectiveFaqCategory === 'all' || faq.category === effectiveFaqCategory;
      if (!matchesCat) return false;
      if (!normalizedQuery) return true;
      return `${faq.question} ${faq.answer} ${faq.categoryLabel}`
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [roleScopedFaqs, effectiveFaqCategory, normalizedQuery]);

  const supportSearchMatches = useMemo(() => {
    if (!normalizedQuery) return 0;
    const escalationTexts = [
      'level 1 portal technical helpdesk 24-hr sla 1800-345-7111 jsgsmileportal@gmail.com account login 2fa otp',
      'level 2 district industry centre dic desk 48-hr sla onboarding verification udyam nrlm gst',
      'level 3 grievance arbitration committee 7-day sla dispute grn 45-day msmed escrow hold'
    ];
    const deskMatches = SUPPORT_DESKS.filter(d =>
      `${d.title} ${d.subtitle} ${d.location} ${d.phone} ${d.scope}`.toLowerCase().includes(normalizedQuery)
    ).length;
    const tierMatches = escalationTexts.filter(t => t.includes(normalizedQuery)).length;
    return deskMatches + tierMatches;
  }, [normalizedQuery]);

  const tabMatchCounts: Record<WorkspaceTab, number> = useMemo(
    () => ({
      sop: filteredSteps.length + (normalizedQuery ? sopPreReqMatches.length : 0),
      faqs: filteredFaqs.length,
      vault: filteredDocs.length,
      support: supportSearchMatches
    }),
    [filteredSteps.length, sopPreReqMatches.length, filteredFaqs.length, filteredDocs.length, supportSearchMatches, normalizedQuery]
  );

  const workspaceTabs: {
    id: WorkspaceTab;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = useMemo(
    () => [
      { id: 'sop', label: 'Step-by-Step SOP & Pre-Requisites', shortLabel: 'SOP & Pre-Requisites', icon: ClipboardList },
      { id: 'faqs', label: 'FAQs & Troubleshooting', shortLabel: 'FAQs', icon: HelpCircle },
      { id: 'vault', label: 'Policy & Compliance Vault', shortLabel: 'Policy Vault', icon: FileText },
      { id: 'support', label: 'Support & Escalation Desk', shortLabel: 'Support Desk', icon: Headphones }
    ],
    []
  );

  const handleWorkspaceTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    const count = workspaceTabs.length;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % count;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + count) % count;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = count - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      const target = workspaceTabs[nextIdx].id;
      setActiveWorkspaceTab(target);
      workspaceTabRefs.current[target]?.focus();
    }
  };

  const grievanceHref = useMemo(() => getGrievanceHref(user, isShg), [user, isShg]);

  const sortedSupportDesks = useMemo(() => {
    return [...SUPPORT_DESKS].sort((a, b) => {
      const aMatch = a.roleAffinity === activeRole ? 0 : 1;
      const bMatch = b.roleAffinity === activeRole ? 0 : 1;
      return aMatch - bMatch;
    });
  }, [activeRole]);

  const totalSearchMatches = tabMatchCounts.sop + tabMatchCounts.faqs + tabMatchCounts.vault + tabMatchCounts.support;

  return (
    <>
      <div
        className={cn(
          'space-y-4',
          user ? 'w-full pb-6' : 'mx-auto max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8 pb-10'
        )}
      >
        {/* 1. Minimalist Toolbar Header */}
        <header
          aria-labelledby="help-desk-heading"
          className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-2xs lg:flex-row lg:items-center lg:justify-between"
        >
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#12335f]" aria-hidden="true" />
            <h1 id="help-desk-heading" className="font-heading text-base sm:text-lg font-extrabold tracking-tight text-[#12335f]">
              Help Center &amp; Support
            </h1>
            <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-bold text-slate-700">
              {roleBadgeLabel}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="relative w-full sm:w-60">
              <label htmlFor="help-header-search" className="sr-only">
                Search SOPs, FAQs, policy PDFs, or support contacts
              </label>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="help-header-search"
                type="search"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search SOPs, FAQs, PDFs..."
                className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-7 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#12335f] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#12335f]/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]"
                  aria-label="Clear search query"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <Link
              href="/user-guide"
              scroll={false}
              prefetch
              onMouseEnter={() => preloadRoute('/user-guide')}
              onPointerDown={() => preloadRoute('/user-guide')}
              onFocus={() => preloadRoute('/user-guide')}
              className="portal-3d-btn inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-[#12335f] hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Open User Guide</span>
            </Link>

            <Link
              href={grievanceHref}
              scroll={false}
              onMouseEnter={() => preloadRoute(grievanceHref)}
              onPointerDown={() => preloadRoute(grievanceHref)}
              onFocus={() => preloadRoute(grievanceHref)}
              className="portal-3d-btn inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#12335f] px-3 text-xs font-bold text-white hover:bg-[#0b2447] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]"
            >
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Raise Grievance</span>
            </Link>
          </div>
        </header>

        {/* Compact Role-Perspective Bar (Admin / Guest Oversight Only) */}
        {canSwitchPerspective && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-2xs">
            <span className="text-sm font-bold text-[#12335f]">
              {detectedRole === 'admin' ? 'Support Oversight Perspective:' : 'Inspect Role Help & Checklists:'}
            </span>
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Role perspective selector">
              {ROLE_OPTIONS.map(opt => {
                const isSelected = activeRole === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectPerspective(opt.id)}
                    aria-pressed={isSelected}
                    className={cn(
                      'rounded-lg px-3 py-1.5 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]',
                      isSelected
                        ? 'bg-[#12335f] text-white shadow-2xs'
                        : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 2. Slim Role Quick-Action Strip */}
        <section aria-label="Quick Access Actions" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {quickCards.map(card => {
            const Icon = card.icon;
            const canOpenCard = !user || canOpenActiveWorkflowLinks;
            const isHighlightedGuest = !user && card.roleTag === activeRole;

            if (!canOpenCard) {
              return (
                <div
                  key={card.title}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[#12335f]">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <h2 className="text-sm font-bold text-[#12335f]">{card.title}</h2>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                      <Lock className="h-3 w-3" aria-hidden="true" />
                      {card.badge}
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-medium text-slate-600 line-clamp-1">{card.text}</p>
                </div>
              );
            }

            return (
              <Link
                key={card.title}
                href={card.href}
                scroll={false}
                onMouseEnter={() => preloadRoute(card.href)}
                onPointerDown={() => preloadRoute(card.href)}
                className={cn(
                  'portal-3d-card group flex items-center justify-between gap-3 rounded-xl border bg-white px-3.5 py-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]',
                  isHighlightedGuest ? 'border-indigo-300 ring-1 ring-indigo-200' : 'border-slate-200 hover:border-[#12335f]/40'
                )}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[#12335f] transition group-hover:bg-[#12335f] group-hover:text-white">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-[#12335f] truncate">
                      {card.title}
                    </h2>
                    <p className="text-xs text-slate-500 truncate">{card.text}</p>
                  </div>
                </div>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#12335f]" aria-hidden="true" />
              </Link>
            );
          })}
        </section>

        {/* 3. Clean Horizontal Workspace Tab Bar */}
        <div className="space-y-4">
          <div className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
            <div
              role="tablist"
              aria-label="Help workspace sections"
              className="grid grid-cols-2 gap-1 sm:flex sm:flex-wrap sm:flex-1"
            >
              {workspaceTabs.map((tab, idx) => {
                const Icon = tab.icon;
                const isSelected = activeWorkspaceTab === tab.id;
                const count = tabMatchCounts[tab.id];
                return (
                  <button
                    key={tab.id}
                    ref={el => {
                      workspaceTabRefs.current[tab.id] = el;
                    }}
                    role="tab"
                    id={`help-tab-${tab.id}`}
                    aria-selected={isSelected}
                    aria-controls={isSelected ? `help-panel-${tab.id}` : undefined}
                    tabIndex={isSelected ? 0 : -1}
                    type="button"
                    onClick={() => setActiveWorkspaceTab(tab.id)}
                    onKeyDown={e => handleWorkspaceTabKeyDown(e, idx)}
                    className={cn(
                      'inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]',
                      isSelected
                        ? 'portal-3d-btn bg-[#12335f] text-white'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-[#12335f]'
                    )}
                  >
                    <Icon
                      className={cn('h-4 w-4 shrink-0', isSelected ? 'text-indigo-200' : 'text-slate-500')}
                      aria-hidden="true"
                    />
                    <span className="hidden md:inline">{tab.label}</span>
                    <span className="md:hidden">{tab.shortLabel}</span>
                    {normalizedQuery && (
                      <span
                        className={cn(
                          'ml-0.5 inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-bold',
                          isSelected
                            ? 'bg-white/20 text-white'
                            : count > 0
                            ? 'bg-blue-100 text-[#12335f]'
                            : 'bg-slate-200 text-slate-600'
                        )}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {normalizedQuery && (
              <div className="flex items-center gap-2 px-3 text-sm font-semibold text-slate-700" aria-live="polite">
                <span>
                  <strong className="text-[#12335f]">{totalSearchMatches}</strong> total matches
                </span>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="font-bold text-[#12335f] underline hover:text-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f] rounded"
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          {/* Search Cross-Tab Jump Banner when active tab has 0 matches */}
          {normalizedQuery && tabMatchCounts[activeWorkspaceTab] === 0 && totalSearchMatches > 0 && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm font-medium text-amber-950"
            >
              <span>
                No matches for <strong>&ldquo;{searchQuery}&rdquo;</strong> in this tab. Jump to matching results:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {workspaceTabs
                  .filter(t => tabMatchCounts[t.id] > 0)
                  .map(t => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveWorkspaceTab(t.id)}
                      className="rounded-lg bg-[#12335f] px-3 py-1 text-sm font-bold text-white hover:bg-[#0b2447] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]"
                    >
                      {t.shortLabel} ({tabMatchCounts[t.id]})
                    </button>
                  ))}
              </div>
            </div>
          )}

          {/* TAB 1: Step-by-Step SOP & Pre-Requisites (Default) */}
          {activeWorkspaceTab === 'sop' && (
            <section
              id="help-panel-sop"
              role="tabpanel"
              aria-labelledby="help-tab-sop"
              className="portal-panel-enter grid gap-4 lg:grid-cols-[1.4fr_0.6fr]"
            >
              {/* Left: Role SOP Steps */}
              <div className="space-y-3.5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-lg font-bold text-[#12335f]">{currentWorkflow.name}</h2>
                    <p className="text-sm font-medium text-slate-600">{currentWorkflow.overview}</p>
                  </div>
                  <span className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-[#12335f]">
                    {filteredSteps.length} Steps
                  </span>
                </div>

                {filteredSteps.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm font-medium text-slate-600">
                    No SOP steps match &ldquo;{searchQuery}&rdquo;.
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {filteredSteps.map((step, index) => {
                      const targetHref = resolveStepHref(step, user?.role);
                      return (
                        <div
                          key={step.title}
                          className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 transition hover:border-[#12335f]/35 hover:shadow-xs"
                        >
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2.5">
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#12335f] text-xs font-bold text-white">
                                  {index + 1}
                                </span>
                                <h3 className="text-base font-bold text-slate-900 leading-snug">{step.title}</h3>
                              </div>
                            </div>
                            <p className="text-sm font-medium leading-relaxed text-slate-600">
                              {step.description}
                            </p>
                          </div>

                          <div className="mt-3 space-y-2.5 border-t border-slate-200/70 pt-2.5">
                            <div className="flex flex-wrap gap-1.5">
                              {step.prerequisites.map(req => (
                                <span
                                  key={req}
                                  className="rounded border border-slate-200 bg-white px-2 py-0.5 text-xs font-semibold text-slate-700"
                                >
                                  {req}
                                </span>
                              ))}
                            </div>

                            {canOpenActiveWorkflowLinks ? (
                              <Link
                                href={targetHref}
                                className="inline-flex items-center gap-1.5 text-sm font-bold text-[#12335f] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f] rounded"
                              >
                                <span>{step.actionLabel}</span>
                                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </Link>
                            ) : !user ? (
                              <Link
                                href={`/login?returnUrl=${encodeURIComponent(targetHref)}`}
                                className="inline-flex items-center gap-1.5 text-sm font-bold text-[#12335f] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f] rounded"
                              >
                                <Lock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                                <span>Sign in: {step.actionLabel}</span>
                              </Link>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                                {currentWorkflow.badgeLabel} Screen
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right: Role Onboarding Pre-Requisites PDF(s) + Compact Standards */}
              <div className="space-y-4">
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#12335f]">
                      <Award className="h-4 w-4" aria-hidden="true" />
                      Onboarding Pre-Requisites
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveWorkspaceTab('vault')}
                      className="text-sm font-bold text-[#12335f] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f] rounded"
                    >
                      All Policies →
                    </button>
                  </div>

                  {scopedPreReqDocs.map(doc => (
                    <div key={doc.id} className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3.5">
                      <div>
                        <h3 className="text-base font-bold text-[#12335f]">{doc.name}</h3>
                        <p className="mt-1 text-sm font-medium text-slate-600 line-clamp-2">{doc.description}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewDoc({
                              label: doc.name,
                              url: doc.path,
                              mode: 'pdf'
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#12335f] px-3 py-1.5 text-sm font-bold text-white hover:bg-[#0b2447] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" /> Preview
                        </button>
                        <a
                          href={doc.path}
                          download
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" /> Download
                        </a>
                        <a
                          href={doc.path}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${doc.name} in new window`}
                          className="inline-flex items-center rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 hover:text-[#12335f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]"
                        >
                          <ExternalLink className="h-4 w-4" aria-hidden="true" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Compact Statutory Standards */}
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                    <h2 className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider text-[#12335f]">
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      Mandatory Portal Rules
                    </h2>
                    <Link
                      href="/user-guide"
                      scroll={false}
                      prefetch
                      onMouseEnter={() => preloadRoute('/user-guide')}
                      onPointerDown={() => preloadRoute('/user-guide')}
                      onFocus={() => preloadRoute('/user-guide')}
                      className="text-sm font-bold text-[#12335f] hover:underline"
                    >
                      User Guide →
                    </Link>
                  </div>
                  <div className="space-y-2.5">
                    {DOCUMENTATION_STANDARDS.map(std => {
                      const Icon = std.icon;
                      return (
                        <div key={std.title} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 text-sm font-bold text-[#12335f]">
                              <Icon className="h-4 w-4 text-amber-800" aria-hidden="true" />
                              {std.title}
                            </span>
                            <span className="rounded bg-white px-2 py-0.5 text-xs font-bold text-slate-600 border border-slate-200">
                              {std.category}
                            </span>
                          </div>
                          <p className="mt-1 text-sm font-medium leading-relaxed text-slate-600">
                            {std.summary}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* TAB 2: FAQs & Troubleshooting */}
          {activeWorkspaceTab === 'faqs' && (
            <section
              id="help-panel-faqs"
              role="tabpanel"
              aria-labelledby="help-tab-faqs"
              className="portal-panel-enter space-y-4 rounded-2xl border border-slate-200 border-b-4 border-b-slate-300 bg-white p-4 sm:p-5 shadow-[0_10px_24px_-10px_rgba(18,51,95,0.1)]"
            >
              <div className="flex flex-col gap-3 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-lg font-bold text-[#12335f]">
                    Frequently Asked Questions ({currentWorkflow.badgeLabel})
                  </h2>
                  <p className="text-sm font-medium text-slate-600">
                    Role-relevant answers sorted first, followed by Tenders, Auctions, GRN, Escrow, and Disputes.
                  </p>
                </div>
                <span className="text-sm font-bold text-slate-600">
                  {filteredFaqs.length} {filteredFaqs.length === 1 ? 'Question' : 'Questions'}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter FAQs by topic">
                {visibleFaqChips.map(chip => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => {
                      setFaqCategory(chip.id);
                      setExpandedFaqId(null);
                    }}
                    aria-pressed={effectiveFaqCategory === chip.id}
                    className={cn(
                      'rounded-full px-3.5 py-1.5 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]',
                      effectiveFaqCategory === chip.id
                        ? 'bg-[#12335f] text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    )}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              {filteredFaqs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm font-medium text-slate-600">
                  No FAQs match your selected topic or search query.{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setFaqCategory('all');
                      setSearchQuery('');
                    }}
                    className="font-bold text-[#12335f] underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]"
                  >
                    Reset filters
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {filteredFaqs.map(faq => {
                    const isExpanded = expandedFaqId === faq.id;
                    return (
                      <div key={faq.id} className="py-2.5 first:pt-0 last:pb-0">
                        <button
                          type="button"
                          onClick={() => setExpandedFaqId(prev => (prev === faq.id ? null : faq.id))}
                          className="flex w-full items-start justify-between gap-3 rounded-xl p-2 text-left font-bold text-slate-900 hover:bg-slate-50 hover:text-[#12335f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]"
                          aria-expanded={isExpanded}
                          aria-controls={`faq-answer-${faq.id}`}
                        >
                          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2.5">
                            <span
                              className={cn(
                                'inline-flex w-fit shrink-0 items-center rounded-md border px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider',
                                faq.category === activeRole
                                  ? 'border-[#12335f] bg-[#12335f] text-white'
                                  : 'border-blue-200 bg-blue-50 text-[#12335f]'
                              )}
                            >
                              {faq.categoryLabel}
                            </span>
                            <span className="text-base font-bold">{faq.question}</span>
                          </div>
                          <ChevronDown
                            className={cn(
                              'mt-1 h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200',
                              isExpanded && 'rotate-180 text-[#12335f]'
                            )}
                            aria-hidden="true"
                          />
                        </button>
                        {isExpanded && (
                          <div
                            id={`faq-answer-${faq.id}`}
                            className="mt-1.5 rounded-xl border border-slate-100 bg-slate-50/80 p-3.5 text-base font-medium leading-6 text-slate-700"
                          >
                            {faq.answer}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* TAB 3: Policy & Compliance Vault */}
          {activeWorkspaceTab === 'vault' && (
            <section
              id="help-panel-vault"
              role="tabpanel"
              aria-labelledby="help-tab-vault"
              className="portal-panel-enter space-y-4 rounded-2xl border border-slate-200 border-b-4 border-b-slate-300 bg-white p-4 sm:p-5 shadow-[0_10px_24px_-10px_rgba(18,51,95,0.1)]"
            >
              <div className="flex flex-col gap-3 border-b border-slate-100 pb-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <h2 className="text-lg font-bold text-[#12335f]">
                    Policy &amp; Compliance Vault
                  </h2>
                  <p className="text-sm font-medium text-slate-600">
                    Role-tailored onboarding checklist and official governance PDFs with instant preview &amp; download.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter documents by category">
                  {DOC_FILTER_CHIPS.map(chip => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setDocCategory(chip.id)}
                      aria-pressed={docCategory === chip.id}
                      className={cn(
                        'rounded-lg px-3 py-1.5 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]',
                        docCategory === chip.id
                          ? 'bg-[#12335f] text-white'
                          : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      )}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredDocs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center space-y-2.5">
                  <p className="text-sm font-medium text-slate-600">
                    No policy documents match your current filter or search term.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setDocCategory('all');
                      setSearchQuery('');
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-bold text-[#12335f] hover:bg-slate-50"
                  >
                    Reset filters
                  </button>
                </div>
              ) : (
                <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                  {filteredDocs.map(doc => {
                    const isRolePreReq = doc.roleTag === activeRole;
                    return (
                      <div
                        key={doc.id}
                        className={cn(
                          'flex flex-col justify-between rounded-xl border p-4 transition hover:bg-white hover:shadow-xs',
                          isRolePreReq
                            ? 'border-indigo-300 bg-indigo-50/40 ring-1 ring-indigo-200'
                            : 'border-slate-200 bg-slate-50/70'
                        )}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={cn(
                                'rounded-md px-2 py-0.5 text-xs font-bold uppercase tracking-wider border',
                                isRolePreReq
                                  ? 'border-[#12335f] bg-[#12335f] text-white'
                                  : 'border-blue-100 bg-blue-50 text-[#12335f]'
                              )}
                            >
                              {isRolePreReq ? 'Your Checklist' : doc.category}
                            </span>
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-600">PDF</span>
                          </div>
                          <h3 className="mt-2.5 text-base font-bold text-slate-900">{doc.name}</h3>
                          <p className="mt-1 text-sm font-medium leading-relaxed text-slate-600 line-clamp-2">
                            {doc.description}
                          </p>
                        </div>

                        <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewDoc({
                                label: doc.name,
                                url: doc.path,
                                mode: 'pdf'
                              })
                            }
                            className="inline-flex items-center gap-1 rounded px-2 py-1 text-sm font-bold text-[#12335f] hover:bg-blue-50 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]"
                            aria-label={`Preview ${doc.name}`}
                          >
                            <Eye className="h-4 w-4" aria-hidden="true" /> Preview
                          </button>
                          <span className="text-slate-300" aria-hidden="true">|</span>
                          <a
                            href={doc.path}
                            download
                            className="inline-flex items-center gap-1 rounded px-2 py-1 text-sm font-bold text-slate-700 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]"
                            aria-label={`Download ${doc.name}`}
                          >
                            <Download className="h-4 w-4" aria-hidden="true" /> Download
                          </a>
                          <span className="text-slate-300" aria-hidden="true">|</span>
                          <a
                            href={doc.path}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center rounded p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#12335f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]"
                            title="Open PDF in new window"
                            aria-label={`Open ${doc.name} in new window`}
                          >
                            <ExternalLink className="h-4 w-4" aria-hidden="true" />
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* TAB 4: Support & Escalation Desk */}
          {activeWorkspaceTab === 'support' && (
            <section
              id="help-panel-support"
              role="tabpanel"
              aria-labelledby="help-tab-support"
              className="portal-panel-enter grid gap-4 lg:grid-cols-2"
            >
              {/* Left: 3-Tier Escalation Matrix */}
              <div className="space-y-3.5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <div className="flex items-center gap-2">
                    <Headphones className="h-4 w-4 text-[#12335f]" aria-hidden="true" />
                    <h2 className="text-lg font-bold text-[#12335f]">3-Tier Escalation Matrix</h2>
                  </div>
                  <span className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-amber-900">
                    SLA Tracked
                  </span>
                </div>

                <div className="space-y-2.5">
                  <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#12335f]">
                        Level 1 • Portal Technical Helpdesk
                      </span>
                      <span className="text-xs font-bold text-[#12335f]">24-Hr SLA</span>
                    </div>
                    <p className="text-sm font-medium text-slate-700">
                      Login, 2FA OTPs, PDF uploads, bid submissions, and navigation assistance.
                    </p>
                    <p className="text-sm font-bold text-[#12335f]">
                      1800-345-7111 • jsgsmileportal@gmail.com
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
                        Level 2 • District Industry Centre (DIC) Desk
                      </span>
                      <span className="text-xs font-bold text-slate-700">48-Hr SLA</span>
                    </div>
                    <p className="text-sm font-medium text-slate-700">
                      Onboarding verification, GST/Udyam/NRLM mismatches, category clearances, and SHG facilitation.
                    </p>
                    <p className="text-sm font-medium text-slate-600">
                      Managed by District Nodal Verification Officers.
                    </p>
                  </div>

                  <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-amber-900">
                        Level 3 • Grievance &amp; Arbitration Committee
                      </span>
                      <span className="text-xs font-bold text-amber-900">7-Day SLA</span>
                    </div>
                    <p className="text-sm font-medium text-slate-700">
                      Contract disputes, GRN rejections, 45-day MSMED payment delays, and escrow holds.
                    </p>
                    <Link
                      href={grievanceHref}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#12335f] px-3.5 py-2 text-sm font-bold text-white hover:bg-[#0b2447] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]"
                    >
                      <span>{user ? 'Open Disputes & Grievance Desk' : 'Lodge Public Grievance'}</span>
                      <ArrowRight className="h-4 w-4 text-indigo-200" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </div>

              {/* Right: Direct Helpline & Facilitation Desks */}
              <div className="space-y-3.5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                  <div>
                    <h2 className="text-lg font-bold text-[#12335f]">Direct Helpline &amp; Nodal Desks</h2>
                    <p className="text-sm font-medium text-slate-600">Mon–Sat, 9:00 AM – 6:00 PM IST</p>
                  </div>
                  {!user && (
                    <Link
                      href="/contact-us"
                      className="text-sm font-bold text-[#12335f] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f] rounded"
                    >
                      Contact Directory →
                    </Link>
                  )}
                </div>

                {/* Copyable Helpline & Email Chips */}
                <div className="flex flex-wrap gap-2">
                  <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5">
                    <a
                      href="tel:18003457111"
                      className="flex items-center gap-1.5 text-sm font-bold text-[#12335f] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f] rounded"
                    >
                      <Phone className="h-4 w-4 text-amber-800" aria-hidden="true" />
                      <span>1800-345-7111</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => handleCopy('1800-345-7111', 'phone', 'Helpline number')}
                      className="ml-1.5 rounded p-1 text-slate-600 hover:bg-slate-200 hover:text-[#12335f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]"
                      aria-label="Copy helpline phone number"
                    >
                      {copiedKey === 'phone' ? (
                        <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                      ) : (
                        <Copy className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5">
                    <a
                      href="mailto:jsgsmileportal@gmail.com"
                      className="flex items-center gap-1.5 text-sm font-bold text-[#12335f] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f] rounded"
                    >
                      <Mail className="h-4 w-4 text-amber-800" aria-hidden="true" />
                      <span>jsgsmileportal@gmail.com</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => handleCopy('jsgsmileportal@gmail.com', 'email', 'Support email')}
                      className="ml-1.5 rounded p-1 text-slate-600 hover:bg-slate-200 hover:text-[#12335f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12335f]"
                      aria-label="Copy support email address"
                    >
                      {copiedKey === 'email' ? (
                        <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                      ) : (
                        <Copy className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-700">
                    <Clock className="h-4 w-4 text-slate-500" aria-hidden="true" />
                    <span>Mon–Sat, 9 AM – 6 PM</span>
                  </div>
                </div>

                {/* District Facilitation Desks */}
                <div className="space-y-2.5">
                  {sortedSupportDesks.map(desk => {
                    const Icon = desk.icon;
                    const isPrimary = desk.roleAffinity === activeRole;
                    return (
                      <article
                        key={desk.id}
                        className={cn(
                          'rounded-xl border p-3.5 space-y-1.5',
                          isPrimary
                            ? 'border-indigo-300 bg-indigo-50/40'
                            : 'border-slate-200 bg-slate-50/60'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', desk.iconBoxClass)}>
                              <Icon className="h-4 w-4" aria-hidden="true" />
                            </div>
                            <div>
                              <h3 className="text-base font-bold text-[#12335f]">{desk.title}</h3>
                              <p className="text-sm font-medium text-slate-600">{desk.subtitle}</p>
                            </div>
                          </div>
                          {isPrimary && (
                            <span className="rounded bg-[#12335f] px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-indigo-200">
                              Primary Desk
                            </span>
                          )}
                        </div>
                        <p className="flex items-start gap-1.5 text-sm font-medium text-slate-700">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                          <span>{desk.location} • {desk.phone}</span>
                        </p>
                        <p className="text-sm font-medium text-slate-600">
                          <strong className="text-slate-800">Scope:</strong> {desk.scope}
                        </p>
                      </article>
                    );
                  })}
                </div>
              </div>
            </section>
          )}
        </div>

        {/* Authenticated compact governance footer */}
        {user && (
          <footer className="flex flex-col items-start justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-600 sm:flex-row sm:items-center">
            <span>
              <strong className="text-[#12335f]">JSG SMILE Help Desk</strong> • Collectorate Jharsuguda • MSMED Act 2006 &amp; DPDPA 2023 Compliant
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <Link href="/user-guide" className="font-bold text-[#12335f] hover:underline">
                Interactive User Guide
              </Link>
              <span aria-hidden="true">•</span>
              <Link href={grievanceHref} className="font-bold text-[#12335f] hover:underline">
                Disputes Desk
              </Link>
            </div>
          </footer>
        )}

        {/* Modal Preview for PDF Documents */}
        {previewDoc && (
          <DocumentPreviewModal
            previewDocument={previewDoc}
            onClose={() => setPreviewDoc(null)}
          />
        )}
      </div>

      {/* Full Public Portal Footer only when unauthenticated */}
      {!user && <MarketplaceFooter />}
    </>
  );
}

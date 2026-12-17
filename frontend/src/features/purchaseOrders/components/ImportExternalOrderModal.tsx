'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  X,
  Upload,
  FileText,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Loader2,
  Calendar,
  Building2,
  ShieldCheck,
  Plus,
  Trash2,
  HelpCircle,
  Search,
  ExternalLink,
  ChevronRight,
  ChevronDown,
  Info,
  Calculator,
  ArrowRightLeft,
  Sparkles,
  Receipt,
  Mail,
  UserPlus
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../../../components/ui/button';
import { api, readJsonResponse } from '../../../lib/api';
import { postApi } from '../../shared/apiClient';
import { formatCurrency } from '../../shared/format';
import { FocusTrap } from '../../../components/ui/FocusTrap';
import { SearchableSelect, type SelectOption } from '../../../components/ui/SearchableSelect';
import { QUANTITY_UNITS, matchQuantityUnit } from '../../../constants/dropdowns';

interface EditableLineItem {
  itemName: string;
  description?: string;
  hsnCode?: string;
  quantity: number | string;
  unitOfMeasure: string;
  unitPrice: number | string;
  taxRate: number;
  totalAmount: number;
}

const cleanNumberInput = (raw: string): string => {
  if (!raw) return '';
  let val = String(raw).replace(/[^0-9.]/g, '');
  const parts = val.split('.');
  if (parts.length > 2) {
    val = parts[0] + '.' + parts.slice(1).join('');
  }
  if (/^0[0-9]/.test(val)) {
    val = val.replace(/^0+/, '') || '0';
  }
  return val;
};

interface MatchedVendor {
  matched: boolean;
  matchType?: string;
  organization?: {
    id: number;
    organizationName: string;
    gstin?: string;
    panNumber?: string;
    erpVendorCode?: string;
  } | null;
  sellerUserId?: number | null;
  sellerUser?: {
    id: number;
    name: string;
    email: string;
  } | null;
}

interface SellerSearchResult {
  id: number;
  organizationName: string;
  gstin?: string;
  panNumber?: string;
  city?: string;
  state?: string;
  sellerUserId?: number | null;
  sellerUserName?: string | null;
}

export interface ImportExternalOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (newOrder: any) => void;
}

type Step = 'DROPZONE' | 'PROCESSING' | 'VERIFY';

export function ImportExternalOrderModal({
  isOpen,
  onClose,
  onSuccess
}: ImportExternalOrderModalProps) {
  const [step, setStep] = useState<Step>('DROPZONE');
  const [progressMessage, setProgressMessage] = useState('Processing document...');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // File & Document State
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileAssetId, setFileAssetId] = useState<number | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [originalName, setOriginalName] = useState('');

  // Status Banner State: strictly "Extracted via AI Model", "Extracted via Digital Record", or "Manual Review Mode Active"
  const [statusBanner, setStatusBanner] = useState<string>('Extracted via AI Model');
  const [extractionMode, setExtractionMode] = useState<string>('AI_MODEL');

  // Form Fields
  const [externalSystem, setExternalSystem] = useState<'SAP' | 'GEM' | 'TALLY' | 'CUSTOM' | 'GENERIC'>('SAP');
  const [externalPoNumber, setExternalPoNumber] = useState('');
  const [title, setTitle] = useState('');
  const [categoryOptions, setCategoryOptions] = useState<Array<{ id: number; name: string }>>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [selectedCategoryName, setSelectedCategoryName] = useState<string>('');
  const [documentDate, setDocumentDate] = useState('');
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('STANDARD_NET_30');

  // Vendor Fields
  const [matchedVendor, setMatchedVendor] = useState<MatchedVendor | null>(null);
  const [selectedSellerOrgId, setSelectedSellerOrgId] = useState<number | null>(null);
  const [selectedSellerUserId, setSelectedSellerUserId] = useState<number | null>(null);
  const [selectedSellerOrgName, setSelectedSellerOrgName] = useState<string>('');
  const [selectedSellerGstin, setSelectedSellerGstin] = useState<string>('');
  const [erpVendorCode, setErpVendorCode] = useState('');
  const [saveAlias, setSaveAlias] = useState(true);

  // Manual Vendor Search & Option A Invite State
  const [isSearchingVendor, setIsSearchingVendor] = useState(false);
  const [searchVendorQuery, setSearchVendorQuery] = useState('');
  const [vendorSearchResults, setVendorSearchResults] = useState<SellerSearchResult[]>([]);
  const [showVendorSearchDropdown, setShowVendorSearchDropdown] = useState(false);
  const [hasSearchedVendor, setHasSearchedVendor] = useState(false);
  const [extractedSellerDetails, setExtractedSellerDetails] = useState<{
    name: string;
    gstin?: string;
    panNumber?: string;
    email?: string;
    erpVendorCode?: string;
  } | null>(null);
  const [showInviteForm, setShowInviteForm] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [isSendingInvite, setIsSendingInvite] = useState(false);
  const [inviteSentMessage, setInviteSentMessage] = useState<string | null>(null);

  // Line Items & Tax Breakdown
  const [lineItems, setLineItems] = useState<EditableLineItem[]>([]);
  const [taxSupplyType, setTaxSupplyType] = useState<'INTRA_STATE' | 'INTER_STATE'>('INTRA_STATE');
  const [extractionMetadata, setExtractionMetadata] = useState<any>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const msmeDropdownRef = useRef<HTMLDivElement>(null);

  // Close MSME dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (msmeDropdownRef.current && !msmeDropdownRef.current.contains(e.target as Node)) {
        setShowVendorSearchDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Reset when opened
  useEffect(() => {
    if (isOpen) {
      setStep('DROPZONE');
      setSelectedFile(null);
      setFileAssetId(null);
      setPreviewUrl(null);
      setLineItems([]);
      setTaxSupplyType('INTRA_STATE');
      setMatchedVendor(null);
      setSelectedSellerOrgId(null);
      setSelectedSellerUserId(null);
      setSelectedSellerOrgName('');
      setSelectedSellerGstin('');
      setErpVendorCode('');
      setExternalPoNumber('');
      setTitle('');
      setSearchVendorQuery('');
      setVendorSearchResults([]);
      setShowVendorSearchDropdown(false);
      setHasSearchedVendor(false);
      setExtractedSellerDetails(null);
      setShowInviteForm(false);
      setInviteEmail('');
      setInviteSentMessage(null);
      setSelectedCategoryId(null);
      setSelectedCategoryName('');
      if (categoryOptions.length === 0) {
        api.fetch('/api/categories')
          .then((r) => (r.ok ? r.json() : null))
          .then((res) => {
            const list = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
            setCategoryOptions(
              list
                .filter((c: any) => c && c.id && c.name)
                .map((c: any) => ({ id: Number(c.id), name: String(c.name) }))
            );
          })
          .catch(() => {});
      }
    }
  }, [isOpen]);

  const categorySelectOptions: SelectOption[] = useMemo(
    () => categoryOptions.map((c) => ({ value: c.id, label: c.name })),
    [categoryOptions]
  );

  // Clean up object URL
  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  // Handle Drag & Drop / File Selection
  const handleFileDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processSelectedFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processSelectedFile(e.target.files[0]);
    }
  };

  const MAX_FILE_SIZE_MB = 10;
  const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

  const processSelectedFile = async (file: File) => {
    const validTypes = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
    const isPdf = file.name.toLowerCase().endsWith('.pdf');
    if (!validTypes.includes(file.type) && !isPdf) {
      toast.error('Please upload a PDF document or image file (PNG, JPG, WebP).');
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      toast.error(
        `Selected file (${sizeMb} MB) exceeds the ${MAX_FILE_SIZE_MB} MB limit. For fast and reliable AI extraction, please compress your PDF below ${MAX_FILE_SIZE_MB} MB and re-upload.`,
        { duration: 8000 }
      );
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setSelectedFile(file);
    setOriginalName(file.name);
    const localBlobUrl = URL.createObjectURL(file);
    setPreviewUrl(localBlobUrl);

    setStep('PROCESSING');
    setProgressMessage('Processing document...');

    // Progress animation step 1
    const t1 = setTimeout(() => {
      setProgressMessage('Extracting order details and line items...');
    }, 1200);

    // Progress animation step 2
    const t2 = setTimeout(() => {
      setProgressMessage('Matching local MSME supplier and vendor codes...');
    }, 2400);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await api.fetch('/api/documents/extract', {
        method: 'POST',
        body: formData,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.message || (typeof json?.error === 'string' ? json.error : json?.error?.message) || 'Failed to extract document contents');
      }
      const data = json?.data || json;

      clearTimeout(t1);
      clearTimeout(t2);

      if (!data || !data.fileAssetId) {
        throw new Error(json?.message || 'Failed to extract document contents');
      }

      setFileAssetId(data.fileAssetId);
      // Retain the local blob preview URL for instant, 100% reliable in-browser PDF rendering without auth/CORS issues
      if (!selectedFile && data.viewUrl) {
        setPreviewUrl(data.viewUrl);
      }

      // Status banner (vendor-neutral)
      const banner = data.statusBanner || (data.extractionMode === 'GRACEFUL_FALLBACK' ? 'Manual Review Mode Active' : (data.extractionMode === 'DIGITAL_RECORD' ? 'Extracted via Digital Record' : 'Extracted via AI Model'));
      setStatusBanner(banner);
      setExtractionMode(data.extractionMode || 'DIGITAL_RECORD');

      const extracted = data.data || {};
      setExtractionMetadata(extracted);

      // System detection
      const sys = (extracted.systemDetected || 'SAP').toUpperCase();
      if (['SAP', 'GEM', 'TALLY', 'CUSTOM', 'GENERIC'].includes(sys)) {
        setExternalSystem(sys as any);
      } else {
        setExternalSystem('SAP');
      }

      // External PO Number
      const poNum = extracted.poNumber || (extracted.invoiceNumber ? `REF-${extracted.invoiceNumber}` : '');
      setExternalPoNumber(poNum);

      // Title
      const detectedTitle = extracted.lineItems?.[0]?.itemName
        ? `Procurement of ${extracted.lineItems[0].itemName}${extracted.lineItems.length > 1 ? ` (+${extracted.lineItems.length - 1} items)` : ''}`
        : `Imported Order ${poNum ? `#${poNum}` : file.name}`;
      setTitle(detectedTitle);

      // Dates
      if (extracted.documentDate) {
        setDocumentDate(extracted.documentDate);
      }
      if (extracted.deliveryTerms?.expectedDeliveryDate) {
        setExpectedDeliveryDate(extracted.deliveryTerms.expectedDeliveryDate);
      }
      if (extracted.deliveryTerms?.deliveryAddress) {
        setDeliveryAddress(extracted.deliveryTerms.deliveryAddress);
      } else if (extracted.buyerDetails?.address) {
        setDeliveryAddress(extracted.buyerDetails.address);
      }
      if (extracted.deliveryTerms?.paymentTerms) {
        setPaymentTerms(extracted.deliveryTerms.paymentTerms);
      }

      // Seller / Vendor resolution (strictly database-matched, no hardcoded fallbacks)
      const vendor: MatchedVendor = data.matchedVendor || { matched: false };
      const sellerCode = extracted.sellerDetails?.erpVendorCode || vendor.organization?.erpVendorCode || '';
      setErpVendorCode(sellerCode);

      const orgId = vendor.matched && vendor.organization ? vendor.organization.id : null;
      const orgName = vendor.matched && vendor.organization ? vendor.organization.organizationName : (extracted.sellerDetails?.name || '');
      const gstin = vendor.matched && vendor.organization ? (vendor.organization.gstin || '') : (extracted.sellerDetails?.gstin || '');
      const sellerUid = vendor.matched ? (vendor.sellerUserId || null) : null;

      const extractedPan =
        extracted.sellerDetails?.pan ||
        extracted.sellerDetails?.panNumber ||
        (gstin && gstin.length === 15 ? gstin.slice(2, 12) : '');
      const extractedEmail = extracted.sellerDetails?.email || '';

      if (extracted.sellerDetails?.name || gstin || extractedPan || extractedEmail) {
        setExtractedSellerDetails({
          name: extracted.sellerDetails?.name || '',
          gstin: gstin || '',
          panNumber: extractedPan,
          email: extractedEmail,
          erpVendorCode: sellerCode
        });
        if (extractedEmail) {
          setInviteEmail(extractedEmail);
        }
      } else {
        setExtractedSellerDetails(null);
      }
      setShowInviteForm(false);
      setInviteSentMessage(null);

      setMatchedVendor(vendor);
      setSelectedSellerOrgId(orgId);
      setSelectedSellerOrgName(orgName);
      setSelectedSellerGstin(gstin);
      setSelectedSellerUserId(sellerUid);

      // Auto-detect Tax Supply Type: INTRA_STATE (CGST + SGST) vs INTER_STATE (IGST)
      const buyerGstin = (extracted.buyerDetails?.gstin || '').trim();
      const sellerGst = (gstin || extracted.sellerDetails?.gstin || '').trim();
      if (extracted.financials?.cgst && extracted.financials?.sgst) {
        setTaxSupplyType('INTRA_STATE');
      } else if (extracted.financials?.igst) {
        setTaxSupplyType('INTER_STATE');
      } else if (buyerGstin.length >= 2 && sellerGst.length >= 2) {
        setTaxSupplyType(buyerGstin.slice(0, 2) === sellerGst.slice(0, 2) ? 'INTRA_STATE' : 'INTER_STATE');
      } else {
        setTaxSupplyType('INTRA_STATE');
      }

      // Line items
      const items: EditableLineItem[] = Array.isArray(extracted.lineItems) && extracted.lineItems.length > 0
        ? extracted.lineItems.map((li: any) => {
            const qty = Number(li.quantity || 1);
            const price = Number(li.unitPrice || 0);
            const tax = Number(li.taxRate ?? 18);
            const sub = qty * price;
            const taxAmt = (sub * tax) / 100;
            const calculatedTotal = Math.round((sub + taxAmt) * 100) / 100;
            const extractedTotal = Number(li.totalAmount || 0);

            // If extracted total equals the pre-tax subtotal and tax > 0, enforce the tax-inclusive total
            const finalTotal = (Math.abs(extractedTotal - sub) < 0.05 && tax > 0)
              ? calculatedTotal
              : (extractedTotal > 0 ? extractedTotal : calculatedTotal);

            const detectedHsn = li.hsnCode || (li.description?.match(/(?:HSN|SAC)[:\s]*([0-9]{4,8})/i)?.[1] || '');

            return {
              itemName: li.itemName || 'Item',
              description: li.description || (detectedHsn ? `HSN: ${detectedHsn}` : ''),
              hsnCode: detectedHsn,
              quantity: qty,
              unitOfMeasure: li.uom || 'NOS',
              unitPrice: price,
              taxRate: tax,
              totalAmount: finalTotal
            };
          })
        : [
            {
              itemName: 'Procurement Item',
              description: 'Extracted item',
              hsnCode: '',
              quantity: 1,
              unitOfMeasure: 'NOS',
              unitPrice: Number(extracted.financials?.grandTotal || 0),
              taxRate: 18,
              totalAmount: Number(extracted.financials?.grandTotal || 0)
            }
          ];

      setLineItems(items);
      setStep('VERIFY');

      if (banner === 'Manual Review Mode Active') {
        toast.info('Document loaded in manual review mode. Please verify the extracted fields.');
      } else {
        toast.success('Document analyzed successfully! Please verify details before importing.');
      }
    } catch (err: any) {
      clearTimeout(t1);
      clearTimeout(t2);
      const isLarge = file && file.size > 7 * 1024 * 1024;
      const sizeMb = file ? (file.size / (1024 * 1024)).toFixed(1) : '0';
      const errorMsg = isLarge
        ? `Document extraction failed. The file (${sizeMb} MB) is too large or timed out during server processing. Please compress your PDF below 5–10 MB and try again.`
        : (err.message || 'Failed to extract document contents. The document may be too large or timed out.');

      toast.error(errorMsg, { duration: 8000 });
      setStep('DROPZONE');
      setSelectedFile(null);
      setPreviewUrl(null);
      setOriginalName('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const loggerWarnOrToast = (err: any) => {
    const msg = err.message || 'Unable to automatically extract document';
    toast.error(msg);
  };

  // Vendor Search Handlers (supports initial list when query is empty + live search)
  const fetchRegisteredSellers = async (query: string) => {
    setIsSearchingVendor(true);
    try {
      const res = await api.get(`/api/sellers/search?q=${encodeURIComponent(query.trim())}`);
      const json = await readJsonResponse(res);
      const list = Array.isArray(json?.data) ? json.data : (Array.isArray(json) ? json : []);
      setVendorSearchResults(list);
      setHasSearchedVendor(true);
      setShowVendorSearchDropdown(true);
    } catch {
      setVendorSearchResults([]);
      setHasSearchedVendor(true);
    } finally {
      setIsSearchingVendor(false);
    }
  };

  const handleVendorSearch = (query: string) => {
    setSearchVendorQuery(query);
    void fetchRegisteredSellers(query);
  };

  const handleOpenVendorDropdown = () => {
    setShowVendorSearchDropdown(true);
    if (!hasSearchedVendor || vendorSearchResults.length === 0) {
      void fetchRegisteredSellers(searchVendorQuery);
    }
  };

  const handleInviteUnregisteredMsme = async () => {
    const orgNameToInvite = (extractedSellerDetails?.name || searchVendorQuery).trim();
    if (!orgNameToInvite) {
      toast.error('Please enter or extract an organization name to invite.');
      return;
    }
    if (!inviteEmail.trim()) {
      toast.error('Please enter the supplier email address to send the portal invitation.');
      return;
    }

    setIsSendingInvite(true);
    try {
      const res = await postApi('/api/sellers/invite', {
        organizationName: orgNameToInvite,
        email: inviteEmail.trim(),
        gstin: extractedSellerDetails?.gstin || undefined,
        panNumber: extractedSellerDetails?.panNumber || undefined,
        erpVendorCode: erpVendorCode.trim() || extractedSellerDetails?.erpVendorCode || undefined,
        poNumber: externalPoNumber.trim() || undefined
      });
      const data = (res as any)?.data || res;

      if (data?.alreadyRegistered && data?.organization) {
        handleSelectVendor(data.organization);
        toast.success(data.message || 'Organization is already registered and has been linked.');
        setShowInviteForm(false);
        return;
      }

      const msg = data?.message || `Invitation sent to ${inviteEmail.trim()}.`;
      setInviteSentMessage(msg);
      setShowInviteForm(false);
      toast.success(msg);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to send MSME registration invitation.');
    } finally {
      setIsSendingInvite(false);
    }
  };

  const handleSelectVendor = (vendor: SellerSearchResult) => {
    setSelectedSellerOrgId(vendor.id);
    setSelectedSellerOrgName(vendor.organizationName);
    setSelectedSellerGstin(vendor.gstin || '');
    setSelectedSellerUserId(vendor.sellerUserId || null);
    setShowVendorSearchDropdown(false);
    setSearchVendorQuery('');
    setMatchedVendor({
      matched: true,
      matchType: 'MANUAL_SELECT',
      organization: {
        id: vendor.id,
        organizationName: vendor.organizationName,
        gstin: vendor.gstin,
        panNumber: vendor.panNumber
      },
      sellerUserId: vendor.sellerUserId,
      sellerUser: vendor.sellerUserName ? { id: vendor.sellerUserId || 0, name: vendor.sellerUserName, email: '' } : null
    });
  };

  // Line item manipulation
  const handleUpdateItem = (index: number, field: keyof EditableLineItem, value: any) => {
    setLineItems(prev => {
      const updated = [...prev];
      const cur = { ...updated[index], [field]: value };

      if (field === 'quantity' || field === 'unitPrice' || field === 'taxRate') {
        const qty = Number(cur.quantity || 0);
        const price = Number(cur.unitPrice || 0);
        const taxRate = Number(cur.taxRate || 0);
        const base = qty * price;
        const total = taxRate > 0 ? base + (base * taxRate) / 100 : base;
        cur.totalAmount = Math.round(total * 100) / 100;
      }

      updated[index] = cur;
      return updated;
    });
  };

  const handleAddItem = () => {
    setLineItems(prev => [
      ...prev,
      {
        itemName: '',
        description: '',
        hsnCode: '',
        quantity: 1,
        unitOfMeasure: 'NOS',
        unitPrice: 0,
        taxRate: 18,
        totalAmount: 0
      }
    ]);
  };

  const handleRemoveItem = (index: number) => {
    if (lineItems.length <= 1) {
      toast.error('Order must have at least one line item.');
      return;
    }
    setLineItems(prev => prev.filter((_, i) => i !== index));
  };

  // Financial totals & Tax Breakdown
  const subtotal = useMemo(() => {
    return lineItems.reduce((acc, item) => {
      const qty = Number(item.quantity || 0);
      const price = Number(item.unitPrice || 0);
      return acc + qty * price;
    }, 0);
  }, [lineItems]);

  const totalAmount = useMemo(() => {
    return lineItems.reduce((acc, item) => acc + Number(item.totalAmount || 0), 0);
  }, [lineItems]);

  const totalTax = Math.max(0, totalAmount - subtotal);
  const cgstAmount = taxSupplyType === 'INTRA_STATE' ? Math.round((totalTax / 2) * 100) / 100 : 0;
  const sgstAmount = taxSupplyType === 'INTRA_STATE' ? Math.round((totalTax - cgstAmount) * 100) / 100 : 0;
  const igstAmount = taxSupplyType === 'INTER_STATE' ? totalTax : 0;

  // Submit Order Import
  const handleImportOrder = async (isDraftMode: boolean = false) => {
    if (!externalPoNumber.trim()) {
      toast.error('External PO reference number is required.');
      return;
    }

    if (!selectedSellerOrgId) {
      toast.error('Please map or select a registered MSME supplier for this purchase order.');
      return;
    }

    if (!fileAssetId) {
      toast.error('Attached document asset is missing. Please re-upload the document.');
      return;
    }

    if (lineItems.some(item => !item.itemName.trim() || Number(item.quantity) <= 0)) {
      toast.error('All line items must have a valid item name and quantity greater than zero.');
      return;
    }

    setIsSubmitting(true);
    try {
      const sanitizedLineItems = lineItems.map(it => ({
        ...it,
        hsnCode: it.hsnCode?.trim() || undefined,
        quantity: Number(it.quantity) || 1,
        unitPrice: Number(it.unitPrice) || 0,
        taxRate: Number(it.taxRate) || 0,
        totalAmount: Number(it.totalAmount) || 0
      }));

      const payload = {
        externalSystem,
        externalPoNumber: externalPoNumber.trim(),
        title: title.trim() || `External PO ${externalPoNumber}`,
        categoryId: selectedCategoryId || undefined,
        category: selectedCategoryName || undefined,
        documentDate: documentDate || undefined,
        sellerOrgId: selectedSellerOrgId,
        sellerUserId: selectedSellerUserId || undefined,
        erpVendorCode: erpVendorCode.trim() || undefined,
        saveAlias: Boolean(saveAlias && erpVendorCode.trim()),
        fileAssetId,
        lineItems: sanitizedLineItems,
        deliveryTerms: {
          expectedDeliveryDate: expectedDeliveryDate || undefined,
          deliveryAddress: deliveryAddress.trim() || undefined,
          paymentTerms
        },
        isDraft: isDraftMode,
        extractionMetadata
      };

      const res = await postApi('/api/purchase-orders/import-external', payload);
      const createdPo = (res as any)?.data || res;

      toast.success(
        isDraftMode
          ? `Order saved as Draft! Ref: ${createdPo.poNumber || `PO-${createdPo.id}`}`
          : `External Purchase Order successfully imported and synchronized! Ref: ${createdPo.poNumber || `PO-${createdPo.id}`}`
      );

      onSuccess(createdPo);
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Failed to import purchase order');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/75 p-2 sm:p-4 md:p-6 backdrop-blur-sm animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
    >
      <FocusTrap onEscape={() => !isSubmitting && onClose()} className="w-full max-w-7xl h-[94vh] flex flex-col">
        <div className="w-full h-full flex flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
          
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-3.5 text-white shrink-0">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/20 text-blue-400 border border-blue-500/30">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-black tracking-tight flex items-center gap-2">
                  Import External Order (ERP / Procurement)
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-400/30">
                    Dual Sync
                  </span>
                </h2>
                <p className="text-[11px] font-medium text-slate-300">
                  Upload PDF PO or External Contract (Max 10 MB) to automatically extract details and synchronize with local MSMEs.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
              aria-label="Close dialog"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Global Hidden File Input (Permanently mounted so Replace File and Dropzone always work reliably) */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={handleFileChange}
            onClick={(e) => {
              (e.target as HTMLInputElement).value = '';
            }}
          />

          {/* Body Content */}
          <div className="flex-1 overflow-hidden flex flex-col">

            {/* STEP 1: DROPZONE */}
            {step === 'DROPZONE' && (
              <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-12 text-center bg-slate-50/50">
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={handleFileDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full max-w-2xl border-2 border-dashed border-slate-300 hover:border-[#12335f] rounded-2xl p-8 sm:p-12 bg-white flex flex-col items-center justify-center cursor-pointer transition-all hover:shadow-md group"
                >
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-[#12335f] group-hover:scale-110 transition-transform mb-4 border border-blue-100">
                    <Upload className="h-8 w-8" />
                  </div>
                  <h3 className="text-base sm:text-lg font-black text-slate-900 mb-1">
                    Drop your Purchase Order or Contract PDF here
                  </h3>
                  <p className="text-xs text-slate-500 max-w-md mb-3">
                    Supports official PDF contracts, purchase orders, scanned quotations, or invoice copies (PDF, PNG, JPG).
                  </p>

                  {/* Prominent File Size Limit & Compression Instructions */}
                  <div className="flex items-center gap-2.5 px-4 py-2 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold mb-5 max-w-lg shadow-2xs">
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                    <div className="text-left">
                      <span className="font-bold">Maximum File Size: 10 MB</span>{' '}
                      <span className="text-amber-700">(Recommended &lt; 5 MB for instant extraction)</span>
                      <p className="text-[11px] font-normal text-amber-800 mt-0.5">
                        For multi-page or scanned PDFs, please compress the file before uploading to avoid server timeouts.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap justify-center gap-2 mb-6">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 bg-slate-100 px-3 py-1 rounded-lg">
                      <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
                      ERP PO (45xxxx)
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 bg-slate-100 px-3 py-1 rounded-lg">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                      External Contract (CONT-xxxx)
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 bg-slate-100 px-3 py-1 rounded-lg">
                      <ShieldCheck className="h-3.5 w-3.5 text-purple-600" />
                      ERP Vendor Alias Bridge
                    </span>
                  </div>

                  <Button
                    type="button"
                    className="bg-[#12335f] hover:bg-[#0e2a4f] text-white text-xs font-bold uppercase tracking-wider px-6 h-10 rounded-xl shadow-sm"
                  >
                    Select Document from Computer
                  </Button>
                </div>
              </div>
            )}

            {/* STEP 2: PROCESSING (Vendor-neutral UI animation) */}
            {step === 'PROCESSING' && (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-slate-50/60">
                <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-8 shadow-lg flex flex-col items-center">
                  <div className="relative mb-6">
                    <div className="h-16 w-16 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-[#12335f]">
                      <FileText className="h-8 w-8 animate-pulse" />
                    </div>
                    <Loader2 className="h-6 w-6 text-blue-600 animate-spin absolute -bottom-1 -right-1 bg-white rounded-full p-0.5 border border-blue-200 shadow-xs" />
                  </div>

                  <h3 className="text-base font-black text-slate-900 mb-2">
                    Analyzing Document
                  </h3>
                  <p className="text-xs font-semibold text-slate-600 mb-6 animate-pulse">
                    {progressMessage}
                  </p>

                  <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                    <div className="bg-[#12335f] h-full w-2/3 rounded-full animate-indeterminate" />
                  </div>
                  <span className="text-[10px] text-slate-400 mt-3">
                    Parsing line items, tax components, and MSME identifiers...
                  </span>
                </div>
              </div>
            )}

            {/* STEP 3: SPLIT-PANE VERIFICATION WORKSPACE */}
            {step === 'VERIFY' && (
              <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
                
                {/* Left Pane: Document Preview (50%) */}
                <div className="w-full lg:w-1/2 h-1/2 lg:h-full border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-900 flex flex-col">
                  <div className="flex items-center justify-between px-4 py-2.5 bg-slate-800 text-slate-200 border-b border-slate-700 text-xs font-semibold shrink-0">
                    <span className="truncate max-w-[280px]" title={originalName}>
                      📄 Original Document: {originalName}
                    </span>
                    <div className="flex items-center gap-2">
                      {previewUrl && (
                        <a
                          href={previewUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] text-blue-400 hover:text-blue-300 flex items-center gap-1"
                        >
                          Open in New Tab <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => fileInputRef.current?.click()}
                        className="h-7 text-[10px] bg-slate-700 hover:bg-slate-600 text-white border-slate-600 font-semibold"
                        title="Upload a new document (Maximum size: 10 MB)"
                      >
                        Replace File (Max 10MB)
                      </Button>
                    </div>
                  </div>

                  <div className="flex-1 bg-slate-950 flex items-center justify-center overflow-hidden">
                    {previewUrl ? (
                      selectedFile?.type.startsWith('image/') ? (
                        <div className="h-full w-full overflow-auto p-4 flex items-center justify-center">
                          <img
                            src={previewUrl}
                            alt="Original PO"
                            className="max-h-full max-w-full object-contain rounded shadow-lg"
                          />
                        </div>
                      ) : (
                        <object
                          data={`${previewUrl}#toolbar=1&navpanes=0`}
                          type="application/pdf"
                          className="w-full h-full"
                        >
                          <embed
                            src={`${previewUrl}#toolbar=1&navpanes=0`}
                            type="application/pdf"
                            className="w-full h-full"
                          />
                          <iframe
                            src={`${previewUrl}#toolbar=1&navpanes=0`}
                            className="w-full h-full border-none"
                            title="Original PDF Document"
                          />
                        </object>
                      )
                    ) : (
                      <span className="text-slate-500 text-xs">Preview unavailable</span>
                    )}
                  </div>
                </div>

                {/* Right Pane: Form & Verification Controls (50%) */}
                <div className="w-full lg:w-1/2 h-1/2 lg:h-full flex flex-col bg-white">
                  
                  {/* Top Status Banner (Strict User Requirement) */}
                  <div className="px-5 py-3 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-2.5">
                      <span className="text-xs font-bold text-slate-500">Extraction Mode:</span>
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide border ${
                          statusBanner === 'Manual Review Mode Active'
                            ? 'bg-amber-50 text-amber-900 border-amber-300'
                            : 'bg-emerald-50 text-emerald-800 border-emerald-300'
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            statusBanner === 'Manual Review Mode Active'
                              ? 'bg-amber-500'
                              : 'bg-emerald-500 animate-pulse'
                          }`}
                        />
                        {statusBanner}
                      </span>
                    </div>

                    <span className="text-[11px] font-semibold text-slate-500">
                      Step 2 of 2: Verify & Confirm
                    </span>
                  </div>

                  {/* Scrollable Form Fields */}
                  <div className="flex-1 overflow-y-auto p-5 space-y-6">

                    {/* Section 1: Order Header */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                          <Info className="h-3.5 w-3.5 text-[#12335f]" />
                          1. Order Identification & Header
                        </h4>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            System Detected
                          </label>
                          <select
                            value={externalSystem}
                            onChange={(e) => setExternalSystem(e.target.value as any)}
                            className="w-full h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-800 outline-none focus:border-[#12335f] focus:ring-1 focus:ring-[#12335f]"
                          >
                            <option value="SAP">Enterprise ERP</option>
                            <option value="GEM">Procurement Portal</option>
                            <option value="TALLY">Tally Prime</option>
                            <option value="CUSTOM">Custom Enterprise</option>
                            <option value="GENERIC">Other / Standard PO</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            External PO / Ref # <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={externalPoNumber}
                            onChange={(e) => setExternalPoNumber(e.target.value)}
                            placeholder="e.g. 4500192831"
                            className="w-full h-9 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-900 outline-none focus:border-[#12335f] focus:ring-1 focus:ring-[#12335f]"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Order Date
                          </label>
                          <input
                            type="date"
                            value={documentDate}
                            onChange={(e) => setDocumentDate(e.target.value)}
                            className="w-full h-9 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-900 outline-none focus:border-[#12335f]"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="ext-po-title" className="block text-[11px] font-bold text-slate-700 mb-1">
                            Order Subject / Title <span className="text-rose-500">*</span>
                          </label>
                          <input
                            id="ext-po-title"
                            type="text"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            placeholder="Brief description of procurement"
                            className="w-full h-9 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-800 outline-none focus:border-[#12335f]"
                          />
                        </div>

                        <div>
                          <label id="ext-po-cat-label" htmlFor="ext-po-cat" className="block text-[11px] font-bold text-slate-700 mb-1">
                            Procurement Category
                          </label>
                          <SearchableSelect
                            id="ext-po-cat"
                            aria-labelledby="ext-po-cat-label"
                            options={categorySelectOptions}
                            value={selectedCategoryId ?? ''}
                            onChange={(val) => {
                              const numId = val ? Number(val) : null;
                              setSelectedCategoryId(numId);
                              const found = categoryOptions.find((c) => c.id === numId);
                              setSelectedCategoryName(found?.name || '');
                            }}
                            placeholder="Select PO category..."
                            searchPlaceholder="Search category..."
                            allowClear
                            size="sm"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Section 2: Local MSME Supplier & Vendor Code */}
                    <div className="space-y-3 pt-3 border-t border-slate-200">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                          <Building2 className="h-3.5 w-3.5 text-blue-600" />
                          2. Local MSME Supplier & ERP Vendor Code
                        </h4>
                        {matchedVendor?.matched && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                            <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                            Verified Local Match
                          </span>
                        )}
                      </div>

                      {/* Matched Seller Card */}
                      {selectedSellerOrgId ? (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-black text-slate-900">
                                {selectedSellerOrgName}
                              </span>
                              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">
                                Org #{selectedSellerOrgId}
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600">
                              {selectedSellerGstin && (
                                <span>GSTIN: <strong className="font-mono">{selectedSellerGstin}</strong></span>
                              )}
                              {matchedVendor?.sellerUser && (
                                <span>Contact: <strong>{matchedVendor.sellerUser.name}</strong></span>
                              )}
                            </div>
                          </div>

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setSelectedSellerOrgId(null);
                              setSelectedSellerOrgName('');
                              setSelectedSellerGstin('');
                              setSelectedSellerUserId(null);
                            }}
                            className="h-7 text-[10px] text-slate-600 hover:text-rose-600 hover:bg-rose-50"
                          >
                            Change Supplier
                          </Button>
                        </div>
                      ) : (
                        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-3">
                          <div className="flex items-start justify-between gap-2.5">
                            <div className="flex items-start gap-2.5">
                              <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                              <div className="text-xs text-amber-900">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p className="font-bold">
                                    {extractedSellerDetails?.name
                                      ? `${extractedSellerDetails.name} is not registered on this portal.`
                                      : 'This organization is not registered on this portal.'}
                                  </p>
                                  <span
                                    className="relative group inline-flex items-center cursor-help"
                                    tabIndex={0}
                                    role="button"
                                    aria-label="Why is this organization not registered?"
                                  >
                                    <HelpCircle className="h-3.5 w-3.5 text-amber-700" />
                                    <span
                                      role="tooltip"
                                      className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus:opacity-100 transition-opacity absolute left-1/2 -translate-x-1/2 bottom-full mb-2 w-64 rounded-lg bg-slate-900 text-white text-[11px] font-medium p-2.5 shadow-xl z-30 leading-relaxed"
                                    >
                                      This organization is not registered on this portal. Only registered MSMEs with an active seller account can be linked and synchronized.
                                    </span>
                                  </span>
                                </div>
                                <p className="text-[11px] text-amber-800 mt-0.5">
                                  {extractedSellerDetails?.gstin || extractedSellerDetails?.panNumber
                                    ? `Extracted IDs — ${extractedSellerDetails.gstin ? `GSTIN: ${extractedSellerDetails.gstin}` : ''}${extractedSellerDetails.gstin && extractedSellerDetails.panNumber ? ' • ' : ''}${extractedSellerDetails.panNumber ? `PAN: ${extractedSellerDetails.panNumber}` : ''}. Search below to link an existing MSME or invite them to register.`
                                    : 'Search below to link a registered local MSME on the portal, or invite this supplier to register.'}
                                </p>
                              </div>
                            </div>

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                if (!inviteEmail && extractedSellerDetails?.email) {
                                  setInviteEmail(extractedSellerDetails.email);
                                }
                                setShowInviteForm(prev => !prev);
                              }}
                              className="h-7 shrink-0 text-[11px] font-bold text-[#12335f] border-[#12335f]/30 bg-white hover:bg-blue-50 flex items-center gap-1 cursor-pointer"
                            >
                              <UserPlus className="h-3 w-3" />
                              Invite MSME
                            </Button>
                          </div>

                          {/* Option A: Inline Invite Unregistered MSME Form */}
                          {showInviteForm && (
                            <div className="rounded-xl border border-blue-200 bg-white p-3 space-y-2.5">
                              <div className="flex items-center justify-between">
                                <p className="text-[11px] font-black text-slate-800 flex items-center gap-1.5">
                                  <Mail className="h-3.5 w-3.5 text-blue-600" />
                                  Send Portal Registration Invite ({extractedSellerDetails?.name || searchVendorQuery || 'Unregistered MSME'})
                                </p>
                                <button
                                  type="button"
                                  onClick={() => setShowInviteForm(false)}
                                  className="text-slate-400 hover:text-slate-600 p-0.5"
                                  aria-label="Close invite form"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                              <div className="flex flex-col sm:flex-row gap-2">
                                <input
                                  type="email"
                                  value={inviteEmail}
                                  onChange={(e) => setInviteEmail(e.target.value)}
                                  placeholder="Supplier email (e.g. vendor@company.com)"
                                  aria-label="Supplier email address for registration invite"
                                  className="flex-1 h-8 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-900 outline-none focus:border-blue-500"
                                />
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={isSendingInvite}
                                  onClick={handleInviteUnregisteredMsme}
                                  className="h-8 bg-[#12335f] hover:bg-[#0e2a4f] text-white text-[11px] font-bold px-3 cursor-pointer"
                                >
                                  {isSendingInvite ? (
                                    <>
                                      <Loader2 className="h-3 w-3 animate-spin mr-1" />
                                      Sending...
                                    </>
                                  ) : (
                                    'Send Portal Invite'
                                  )}
                                </Button>
                              </div>
                            </div>
                          )}

                          {inviteSentMessage && (
                            <div
                              role="status"
                              aria-live="polite"
                              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-medium text-emerald-800 flex items-center gap-2"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                              <span>{inviteSentMessage}</span>
                            </div>
                          )}

                          {/* Unified Searchable Quick Link Registered MSME Combobox */}
                          <div className="relative" ref={msmeDropdownRef}>
                            <label
                              htmlFor="quick-link-msme-search"
                              className="block text-[11px] font-bold text-amber-950 mb-1"
                            >
                              Quick Link Registered MSME:
                            </label>
                            <div className="relative">
                              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                id="quick-link-msme-search"
                                type="text"
                                role="combobox"
                                aria-expanded={showVendorSearchDropdown}
                                aria-controls="registered-msme-listbox"
                                aria-autocomplete="list"
                                value={searchVendorQuery}
                                onFocus={handleOpenVendorDropdown}
                                onChange={(e) => handleVendorSearch(e.target.value)}
                                placeholder="Search or select registered MSME by Name, GSTIN, PAN, or Vendor ID..."
                                className="w-full h-9 pl-9 pr-14 rounded-xl border border-amber-300 bg-white text-xs font-medium text-slate-900 outline-none focus:border-[#12335f]"
                              />
                              <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                                {searchVendorQuery && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSearchVendorQuery('');
                                      void fetchRegisteredSellers('');
                                    }}
                                    className="p-0.5 text-slate-400 hover:text-slate-600"
                                    aria-label="Clear MSME search"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                {isSearchingVendor ? (
                                  <Loader2 className="h-3.5 w-3.5 text-blue-600 animate-spin" />
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (showVendorSearchDropdown) {
                                        setShowVendorSearchDropdown(false);
                                      } else {
                                        handleOpenVendorDropdown();
                                      }
                                    }}
                                    className="p-0.5 text-slate-400 hover:text-slate-700"
                                    aria-label="Toggle registered MSME list"
                                  >
                                    <ChevronDown className="h-4 w-4" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Searchable Dropdown Listbox */}
                            {showVendorSearchDropdown && (
                              <div
                                id="registered-msme-listbox"
                                role="listbox"
                                className="absolute z-20 left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-white rounded-xl border border-slate-200 shadow-xl divide-y divide-slate-100"
                              >
                                {isSearchingVendor && vendorSearchResults.length === 0 ? (
                                  <div className="p-3 text-xs text-slate-500 flex items-center gap-2">
                                    <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                                    Searching registered MSMEs...
                                  </div>
                                ) : vendorSearchResults.length > 0 ? (
                                  vendorSearchResults.map((org) => (
                                    <button
                                      key={org.id}
                                      type="button"
                                      role="option"
                                      aria-selected={selectedSellerOrgId === org.id}
                                      onClick={() => handleSelectVendor(org)}
                                      className="w-full text-left p-2.5 hover:bg-blue-50 transition-colors flex items-center justify-between cursor-pointer"
                                    >
                                      <div>
                                        <p className="text-xs font-bold text-slate-900">
                                          {org.organizationName}{' '}
                                          <span className="text-[10px] font-semibold text-slate-500">
                                            (Org #{org.id})
                                          </span>
                                        </p>
                                        <p className="text-[10px] text-slate-500">
                                          GSTIN: {org.gstin || 'N/A'}
                                          {org.panNumber ? ` • PAN: ${org.panNumber}` : ''}
                                          {org.city || org.state ? ` • ${[org.city, org.state].filter(Boolean).join(', ')}` : ''}
                                        </p>
                                      </div>
                                      <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
                                    </button>
                                  ))
                                ) : (
                                  <div className="p-3 space-y-2">
                                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
                                      <AlertCircle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                                      <span>This organization is not registered on this portal.</span>
                                      <span
                                        className="relative group inline-flex items-center cursor-help"
                                        tabIndex={0}
                                        role="button"
                                        aria-label="Unregistered organization info"
                                      >
                                        <Info className="h-3.5 w-3.5 text-slate-400" />
                                        <span
                                          role="tooltip"
                                          className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus:opacity-100 transition-opacity absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 w-56 rounded-lg bg-slate-900 text-white text-[10px] font-medium p-2 shadow-lg z-30"
                                        >
                                          No matching registered MSME seller account was found. Invite them to register first.
                                        </span>
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setShowVendorSearchDropdown(false);
                                        setShowInviteForm(true);
                                      }}
                                      className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#12335f] hover:underline cursor-pointer"
                                    >
                                      <UserPlus className="h-3.5 w-3.5" />
                                      Invite {searchVendorQuery.trim() ? `"${searchVendorQuery.trim()}"` : 'this MSME'} to register on the portal
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {/* ERP Vendor Code & Alias Mapping */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Vendor / Supplier ID
                          </label>
                          <input
                            type="text"
                            value={erpVendorCode}
                            onChange={(e) => setErpVendorCode(e.target.value)}
                            placeholder="e.g. LIFNR 1004523"
                            className="w-full h-9 rounded-xl border border-slate-200 px-3 text-xs font-mono font-bold text-slate-900 outline-none focus:border-[#12335f]"
                          />
                        </div>

                        <div className="flex items-center pt-5">
                          <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
                            <input
                              type="checkbox"
                              checked={saveAlias}
                              onChange={(e) => setSaveAlias(e.target.checked)}
                              className="h-4 w-4 rounded border-slate-300 text-[#12335f] focus:ring-[#12335f]"
                            />
                            <span>Remember this ERP Vendor Code for future orders</span>
                          </label>
                        </div>
                      </div>
                    </div>

                    {/* Section 3: Line Items */}
                    <div className="space-y-3 pt-3 border-t border-slate-200">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                          <Receipt className="h-3.5 w-3.5 text-indigo-600" />
                          3. Line Items & BOQ Details ({lineItems.length})
                        </h4>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleAddItem}
                          className="h-7 text-xs font-bold text-blue-700 border-blue-200 bg-blue-50/50 hover:bg-blue-100 flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="h-3 w-3" /> Add Item
                        </Button>
                      </div>

                      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead className="bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-500 border-b border-slate-200">
                            <tr>
                              <th className="p-2.5 w-6 text-center">#</th>
                              <th className="p-2.5 min-w-[200px]">Item Description & HSN/SAC</th>
                              <th className="p-2.5 w-20">Qty</th>
                              <th className="p-2.5 w-28">Unit</th>
                              <th className="p-2.5 w-24">Unit Price (₹)</th>
                              <th className="p-2.5 w-24">GST Rate (%)</th>
                              <th className="p-2.5 w-32 text-right">Total (₹)</th>
                              <th className="p-2.5 w-10 text-center"></th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {lineItems.map((item, idx) => {
                              const lineQty = Number(item.quantity) || 0;
                              const linePrice = Number(item.unitPrice) || 0;
                              const lineBase = lineQty * linePrice;
                              const lineTaxRate = Number(item.taxRate) || 0;
                              const lineTaxAmt = (lineBase * lineTaxRate) / 100;
                              const halfTax = lineTaxAmt / 2;

                              return (
                                <tr key={idx} className="hover:bg-slate-50/50 align-top">
                                  <td className="p-2.5 font-mono text-[10px] text-slate-400 text-center pt-3">
                                    {idx + 1}
                                  </td>
                                  <td className="p-2 space-y-1">
                                    <input
                                      type="text"
                                      value={item.itemName}
                                      onChange={(e) => handleUpdateItem(idx, 'itemName', e.target.value)}
                                      placeholder="Item name"
                                      className="w-full h-8 px-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-900 outline-none focus:border-[#12335f]"
                                    />
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-[10px] font-bold text-slate-500 uppercase shrink-0">HSN/SAC:</span>
                                      <input
                                        type="text"
                                        value={item.hsnCode || ''}
                                        onChange={(e) => handleUpdateItem(idx, 'hsnCode', e.target.value)}
                                        placeholder="e.g. 39094090 or 998519"
                                        className="w-full h-6 px-1.5 rounded border border-slate-200 font-mono text-[11px] text-slate-700 outline-none focus:border-[#12335f]"
                                      />
                                    </div>
                                  </td>
                                  <td className="p-2">
                                    <input
                                      type="text"
                                      inputMode="decimal"
                                      value={item.quantity === '' ? '' : item.quantity}
                                      placeholder="1"
                                      onFocus={(e) => e.target.select()}
                                      onChange={(e) => handleUpdateItem(idx, 'quantity', cleanNumberInput(e.target.value))}
                                      onBlur={() => {
                                        const num = parseFloat(String(item.quantity));
                                        handleUpdateItem(idx, 'quantity', isNaN(num) || num <= 0 ? 1 : num);
                                      }}
                                      className="w-full h-8 px-2 rounded-lg border border-slate-200 text-xs font-mono font-bold text-slate-900 outline-none focus:border-[#12335f]"
                                    />
                                  </td>
                                  <td className="p-2">
                                    <div className="space-y-1">
                                      <select
                                        value={matchQuantityUnit(item.unitOfMeasure)}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          if (val === 'Other') {
                                            handleUpdateItem(idx, 'unitOfMeasure', matchQuantityUnit(item.unitOfMeasure) === 'Other' ? item.unitOfMeasure : '');
                                          } else {
                                            handleUpdateItem(idx, 'unitOfMeasure', val);
                                          }
                                        }}
                                        className="w-full h-8 rounded-lg border border-slate-200 bg-white px-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-[#12335f] cursor-pointer truncate"
                                      >
                                        {QUANTITY_UNITS.map((opt) => (
                                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                                        ))}
                                        <option value="Other">Other / Custom...</option>
                                      </select>
                                      {matchQuantityUnit(item.unitOfMeasure) === 'Other' && (
                                        <input
                                          type="text"
                                          value={item.unitOfMeasure}
                                          onChange={(e) => handleUpdateItem(idx, 'unitOfMeasure', e.target.value.toUpperCase())}
                                          placeholder="Unit..."
                                          className="w-full h-6 rounded border border-slate-200 px-1.5 text-[11px] font-bold text-slate-800 uppercase outline-none focus:border-[#12335f]"
                                        />
                                      )}
                                    </div>
                                  </td>
                                  <td className="p-2">
                                    <input
                                      type="text"
                                      inputMode="decimal"
                                      value={item.unitPrice === '' ? '' : item.unitPrice}
                                      placeholder="0.00"
                                      onFocus={(e) => e.target.select()}
                                      onChange={(e) => handleUpdateItem(idx, 'unitPrice', cleanNumberInput(e.target.value))}
                                      onBlur={() => {
                                        const num = parseFloat(String(item.unitPrice));
                                        handleUpdateItem(idx, 'unitPrice', isNaN(num) || num < 0 ? 0 : num);
                                      }}
                                      className="w-full h-8 px-2 rounded-lg border border-slate-200 text-xs font-mono font-bold text-slate-900 outline-none focus:border-[#12335f]"
                                    />
                                  </td>
                                  <td className="p-2">
                                    <select
                                      value={item.taxRate}
                                      onChange={(e) => handleUpdateItem(idx, 'taxRate', parseFloat(e.target.value) || 0)}
                                      className="w-full h-8 rounded-lg border border-slate-200 bg-white px-1.5 font-mono text-xs font-bold text-slate-800 outline-none focus:border-[#12335f] cursor-pointer"
                                    >
                                      {![0, 5, 12, 18, 28].includes(item.taxRate) && (
                                        <option value={item.taxRate}>{item.taxRate}% (Custom)</option>
                                      )}
                                      <option value="0">0%</option>
                                      <option value="5">5%</option>
                                      <option value="12">12%</option>
                                      <option value="18">18%</option>
                                      <option value="28">28%</option>
                                    </select>
                                  </td>
                                  <td className="p-2 text-right">
                                    <div className="font-mono font-black text-slate-900 text-xs">
                                      {formatCurrency(item.totalAmount)}
                                    </div>
                                    <div className="text-[10px] text-slate-500 font-medium leading-tight mt-0.5">
                                      {taxSupplyType === 'INTRA_STATE' ? (
                                        <>
                                          <span>CGST ({(lineTaxRate / 2).toFixed(1)}%): <strong className="font-mono">{formatCurrency(halfTax)}</strong></span>
                                          <br />
                                          <span>SGST ({(lineTaxRate / 2).toFixed(1)}%): <strong className="font-mono">{formatCurrency(halfTax)}</strong></span>
                                        </>
                                      ) : (
                                        <span>IGST ({lineTaxRate}%): <strong className="font-mono">{formatCurrency(lineTaxAmt)}</strong></span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="p-2 text-center pt-3">
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveItem(idx)}
                                      className="p-1 text-slate-400 hover:text-rose-600 rounded transition cursor-pointer"
                                      title="Remove item"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Tax Supply Mode & Financial Summary */}
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pt-3 border-t border-slate-100">
                        {/* Tax Mode Selector */}
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                            <Receipt className="h-4 w-4 text-[#12335f]" />
                            <span>GST Supply Mode</span>
                          </div>
                          <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
                            <button
                              type="button"
                              onClick={() => setTaxSupplyType('INTRA_STATE')}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                                taxSupplyType === 'INTRA_STATE'
                                  ? 'bg-white text-[#12335f] shadow-xs border border-slate-200'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              <span className={`h-2 w-2 rounded-full ${taxSupplyType === 'INTRA_STATE' ? 'bg-indigo-600' : 'bg-slate-300'}`} />
                              Intra-State (CGST + SGST)
                            </button>
                            <button
                              type="button"
                              onClick={() => setTaxSupplyType('INTER_STATE')}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                                taxSupplyType === 'INTER_STATE'
                                  ? 'bg-white text-[#12335f] shadow-xs border border-slate-200'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              <span className={`h-2 w-2 rounded-full ${taxSupplyType === 'INTER_STATE' ? 'bg-purple-600' : 'bg-slate-300'}`} />
                              Inter-State (IGST)
                            </button>
                          </div>
                          <p className="text-[10px] text-slate-500 max-w-xs leading-relaxed">
                            {taxSupplyType === 'INTRA_STATE'
                              ? 'Intra-state supply (e.g. Odisha to Odisha). Tax split equally as 50% CGST + 50% SGST.'
                              : 'Inter-state supply across state borders. Applied as 100% Integrated GST (IGST).'}
                          </p>
                        </div>

                        {/* Financial Totals Breakdown */}
                        <div className="w-full sm:w-80 rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2 text-xs">
                          <div className="flex justify-between text-slate-600">
                            <span className="font-medium">Taxable Subtotal:</span>
                            <span className="font-mono font-bold text-slate-900">{formatCurrency(subtotal)}</span>
                          </div>

                          {taxSupplyType === 'INTRA_STATE' ? (
                            <>
                              <div className="flex justify-between text-slate-600 pl-2.5 border-l-2 border-indigo-300 py-0.5">
                                <span className="font-medium">Central GST (CGST):</span>
                                <span className="font-mono font-bold text-slate-800">{formatCurrency(cgstAmount)}</span>
                              </div>
                              <div className="flex justify-between text-slate-600 pl-2.5 border-l-2 border-indigo-300 py-0.5">
                                <span className="font-medium">State GST (SGST):</span>
                                <span className="font-mono font-bold text-slate-800">{formatCurrency(sgstAmount)}</span>
                              </div>
                            </>
                          ) : (
                            <div className="flex justify-between text-slate-600 pl-2.5 border-l-2 border-purple-300 py-0.5">
                              <span className="font-medium">Integrated GST (IGST):</span>
                              <span className="font-mono font-bold text-slate-800">{formatCurrency(igstAmount)}</span>
                            </div>
                          )}

                          <div className="flex justify-between text-slate-600 border-t border-slate-200 pt-1.5">
                            <span className="font-bold">Total GST Tax:</span>
                            <span className="font-mono font-bold text-indigo-900">{formatCurrency(totalTax)}</span>
                          </div>

                          <div className="border-t-2 border-slate-300 pt-2 flex justify-between text-slate-900 font-black text-sm">
                            <span className="flex items-center gap-1.5 text-[#12335f]">
                              <Calculator className="h-4 w-4" />
                              Grand Total:
                            </span>
                            <span className="font-mono text-[#12335f] text-base">{formatCurrency(totalAmount)}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Section 4: Delivery Terms */}
                    <div className="space-y-3 pt-3 border-t border-slate-200">
                      <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">
                        4. Delivery & Terms
                      </h4>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Expected Delivery Date
                          </label>
                          <input
                            type="date"
                            value={expectedDeliveryDate}
                            onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                            className="w-full h-9 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-800 outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Payment Terms
                          </label>
                          <input
                            type="text"
                            value={paymentTerms}
                            onChange={(e) => setPaymentTerms(e.target.value)}
                            placeholder="e.g. Net 30, Advance"
                            className="w-full h-9 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-800 outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Consignee / Delivery Address
                          </label>
                          <input
                            type="text"
                            value={deliveryAddress}
                            onChange={(e) => setDeliveryAddress(e.target.value)}
                            placeholder="Site / Plant address"
                            className="w-full h-9 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-800 outline-none"
                          />
                        </div>
                      </div>
                    </div>

                  </div>

                  {/* Modal Footer Controls */}
                  <div className="p-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={onClose}
                      disabled={isSubmitting}
                      className="h-10 px-4 text-xs font-bold text-slate-600 rounded-xl"
                    >
                      Cancel
                    </Button>

                    <div className="flex items-center gap-2.5">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => handleImportOrder(true)}
                        disabled={isSubmitting}
                        className="h-10 px-4 text-xs font-black uppercase tracking-wider text-slate-700 border-slate-300 rounded-xl"
                      >
                        Save as Draft
                      </Button>

                      <Button
                        type="button"
                        onClick={() => handleImportOrder(false)}
                        disabled={isSubmitting}
                        className="h-10 px-5 text-xs font-black uppercase tracking-wider bg-[#12335f] hover:bg-[#0e2a4f] text-white rounded-xl shadow-md flex items-center gap-2 cursor-pointer"
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Importing Order...
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-4 w-4" />
                            Confirm & Synchronize PO
                          </>
                        )}
                      </Button>
                    </div>
                  </div>

                </div>

              </div>
            )}

          </div>

        </div>
      </FocusTrap>
    </div>
  );
}

import React, { useState, useEffect, useMemo, useCallback , useRef } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { api, unwrapApiData, readJsonResponse } from '../lib/api';
import { openFileAsset } from '../lib/files';
import { useAuth } from '../hooks/useAuth';
import { Button } from '../components/ui/button';
import { Input, Select } from '../components/ui/input';
import { DateTimePicker } from '../components/ui/DateTimePicker';
import { Card, CardContent } from '../components/ui/card';
import { toast } from 'sonner';
import { Save, Plus, Trash2, ShieldCheck, Info, CheckCircle2, ArrowUpDown, FileText, UploadCloud, AlertCircle, ExternalLink, Clock, X, Lock, AlertTriangle, Pencil, Building2, Landmark } from 'lucide-react';
import { Loader2 } from '@/components/ui/loader';
import { DataTable, type ColumnDef } from '@/components/ui/data-table';
import { GeMSellerSidebar } from '../components/GeMSellerSidebar';
import { GeMProfileHeader } from '../components/GeMProfileHeader';
import { indiaStates, indiaStatesDistricts } from '../data/indiaStatesDistricts';
import { MSME_TYPES, VENDOR_TYPES, REGISTRATION_TYPES, PRODUCT_CATEGORY_OTHER } from '../constants/dropdowns';
import { cn } from '../lib/utils';
import { sanitizeIndianMobileInput, sanitizePersonNameInput, validateIndianMobile, validatePersonName } from '../lib/validation';
import { isShgBusinessType, isShgUser } from '../lib/shg';
import { MaskedDataDisplay } from '../components/ui/MaskedDataDisplay';

const toDateInputValue = (value: unknown) => {
  if (!value) return '';
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString().split('T')[0];
};

const SUBMITTED_REVIEW_STATUSES = new Set([
  'under_compliance_review',
  'under_review',
  'pending_validation',
  'manual_review_required',
  'approved_for_procurement',
  'verified',
  'VERIFIED'
]);

const hasSubmittedApplication = (userRecord: any) => userRecord?.sectionStatus?.submitted === true;

const getProfileStatus = (userRecord: any, profileRecord: any) => {
  if (userRecord?.isDualRole) {
    return String(profileRecord?.verificationStatusEnum || 'PENDING');
  }
  return String(userRecord?.onboardingStatus || '');
};

const shouldShowSubmissionOverlay = (userRecord: any, profileRecord: any) => {
  const status = getProfileStatus(userRecord, profileRecord);
  const isSubmitted = userRecord?.sectionStatus?.submitted === true;
  return isSubmitted && SUBMITTED_REVIEW_STATUSES.has(status);
};

const shouldLockSellerProfile = (userRecord: any, profileRecord: any) => {
  const status = getProfileStatus(userRecord, profileRecord).toLowerCase();
  if (userRecord?.sectionStatus?.submitted === true) return true;
  return ['approved_for_procurement', 'approved', 'verified', 'under_compliance_review', 'resubmission_required', 'rejected'].includes(status);
};

const SELLER_SAVED_SECTIONS_KEY_PREFIX = 'seller-onboarding-saved-sections';
const SELLER_ONBOARDING_SECTIONS = ['pan', 'details', 'additional', 'offices', 'bank', 'documents'];

const normalizeSavedSections = (value: unknown) =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

const hasItems = (value: unknown) => Array.isArray(value) && value.length > 0;
const bankAccountDisplay = (bank: any) =>
  bank?.accountNumberMasked || bank?.maskedAccountNumber || bank?.accountNumber || bank?.bankAccountNumber || '-';

const matchesDocumentType = (typeA?: string, typeB?: string) => {
  if (!typeA || !typeB) return false;
  const normA = String(typeA).toLowerCase().replace(/[^a-z0-9]/g, '');
  const normB = String(typeB).toLowerCase().replace(/[^a-z0-9]/g, '');
  if (normA === normB) return true;

  const aliases: Record<string, string[]> = {
    groupleaderaadhaar: ['groupleaderaadhaar', 'leaderaadhaar', 'aadhaarcard', 'groupleaderaadhaarcard', 'group_leader_aadhaar'],
    leaderaadhaar: ['groupleaderaadhaar', 'leaderaadhaar', 'aadhaarcard', 'groupleaderaadhaarcard', 'group_leader_aadhaar'],
    bankpassbookcancelledcheque: ['bankpassbookcancelledcheque', 'bankpassbook', 'bankpassbookcheque'],
    bankpassbook: ['bankpassbookcancelledcheque', 'bankpassbook', 'bankpassbookcheque'],
    shgregistrationcertificate: ['shgregistrationcertificate', 'registrationcertificate'],
    registrationcertificate: ['shgregistrationcertificate', 'registrationcertificate'],
    udyamcertificate: ['udyamcertificate', 'udyamregistrationcertificate', 'udyam'],
    udyamregistrationcertificate: ['udyamcertificate', 'udyamregistrationcertificate', 'udyam'],
    isocertificate: ['isocertificate', 'isocertification', 'isocertified', 'iso'],
    isocertified: ['isocertificate', 'isocertification', 'isocertified', 'iso'],
    nsiccertificate: ['nsiccertificate', 'nsicregistrationcertificate', 'nsicregistered', 'nsic'],
    nsicregistrationcertificate: ['nsiccertificate', 'nsicregistrationcertificate', 'nsicregistered', 'nsic'],
    itr3years: ['itr3years', 'incometaxreturns', 'incometaxreturnsoflast3years', 'itr'],
    dippcertificate: ['dippcertificate', 'dippregistrationcertificate', 'dipp', 'startupcertificate']
  };

  return Boolean(aliases[normA]?.includes(normB) || aliases[normB]?.includes(normA));
};
const ACCOUNT_SETTINGS_ITEMS = [
  { id: 'sellerProfile', label: 'Seller Profile' },
  { id: 'updateAadhaar', label: 'Update Aadhaar' },
  { id: 'changePassword', label: 'Change Password' },
  { id: 'changeEmail', label: 'Change Email' },
  { id: 'closeAccount', label: 'Close Account' }
];

const SHG_MANDATORY_DOCUMENTS = [
  { id: 'udyam_certificate', label: 'Udyam Registration Certificate' },
  { id: 'group_leader_aadhaar', label: 'Aadhaar of Group Leader' },
  { id: 'bank_passbook_cancelled_cheque', label: 'Bank Passbook / Cancelled Cheque' }
];

const SHG_OPTIONAL_DOCUMENTS = [
  { id: 'member_list', label: 'Member List' },
  { id: 'shg_registration_certificate', label: 'SHG Registration Certificate / Formation Resolution' },
  { id: 'pan_card_group_representative', label: 'PAN Card (Group or Representative)' },
  { id: 'address_proof', label: 'Address Proof' },
  { id: 'gst_certificate', label: 'GST Certificate (if applicable)' },
  { id: 'product_images', label: 'Product Images' },
  { id: 'training_skill_certificates', label: 'Training/Skill Certificates' }
];

const SHG_TYPE_OPTIONAL_DOCUMENTS: Record<string, { id: string; label: string }[]> = {
  'Women SHG (Mahila Bachat Gat)': [
    { id: 'nrlm_mission_certificate', label: 'NRLM / SRLM Mission Letter (Optional)' }
  ],
  'Farmer SHG': [
    { id: 'produce_details', label: 'Produce / Crop Details (Optional)' }
  ],
  'Farmer SHG (Agriculture & Allied)': [
    { id: 'produce_details', label: 'Produce / Crop Details (Optional)' }
  ],
  'Artisan / Handicraft SHG': [
    { id: 'product_catalogue', label: 'Product Catalogue / Craft Photos (Optional)' }
  ],
  'Dairy SHG': [
    { id: 'dairy_linkage_details', label: 'Dairy Society Linkage Details (Optional)' }
  ],
  'Dairy / Livestock SHG': [
    { id: 'dairy_linkage_details', label: 'Dairy Society Linkage Details (Optional)' }
  ],
  'Livelihood SHG': [
    { id: 'business_activity_proof', label: 'Business Activity Proof (Optional)' }
  ],
  'Livelihood & Processing SHG': [
    { id: 'business_activity_proof', label: 'Business Activity Proof (Optional)' }
  ],
  'Tribal SHG': [
    { id: 'activity_details', label: 'Activity Details (Optional)' }
  ],
  'Tribal Community SHG': [
    { id: 'activity_details', label: 'Activity Details (Optional)' }
  ],
  'Youth SHG': [
    { id: 'skill_training_certificate', label: 'Skill Training Certificate (Optional)' }
  ],
  'Youth Enterprise SHG': [
    { id: 'skill_training_certificate', label: 'Skill Training Certificate (Optional)' }
  ],
  'Other SHG': [
    { id: 'activity_specific_supporting_documents', label: 'Activity-specific Supporting Documents (Optional)' }
  ],
  'Other Enterprise SHG': [
    { id: 'activity_specific_supporting_documents', label: 'Activity-specific Supporting Documents (Optional)' }
  ]
};

const isCompletedSectionStatus = (status: unknown) =>
  status === 'completed' || status === 'approved';

const completedSellerSectionsFromStatus = (sectionStatus: unknown) => {
  if (!sectionStatus || typeof sectionStatus !== 'object' || Array.isArray(sectionStatus)) return [];
  const statusMap = sectionStatus as Record<string, unknown>;
  return SELLER_ONBOARDING_SECTIONS.filter(section => isCompletedSectionStatus(statusMap[section]));
};

const completedSellerSectionsFromUser = (userRecord: any, profileRecord: any) => {
  const status = getProfileStatus(userRecord, profileRecord);
  if (status === 'approved_for_procurement' || status === 'verified' || status === 'VERIFIED') {
    return SELLER_ONBOARDING_SECTIONS;
  }
  return completedSellerSectionsFromStatus(userRecord?.sectionStatus);
};

const inferCompletedSellerSections = (profile: any, orgVerified = false) => {
  const completed = new Set<string>();
  if (profile?.panVerified || orgVerified) completed.add('pan');
  if (profile?.detailsUpdated || orgVerified) completed.add('details');
  if (profile?.isStartup || profile?.isUdyamCertified || profile?.participateInBid || profile?.msmeType || profile?.vendorType) completed.add('additional');
  if (hasItems(profile?.offices) || orgVerified) completed.add('offices');
  if (hasItems(profile?.bankAccounts)) completed.add('bank');
  return Array.from(completed);
};

export default function SellerOnboarding({ initialSection }: { initialSection?: string } = {}) {
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const getAuthHeaders = (): Record<string, string> => {
    const token = typeof window !== 'undefined' ? (localStorage.getItem('token') || localStorage.getItem('msme_auth_token') || '') : '';
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const cachedMe = api.peek('/api/auth/me', { headers: getAuthHeaders() });
  const isStale = !cachedMe || !(cachedMe.user?.role === 'seller' || cachedMe.user?.role === 'shg');
  const cachedProfile = isStale ? {} : (cachedMe?.profile || {});
  const cachedRegDetails = isStale ? {} : (cachedMe?.user?.registrationDetails || {});
  const orgVerified = !isStale && cachedMe?.user?.organization?.verificationStatus === 'VERIFIED';
  const router = useRouter();
  const sectionParam = searchParams?.get('section');

  const [currentSection, setCurrentSection] = useState(sectionParam || initialSection || 'pan');
  const isAccountSettings = ['sellerProfile', 'updateAadhaar', 'changePassword', 'changeEmail', 'closeAccount'].includes(currentSection);
  const [bankTab, setBankTab] = useState<'manage' | 'add'>('manage');
  const [officeTab, setOfficeTab] = useState<'manage' | 'add'>('manage');
  const [officeSortKey, setOfficeSortKey] = useState<'name' | 'address' | 'gst'>('name');
  const [bankSortKey, setBankSortKey] = useState<'ifsc' | 'bankName' | 'accountNumber' | 'holderName' | 'pfms' | 'primary'>('bankName');
  const [isLoading, setIsLoading] = useState(false);
  const isSubmittingRef = useRef(false);
  const [isFetching, setIsFetching] = useState(isStale);
  const initialSavedSections = Array.from(new Set([
    ...inferCompletedSellerSections(cachedProfile, orgVerified),
    ...completedSellerSectionsFromUser(cachedMe?.user, cachedProfile)
  ]));
  const [savedSections, setSavedSections] = useState<string[]>(initialSavedSections);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const cachedStatus = getProfileStatus(cachedMe?.user, cachedProfile);
  const [onboardingStatus, setOnboardingStatus] = useState(cachedStatus || 'pending');
  const [isProfileLocked, setIsProfileLocked] = useState(shouldLockSellerProfile(cachedMe?.user, cachedProfile));
  const [showSuccessOverlay, setShowSuccessOverlay] = useState(shouldShowSubmissionOverlay(cachedMe?.user, cachedProfile));
  const [editingOfficeId, setEditingOfficeId] = useState<number | null>(null);
  const [editingBankId, setEditingBankId] = useState<number | null>(null);
  const [officeForm, setOfficeForm] = useState(() => {
    const org = cachedMe?.user?.organization || {};
    const regDetails = cachedMe?.user?.registrationDetails || {};
    const gstDetails = regDetails.gstDetails || {};
    return {
      name: org.organizationName || regDetails.businessName || '',
      type: 'Registered Office',
      pincode: org.pincode || gstDetails.pincode || '',
      state: org.state || gstDetails.state || regDetails.state || 'ODISHA',
      city: org.city || gstDetails.city || regDetails.district || 'Jharsuguda',
      flat: org.addressLine1 || gstDetails.address || '',
      premises: '',
      road: '',
      area: '',
      contact: cachedMe?.user?.mobile || ''
    };
  });
  const [officeErrors, setOfficeErrors] = useState<Record<string, string>>({});
  const officeDistrictOptions = officeForm.state ? indiaStatesDistricts[officeForm.state] || [] : [];

  const validateOfficeForm = (candidate = officeForm) => {
    const errors: Record<string, string> = {};
    const pincodeRegex = /^\d{6}$/;
    if (!candidate.name.trim()) errors.name = 'Office name is required.';
    if (!candidate.type) errors.type = 'Type of office is required.';

    if (!candidate.pincode.trim()) errors.pincode = 'Pincode is required.';
    else if (!pincodeRegex.test(candidate.pincode.trim())) errors.pincode = 'Enter a valid 6-digit pincode.';

    if (!candidate.state) errors.state = 'State is required.';
    if (!candidate.city) errors.city = 'Town/City/District is required.';
    if (!candidate.flat.trim()) errors.flat = 'Flat/Door/Block No is required.';
    if (!candidate.area.trim()) errors.area = 'Area/Locality is required.';

    const contactError = validateIndianMobile(candidate.contact, 'Contact number');
    if (contactError) errors.contact = contactError;

    return { errors, isValid: Object.keys(errors).length === 0 };
  };

  const updateOfficeForm = (field: keyof typeof officeForm, value: string) => {
    const next = { ...officeForm, [field]: value };
    setOfficeForm(next);
    setOfficeErrors(validateOfficeForm(next).errors);
  };
  const [newBank, setNewBank] = useState({
    ifsc: '',
    bankName: '',
    bankAddress: '',
    holderName: '',
    accountNumber: '',
    confirmAccountNumber: '',
    isPrimary: false
  });
  const [bankErrors, setBankErrors] = useState<Record<string, string>>({});
  const [additionalErrors, setAdditionalErrors] = useState<Record<string, string>>({});
  const [panErrors, setPanErrors] = useState<Record<string, string>>({});
  const [detailsErrors, setDetailsErrors] = useState<Record<string, string>>({});
  const [categoriesList, setCategoriesList] = useState<Array<{ id: number; name: string }>>([]);
  const [loadingCategories, setLoadingCategories] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadingCategories(true);
    api.get('/api/categories')
      .then(res => readJsonResponse(res))
      .then(body => unwrapApiData<any>(body))
      .then(cats => {
        if (active && Array.isArray(cats)) {
          const valid = cats
            .map((c: any) => ({ id: Number(c.id || 0), name: String(c.name || '').trim() }))
            .filter(c => Boolean(c.name))
            .sort((a, b) => a.name.localeCompare(b.name));
          setCategoriesList(valid);
        }
      })
      .catch(err => {
        console.warn('Failed to load categories from database:', err);
      })
      .finally(() => {
        if (active) setLoadingCategories(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const [showCustomCategory, setShowCustomCategory] = useState(false);
  const [customCategory, setCustomCategory] = useState('');
  const addCustomCategory = async () => {
    const trimmed = customCategory.trim();
    if (!trimmed) return;
    const currentCats = Array.isArray(formData.productCategories) ? formData.productCategories : [];
    if (!currentCats.some((c: string) => c.toLowerCase() === trimmed.toLowerCase())) {
      setFormData((prev: any) => ({ ...prev, productCategories: [...currentCats, trimmed] }));
      setAdditionalErrors((prev: any) => {
        const next = { ...prev };
        delete next.productCategories;
        return next;
      });

      // Register with backend to create master category & trigger admin notification
      try {
        await api.post('/api/categories/custom', {
          name: trimmed,
          type: 'BOTH'
        });
      } catch (err) {
        console.warn('[Category] Background registration deferred:', err);
      }
    }
    setCustomCategory('');
    setShowCustomCategory(false);
  };
  const [ownershipOtp, setOwnershipOtp] = useState('');
  const [ownershipOtpSent, setOwnershipOtpSent] = useState(false);
  const [isSendingOwnershipOtp, setIsSendingOwnershipOtp] = useState(false);
  const [submissionChannel, setSubmissionChannel] = useState<'email' | 'sms'>('email');
  const [enabledFeatures, setEnabledFeatures] = useState<string[]>([]);

  const [aadhaarData, setAadhaarData] = useState({ number: '', mobile: '', consent: false });
  const [emailData, setEmailData] = useState({ newEmail: '', verifyEmail: '' });
  const [regDetails, setRegDetails] = useState<any>(cachedRegDetails);
  const [sellerDocuments, setSellerDocuments] = useState<any[]>(
    Array.isArray(cachedProfile.sellerDocuments) ? cachedProfile.sellerDocuments : []
  );
  const [isUploadingMap, setIsUploadingMap] = useState<Record<string, boolean>>({});
  const savedSectionsStorageKey = `${SELLER_SAVED_SECTIONS_KEY_PREFIX}:${user?.id || user?.email || 'current'}`;

  const validateAdditionalForm = (candidate = formData) => {
    const errors: Record<string, string> = {};
    if (candidate.isStartup !== true && candidate.isStartup !== false) {
      errors.isStartup = 'Are you registered with DPIIT as Startup? (Please select Yes or No)';
    }
    if (!candidate.msmeType) {
      errors.msmeType = 'Please select MSME Type';
    }
    if (!candidate.vendorType) {
      errors.vendorType = 'Please select Vendor Type';
    }
    if (!candidate.categoriesDeferred && (!Array.isArray(candidate.productCategories) || candidate.productCategories.length === 0)) {
      errors.productCategories = 'Please select at least one Product Category or choose to configure later';
    }
    return { errors, isValid: Object.keys(errors).length === 0 };
  };

  const sellerFormDefaults = {
    organizationType: 'Proprietorship',
    pan: '',
    nameAsInPan: '',
    dateAsInPan: '',
    panVerified: false,

    businessName: '',
    dateOfIncorporation: '',
    detailsUpdated: false,

    isStartup: null,
    isUdyamCertified: true,
    participateInBid: true,

    turnoverMax3Yrs: '',
    eInvoicingExcluded: false,

    ownershipDeclarationAccepted: false,
    ownershipVerified: false,

    offices: [],
    bankAccounts: [],
    mobile: '',
    dob: '',
    roleInOrg: '',
    msmeType: '',
    vendorType: '',
    registrationTypes: [],
    productCategories: [],
    isJharsugudaMsme: true
  };

  const normalizeList = (value: unknown) => Array.isArray(value) ? value : [];

  const initialAdditionalSaved = cachedMe?.user?.sectionStatus?.additional === 'completed' || cachedMe?.user?.sectionStatus?.additional === 'approved';

  const [formData, setFormData] = useState<any>(() => {
    const cachedOrg = cachedMe?.user?.organization || {};
    return {
      ...sellerFormDefaults,
      ...cachedProfile,
      isJharsugudaMsme: typeof cachedProfile?.isJharsugudaMsme === 'boolean' ? cachedProfile.isJharsugudaMsme : true,
      panVerified: cachedProfile.panVerified || orgVerified,
      detailsUpdated: cachedProfile.detailsUpdated || orgVerified,
      organizationType: cachedRegDetails.businessType || (cachedProfile.organizationType && cachedProfile.organizationType !== 'MSME' ? cachedProfile.organizationType : null) || cachedProfile.organizationType || cachedOrg.organizationType || 'Proprietorship',
      businessName: cachedProfile.businessName || cachedOrg.organizationName || cachedRegDetails.businessName || cachedMe?.user?.name || '',
      nameAsInPan: cachedProfile.nameAsInPan || cachedOrg.organizationName || cachedRegDetails.businessName || cachedMe?.user?.name || '',
      dateAsInPan: toDateInputValue(cachedProfile.dateAsInPan),
      dateOfIncorporation: toDateInputValue(cachedProfile.dateOfIncorporation) || toDateInputValue(cachedRegDetails.incorporationDate),
      mobile: cachedProfile.mobile || cachedMe?.user?.mobile || cachedRegDetails.mobile || '',
      dob: toDateInputValue(cachedProfile.dob) || toDateInputValue(cachedMe?.user?.dob),
      roleInOrg: cachedProfile.roleInOrg || cachedRegDetails.roleInOrg || '',
      pan: cachedProfile.pan || cachedOrg.panNumber || cachedRegDetails.pan || '',
      offices: normalizeList(cachedProfile.offices),
      bankAccounts: normalizeList(cachedProfile.bankAccounts),
      isStartup: (
        (Array.isArray(cachedRegDetails.selectedDocuments) && cachedRegDetails.selectedDocuments.includes('dipp_certificate'))
          || String(cachedRegDetails.businessType || '').toLowerCase().includes('startup')
      ) ? true : (cachedProfile.isStartup ?? null),
      isUdyamCertified: true,
      participateInBid: cachedProfile.participateInBid ?? true,
      msmeType: cachedProfile.msmeType || '',
      vendorType: cachedProfile.vendorType || '',
      registrationTypes: (() => {
        const types = new Set<string>(Array.isArray(cachedProfile.registrationTypes) ? cachedProfile.registrationTypes : []);
        const docs = Array.isArray(cachedRegDetails.selectedDocuments) ? cachedRegDetails.selectedDocuments : [];
        if (cachedRegDetails.gstin || docs.includes('gst_certificate')) types.add('GST_REGISTERED');
        if (docs.includes('nsic_certificate')) types.add('NSIC_REGISTERED');
        if (docs.includes('iso_certificate')) types.add('ISO_CERTIFIED');
        if (cachedRegDetails.pan || cachedOrg.panNumber) types.add('PAN_AVAILABLE');
        return Array.from(types);
      })(),
      productCategories: Array.isArray(cachedProfile.productCategories) ? cachedProfile.productCategories : []
    };
  });

  const shgType = String(regDetails.shgType || formData.shgType || cachedRegDetails.shgType || cachedProfile.shgType || '').trim();
  const isHerShg = isShgUser(user)
    || isShgUser(cachedMe?.user)
    || user?.role === 'shg'
    || Boolean(user?.shgProfile)
    || isShgBusinessType(regDetails.businessType)
    || isShgBusinessType(regDetails.stakeholderCategory)
    || isShgBusinessType(regDetails.shgType)
    || isShgBusinessType(formData.organizationType)
    || isShgBusinessType(formData.businessType)
    || isShgBusinessType(formData.shgType)
    || isShgBusinessType(cachedRegDetails.businessType)
    || isShgBusinessType(cachedRegDetails.stakeholderCategory)
    || isShgBusinessType(shgType);

  const getRequiredDocuments = useCallback(() => {
    if (isHerShg) {
      const docs: { id: string; label: string; required: boolean; category: 'mandatory' | 'optional'; isRecommended?: boolean }[] = [
        ...SHG_MANDATORY_DOCUMENTS.map(doc => ({ ...doc, required: true as const, category: 'mandatory' as const })),
        ...SHG_OPTIONAL_DOCUMENTS.map(doc => ({ ...doc, required: false as const, category: 'optional' as const, isRecommended: false })),
        ...(SHG_TYPE_OPTIONAL_DOCUMENTS[shgType] || []).map(doc => ({ ...doc, required: false as const, category: 'optional' as const, isRecommended: false }))
      ];
      return docs;
    }

    const docs: { id: string; label: string; required: boolean; category: 'mandatory' | 'optional'; isRecommended?: boolean }[] = [
      { id: 'pan_copy', label: 'PAN Card Copy', required: true, category: 'mandatory' },
      { id: 'bank_passbook', label: 'Bank Passbook / Cancelled Cheque', required: true, category: 'mandatory' },
      { id: 'address_proof', label: 'Address Proof', required: true, category: 'mandatory' }
    ];

    const buyerDocIds = ['panCard', 'regCert', 'gstCert', 'addressProof', 'authLetter'];
    const selectedDocs = (Array.isArray(regDetails.selectedDocuments) ? regDetails.selectedDocuments : [])
      .filter((id: string) => !buyerDocIds.includes(id));
    const selectedDocLabels: Record<string, string> = {
      pan_copy: 'PAN Card Copy',
      bank_passbook: 'Bank Passbook / Cancelled Cheque',
      address_proof: 'Address Proof',
      udyam_certificate: 'Udyam Certificate',
      gst_certificate: 'GST Certificate',
      aadhaar_card: 'Aadhaar of Authorized Person',
      business_registration_proof: 'Business Registration Proof (CIN/Shop Act)',
      dipp_certificate: 'DIPP Certificate',
      itr_3_years: 'Income Tax Returns of Last 3 Years',
      nsic_certificate: 'NSIC Registration Certificate',
      iso_certificate: 'ISO Certificate'
    };

    // GST Certificate
    const hasGst = Boolean(
      Boolean(regDetails.gstin) ||
      Boolean(formData.gstin) ||
      formData.registrationTypes?.includes('GST_REGISTERED')
    );
    const hasGstInSelected = selectedDocs.includes('gst_certificate');
    if (hasGst || hasGstInSelected) {
      docs.push({
        id: 'gst_certificate',
        label: 'GST Certificate',
        required: hasGst,
        category: hasGst ? 'mandatory' : 'optional',
        isRecommended: !hasGst
      });
    }

    // Udyam Certificate
    const isUdyamRequired = true;
    docs.push({
      id: 'udyam_certificate',
      label: 'Udyam Certificate',
      required: isUdyamRequired,
      category: isUdyamRequired ? 'mandatory' : 'optional'
    });

    // DIPP Certificate - optional & recommended
    const hasDipp = Boolean(
      selectedDocs.includes('dipp_certificate') ||
      String(regDetails.businessType || '').toLowerCase().includes('startup') ||
      formData.isStartup === true
    );
    if (hasDipp) {
      docs.push({
        id: 'dipp_certificate',
        label: 'DIPP Certificate',
        required: false,
        category: 'optional',
        isRecommended: true
      });
    }

    // NSIC Certificate - optional & recommended
    const hasNsic = Boolean(
      selectedDocs.includes('nsic_certificate') ||
      formData.registrationTypes?.includes('NSIC_REGISTERED')
    );
    if (hasNsic) {
      docs.push({
        id: 'nsic_certificate',
        label: 'NSIC Registration Certificate',
        required: false,
        category: 'optional',
        isRecommended: true
      });
    }

    // ISO Certificate - optional & recommended
    const hasIso = Boolean(
      selectedDocs.includes('iso_certificate') ||
      formData.registrationTypes?.includes('ISO_CERTIFIED')
    );
    if (hasIso) {
      docs.push({
        id: 'iso_certificate',
        label: 'ISO Certificate',
        required: false,
        category: 'optional',
        isRecommended: true
      });
    }

    // Aadhaar Card
    const isAadhaarRequired = Boolean(
      regDetails.verificationMethod === 'Aadhaar' ||
      Boolean(regDetails.aadhaarNumber)
    );
    docs.push({
      id: 'aadhaar_card',
      label: 'Aadhaar of Authorized Person',
      required: isAadhaarRequired,
      category: isAadhaarRequired ? 'mandatory' : 'optional',
      isRecommended: !isAadhaarRequired
    });

    // Business Registration Proof
    const corporateTypes = ['Company', 'LLP', 'Partnership', 'Cooperative', 'Society', 'Trust'];
    const isCorporate = corporateTypes.some(t => String(formData.organizationType || regDetails.businessType || '').toLowerCase().includes(t.toLowerCase()));
    const isCorpRequired = Boolean(
      selectedDocs.includes('business_registration_proof') ||
      (isCorporate && Boolean(regDetails.cinNumber || regDetails.registrationNumber || regDetails.cin || formData.cin))
    );
    docs.push({
      id: 'business_registration_proof',
      label: 'Business Registration Proof (CIN/Shop Act)',
      required: isCorpRequired,
      category: isCorpRequired ? 'mandatory' : 'optional',
      isRecommended: !isCorpRequired
    });

    // Income Tax Returns (ITR of last 3 years) - optional & recommended
    const hasItr = Boolean(
      selectedDocs.includes('itr_3_years') ||
      formData.participateInBid === true
    );
    if (hasItr) {
      docs.push({
        id: 'itr_3_years',
        label: 'Income Tax Returns of Last 3 Years',
        required: false,
        category: 'optional',
        isRecommended: true
      });
    }

    // Add any remaining selected documents from the pre-registration checklist as optional & recommended
    selectedDocs.forEach((id: string) => {
      const existingDoc = docs.find(doc => doc.id === id || matchesDocumentType(doc.id, id));
      if (!existingDoc) {
        docs.push({
          id,
          label: selectedDocLabels[id] || id.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
          required: false,
          category: 'optional',
          isRecommended: true
        });
      }
    });

    // If the seller previously uploaded any document, ensure it is in the list
    if (Array.isArray(sellerDocuments)) {
      sellerDocuments.forEach((d: any) => {
        if (d?.documentType && !docs.some(doc => matchesDocumentType(doc.id, d.documentType))) {
          docs.push({
            id: d.documentType,
            label: selectedDocLabels[d.documentType] || d.documentType.replace(/_/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase()),
            required: false,
            category: 'optional',
            isRecommended: true
          });
        }
      });
    }

    return docs;
  }, [formData, regDetails, isHerShg, shgType, sellerDocuments]);

  const areAllDocumentsUploaded = useCallback(() => {
    const required = getRequiredDocuments();
    const uploadedTypes = (Array.isArray(sellerDocuments) ? sellerDocuments : []).map((d: any) => d.documentType);
    return required
      .filter(doc => {
        if (!doc.required) return false;
        if (isHerShg && doc.category === 'optional') return false;
        return true;
      })
      .every(reqDoc => {
        if (orgVerified && ['pan_copy', 'gst_certificate', 'address_proof', 'business_registration_proof'].includes(reqDoc.id)) {
          return true;
        }
        return uploadedTypes.some(uploadedType => matchesDocumentType(uploadedType, reqDoc.id));
      });
  }, [getRequiredDocuments, sellerDocuments, orgVerified, isHerShg]);

  const submittedOnboardingDocuments = useMemo(() => {
    const allDocs = getRequiredDocuments();
    return (Array.isArray(sellerDocuments) ? sellerDocuments : []).filter((doc: any) =>
      allDocs.some(reqDoc => matchesDocumentType(reqDoc.id, doc.documentType))
    );
  }, [getRequiredDocuments, sellerDocuments]);

  const isApprovedProfile = onboardingStatus === 'approved_for_procurement' || onboardingStatus === 'verified' || onboardingStatus === 'VERIFIED';
  const isExplicitlySubmitted = Boolean((cachedMe?.user?.sectionStatus as any)?.submitted || (user?.sectionStatus as any)?.submitted);
  const lockBadgeText = isApprovedProfile
    ? 'Approved profile locked'
    : isExplicitlySubmitted
      ? 'Submitted profile under review'
      : null;
  const lockToastText = isApprovedProfile
    ? 'Approved profiles are locked'
    : 'Submitted profiles are locked during compliance review';

  useEffect(() => {
    api.get('/api/auth/features')
      .then(res => res.json())
      .then(data => {
        if (data?.enabledFeatures) {
          setEnabledFeatures(data.enabledFeatures);
        }
      })
      .catch(err => console.error(err));
  }, []);

  const isSmsEnabled = enabledFeatures.includes('sms');

  useEffect(() => {
    try {
      const stored = localStorage.getItem(savedSectionsStorageKey);
      if (stored) {
        const storedSections = normalizeSavedSections(JSON.parse(stored));
        setSavedSections(prev => Array.from(new Set([...prev, ...storedSections])));
      }
    } catch {
      localStorage.removeItem(savedSectionsStorageKey);
    }
  }, [savedSectionsStorageKey]);

  useEffect(() => {
    if (!savedSectionsStorageKey) return;
    localStorage.setItem(savedSectionsStorageKey, JSON.stringify(savedSections));
  }, [savedSections, savedSectionsStorageKey]);

  const fetchProfile = useCallback(async () => {
    try {
      const res = await api.fetch('/api/auth/me', {
        headers: getAuthHeaders(),
        skipCache: true
      });
      const data = await res.json();

      const regDetails = data.user?.registrationDetails || {};
      const profile = data.profile || {};
      setRegDetails(regDetails);
      setSellerDocuments(Array.isArray(profile.sellerDocuments) ? profile.sellerDocuments : []);

      const org = data.user?.organization || {};
      const orgVerified = org.verificationStatus === 'VERIFIED';
      const serverCompletedSections = completedSellerSectionsFromUser(data.user, profile);

      const inferredSections = inferCompletedSellerSections(profile, orgVerified);
      setSavedSections(Array.from(new Set([...inferredSections, ...serverCompletedSections])));
      const userRecord = data.user || {};
      const currentStatus = getProfileStatus(userRecord, profile);
      setOnboardingStatus(currentStatus || 'pending');
      setIsProfileLocked(shouldLockSellerProfile(userRecord, profile));
      setShowSuccessOverlay(shouldShowSubmissionOverlay(userRecord, profile));

      const hasAdditionalCompleted = data.user?.sectionStatus?.additional === 'completed' || data.user?.sectionStatus?.additional === 'approved';
      setFormData((prev: any) => ({
        ...prev,
        ...profile,
        panVerified: profile.panVerified || orgVerified,
        detailsUpdated: profile.detailsUpdated || orgVerified,
        organizationType: regDetails.businessType || (profile.organizationType && profile.organizationType !== 'MSME' ? profile.organizationType : null) || profile.organizationType || org.organizationType || prev.organizationType || 'Proprietorship',
        businessName: profile.businessName || org.organizationName || regDetails.businessName || data.user?.name || prev.businessName,
        nameAsInPan: profile.nameAsInPan || org.organizationName || regDetails.businessName || data.user?.name || prev.nameAsInPan || '',
        dateAsInPan: toDateInputValue(profile.dateAsInPan),
        dateOfIncorporation: toDateInputValue(profile.dateOfIncorporation) || toDateInputValue(regDetails.incorporationDate),
        mobile: profile.mobile || data.user?.mobile || regDetails.mobile || prev.mobile,
        dob: toDateInputValue(profile.dob) || toDateInputValue(data.user?.dob) || prev.dob,
        roleInOrg: profile.roleInOrg || regDetails.roleInOrg || prev.roleInOrg,
        pan: profile.pan || org.panNumber || regDetails.pan || prev.pan,
        offices: normalizeList(profile.offices),
        bankAccounts: normalizeList(profile.bankAccounts).length > 0 ? normalizeList(profile.bankAccounts) : normalizeList(prev.bankAccounts),
        isStartup: (
          (Array.isArray(regDetails.selectedDocuments) && regDetails.selectedDocuments.includes('dipp_certificate'))
            || String(regDetails.businessType || '').toLowerCase().includes('startup')
        ) ? true : (profile.isStartup ?? prev.isStartup ?? null),
        isUdyamCertified: true,
        participateInBid: profile.participateInBid ?? prev.participateInBid ?? true,
        registrationTypes: (() => {
          const types = new Set<string>([
            ...(Array.isArray(profile.registrationTypes) ? profile.registrationTypes : []),
            ...(Array.isArray(prev.registrationTypes) ? prev.registrationTypes : [])
          ]);
          const docs = Array.isArray(regDetails.selectedDocuments) ? regDetails.selectedDocuments : [];
          if (regDetails.gstin || docs.includes('gst_certificate')) types.add('GST_REGISTERED');
          if (docs.includes('nsic_certificate')) types.add('NSIC_REGISTERED');
          if (docs.includes('iso_certificate')) types.add('ISO_CERTIFIED');
          if (regDetails.pan || org.panNumber) types.add('PAN_AVAILABLE');
          return Array.from(types);
        })(),
        productCategories: Array.isArray(profile.productCategories) ? profile.productCategories : (prev.productCategories || [])
      }));
    } catch (err) {
      console.error(err);
    } finally {
      setIsFetching(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  useEffect(() => {
    if (sectionParam && sectionParam !== currentSection) {
      setCurrentSection(sectionParam);
    }
  }, [currentSection, sectionParam]);

  useEffect(() => {
    if (!sectionParam && initialSection && initialSection !== currentSection) {
      setCurrentSection(initialSection);
    }
  }, [currentSection, initialSection, sectionParam]);

  const handleSectionChange = (id: string) => {
    setCurrentSection(id);
    const params = new URLSearchParams(window.location.search);
    params.set('section', id);
    window.history.pushState(null, '', `?${params.toString()}`);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    if (isProfileLocked && !isAccountSettings) return;
    const { name, value, type } = e.target as any;
    let val = type === 'checkbox' ? (e.target as HTMLInputElement).checked : value;
    if (name === 'pan') {
      val = String(val).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
      setPanErrors((prev: any) => {
        const next = { ...prev };
        delete next.pan;
        return next;
      });
    }
    if (name === 'nameAsInPan') {
      val = sanitizePersonNameInput(val);
      setPanErrors((prev: any) => {
        const next = { ...prev };
        delete next.nameAsInPan;
        return next;
      });
    }
    if (name === 'dateAsInPan') {
      setPanErrors((prev: any) => {
        const next = { ...prev };
        delete next.dateAsInPan;
        return next;
      });
    }
    if (name === 'dateOfIncorporation') {
      setDetailsErrors((prev: any) => {
        const next = { ...prev };
        delete next.dateOfIncorporation;
        return next;
      });
    }
    if (name === 'mobile') {
      val = sanitizeIndianMobileInput(val);
      setDetailsErrors((prev: any) => {
        const next = { ...prev };
        delete next.mobile;
        return next;
      });
    }
    setFormData((prev: any) => ({ ...prev, [name]: val }));
  };

  const handleSaveSection = async (nextSection?: string | React.MouseEvent) => {
    if (isSubmittingRef.current || isLoading) return;
    if (isProfileLocked && !isAccountSettings) {
      toast.info(lockToastText);
      return;
    }
    isSubmittingRef.current = true;
    if (currentSection === 'pan') {
      const panRegex = /^[A-Z]{3}[ABCFGHLJPT][A-Z]\d{4}[A-Z]$/;
      const errors: Record<string, string> = {};
      if (!formData.pan || !panRegex.test(formData.pan.toUpperCase())) {
        errors.pan = 'Please enter a valid 10-character government PAN (e.g. ABCDE1234F)';
      }
      if (!formData.dateAsInPan) {
        errors.dateAsInPan = 'Please select Date (As in PAN)';
      }
      const nameError = validatePersonName(formData.nameAsInPan, 'Name as in PAN');
      if (nameError) errors.nameAsInPan = nameError;
      if (Object.keys(errors).length > 0) {
        setPanErrors(errors);
        toast.error('Please fix validation errors in the PAN section.');
        return;
      } else {
        setPanErrors({});
      }
    }
    if (currentSection === 'additional') {
      const { errors, isValid } = validateAdditionalForm(formData);
      if (!isValid) {
        setAdditionalErrors(errors);
        toast.error('Please answer all mandatory questions in this section.');
        return;
      }
    }
    if (currentSection === 'details') {
      const errors: Record<string, string> = {};
      if (!formData.dateOfIncorporation) {
        errors.dateOfIncorporation = 'Date of Incorporation is required';
      }
      const mobileError = validateIndianMobile(formData.mobile, 'Registered mobile number');
      if (mobileError) errors.mobile = mobileError;
      if (Object.keys(errors).length > 0) {
        setDetailsErrors(errors);
        toast.error('Please fix validation errors in the Details section.');
        return;
      } else {
        setDetailsErrors({});
      }
    }
    setIsLoading(true);
    try {
      let dataToSave = { ...formData, _completedSection: currentSection };
      if (currentSection === 'details') {
        dataToSave.detailsUpdated = true;
      }
      const res = await api.post('/api/seller/register', dataToSave, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      if (res.ok) {
        toast.success('Section saved successfully');
        if (currentSection === 'details') {
          setFormData((prev: any) => ({ ...prev, detailsUpdated: true }));
        }
        setSavedSections(prev => Array.from(new Set([...prev, currentSection])));
        if (typeof nextSection === 'string') {
          setCurrentSection(nextSection);
          // Update URL to reflect the new section
          const params = new URLSearchParams(window.location.search);
          params.set('section', nextSection);
          window.history.pushState(null, '', `?${params.toString()}`);
        }
      } else {
        const data = await res.json().catch(() => null);
        toast.error(data?.message || 'Failed to save section');
      }
    } catch (err) {
      toast.error('Network error');
    } finally {
      setIsLoading(false);
      setTimeout(() => {
        isSubmittingRef.current = false;
      }, 300);
    }
  };

  const handleSendOwnershipOtp = async () => {
    if (isSendingOwnershipOtp || (isProfileLocked && currentSection !== 'documents' && !isHerShg)) return;

    setIsSendingOwnershipOtp(true);
    try {
      const res = await api.post('/api/seller/ownership/send-otp', {
        channel: submissionChannel
      }, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.message || 'Failed to send OTP');
        return;
      }
      setOwnershipOtpSent(true);
      setOwnershipOtp('');
      toast.success(data.channel === 'sms' ? `OTP sent to your registered mobile: ${data.mobile || user?.mobile || 'your mobile'}` : `OTP sent to your login email: ${data.email || user?.email || 'your email'}`);
    } catch {
      toast.error('Unable to send OTP right now');
    } finally {
      setIsSendingOwnershipOtp(false);
    }
  };

  const handleFinalSubmit = async () => {
    if (isSubmittingRef.current || isLoading) return;
    if (isProfileLocked && currentSection !== 'documents' && !isHerShg) return;
    if (!/^\d{6}$/.test(ownershipOtp.trim())) {
      toast.error(submissionChannel === 'sms' ? 'Enter the 6-digit OTP sent to your registered mobile.' : 'Enter the 6-digit OTP sent to your login email.');
      return;
    }

    isSubmittingRef.current = true;

    setIsLoading(true);
    try {
      const saveRes = await api.post('/api/seller/register', formData, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      if (!saveRes.ok) {
        const data = await saveRes.json().catch(() => ({}));
        toast.error(data.message || 'Failed to save section');
        return;
      }

      const res = await api.post('/api/seller/submit', { otp: ownershipOtp.trim(), channel: submissionChannel }, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      if (res.ok) {
        toast.success('Application submitted successfully');
        setFormData((prev: any) => ({ ...prev, ownershipVerified: true }));
        setOnboardingStatus('under_compliance_review');
        setIsProfileLocked(true);
        setShowSuccessOverlay(true);
      } else {
        const data = await res.json().catch(() => ({}));
        toast.error(data.message || 'Failed to submit application');
      }
    } catch {
      toast.error('Network error');
    } finally {
      setIsLoading(false);
      setTimeout(() => {
        isSubmittingRef.current = false;
      }, 300);
    }
  };

  const handleUploadDocument = async (documentType: string, file: File) => {
    if (isProfileLocked && currentSection !== 'documents' && !isHerShg) return;

    // File validation: PDF, JPG, JPEG, PNG <= 10MB
    const allowedExtensions = ['pdf', 'jpg', 'jpeg', 'png'];
    const fileExt = file.name.split('.').pop()?.toLowerCase() || '';
    if (!allowedExtensions.includes(fileExt)) {
      toast.error('Only PDF, JPG, JPEG, and PNG files are allowed.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('File size must be less than 10MB.');
      return;
    }

    setIsUploadingMap(prev => ({ ...prev, [documentType]: true }));
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('documentType', documentType);

      const res = await api.fetch('/api/onboarding/upload-document', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${localStorage.getItem('token') || ''}`
        },
        body: fd
      });

      const data = await res.json();
      if (res.ok) {
        toast.success('Document uploaded successfully.');
        const docObj = data.document || data.data?.document;
        const assetObj = data.asset || data.data?.asset;
        if (docObj && assetObj) {
          setSellerDocuments(current => {
            const currentArray = Array.isArray(current) ? current : [];
            return [
              ...currentArray.filter((doc: any) => doc.documentType !== documentType),
              { ...docObj, fileAsset: assetObj }
            ];
          });
        }
        await fetchProfile();
      } else {
        toast.error(data.message || 'Failed to upload document.');
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to upload document due to a network error.');
    } finally {
      setIsUploadingMap(prev => ({ ...prev, [documentType]: false }));
    }
  };

  const handleViewDocument = async (fileAsset: any, label: string) => {
    try {
      await openFileAsset(fileAsset, label);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to open document');
    }
  };

  const handleAddOffice = async (officeDataArg?: any) => {
    if (isProfileLocked) {
      toast.info(lockToastText);
      return;
    }

    const validation = validateOfficeForm();
    setOfficeErrors(validation.errors);
    if (!validation.isValid) {
      toast.error("Please fix the office address details.");
      return;
    }

    const fullAddress = [officeForm.flat, officeForm.premises, officeForm.road, officeForm.area, `Contact: ${officeForm.contact}`].filter(Boolean).join(', ');
    const officeData = {
      name: officeForm.name,
      type: officeForm.type,
      pincode: officeForm.pincode,
      state: officeForm.state,
      city: officeForm.city,
      address: fullAddress,
      contactNumber: officeForm.contact,
      isMandatory: officeForm.type === 'Registered'
    };

    setIsLoading(true);
    try {
      if (editingOfficeId) {
        const res = await api.put(`/api/seller/profile/offices/${editingOfficeId}`, officeData, {
          headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
        });
        if (res.ok) {
          const data = await res.json();
          setFormData((prev: any) => ({
            ...prev,
            offices: prev.offices.map((o: any) => o.id === editingOfficeId ? data.office : o)
          }));
          toast.success('Office updated');
          setEditingOfficeId(null);
          setOfficeTab('manage');
          resetOfficeForm();
        }
      } else {
        const res = await api.post('/api/seller/profile/offices', officeData, {
          headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
        });
        if (res.ok) {
          const data = await res.json();
          setFormData((prev: any) => ({ ...prev, offices: [...prev.offices, data.office] }));
          toast.success('Office added');
          setOfficeTab('manage');
          resetOfficeForm();
        }
      }
    } catch (err) {
      toast.error(editingOfficeId ? 'Error updating office' : 'Error adding office');
    } finally {
      setIsLoading(false);
      setTimeout(() => {
        isSubmittingRef.current = false;
      }, 300);
    }
  };

  const handleEditOffice = (office: any) => {
    setEditingOfficeId(office.id);
    const parts = office.address.split(', ');
    setOfficeForm({
      name: office.name,
      type: office.type,
      pincode: office.pincode,
      state: office.state,
      city: office.city,
      flat: parts[0] || '',
      premises: parts[1] || '',
      road: parts[2] || '',
      area: parts[3] || '',
      contact: office.contactNumber || (parts[4]?.replace('Contact: ', '') || '')
    });
    setOfficeErrors({});
    setOfficeTab('add');
  };

  const resetOfficeForm = () => {
    const org = cachedMe?.user?.organization || {};
    const regDetails = cachedMe?.user?.registrationDetails || {};
    const gstDetails = regDetails.gstDetails || {};
    setOfficeForm({
      name: org.organizationName || regDetails.businessName || '',
      type: 'Registered',
      pincode: org.pincode || gstDetails.pincode || '',
      state: org.state || gstDetails.state || regDetails.state || 'ODISHA',
      city: org.city || gstDetails.city || regDetails.district || 'Jharsuguda',
      flat: org.addressLine1 || gstDetails.address || '',
      premises: '',
      road: '',
      area: '',
      contact: cachedMe?.user?.mobile || ''
    });
    setOfficeErrors({});
    setEditingOfficeId(null);
  };

  const handleDeleteOffice = async (id: number) => {
    if (isProfileLocked) {
      toast.info(lockToastText);
      return;
    }
    try {
      await api.delete(`/api/seller/profile/offices/${id}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      setFormData((prev: any) => {
        const nextOffices = prev.offices.filter((o: any) => o.id !== id);
        if (nextOffices.length === 0) {
          setSavedSections(curr => curr.filter(s => s !== 'offices'));
        }
        return { ...prev, offices: nextOffices };
      });
      toast.success('Office deleted');
    } catch (err) {
      toast.error('Error deleting office');
    }
  };

  const verifyAndContinue = async () => {
    const panRegex = /^[A-Z]{3}[ABCFGHLJPT][A-Z]\d{4}[A-Z]$/;
    const errors: Record<string, string> = {};
    if (!formData.pan || !panRegex.test(formData.pan.toUpperCase())) {
      errors.pan = 'Please enter a valid 10-character government PAN (e.g. ABCDE1234F)';
    }
    if (!formData.dateAsInPan) {
      errors.dateAsInPan = 'Please select Date (As in PAN) before verification';
    }
    const panNameError = validatePersonName(formData.nameAsInPan, 'Name as in PAN');
    if (panNameError) errors.nameAsInPan = panNameError;
    if (Object.keys(errors).length > 0) {
      setPanErrors(errors);
      toast.error('Please fix validation errors in the PAN section.');
      return;
    }
    setPanErrors({});
    setIsLoading(true);
    try {
      // Simulate verification API call
      await new Promise(resolve => setTimeout(resolve, 1000));

      const updatedFormData = {
        ...formData,
        nameAsInPan: formData.nameAsInPan || formData.businessName || "FETCHED NAME FROM PAN",
        panVerified: true
      };

      setFormData(updatedFormData);
      toast.success('PAN details autofetched and verified');

      // Save section immediately
      let dataToSave = { ...updatedFormData, _completedSection: 'pan' };
      const res = await api.post('/api/seller/register', dataToSave, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      if (res.ok) {
        toast.success('Section saved successfully');
        setSavedSections(prev => Array.from(new Set([...prev, 'pan'])));
        setCurrentSection('details');
        // Update URL
        const params = new URLSearchParams(window.location.search);
        params.set('section', 'details');
        window.history.pushState(null, '', `?${params.toString()}`);
      } else {
        const data = await res.json().catch(() => null);
        toast.error(data?.message || 'Failed to save section');
      }
    } catch (err) {
      toast.error('PAN verification or saving failed');
    } finally {
      setIsLoading(false);
      setTimeout(() => {
        isSubmittingRef.current = false;
      }, 300);
    }
  };

  const handleEditBank = (bank: any) => {
    setEditingBankId(bank.id);
    const accNum = bank.accountNumberMasked || bank.accountNumber || '';
    setNewBank({
      ifsc: bank.ifsc,
      bankName: bank.bankName,
      bankAddress: bank.bankAddress || '',
      holderName: bank.holderName || '',
      accountNumber: accNum,
      confirmAccountNumber: accNum,
      isPrimary: bank.isPrimary
    });
    setBankTab('add');
    setBankErrors({});
  };

  const handleAddBank = async (bankData: any) => {
    if (isProfileLocked && normalizeList(formData.bankAccounts).length > 0) {
      toast.info(lockToastText);
      return;
    }
    setIsLoading(true);
    try {
      if (editingBankId) {
        const res = await api.put(`/api/seller/profile/bank/${editingBankId}`, bankData, {
          headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
        });
        if (res.ok) {
          const data = await res.json();
          setFormData((prev: any) => ({
            ...prev,
            bankAccounts: normalizeList(data.bankAccounts)
          }));
          setNewBank({
            ifsc: '',
            bankName: '',
            bankAddress: '',
            holderName: '',
            accountNumber: '',
            confirmAccountNumber: '',
            isPrimary: false
          });
          setBankErrors({});
          setEditingBankId(null);
          setBankTab('manage');
          toast.success('Bank account updated');
        } else {
          const data = await res.json();
          toast.error(data.message || 'Error updating bank account');
        }
      } else {
        const res = await api.post('/api/seller/profile/bank', bankData, {
          headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
        });
        if (res.ok) {
          const data = await res.json();
          setFormData((prev: any) => ({
            ...prev,
            bankAccounts: normalizeList(data.bankAccounts)
          }));
          setNewBank({
            ifsc: '',
            bankName: '',
            bankAddress: '',
            holderName: '',
            accountNumber: '',
            confirmAccountNumber: '',
            isPrimary: false
          });
          setBankErrors({});
          setBankTab('manage');
          toast.success('Bank account added');
        } else {
          const data = await res.json();
          toast.error(data.message || 'Error adding bank account');
        }
      }
    } catch (err) {
      toast.error(editingBankId ? 'Error updating bank account' : 'Error adding bank account');
    } finally {
      setIsLoading(false);
      setTimeout(() => {
        isSubmittingRef.current = false;
      }, 300);
    }
  };

  const handleDeleteBank = async (id: number) => {
    if (isProfileLocked) {
      toast.info(lockToastText);
      return;
    }
    try {
      const res = await api.delete(`/api/seller/profile/bank/${id}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      if (res.ok) {
        const data = await res.json();
        setFormData((prev: any) => {
          const nextBanks = normalizeList(data.bankAccounts).length > 0 ? normalizeList(data.bankAccounts) : normalizeList(prev.bankAccounts).filter((bank: any) => bank.id !== id);
          if (nextBanks.length === 0) {
            setSavedSections(curr => curr.filter(s => s !== 'bank'));
          }
          return {
            ...prev,
            bankAccounts: nextBanks
          };
        });
        toast.success('Bank account deleted');
      } else {
        const data = await res.json();
        toast.error(data.message || 'Error deleting bank account');
      }
    } catch (err) {
      toast.error('Error deleting bank account');
    }
  };

  const normalizeSpaces = (value: string) => value.replace(/\s+/g, ' ').trim();

  const validateBankForm = (candidate = newBank) => {
    const bankAccounts = normalizeList(formData.bankAccounts);
    const values = {
      ifsc: candidate.ifsc.trim().toUpperCase(),
      bankName: normalizeSpaces(candidate.bankName),
      bankAddress: normalizeSpaces(candidate.bankAddress),
      holderName: normalizeSpaces(candidate.holderName),
      accountNumber: candidate.accountNumber.trim(),
      confirmAccountNumber: candidate.confirmAccountNumber.trim(),
      isPrimary: candidate.isPrimary
    };
    const errors: Record<string, string> = {};
    const ifscRegex = /^[A-Z]{4}0[A-Z0-9]{6}$/;
    const bankNameRegex = /^[A-Za-z0-9 .,&()/-]+$/;
    const accountRegex = /^\d{9,18}$/;

    if (!values.ifsc) errors.ifsc = 'IFSC code is required.';
    else if (!ifscRegex.test(values.ifsc)) errors.ifsc = 'Enter a valid 11-character IFSC, e.g. SBIN0001234.';

    if (!values.bankName) errors.bankName = 'Bank name is required.';
    else if (values.bankName.length < 2) errors.bankName = 'Bank name must be at least 2 characters.';
    else if (values.bankName.length > 100) errors.bankName = 'Bank name cannot exceed 100 characters.';
    else if (!bankNameRegex.test(values.bankName)) errors.bankName = 'Bank name contains invalid characters.';

    if (!values.bankAddress) errors.bankAddress = 'Bank address is required.';
    else if (values.bankAddress.length < 10) errors.bankAddress = 'Bank address must be at least 10 characters.';
    else if (values.bankAddress.length > 250) errors.bankAddress = 'Bank address cannot exceed 250 characters.';

    const holderNameError = validatePersonName(values.holderName, 'Account holder name');
    if (holderNameError) errors.holderName = holderNameError;

    const isMaskedAccount = /^\*+\d+$/.test(values.accountNumber);
    if (!values.accountNumber) errors.accountNumber = 'Bank account number is required.';
    else if (!isMaskedAccount && !accountRegex.test(values.accountNumber)) errors.accountNumber = 'Account number must be 9 to 18 digits only.';

    if (!values.confirmAccountNumber) errors.confirmAccountNumber = 'Please confirm the account number.';
    else if (values.accountNumber !== values.confirmAccountNumber) errors.confirmAccountNumber = 'Account numbers do not match.';

    const isDuplicate = bankAccounts.some((bank: any) =>
      bank.id !== editingBankId &&
      (String(bank.accountNumber) === values.accountNumber || String(bank.accountNumberMasked) === values.accountNumber) &&
      String(bank.ifsc).toUpperCase() === values.ifsc
    );
    if (isDuplicate) errors.accountNumber = 'This bank account is already added.';

    if (bankAccounts.length === 0 && !values.isPrimary) {
      errors.isPrimary = 'The first bank account must be marked as primary.';
    }

    return { values, errors, isValid: Object.keys(errors).length === 0 };
  };

  const updateNewBank = (field: keyof typeof newBank, value: string | boolean) => {
    const next = { ...newBank, [field]: value };
    setNewBank(next);
    setBankErrors(validateBankForm(next).errors);
  };

  const handleIfscBlur = async () => {
    const ifsc = newBank.ifsc.trim().toUpperCase();
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) return;
    try {
      const res = await fetch(`https://ifsc.razorpay.com/${ifsc}`);
      if (!res.ok) return;
      const data = await res.json();
      const next = {
        ...newBank,
        ifsc,
        bankName: data.BANK || newBank.bankName,
        bankAddress: [data.BRANCH, data.ADDRESS, data.CITY, data.STATE].filter(Boolean).join(', ').slice(0, 250) || newBank.bankAddress
      };
      setNewBank(next);
      setBankErrors(validateBankForm(next).errors);
    } catch {
      // IFSC lookup is a convenience only; manual entry remains available.
    }
  };

  const bankValidation = validateBankForm({
    ...newBank,
    isPrimary: normalizeList(formData.bankAccounts).length === 0 ? true : newBank.isPrimary
  });

  const calculateCompletion = () => {
    const isSaved = (section: string) => savedSections.includes(section);
    let completed = 0;
    if (formData.panVerified || isSaved('pan')) completed += 1;
    if ((formData.businessName && formData.dateOfIncorporation) || isSaved('details')) completed += 1;
    if (isSaved('additional')) completed += 1;
    if (normalizeList(formData.offices).length > 0 || isSaved('offices')) completed += 1;
    if (normalizeList(formData.bankAccounts).length > 0 || isSaved('bank')) completed += 1;
    if (areAllDocumentsUploaded() || isSaved('documents')) completed += 1;
    return Math.round((completed / 6) * 100);
  };

  const getSectionStatus = () => {
    const status: any = {};
    const isSaved = (section: string) => savedSections.includes(section);
    status.pan = formData.panVerified || isSaved('pan') ? 'completed' : 'pending';
    status.details = (formData.businessName && formData.dateOfIncorporation && formData.detailsUpdated) || isSaved('details') ? 'completed' : 'pending';
    status.additional = isSaved('additional') ? 'completed' : 'pending';
    status.offices = normalizeList(formData.offices).length > 0 || isSaved('offices') ? 'completed' : 'pending';
    status.bank = normalizeList(formData.bankAccounts).length > 0 || isSaved('bank') ? 'completed' : 'pending';
    status.documents = areAllDocumentsUploaded() || isSaved('documents') ? 'completed' : 'pending';
    return status;
  };

  const warnings: string[] = [];
  if (!formData.panVerified) warnings.push("Kindly verify Business PAN");
  if (formData.offices.length === 0) warnings.push("Registered Address details missing");
  if (!areAllDocumentsUploaded()) warnings.push("Please upload all required onboarding documents");

  const bankAccountsCount = normalizeList(formData.bankAccounts).length;
  const canCaptureMissingBankAfterApproval = isProfileLocked && currentSection === 'bank' && bankAccountsCount === 0;
  const shouldDisableProfileFields = isProfileLocked && !isAccountSettings && !canCaptureMissingBankAfterApproval;

  const officeColumns: ColumnDef<any>[] = useMemo(() => [
    {
      key: 'name',
      header: 'Office',
      width: 'w-1/4',
      sortable: true,
      sortKey: 'name',
      cell: (office: any) => (
        <div className="text-slate-600 break-words">
          <div className="font-semibold text-slate-800">{office.name}</div>
          <span className="inline-flex items-center px-2 py-0.5 mt-1 rounded text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
            {office.type || 'Registered'}
          </span>
        </div>
      )
    },
    {
      key: 'address',
      header: 'Address',
      width: 'w-1/2',
      sortable: true,
      sortKey: 'address',
      cell: (office: any) => (
        <div className="text-slate-600 whitespace-normal break-words leading-relaxed">
          {office.address}, {office.city}, {office.state} - {office.pincode}
        </div>
      )
    },
    {
      key: 'action',
      header: 'ACTION',
      align: 'right',
      cell: (office: any) => (
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => handleEditOffice(office)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#12335f] bg-[#12335f]/5 hover:bg-[#12335f]/10 rounded-md transition focus-visible:ring-2 focus-visible:ring-[#12335f]"
          >
            <Pencil className="h-3 w-3" />
            <span>Edit</span>
          </button>
          <button
            type="button"
            onClick={() => handleDeleteOffice(office.id)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-md transition focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <Trash2 className="h-3 w-3" />
            <span>Delete</span>
          </button>
        </div>
      )
    }
  ], []);

  const bankColumns: ColumnDef<any>[] = useMemo(() => [
    {
      key: 'ifsc',
      header: 'IFSC',
      sortable: true,
      sortKey: 'ifsc',
      cell: (bank: any) => <span className="font-mono font-medium text-slate-700">{bank.ifsc}</span>
    },
    {
      key: 'bankName',
      header: 'Bank Name',
      sortable: true,
      sortKey: 'bankName',
      cell: (bank: any) => <span className="break-words max-w-[150px]">{bank.bankName}</span>
    },
    {
      key: 'accountNumber',
      header: 'Bank Account Number',
      sortable: true,
      sortKey: 'accountNumber',
      cell: (bank: any) => <MaskedDataDisplay value={bankAccountDisplay(bank)} type="bankAccount" className="break-all font-mono" />
    },
    {
      key: 'holderName',
      header: 'Account Holder',
      sortable: true,
      sortKey: 'holderName',
      cell: (bank: any) => <span className="break-words max-w-[150px]">{bank.holderName || '-'}</span>
    },
    {
      key: 'primary',
      header: 'Primary',
      sortable: true,
      sortKey: 'primary',
      cell: (bank: any) => (
        <span className={bank.isPrimary ? "font-bold text-emerald-700" : "text-slate-500"}>
          {bank.isPrimary ? 'Yes' : 'No'}
        </span>
      )
    },
    {
      key: 'action',
      header: 'ACTION',
      align: 'right',
      cell: (bank: any) => (
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => handleEditBank(bank)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#12335f] bg-[#12335f]/5 hover:bg-[#12335f]/10 rounded-md transition focus-visible:ring-2 focus-visible:ring-[#12335f]"
          >
            <Pencil className="h-3 w-3" />
            <span>Edit</span>
          </button>
          <button
            type="button"
            onClick={() => handleDeleteBank(bank.id)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-md transition focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <Trash2 className="h-3 w-3" />
            <span>Delete</span>
          </button>
        </div>
      )
    }
  ], []);

  if (isFetching) return <div className="flex h-screen items-center justify-center font-black  text-[#12335f] animate-pulse">Loading profile...</div>;

  return (
    <div className="flex flex-col md:flex-row bg-gray-50 min-h-screen">
      <GeMSellerSidebar
        currentSection={currentSection}
        onSectionChange={handleSectionChange}
        sectionStatus={getSectionStatus()}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        isShg={isHerShg}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <GeMProfileHeader
          companyName={formData.businessName}
          completionPercentage={calculateCompletion()}
          warnings={warnings}
          onMenuClick={() => setIsSidebarOpen(true)}
          isShg={isHerShg}
        />

        <div className="p-3 sm:p-4 max-w-4xl mx-auto w-full">
          {user?.adminFeedback && (
            <div className="mb-4 rounded-xl border border-amber-200/90 bg-amber-50/90 p-4 shadow-sm animate-in fade-in duration-200">
              <div className="flex items-center gap-2 text-amber-900">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" />
                <h4 className="text-xs font-bold uppercase tracking-wider">
                  Registration Scrutiny Desk Remark / Feedback
                </h4>
              </div>
              <p className="mt-1.5 text-xs font-medium text-slate-800 leading-relaxed pl-6">
                {user.adminFeedback}
              </p>
            </div>
          )}

          <Card className="rounded-2xl border border-gray-200/80 bg-white shadow-sm overflow-hidden">
            <div className="border-b border-gray-100 bg-gray-50/50 px-5 py-3">
              <h3 className="text-base font-bold uppercase tracking-tight text-gray-800">
                {currentSection.replace(/([A-Z])/g, ' $1').toUpperCase()}
              </h3>
              {isProfileLocked && (
                <p className="mt-3 inline-flex rounded-full border border-emerald-100 bg-emerald-50 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-emerald-700">
                  {lockBadgeText}
                </p>
              )}
            </div>

            {isAccountSettings && (
              <div className="border-b border-gray-100 bg-white p-3 sm:p-4">
                <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                  {ACCOUNT_SETTINGS_ITEMS.map(item => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSectionChange(item.id)}
                      className={cn(
                        "min-h-10 rounded-xl border px-3.5 py-2 text-left text-xs font-black uppercase tracking-wide transition-colors sm:text-center",
                        currentSection === item.id
                          ? "border-[#12335f] bg-[#12335f] text-white shadow-sm"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                      )}
                    >
                      {item.id === 'sellerProfile' ? (isHerShg ? 'SHG Profile' : 'Seller Profile') : item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <CardContent className="p-4 sm:p-5 w-full min-w-0">
              {showSuccessOverlay && !isAccountSettings ? (
                <div className="py-12 flex flex-col items-center justify-center text-center animate-in zoom-in-95 duration-500 min-w-0 w-full">
                  <div className="h-24 w-24 bg-emerald-100 rounded-full flex items-center justify-center mb-6 shadow-inner border-4 border-white shadow-emerald-100">
                    <CheckCircle2 className="h-12 w-12 text-emerald-600" />
                  </div>
                  <h2 className="text-2xl font-bold text-slate-900">Application Submitted Successfully</h2>
                  <p className="mt-3 text-slate-500 max-w-md mx-auto text-sm font-medium">
                    {isApprovedProfile
                      ? 'Your business profile has been approved for procurement access. The approved profile is locked to preserve the verified record.'
                      : 'Your business profile has been securely submitted to our compliance team for review. It is locked during review and you will be notified via email once verification is complete.'}
                  </p>

                  <div className="mt-8 p-4 bg-slate-50 border border-slate-100 rounded-xl text-left max-w-md w-full mx-auto">
                    <div className="flex items-start gap-2.5 sm:gap-3">
                      <Info className="h-5 w-5 text-[#12335f] mt-0.5 shrink-0" />
                      <div>
                        <p className="text-sm font-bold text-slate-900">Review Period Notice</p>
                        <p className="text-xs font-medium text-[#12335f] mt-1">Standard processing time is 3-5 business days. You cannot modify your registration data during this period.</p>
                      </div>
                    </div>
                  </div>

                  <Button onClick={() => setShowSuccessOverlay(false)} className="mt-10 bg-[#12335f] hover:bg-[#0b2342] text-white px-8 font-bold tracking-wide rounded-lg uppercase text-xs h-10">
                    Review Submission Data
                  </Button>
                </div>
              ) : (
                <fieldset disabled={shouldDisableProfileFields} className={`min-w-0 w-full ${shouldDisableProfileFields ? 'opacity-70' : ''}`}>
                  {currentSection === 'pan' && (
                    <div className="space-y-4 animate-in fade-in duration-300 min-w-0 w-full">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <Input
                          label="Business / Organisation Type"
                          name="organizationType"
                          value={formData.organizationType}
                          disabled
                          className="bg-slate-50 border-slate-200"
                        />
                        <Input label="Business PAN Number" name="pan" value={formData.pan} onChange={handleChange} placeholder="ABCDE1234F" maxLength={10} required error={panErrors.pan} />
                        <Input label="Name (As in PAN)" name="nameAsInPan" value={formData.nameAsInPan} onChange={handleChange} placeholder="Autofetched from PAN" required error={panErrors.nameAsInPan} />
                        <DateTimePicker
                          label="Date (As in PAN)"
                          name="dateAsInPan"
                          mode="date"
                          size="lg"
                          max={new Date().toISOString().split('T')[0]}
                          value={formData.dateAsInPan}
                          placeholder="Select date as in PAN"
                          onChange={(val) => {
                            setFormData((prev: any) => ({ ...prev, dateAsInPan: val }));
                            setPanErrors((prev: any) => {
                              const next = { ...prev };
                              delete next.dateAsInPan;
                              return next;
                            });
                          }}
                          required
                          error={panErrors.dateAsInPan}
                        />
                      </div>
                      <div className="flex justify-end gap-2.5 sm:gap-3 pt-4">
                        <Button onClick={verifyAndContinue} disabled={isLoading} isLoading={isLoading} loadingText="Verifying..." className="bg-[#12335f] hover:bg-slate-800 rounded-xl px-8 h-12 font-black uppercase text-xs tracking-widest text-white shadow-lg shadow-blue-100">
                          Verify & Continue
                        </Button>
                      </div>
                    </div>
                  )}

                  {currentSection === 'details' && (
                    <div className="space-y-6 animate-in fade-in duration-300 min-w-0 w-full">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <Input
                          label="Business / Organisation Name"
                          name="businessName"
                          value={formData.businessName}
                          disabled
                          required
                          className="bg-slate-50 border-slate-200"
                        />
                        <DateTimePicker
                          label="Date of Incorporation"
                          name="dateOfIncorporation"
                          mode="date"
                          size="lg"
                          max={new Date().toISOString().split('T')[0]}
                          value={formData.dateOfIncorporation}
                          placeholder="Select date of incorporation"
                          onChange={(val) => {
                            setFormData((prev: any) => ({ ...prev, dateOfIncorporation: val }));
                            setDetailsErrors((prev: any) => {
                              const next = { ...prev };
                              delete next.dateOfIncorporation;
                              return next;
                            });
                          }}
                          required
                          error={detailsErrors.dateOfIncorporation}
                        />
                        <Input
                          label="Registered Mobile Number"
                          name="mobile"
                          value={formData.mobile}
                          onChange={(event) => {
                            const val = event.target.value.replace(/\D/g, '').slice(0, 10);
                            setFormData((prev: any) => ({ ...prev, mobile: val }));
                            setDetailsErrors((prev: any) => {
                              const next = { ...prev };
                              delete next.mobile;
                              return next;
                            });
                          }}
                          placeholder="Enter registered mobile number"
                          required
                          maxLength={10}
                          error={detailsErrors.mobile}
                        />
                      </div>
                      <div className="flex justify-end gap-2.5 sm:gap-3 pt-2">
                        <Button onClick={() => handleSaveSection('additional')} isLoading={isLoading} loadingText="Saving..." className="bg-[#12335f] hover:bg-slate-800 rounded px-6 h-9 font-bold uppercase text-xs tracking-wide text-white">
                          Save & Continue
                        </Button>
                      </div>
                    </div>
                  )}

                  {currentSection === 'additional' && (
                    <div className="space-y-8 animate-in fade-in duration-300 min-w-0 w-full">
                      {/* Jharsuguda MSME Identification */}
                      <div className="p-4 bg-blue-50/70 border border-blue-200/80 rounded-2xl">
                        <div className="flex items-start gap-2.5 sm:gap-3 mb-3">
                          <span className="w-7 h-7 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 shadow-sm">JD</span>
                          <div>
                            <h4 className="text-sm font-bold text-blue-900">Jharsuguda District MSME Identification</h4>
                            <p className="text-[11px] text-blue-700 mt-0.5">
                              This helps us uniquely identify and promote MSMEs from Jharsuguda District on the marketplace. Local MSMEs get priority listing and additional benefits.
                            </p>
                          </div>
                        </div>
                        <div className={`flex items-center justify-between p-3.5 bg-white rounded-xl border font-medium text-gray-700 transition-colors ${additionalErrors['isJharsugudaMsme'] ? 'border-red-400' : 'border-blue-200/80'}`}>
                          <span className="text-sm">Is your business registered / operating in <strong>Jharsuguda District</strong>, Odisha?</span>
                          <div className="flex gap-4 shrink-0 ml-3">
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="radio"
                                name="isJharsugudaMsme"
                                checked={formData['isJharsugudaMsme'] === true}
                                onChange={() => setFormData((prev: any) => ({ ...prev, isJharsugudaMsme: true }))}
                                className="accent-blue-600 h-4 w-4"
                              />
                              <span className="text-xs uppercase font-semibold text-green-700">Yes</span>
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="radio"
                                name="isJharsugudaMsme"
                                checked={formData['isJharsugudaMsme'] === false}
                                onChange={() => setFormData((prev: any) => ({ ...prev, isJharsugudaMsme: false }))}
                                className="accent-blue-600 h-4 w-4"
                              />
                              <span className="text-xs uppercase font-semibold text-slate-500">No</span>
                            </label>
                          </div>
                        </div>
                      </div>

                      {[
                        { label: 'Are you registered with DPIIT as Startup?', name: 'isStartup' },
                      ].map(item => (
                        <div key={item.name} className="space-y-2">
                          <div className={`flex items-center justify-between p-3.5 bg-gray-50/80 rounded-xl border font-medium text-gray-700 transition-colors ${additionalErrors[item.name] ? 'border-red-400 bg-red-50/20' : 'border-gray-200/60'}`}>
                            <span className="text-sm">{item.label} <span className="text-red-500 font-bold">*</span></span>
                            <div className="flex gap-4">
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="radio"
                                  name={item.name}
                                  checked={formData[item.name] === true}
                                  onChange={() => {
                                    setFormData((prev: any) => ({ ...prev, [item.name]: true }));
                                    setAdditionalErrors(prev => {
                                      const next = { ...prev };
                                      delete next[item.name];
                                      return next;
                                    });
                                  }}
                                  className="accent-[#12335f] h-4 w-4"
                                />
                                <span className="text-xs uppercase">Yes</span>
                              </label>
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="radio"
                                  name={item.name}
                                  checked={formData[item.name] === false}
                                  onChange={() => {
                                    setFormData((prev: any) => ({ ...prev, [item.name]: false }));
                                    setAdditionalErrors(prev => {
                                      const next = { ...prev };
                                      delete next[item.name];
                                      return next;
                                    });
                                  }}
                                  className="accent-[#12335f] h-4 w-4"
                                />
                                <span className="text-xs uppercase">No</span>
                              </label>
                            </div>
                          </div>
                          {additionalErrors[item.name] && (
                            <p className="text-xs font-semibold text-red-600 pl-1">{additionalErrors[item.name]}</p>
                          )}
                        </div>
                      ))}

                      {/* MSME Type */}
                      <div className="space-y-2">
                        <label htmlFor="seller-msme-type" className="block text-xs font-bold text-gray-700 mb-1">
                          MSME Type <span className="text-red-500 font-bold">*</span>
                        </label>
                        <select
                          id="seller-msme-type"
                          value={formData.msmeType || ''}
                          aria-invalid={!!additionalErrors.msmeType}
                          aria-describedby={additionalErrors.msmeType ? "seller-msme-type-err" : undefined}
                          onChange={(e) => {
                            setFormData((prev: any) => ({ ...prev, msmeType: e.target.value }));
                            setAdditionalErrors((prev: any) => {
                              const next = { ...prev };
                              delete next.msmeType;
                              return next;
                            });
                          }}
                          className={`w-full h-12 bg-white rounded-xl border text-sm px-4 shadow-sm focus:outline-none focus:ring-1 ${additionalErrors.msmeType ? 'border-red-400 focus:ring-red-500' : 'border-gray-300/80 focus:ring-[#12335f]'}`}
                        >
                          <option value="">Select MSME Type</option>
                          {MSME_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                        </select>
                        {additionalErrors.msmeType && (
                          <p id="seller-msme-type-err" role="alert" className="text-xs font-semibold text-red-600 pl-1 min-w-0 w-full sm:w-auto">{additionalErrors.msmeType}</p>
                        )}
                      </div>

                      {/* Vendor Type */}
                      <div className="space-y-2">
                        <label htmlFor="seller-vendor-type" className="block text-xs font-bold text-gray-700 mb-1">
                          Vendor Type <span className="text-red-500 font-bold">*</span>
                        </label>
                        <select
                          id="seller-vendor-type"
                          value={formData.vendorType || ''}
                          aria-invalid={!!additionalErrors.vendorType}
                          aria-describedby={additionalErrors.vendorType ? "seller-vendor-type-err" : undefined}
                          onChange={(e) => {
                            setFormData((prev: any) => ({ ...prev, vendorType: e.target.value }));
                            setAdditionalErrors((prev: any) => {
                              const next = { ...prev };
                              delete next.vendorType;
                              return next;
                            });
                          }}
                          className={`w-full h-12 bg-white rounded-xl border text-sm px-4 shadow-sm focus:outline-none focus:ring-1 ${additionalErrors.vendorType ? 'border-red-400 focus:ring-red-500' : 'border-gray-300/80 focus:ring-[#12335f]'}`}
                        >
                          <option value="">Select Vendor Type</option>
                          {VENDOR_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                        </select>
                        {additionalErrors.vendorType && (
                          <p id="seller-vendor-type-err" role="alert" className="text-xs font-semibold text-red-600 pl-1 min-w-0 w-full sm:w-auto">{additionalErrors.vendorType}</p>
                        )}
                      </div>

                      {/* Product Categories (Multi-select tag list) */}
                      <div className="space-y-2">
                        <label htmlFor="seller-product-categories" className="block text-xs font-bold text-gray-700 mb-1">
                          Product Categories <span className="text-red-500 font-bold">*</span>
                        </label>
                        <p className="text-xs text-gray-500 font-medium mb-1.5">Select the categories of products or services you provide.</p>
                        <div className="p-2.5 bg-blue-50/70 border border-blue-200/80 rounded-lg text-xs text-blue-900 mb-2">
                          <span className="font-bold text-blue-950">Fast-Track Tip:</span> Select at least 1 category to proceed, or choose to configure later. Categories can be updated anytime in Seller Settings after approval without re-verifying KYC.
                        </div>
                        <select
                          id="seller-product-categories"
                          value=""
                          onChange={(e) => {
                            const val = e.target.value;
                            if (!val) return;
                            if (val === PRODUCT_CATEGORY_OTHER) {
                              setShowCustomCategory(true);
                              return;
                            }
                            const currentCats = Array.isArray(formData.productCategories) ? formData.productCategories : [];
                            if (!currentCats.includes(val)) {
                              const nextCats = [...currentCats, val];
                              setFormData((prev: any) => ({ ...prev, productCategories: nextCats }));
                              setAdditionalErrors((prev: any) => {
                                const next = { ...prev };
                                delete next.productCategories;
                                return next;
                              });
                            }
                          }}
                          className={`w-full h-12 bg-white rounded-xl border text-sm px-4 shadow-sm focus:outline-none focus:ring-1 ${additionalErrors.productCategories ? 'border-red-400 focus:ring-red-500' : 'border-gray-300/80 focus:ring-[#12335f]'}`}
                        >
                          <option value="">{loadingCategories ? 'Loading categories...' : 'Select Categories'}</option>
                          {categoriesList
                            .filter(cat => !(Array.isArray(formData.productCategories) ? formData.productCategories : []).includes(cat.name))
                            .map(cat => <option key={cat.id || cat.name} value={cat.name}>{cat.name}</option>)}
                          <option value={PRODUCT_CATEGORY_OTHER}>Other (type your own)</option>
                        </select>

                        {showCustomCategory && (
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center mt-2 min-w-0 w-full sm:w-auto">
                            <input
                              type="text"
                              aria-label="Custom product category name"
                              value={customCategory}
                              onChange={(e) => setCustomCategory(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  addCustomCategory();
                                }
                              }}
                              placeholder="Type your category and press Add"
                              className="flex-1 h-11 bg-white rounded-xl border border-gray-300/80 text-sm px-4 shadow-sm focus:outline-none focus:ring-1 focus:ring-[#12335f]"
                              autoFocus
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={addCustomCategory}
                                className="h-11 px-4 rounded bg-[#12335f] text-white text-xs font-bold uppercase tracking-wide hover:bg-slate-800"
                              >
                                Add
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setCustomCategory('');
                                  setShowCustomCategory(false);
                                }}
                                className="h-11 px-4 rounded border border-gray-300 text-slate-600 text-xs font-bold uppercase tracking-wide hover:bg-gray-50"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}

                        {additionalErrors.productCategories && (
                          <p className="text-xs font-semibold text-red-600 pl-1">{additionalErrors.productCategories}</p>
                        )}

                        {Array.isArray(formData.productCategories) && formData.productCategories.length > 0 && (
                          <div className="flex flex-wrap gap-2 mt-2">
                            {formData.productCategories.map((cat: string) => (
                              <span key={cat} className="inline-flex items-center gap-1 bg-blue-50 text-blue-700 border border-blue-200/50 rounded-full px-3 py-1 text-xs font-bold uppercase">
                                {cat}
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextCats = formData.productCategories.filter((c: string) => c !== cat);
                                    setFormData((prev: any) => ({ ...prev, productCategories: nextCats }));
                                  }}
                                  className="hover:text-blue-900 focus:outline-none ml-1"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Deferral Option Checkbox */}
                        <div className="pt-2">
                          <label htmlFor="defer-seller-categories" className="flex items-start gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                            <input
                              id="defer-seller-categories"
                              type="checkbox"
                              checked={Boolean(formData.categoriesDeferred)}
                              onChange={e => {
                                setFormData((prev: any) => ({
                                  ...prev,
                                  categoriesDeferred: e.target.checked
                                }));
                                if (e.target.checked) {
                                  setAdditionalErrors((prev: any) => {
                                    const next = { ...prev };
                                    delete next.productCategories;
                                    return next;
                                  });
                                }
                              }}
                              disabled={isProfileLocked}
                              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#12335f] focus:ring-[#12335f]/20"
                            />
                            <span className="leading-tight text-slate-600">
                              I will configure my full product catalog categories later from Seller Settings
                            </span>
                          </label>
                        </div>
                      </div>

                      {/* Registration Type (Multi-select Checkboxes) */}
                      <div className="space-y-3">
                        <label className="block text-xs font-bold text-gray-700">Registration Type / Certifications</label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 bg-gray-50 p-4 rounded-lg border border-gray-100">
                          {REGISTRATION_TYPES.map((reg) => {
                            const isChecked = Array.isArray(formData.registrationTypes) && formData.registrationTypes.includes(reg.value);
                            return (
                              <label key={reg.value} className="flex items-center gap-2.5 sm:gap-3 cursor-pointer select-none py-1">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={(e) => {
                                    const currentTypes = Array.isArray(formData.registrationTypes) ? formData.registrationTypes : [];
                                    let nextTypes;
                                    if (e.target.checked) {
                                      nextTypes = [...currentTypes, reg.value];
                                    } else {
                                      nextTypes = currentTypes.filter(t => t !== reg.value);
                                    }
                                    setFormData((prev: any) => ({ ...prev, registrationTypes: nextTypes }));
                                  }}
                                  className="accent-[#12335f] h-4 w-4 rounded border-gray-300"
                                />
                                <span className="text-sm text-gray-700 font-medium">{reg.label}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex justify-end pt-2">
                        <Button onClick={() => handleSaveSection('offices')} isLoading={isLoading} loadingText="Saving..." className="bg-gray-900 text-white rounded px-6 h-9 font-bold uppercase text-xs tracking-wide">
                          Save & Continue
                        </Button>
                      </div>
                    </div>
                  )}

                  {currentSection === 'offices' && (
                    <div className="space-y-4 animate-in fade-in duration-300 min-w-0 w-full">
                      <p className="text-sm text-gray-600">You can add multiple office locations as per their function/type for your Business</p>

                      <div className="flex border-b border-gray-200 gap-6">
                        <button
                          type="button"
                          onClick={() => { setOfficeTab('manage'); setEditingOfficeId(null); }}
                          className={`pb-3 text-sm font-semibold transition border-b-2 flex items-center gap-2 ${
                            officeTab === 'manage'
                              ? 'text-[#12335f] border-[#12335f]'
                              : 'text-gray-500 border-transparent hover:text-gray-800'
                          }`}
                        >
                          <Building2 className="h-4 w-4" />
                          <span>Manage Offices</span>
                          {formData.offices.length > 0 && (
                            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 font-bold text-slate-700">
                              {formData.offices.length}
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => { setOfficeTab('add'); if (!editingOfficeId) resetOfficeForm(); }}
                          className={`pb-3 text-sm font-semibold transition border-b-2 flex items-center gap-2 ${
                            officeTab === 'add'
                              ? 'text-[#12335f] border-[#12335f]'
                              : 'text-gray-500 border-transparent hover:text-gray-800'
                          }`}
                        >
                          <Plus className="h-4 w-4" />
                          <span>{editingOfficeId ? 'Edit Office' : 'Add New Office'}</span>
                        </button>
                      </div>

                      {officeTab === 'manage' && (
                        <div className="pt-4 space-y-6 animate-in fade-in min-w-0 w-full">
                          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50/80 border border-amber-200 text-amber-800 text-xs sm:text-sm">
                            <Info className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                            <span>You need to update your GSTIN for getting orders above ₹40 Lakhs.</span>
                          </div>

                          <div className="space-y-3 w-full">
                            <DataTable
                              data={[...formData.offices].sort((a: any, b: any) => String(officeSortKey === 'address' ? a.address : officeSortKey === 'gst' ? a.gstNumber || '' : a.name || '').localeCompare(String(officeSortKey === 'address' ? b.address : officeSortKey === 'gst' ? b.gstNumber || '' : b.name || '')))}
                              columns={officeColumns}
                              keyExtractor={(office: any, idx) => office.id || idx}
                              showSrNo={true}
                              srNoHeader="Sr. No."
                              srNoWidth="w-16"
                              minWidth="min-w-[700px] w-full"
                              sortKey={officeSortKey}
                              sortDirection="asc"
                              onSort={(field) => setOfficeSortKey(field as any)}
                              emptyTitle="No offices added."
                              emptyDescription="Add your office locations for order fulfillment."
                            />
                            {formData.offices.length > 0 && (
                              <div className="flex flex-col sm:flex-row justify-between items-center gap-2.5 px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl">
                                <span className="text-xs sm:text-sm text-gray-600 text-center sm:text-left font-medium">
                                  {formData.offices.length} of {formData.offices.length} Office Location{formData.offices.length > 1 ? 's' : ''} displayed.
                                </span>
                                <button
                                  type="button"
                                  onClick={() => { setOfficeTab('add'); resetOfficeForm(); }}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-[#12335f] bg-white border border-slate-300 hover:bg-slate-50 transition shadow-xs"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  <span>Add New Office</span>
                                </button>
                              </div>
                            )}
                          </div>
                          <div className="flex justify-end pt-4">
                            <Button onClick={() => {
                              if (normalizeList(formData.offices).length === 0) {
                                toast.error("Please add at least one office location.");
                                return;
                              }
                              handleSaveSection('bank');
                            }} isLoading={isLoading} loadingText="Saving..." className="bg-[#12335f] hover:bg-slate-800 text-white rounded px-6 h-9 font-bold uppercase text-xs tracking-wide">
                              Save & Next
                            </Button>
                          </div>
                        </div>
                      )}

                      {officeTab === 'add' && (
                        <div className="pt-4 space-y-6 animate-in fade-in">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                            <div>
                              <label htmlFor="office-name" className="block text-xs font-bold text-gray-700 mb-1">Office Name <span className="text-red-500 font-bold">*</span></label>
                              <input
                                id="office-name"
                                value={officeForm.name}
                                onChange={(e) => updateOfficeForm('name', e.target.value)}
                                placeholder="Enter Office Name"
                                aria-invalid={!!officeErrors.name}
                                aria-describedby={officeErrors.name ? "office-name-err" : undefined}
                                className={`w-full h-12 px-4 rounded border text-sm focus:outline-none focus:ring-1 bg-white ${officeErrors.name ? 'border-red-400 focus:ring-red-500' : 'border-gray-300 focus:ring-[#12335f]'}`}
                              />
                              {officeErrors.name && <p id="office-name-err" role="alert" className="mt-1 text-xs font-medium text-red-600">{officeErrors.name}</p>}
                            </div>
                            <div>
                              <label htmlFor="office-type" className="block text-xs font-bold text-gray-700 mb-1">Type Of Office <span className="text-red-500 font-bold">*</span></label>
                              <select
                                id="office-type"
                                value={officeForm.type}
                                onChange={(e) => updateOfficeForm('type', e.target.value)}
                                aria-invalid={!!officeErrors.type}
                                aria-describedby={officeErrors.type ? "office-type-err" : undefined}
                                className={`w-full h-12 px-4 rounded border text-sm focus:outline-none focus:ring-1 bg-white text-gray-500 ${officeErrors.type ? 'border-red-400 focus:ring-red-500' : 'border-gray-300 focus:ring-[#12335f]'}`}
                              >
                                <option value="">Select type of address</option>
                                <option value="Registered">Registered Office</option>
                                <option value="Branch">Branch</option>
                                <option value="Warehouse">Warehouse</option>
                              </select>
                              {officeErrors.type && <p id="office-type-err" role="alert" className="mt-1 text-xs font-medium text-red-600 min-w-0 w-full sm:w-auto">{officeErrors.type}</p>}
                            </div>
                            <div>
                              <label htmlFor="office-pincode" className="block text-xs font-bold text-gray-700 mb-1">Pincode <span className="text-red-500 font-bold">*</span></label>
                              <input
                                id="office-pincode"
                                value={officeForm.pincode}
                                onChange={(e) => updateOfficeForm('pincode', e.target.value.replace(/\D/g, '').slice(0, 6))}
                                placeholder="Enter 6 digit pincode"
                                aria-invalid={!!officeErrors.pincode}
                                aria-describedby={officeErrors.pincode ? "office-pincode-err" : undefined}
                                className={`w-full h-12 px-4 rounded border text-sm focus:outline-none focus:ring-1 bg-white ${officeErrors.pincode ? 'border-red-400 focus:ring-red-500' : 'border-gray-300 focus:ring-[#12335f]'}`}
                              />
                              {officeErrors.pincode && <p id="office-pincode-err" role="alert" className="mt-1 text-xs font-medium text-red-600">{officeErrors.pincode}</p>}
                            </div>
                            <div>
                              <label htmlFor="new-office-state" className="block text-xs font-bold text-gray-700 mb-1">State <span className="text-red-500 font-bold">*</span></label>
                              <select
                                id="new-office-state"
                                value={officeForm.state}
                                aria-invalid={!!officeErrors.state}
                                aria-describedby={officeErrors.state ? "office-state-err" : undefined}
                                onChange={(e) => {
                                  const nextState = e.target.value;
                                  const next = { ...officeForm, state: nextState, city: nextState === 'ODISHA' ? 'Jharsuguda' : '' };
                                  setOfficeForm(next);
                                  setOfficeErrors(validateOfficeForm(next).errors);
                                }}
                                className={`w-full h-12 px-4 rounded border text-sm focus:outline-none focus:ring-1 bg-white ${officeErrors.state ? 'border-red-400 focus:ring-red-500' : 'border-gray-300 focus:ring-[#12335f]'}`}
                              >
                                <option value="">Select State</option>
                                {indiaStates.map(st => (
                                  <option key={st} value={st}>{st}</option>
                                ))}
                              </select>
                              {officeErrors.state && <p id="office-state-err" role="alert" className="mt-1 text-xs font-medium text-red-600 min-w-0 w-full sm:w-auto">{officeErrors.state}</p>}
                            </div>
                            <div>
                              <label htmlFor="new-office-city" className="block text-xs font-bold text-gray-700 mb-1">Town/City/District <span className="text-red-500 font-bold">*</span></label>
                              <select
                                id="new-office-city"
                                value={officeForm.city}
                                disabled={!officeForm.state}
                                aria-invalid={!!officeErrors.city}
                                aria-describedby={officeErrors.city ? "office-city-err" : undefined}
                                onChange={(e) => updateOfficeForm('city', e.target.value)}
                                className={`w-full h-12 px-4 rounded border text-sm focus:outline-none focus:ring-1 bg-white disabled:opacity-60 disabled:bg-gray-50 ${officeErrors.city ? 'border-red-400 focus:ring-red-500' : 'border-gray-300 focus:ring-[#12335f]'}`}
                              >
                                <option value="">{officeForm.state ? 'Select District' : 'Select State First'}</option>
                                {officeDistrictOptions.map((dist) => (
                                  <option key={dist} value={dist}>{dist}</option>
                                ))}
                              </select>
                              {officeErrors.city && <p id="office-city-err" role="alert" className="mt-1 text-xs font-medium text-red-600 min-w-0 w-full sm:w-auto">{officeErrors.city}</p>}
                            </div>
                            <div>
                              <label htmlFor="office-flat" className="block text-xs font-bold text-gray-700 mb-1">Flat/Door/Block No <span className="text-red-500 font-bold">*</span></label>
                              <input
                                id="office-flat"
                                value={officeForm.flat}
                                onChange={(e) => updateOfficeForm('flat', e.target.value)}
                                placeholder="Enter Flat/Door/Block number"
                                aria-invalid={!!officeErrors.flat}
                                aria-describedby={officeErrors.flat ? "office-flat-err" : undefined}
                                className={`w-full h-12 px-4 rounded border text-sm focus:outline-none focus:ring-1 bg-white ${officeErrors.flat ? 'border-red-400 focus:ring-red-500' : 'border-gray-300 focus:ring-[#12335f]'}`}
                              />
                              {officeErrors.flat && <p id="office-flat-err" role="alert" className="mt-1 text-xs font-medium text-red-600">{officeErrors.flat}</p>}
                            </div>
                            <div>
                              <label htmlFor="office-premises" className="block text-xs font-bold text-gray-700 mb-1">Name of Premises/ Building/ Village</label>
                              <input
                                id="office-premises"
                                value={officeForm.premises}
                                onChange={(e) => updateOfficeForm('premises', e.target.value)}
                                placeholder="Enter Building/Premises/Village"
                                className="w-full h-12 px-4 rounded border border-gray-300 bg-white text-sm focus:outline-none focus:ring-1 focus:ring-[#12335f]"
                              />
                            </div>
                            <div>
                              <label htmlFor="office-road" className="block text-xs font-bold text-gray-700 mb-1">Road/Street/Post Office</label>
                              <input
                                id="office-road"
                                value={officeForm.road}
                                onChange={(e) => updateOfficeForm('road', e.target.value)}
                                placeholder="Enter Road/Street/Post Office"
                                className="w-full h-12 px-4 rounded border border-gray-300 bg-white text-sm focus:outline-none focus:ring-1 focus:ring-[#12335f]"
                              />
                            </div>
                            <div>
                              <label htmlFor="office-area" className="block text-xs font-bold text-gray-700 mb-1">Area/Locality <span className="text-red-500 font-bold">*</span></label>
                              <input
                                id="office-area"
                                value={officeForm.area}
                                onChange={(e) => updateOfficeForm('area', e.target.value)}
                                placeholder="Enter Area/Locality"
                                aria-invalid={!!officeErrors.area}
                                aria-describedby={officeErrors.area ? "office-area-err" : undefined}
                                className={`w-full h-12 px-4 rounded border text-sm focus:outline-none focus:ring-1 bg-white ${officeErrors.area ? 'border-red-400 focus:ring-red-500' : 'border-gray-300 focus:ring-[#12335f]'}`}
                              />
                              {officeErrors.area && <p id="office-area-err" role="alert" className="mt-1 text-xs font-medium text-red-600">{officeErrors.area}</p>}
                            </div>
                            <div>
                              <label htmlFor="office-contact" className="block text-xs font-bold text-gray-700 mb-1">Contact Number <span className="text-red-500 font-bold">*</span> <span className="text-gray-400 font-normal ml-1">ⓘ</span></label>
                              <input
                                id="office-contact"
                                value={officeForm.contact}
                                onChange={(e) => updateOfficeForm('contact', sanitizeIndianMobileInput(e.target.value))}
                                inputMode="numeric"
                                maxLength={10}
                                placeholder="Enter Contact Number"
                                aria-invalid={!!officeErrors.contact}
                                aria-describedby={officeErrors.contact ? "office-contact-err" : undefined}
                                className={`w-full h-12 px-4 rounded border text-sm focus:outline-none focus:ring-1 bg-white ${officeErrors.contact ? 'border-red-400 focus:ring-red-500' : 'border-gray-300 focus:ring-[#12335f]'}`}
                              />
                              {officeErrors.contact && <p id="office-contact-err" role="alert" className="mt-1 text-xs font-medium text-red-600">{officeErrors.contact}</p>}
                            </div>
                            <div>
                              <label htmlFor="new-office-email" className="block text-xs font-bold text-gray-700 mb-1">Office Email Address <span className="text-red-500 font-bold">*</span></label>
                              <select id="new-office-email" className="w-full h-12 px-4 rounded border border-gray-300 bg-white text-sm focus:outline-none focus:ring-1 focus:ring-[#12335f] text-gray-500">
                                <option value={user?.email || "registered@example.com"}>{user?.email || "registered@example.com"}</option>
                              </select>
                            </div>
                          </div>
                          <div className="flex justify-end mt-6 pt-6 border-t border-gray-100">
                            <Button onClick={() => handleAddOffice()} isLoading={isLoading} loadingText={editingOfficeId ? 'UPDATING OFFICE...' : 'ADDING OFFICE...'} className="bg-[#12335f] hover:bg-slate-800 text-white font-bold px-10 h-12 rounded transition-colors uppercase tracking-widest text-xs  shadow-lg shadow-blue-100">
                              {editingOfficeId ? 'UPDATE OFFICE' : <><Plus className="mr-2 h-4 w-4" /> ADD OFFICE</>}
                            </Button>
                          </div>
                        </div>
                      )}


                    </div>
                  )}

                  {currentSection === 'bank' && (
                    <div className="space-y-4 animate-in fade-in duration-300 min-w-0 w-full">
                      <p className="text-sm text-gray-600">You can add multiple Bank accounts for your Business. One account must be selected as Primary account</p>
                      {canCaptureMissingBankAfterApproval && (
                        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800">
                          Your approved profile is locked, but no bank account is on record. Add one primary bank account to complete payment readiness; existing approved bank records remain locked from changes.
                        </div>
                      )}

                      <div className="flex border-b border-gray-200 gap-6">
                        <button
                          type="button"
                          onClick={() => { setBankTab('manage'); setEditingBankId(null); }}
                          className={`pb-3 text-sm font-semibold transition border-b-2 flex items-center gap-2 ${
                            bankTab === 'manage' && !editingBankId
                              ? 'text-[#12335f] border-[#12335f]'
                              : 'text-gray-500 border-transparent hover:text-gray-800'
                          }`}
                        >
                          <Landmark className="h-4 w-4" />
                          <span>Manage Bank Account</span>
                          {normalizeList(formData.bankAccounts).length > 0 && (
                            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 font-bold text-slate-700">
                              {normalizeList(formData.bankAccounts).length}
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setBankTab('add');
                            setEditingBankId(null);
                            setNewBank({
                              ifsc: '',
                              bankName: '',
                              bankAddress: '',
                              holderName: '',
                              accountNumber: '',
                              confirmAccountNumber: '',
                              isPrimary: false
                            });
                            setBankErrors({});
                          }}
                          className={`pb-3 text-sm font-semibold transition border-b-2 flex items-center gap-2 ${
                            bankTab === 'add'
                              ? 'text-[#12335f] border-[#12335f]'
                              : 'text-gray-500 border-transparent hover:text-gray-800'
                          }`}
                        >
                          <Plus className="h-4 w-4" />
                          <span>{editingBankId ? 'Edit Bank Account' : 'Add new Bank Account'}</span>
                        </button>
                      </div>

                      {bankTab === 'manage' && (
                        <div className="pt-4 space-y-6 animate-in fade-in min-w-0 w-full">

                          <DataTable
                            data={[...normalizeList(formData.bankAccounts)].sort((a: any, b: any) => String(a[bankSortKey] ?? '').localeCompare(String(b[bankSortKey] ?? '')))}
                            columns={bankColumns}
                            keyExtractor={(bank: any, idx) => bank.id || idx}
                            showSrNo={true}
                            srNoHeader="Sr. No."
                            srNoWidth="w-16"
                            minWidth="min-w-[700px] w-full"
                            sortKey={bankSortKey}
                            sortDirection="asc"
                            onSort={(field) => setBankSortKey(field as any)}
                            emptyTitle="No accounts added."
                            emptyDescription="Add verified bank accounts for escrow and payment settlements."
                          />
                          <div className="flex justify-end pt-4">
                            <Button onClick={() => {
                              if (normalizeList(formData.bankAccounts).length === 0) {
                                toast.error("Please add at least one bank account.");
                                return;
                              }
                              handleSaveSection('documents');
                            }} isLoading={isLoading} loadingText="Saving..." className="bg-[#12335f] hover:bg-slate-800 text-white rounded px-6 h-9 font-bold uppercase text-xs tracking-wide">
                              Save & Next
                            </Button>
                          </div>
                        </div>
                      )}

                      {bankTab === 'add' && (
                        <div className="pt-4 space-y-6 animate-in fade-in">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                            <div>
                              <label htmlFor="new-bank-ifsc" className="block text-xs font-bold text-gray-700 mb-1">IFSC Code <span className="text-red-500 font-bold">*</span></label>
                              <input
                                id="new-bank-ifsc"
                                value={newBank.ifsc}
                                onChange={(event) => updateNewBank('ifsc', event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11))}
                                onBlur={handleIfscBlur}
                                placeholder="Enter IFSC Code"
                                aria-invalid={!!bankErrors.ifsc}
                                aria-describedby={bankErrors.ifsc ? "new-bank-ifsc-err" : undefined}
                                className={`w-full h-12 px-4 rounded border bg-gray-50/50 text-sm focus:outline-none focus:ring-1 ${bankErrors.ifsc ? 'border-red-400 focus:ring-red-500' : 'border-gray-300 focus:ring-[#12335f]'}`}
                              />
                              {bankErrors.ifsc && <p id="new-bank-ifsc-err" role="alert" className="mt-1 text-xs font-medium text-red-600">{bankErrors.ifsc}</p>}
                            </div>
                            <div>
                              <label htmlFor="new-bank-name" className="block text-xs font-bold text-gray-700 mb-1">Bank Name <span className="text-red-500 font-bold">*</span></label>
                              <input
                                id="new-bank-name"
                                value={newBank.bankName}
                                onChange={(event) => updateNewBank('bankName', event.target.value.slice(0, 100))}
                                placeholder="Bank Name"
                                aria-invalid={!!bankErrors.bankName}
                                aria-describedby={bankErrors.bankName ? "new-bank-name-err" : undefined}
                                className={`w-full h-12 px-4 rounded border bg-gray-100 text-sm focus:outline-none focus:ring-1 ${bankErrors.bankName ? 'border-red-400 focus:ring-red-500' : 'border-gray-300 focus:ring-[#12335f]'}`}
                              />
                              {bankErrors.bankName && <p id="new-bank-name-err" role="alert" className="mt-1 text-xs font-medium text-red-600">{bankErrors.bankName}</p>}
                            </div>
                            <div>
                              <label htmlFor="new-bank-address" className="block text-xs font-bold text-gray-700 mb-1">Bank Address <span className="text-red-500 font-bold">*</span></label>
                              <textarea
                                id="new-bank-address"
                                value={newBank.bankAddress}
                                onChange={(event) => updateNewBank('bankAddress', event.target.value.slice(0, 250))}
                                placeholder="Bank Address"
                                aria-invalid={!!bankErrors.bankAddress}
                                aria-describedby={bankErrors.bankAddress ? "new-bank-address-err" : undefined}
                                className={`w-full h-24 p-4 rounded border bg-gray-100 text-sm resize-none focus:outline-none focus:ring-1 ${bankErrors.bankAddress ? 'border-red-400 focus:ring-red-500' : 'border-gray-300 focus:ring-[#12335f]'}`}
                              />
                              {bankErrors.bankAddress && <p id="new-bank-address-err" role="alert" className="mt-1 text-xs font-medium text-red-600">{bankErrors.bankAddress}</p>}
                            </div>
                            <div className="space-y-6">
                              <div>
                                <label htmlFor="new-bank-holder" className="block text-xs font-bold text-gray-700 mb-1">Account Holder Name <span className="text-red-500 font-bold">*</span></label>
                                <input
                                  id="new-bank-holder"
                                  value={newBank.holderName}
                                  onChange={(event) => updateNewBank('holderName', sanitizePersonNameInput(event.target.value))}
                                  placeholder="Enter Account Holder's Name"
                                  aria-invalid={!!bankErrors.holderName}
                                  aria-describedby={bankErrors.holderName ? "new-bank-holder-err" : undefined}
                                  className={`w-full h-12 px-4 rounded border bg-gray-50/50 text-sm focus:outline-none focus:ring-1 ${bankErrors.holderName ? 'border-red-400 focus:ring-red-500' : 'border-gray-300 focus:ring-[#12335f]'}`}
                                />
                                {bankErrors.holderName && <p id="new-bank-holder-err" role="alert" className="mt-1 text-xs font-medium text-red-600">{bankErrors.holderName}</p>}
                              </div>
                            </div>
                            <div>
                              <label htmlFor="new-bank-number" className="block text-xs font-bold text-gray-700 mb-1">Bank Account No <span className="text-red-500 font-bold">*</span></label>
                              <input
                                id="new-bank-number"
                                value={newBank.accountNumber}
                                onChange={(event) => updateNewBank('accountNumber', event.target.value.replace(/\D/g, '').slice(0, 18))}
                                inputMode="numeric"
                                placeholder="Enter Bank account number"
                                aria-invalid={!!bankErrors.accountNumber}
                                aria-describedby={bankErrors.accountNumber ? "new-bank-number-err" : undefined}
                                className={`w-full h-12 px-4 rounded border bg-gray-50/50 text-sm focus:outline-none focus:ring-1 ${bankErrors.accountNumber ? 'border-red-400 focus:ring-red-500' : 'border-gray-300 focus:ring-[#12335f]'}`}
                              />
                              {bankErrors.accountNumber && <p id="new-bank-number-err" role="alert" className="mt-1 text-xs font-medium text-red-600">{bankErrors.accountNumber}</p>}
                            </div>
                            <div>
                              <label htmlFor="new-bank-confirm" className="block text-xs font-bold text-gray-700 mb-1">Confirm Bank Account No <span className="text-red-500 font-bold">*</span></label>
                              <input
                                id="new-bank-confirm"
                                value={newBank.confirmAccountNumber}
                                onChange={(event) => updateNewBank('confirmAccountNumber', event.target.value.replace(/\D/g, '').slice(0, 18))}
                                inputMode="numeric"
                                placeholder="Confirm Bank account number"
                                aria-invalid={!!bankErrors.confirmAccountNumber}
                                aria-describedby={bankErrors.confirmAccountNumber ? "new-bank-confirm-err" : undefined}
                                className={`w-full h-12 px-4 rounded border bg-gray-50/50 text-sm focus:outline-none focus:ring-1 ${bankErrors.confirmAccountNumber ? 'border-red-400 focus:ring-red-500' : 'border-gray-300 focus:ring-[#12335f]'}`}
                              />
                              {bankErrors.confirmAccountNumber && <p id="new-bank-confirm-err" role="alert" className="mt-1 text-xs font-medium text-red-600">{bankErrors.confirmAccountNumber}</p>}
                            </div>
                          </div>

                          <label htmlFor="new-bank-primary" className="flex items-center gap-2 mt-4 cursor-pointer">
                            <input
                              id="new-bank-primary"
                              type="checkbox"
                              checked={normalizeList(formData.bankAccounts).length === 0 ? true : newBank.isPrimary}
                              onChange={(event) => updateNewBank('isPrimary', event.target.checked)}
                              disabled={normalizeList(formData.bankAccounts).length === 0}
                              className="w-4 h-4 text-[#12335f] rounded border-gray-300"
                            />
                            <span className="text-sm font-medium text-gray-700">Is Primary Account?</span>
                          </label>
                          {normalizeList(formData.bankAccounts).length === 0 && <p className="text-xs font-medium text-[#12335f]">First bank account will be saved as the primary account.</p>}
                          {bankErrors.isPrimary && <p id="new-bank-primary-err" role="alert" className="text-xs font-medium text-red-600">{bankErrors.isPrimary}</p>}
                          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mt-8 pt-6 border-t border-gray-100">
                            <p className="text-sm font-medium text-gray-800 mb-4 sm:mb-0">{editingBankId ? 'Complete validation to update the bank account' : 'Complete validation to add a new bank account'}</p>
                            <Button onClick={() => {
                              const validation = validateBankForm({
                                ...newBank,
                                isPrimary: normalizeList(formData.bankAccounts).length === 0 ? true : newBank.isPrimary
                              });
                              setBankErrors(validation.errors);
                              if (!validation.isValid) {
                                toast.error("Please fix the bank account details.");
                                return;
                              }
                              handleAddBank({
                                ifsc: validation.values.ifsc,
                                bankName: validation.values.bankName,
                                bankAddress: validation.values.bankAddress,
                                holderName: validation.values.holderName,
                                accountNumber: validation.values.accountNumber,
                                isPrimary: validation.values.isPrimary
                              });
                            }} isLoading={isLoading} loadingText={editingBankId ? 'UPDATING...' : 'ADDING...'} className="bg-[#12335f] hover:bg-slate-800 text-white font-bold px-6 h-9 rounded transition-colors tracking-wide uppercase text-xs disabled:cursor-not-allowed disabled:opacity-50">
                              {editingBankId ? 'VALIDATE & UPDATE' : 'VALIDATE & ADD'}
                            </Button>
                          </div>
                        </div>
                      )}


                    </div>
                  )}

                  {currentSection === 'documents' && (
                    <div className="space-y-8 animate-in fade-in duration-300 min-w-0 w-full">
                      <div>
                        <h2 className="text-xl font-bold text-slate-800">Documents Upload</h2>
                        <p className="text-sm text-slate-500">
                          {isHerShg
                            ? 'Upload the mandatory SHG documents first. Optional documents can be added based on your SHG subtype.'
                            : 'Upload all required verification documents to complete onboarding.'}
                        </p>
                      </div>

                      <div className="space-y-4">
                        {getRequiredDocuments().map((doc) => {
                          const uploadedDoc = (Array.isArray(sellerDocuments) ? sellerDocuments : []).find((d: any) => matchesDocumentType(d.documentType, doc.id));
                          const fileAsset = uploadedDoc?.fileAsset;
                          const isUploading = isUploadingMap[doc.id];
                          const status = (orgVerified && ['pan_copy', 'gst_certificate', 'address_proof', 'business_registration_proof'].includes(doc.id))
                            ? 'APPROVED'
                            : (uploadedDoc?.verificationStatus || 'NOT_UPLOADED'); // PENDING, APPROVED, REJECTED, NOT_UPLOADED
                          const remarks = uploadedDoc?.remarks;
                          const isRequired = Boolean(doc.required);

                          return (
                            <div key={doc.id} className={cn("rounded-xl bg-white p-5 shadow-sm transition-all hover:shadow-md", isRequired ? "border border-red-200" : "border border-slate-200")}>
                              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                                <div className="flex items-start gap-2.5 sm:gap-3">
                                  <div className={cn("mt-1 rounded-lg p-2", isRequired ? "bg-red-50 text-red-600" : "bg-slate-50 text-[#12335f]")}>
                                    <FileText className="h-5 w-5" />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <h4 className={cn("text-sm font-bold", isRequired ? "text-red-700" : "text-slate-800")}>{doc.label}</h4>
                                      {isRequired ? (
                                        <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-red-700">
                                          Required
                                        </span>
                                      ) : (
                                        <div className="inline-flex items-center gap-1.5">
                                          <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                                            Optional
                                          </span>
                                          {doc.isRecommended && (
                                            <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-700">
                                              Recommended
                                            </span>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                    {fileAsset ? (
                                      <div className="mt-1 flex items-center gap-2">
                                        <span title={fileAsset.originalName || 'Uploaded Document'} className="text-xs text-slate-500 font-medium truncate max-w-[200px] sm:max-w-xs">
                                          {fileAsset.originalName || 'Uploaded Document'}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => handleViewDocument(fileAsset, doc.label)}
                                          className="inline-flex items-center gap-1 text-xs text-[#12335f] font-semibold hover:underline"
                                        >
                                          View <ExternalLink className="h-3 w-3" />
                                        </button>
                                      </div>
                                    ) : (
                                      <span className="text-xs text-slate-400 font-medium mt-1 block">No file uploaded yet (Max 10MB, PDF/JPG/PNG)</span>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-2.5 sm:gap-3 self-end sm:self-center">
                                  {/* Status Badge */}
                                  {status === 'APPROVED' && (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-green-50 text-green-700 border border-green-200">
                                      <CheckCircle2 className="h-3.5 w-3.5" /> Approved
                                    </span>
                                  )}
                                  {status === 'REJECTED' && (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-50 text-red-700 border border-red-200">
                                      <AlertCircle className="h-3.5 w-3.5" /> Rejected
                                    </span>
                                  )}
                                  {status === 'PENDING' && (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                                      <Clock className="h-3.5 w-3.5" /> Uploaded
                                    </span>
                                  )}
                                  {status === 'NOT_UPLOADED' && (
                                    <span className={cn("inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border", isRequired ? "bg-red-50 text-red-700 border-red-200" : "bg-slate-100 text-slate-600 border-slate-200")}>
                                      {isRequired ? 'Missing' : 'Not Uploaded'}
                                    </span>
                                  )}

                                  {/* Upload Action */}
                                  {(!isProfileLocked || status === 'REJECTED' || Boolean(remarks)) ? (
                                    <label className="relative cursor-pointer">
                                      <input
                                        type="file"
                                        accept=".pdf,.jpg,.jpeg,.png"
                                        className="hidden"
                                        onChange={(e) => {
                                          const file = e.target.files?.[0];
                                          if (file) handleUploadDocument(doc.id, file);
                                        }}
                                        disabled={isUploading}
                                      />
                                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#12335f] text-white hover:bg-slate-800 transition-colors shadow-sm disabled:opacity-50">
                                        {isUploading ? (
                                          <>
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Uploading...
                                          </>
                                        ) : fileAsset ? (
                                          'Replace File'
                                        ) : (
                                          <>
                                            <UploadCloud className="h-3.5 w-3.5" /> Upload
                                          </>
                                        )}
                                      </span>
                                    </label>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-slate-500">
                                      <Lock className="h-3.5 w-3.5 text-slate-400" /> Locked & Verified
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Correction / Rejection Remarks */}
                              {Boolean(remarks) && (
                                <div className="mt-3 p-3 bg-amber-50 border border-amber-300 rounded-lg flex items-start gap-2.5 text-xs text-amber-900 animate-in fade-in duration-200">
                                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                                  <div>
                                    <span className="font-extrabold text-[10px] uppercase tracking-wider text-amber-800 block">
                                      Correction Requested by Admin
                                    </span>
                                    <span className="text-xs font-semibold text-amber-950 mt-0.5 block">
                                      {remarks}
                                    </span>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* OTP / Submission Panel */}
                      <div className="border-t border-slate-200 pt-8">
                        <div className="flex flex-col items-center gap-6 py-6 bg-slate-50 border border-slate-200 rounded-2xl p-6 sm:p-8">
                          <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">Final Onboarding Submission</h3>

                          {!areAllDocumentsUploaded() ? (
                            <p className="text-xs font-medium text-amber-600 text-center">
                              All mandatory documents must be uploaded before final submission.
                            </p>
                          ) : (
                            <div className="flex flex-col items-center gap-2">
                              {user?.mobile ? (
                                <div className="space-y-1">
                                  <label className="text-[10px] font-black uppercase text-slate-400 tracking-wider block text-center">Select OTP Channel</label>
                                  <div className="grid grid-cols-2 gap-2 bg-slate-100 p-0.5 rounded-lg w-48">
                                    {(['email', 'sms'] as const).map((ch) => (
                                      <button
                                        key={ch}
                                        type="button"
                                        disabled={ownershipOtpSent}
                                        onClick={() => setSubmissionChannel(ch)}
                                        className={`py-1 rounded text-[10px] font-black uppercase tracking-wider transition-all ${submissionChannel === ch
                                            ? 'bg-white text-[#12335f] shadow-sm'
                                            : 'text-slate-500'
                                          }`}
                                      >
                                        {ch === 'email' ? 'Email' : 'Phone'}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              ) : null}
                              <p className="text-xs font-semibold text-slate-500 text-center mt-1">
                                {submissionChannel === 'sms' ? (
                                  <>OTP will be sent to your registered mobile: <span className="text-slate-800">{user?.mobile}</span></>
                                ) : (
                                  <>OTP will be sent to your login email: <span className="text-slate-800">{user?.email || 'registered email'}</span></>
                                )}
                              </p>
                            </div>
                          )}

                          <div className="flex w-full max-w-xl flex-col items-center gap-2.5 sm:gap-3 sm:flex-row sm:justify-center">
                            <Button
                              onClick={handleSendOwnershipOtp}
                              isLoading={isSendingOwnershipOtp}
                              loadingText="Sending..."
                              disabled={isSendingOwnershipOtp || !areAllDocumentsUploaded() || (isProfileLocked && currentSection !== 'documents' && !isHerShg)}
                              className="bg-[#12335f] text-white rounded px-6 h-9 font-bold uppercase text-xs tracking-wide disabled:cursor-not-allowed disabled:opacity-60 hover:bg-slate-800"
                            >
                              {ownershipOtpSent ? 'Resend OTP' : 'Send OTP'}
                            </Button>
                            <input
                              value={ownershipOtp}
                              onChange={(e) => setOwnershipOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                              inputMode="numeric"
                              maxLength={6}
                              placeholder="Enter 6-digit OTP"
                              disabled={!ownershipOtpSent || (isProfileLocked && currentSection !== 'documents' && !isHerShg)}
                              className="h-9 w-44 rounded border border-slate-300 px-3 text-center text-xs font-bold tracking-widest text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100 disabled:text-slate-400"
                            />
                            <Button
                              onClick={() => handleFinalSubmit()}
                              isLoading={isLoading}
                              loadingText="Submitting..."
                              disabled={isLoading || !ownershipOtpSent || !areAllDocumentsUploaded() || !/^\d{6}$/.test(ownershipOtp) || (isProfileLocked && currentSection !== 'documents' && !isHerShg)}
                              className="bg-gray-900 text-white rounded px-6 h-9 font-bold uppercase text-xs tracking-wide disabled:cursor-not-allowed disabled:opacity-60 hover:bg-gray-800"
                            >
                              Final Submission
                            </Button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {currentSection === 'sellerProfile' && (
                    <div className="space-y-6 animate-in fade-in duration-300 min-w-0 w-full">
                      <div>
                        <h2 className="text-xl font-bold text-slate-800">{isHerShg ? 'SHG Profile' : 'Seller Profile'}</h2>
                        <p className="text-sm text-slate-500">Summary of your {isHerShg ? 'SHG' : 'seller'} profile on JsgSmile.</p>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">First Name</label>
                          <div className="bg-gray-100 border border-gray-200 px-4 py-2.5 rounded text-sm text-slate-700 font-medium">
                            {user?.name ? user.name.split(' ')[0] : '-'}
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">Last Name</label>
                          <div className="bg-gray-100 border border-gray-200 px-4 py-2.5 rounded text-sm text-slate-700 font-medium">
                            {user?.name ? user.name.split(' ').slice(1).join(' ') || '-' : '-'}
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">Mobile</label>
                          <div className="bg-gray-100 border border-gray-200 px-4 py-2.5 rounded text-sm text-slate-700 font-medium">
                            {formData.mobile || user?.mobile || 'Registered mobile not available'}
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">Email Id</label>
                          <div className="bg-gray-100 border border-gray-200 px-4 py-2.5 rounded text-sm text-slate-700 font-medium">
                            {user?.email || '-'}
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">Roles</label>
                          <div className="bg-gray-100 border border-gray-200 px-4 py-2.5 rounded text-sm text-slate-700 font-medium">
                            Primary Seller
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {currentSection === 'updateAadhaar' && (
                    <div className="space-y-6 animate-in fade-in duration-300 min-w-0 w-full">
                      <h2 className="text-xl font-bold text-slate-800">Update Aadhaar</h2>
                      <div className="bg-slate-50 text-blue-800 p-4 rounded text-sm border border-slate-100 font-medium">
                        On Aadhaar update, Key Person Validation has to be reverified
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <Input
                          label="Aadhaar Number / Virtual ID*"
                          placeholder="Enter Aadhaar number / Virtual ID"
                          value={aadhaarData.number}
                          onChange={(e) => setAadhaarData(p => ({ ...p, number: e.target.value }))}
                        />
                        <Input
                          label="Mobile number linked with Aadhaar*"
                          placeholder="Enter mobile number linked with Aadhaar"
                          value={aadhaarData.mobile}
                          onChange={(e) => setAadhaarData(p => ({ ...p, mobile: sanitizeIndianMobileInput(e.target.value) }))}
                          inputMode="numeric"
                          maxLength={10}
                        />
                      </div>
                      <div className="border border-gray-200 rounded-lg p-4 bg-gray-50/50 flex gap-2.5 sm:gap-3 items-start">
                        <input
                          type="checkbox"
                          checked={aadhaarData.consent}
                          onChange={(e) => setAadhaarData(p => ({ ...p, consent: e.target.checked }))}
                          className="mt-1.5 h-4 w-4"
                        />
                        <div className="text-xs text-slate-600 space-y-2">
                          <p>I, the holder of the above Aadhaar, give my consent to JsgSmile to use the Aadhaar number or Virtual ID provided by me for identity verification. I understand that Aadhaar data will be handled according to applicable privacy and security requirements.</p>
                          <p className="font-medium">Please read this consent carefully before continuing.</p>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <p className="text-xs font-medium text-slate-500">Click on the play button to listen consent / सहमति सुनने के लिए प्ले बटन पर क्लिक करें।</p>
                        <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-3 text-xs font-medium text-slate-600">
                          Consent audio is currently not configured. Please read the consent text above before continuing.
                        </div>
                      </div>
                      <div className="flex justify-end border-t border-gray-100 pt-6">
                        <Button disabled className="bg-gray-300 text-gray-500 rounded px-6 h-10 font-bold uppercase text-xs tracking-wide">
                          Verify Aadhaar
                        </Button>
                      </div>
                    </div>
                  )}

                  {currentSection === 'changePassword' && (
                    <div className="space-y-6 animate-in fade-in duration-300 min-w-0 w-full">
                      <div>
                        <h2 className="text-xl font-bold text-slate-800">Change Password</h2>
                        <p className="text-sm text-slate-500">Password must fulfill password policy</p>
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between pt-8 border-t border-gray-100 gap-4">
                        <p className="text-sm font-medium text-slate-700">Please complete OTP verification, by clicking the below button to proceed with change of password.</p>
                        <Button className="bg-[#12335f] hover:bg-slate-800 text-white rounded-lg px-8 h-10 font-bold uppercase text-xs tracking-wide whitespace-nowrap shadow-md shadow-blue-100">
                          Get OTP
                        </Button>
                      </div>
                    </div>
                  )}

                  {currentSection === 'changeEmail' && (
                    <div className="space-y-2 animate-in fade-in duration-300 min-w-0 w-full">
                      <div>
                        <p className="text-sm text-slate-500">Please note that the new email ID will be used for business done on JsgSmile.</p>
                      </div>
                      <div className="bg-slate-50/50 border border-blue-200 rounded-lg p-5 space-y-2 mt-4">
                        <h4 className="text-red-600 font-black text-sm">Important Update on Bid Notifications</h4>
                        <p className="text-sm text-slate-600 leading-relaxed">This is to inform you that, to receive bid notifications on your updated email ID, you are required to click on the <span className="font-bold text-slate-800">Ongoing Bids</span> page at least once. Until this action is completed, bid notifications will not be delivered to the updated email address.</p>
                      </div>
                      <div className="space-y-6 pt-4">
                        <div className="max-w-md">
                          <label className="block text-xs font-bold text-slate-600 mb-1">Current Email ID</label>
                          <div className="bg-gray-100 border border-gray-200 px-4 py-3 rounded text-sm text-slate-700 font-medium">
                            {user?.email || 'mukundmeheta@gmail.com'}
                          </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          <Input
                            label="Email Id *"
                            placeholder="Please enter your email address"
                            value={emailData.newEmail}
                            onChange={(e) => setEmailData(p => ({ ...p, newEmail: e.target.value }))}
                          />
                          <Input
                            label="Verify Email Id *"
                            placeholder="Please enter your email address"
                            value={emailData.verifyEmail}
                            onChange={(e) => setEmailData(p => ({ ...p, verifyEmail: e.target.value }))}
                          />
                        </div>
                      </div>
                      <div className="flex justify-end border-t border-gray-100 pt-6">
                        <Button disabled className="bg-gray-300 text-gray-500 rounded px-8 h-10 font-bold uppercase text-xs tracking-wide shadow-sm">
                          Send OTP
                        </Button>
                      </div>
                    </div>
                  )}

                  {currentSection === 'closeAccount' && (
                    <div className="space-y-6 animate-in fade-in duration-300 min-w-0 w-full">
                      <div className="bg-[#fff8e1] border border-[#ffe082] p-4 rounded-lg text-xs text-slate-800 space-y-2 font-medium">
                        <div className="flex gap-2 items-start">
                          <Info className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
                          <p>Please complete your profile to start transacting on MSME </p>
                        </div>
                        <div className="flex gap-2 items-start">
                          <Info className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
                          <p>Kindly verify Business PAN, registered address, and CIN (for companies) to activate your JsgSmile Seller ID.</p>
                        </div>
                      </div>

                      <div>
                        <h2 className="text-xl font-bold text-slate-800">Close Account</h2>
                        <p className="mt-2 text-sm text-slate-600 font-medium">If you close your account, your account will be closed permanently. You will not be able to login with this account. In addition, all the secondary {isHerShg ? 'SHG' : 'seller'} accounts will also be closed.</p>
                      </div>

                      <div className="bg-slate-50 border border-slate-100 text-slate-700 text-sm p-5 rounded-lg">
                        You are advised to check and validate your bank account details before closing your {isHerShg ? 'SHG' : 'seller'} account on JsgSmile. The bank account details cannot be updated once the account is closed, which may affect pending refunds or settlements.
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between pt-8 border-t border-gray-100 gap-4">
                        <p className="text-sm text-slate-700 font-medium">To close your account permanently click on</p>
                        <Button className="bg-[#12335f] hover:bg-slate-800 text-white rounded-lg px-6 h-10 font-bold uppercase text-xs tracking-wide shadow-md shadow-blue-100 whitespace-nowrap">
                          Close Account
                        </Button>
                      </div>
                    </div>
                  )}
                </fieldset>
              )}
            </CardContent>
          </Card>

        </div>
      </div>
    </div>
  );
}

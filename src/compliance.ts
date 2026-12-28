import type { ShopType } from './templates';

export type DocKey =
  | 'pan'
  | 'idProof'
  | 'gst'
  | 'bankProof'
  | 'addressProof'
  | 'fssai'
  | 'drugLicense'
  | 'shopLicense';

export type DocRequirement = {
  key: DocKey;
  label: string;
  hi: string;
  hint: string;
  required: boolean;
  numberPlaceholder?: string;
};

export const VERIFICATION_WAIT_DAYS = 7;

/**
 * Simplified core mandatory documents for ALL online sellers:
 * PAN Card, Owner ID Proof, and GSTIN (or GST Enrolment Number).
 */
const MANDATORY_DOCS: DocRequirement[] = [
  {
    key: 'pan',
    label: 'PAN Card',
    hi: 'पैन कार्ड',
    hint: 'Business or proprietor PAN',
    required: true,
    numberPlaceholder: 'ABCDE1234F',
  },
  {
    key: 'idProof',
    label: 'Owner ID Proof',
    hi: 'मालिक का पहचान पत्र',
    hint: 'Aadhaar / Voter ID / Driving License',
    required: true,
  },
  {
    key: 'gst',
    label: 'GSTIN / Enrolment Number',
    hi: 'GSTIN / एनरोलमेंट नंबर',
    hint: 'Regular GSTIN or state PAN-based GST enrolment number',
    required: true,
    numberPlaceholder: '22AAAAA0000A1Z5',
  },
];

const OPTIONAL_COMMON: DocRequirement[] = [
  {
    key: 'bankProof',
    label: 'Bank Account Proof / UPI',
    hi: 'बैंक खाते का प्रमाण / UPI',
    hint: 'Cancelled cheque or passbook matching ID name',
    required: false,
  },
  {
    key: 'addressProof',
    label: 'Address / Live Spot Proof',
    hi: 'पते या जगह की फ़ोटो',
    hint: 'Rent agreement, utility bill, or live setup photo',
    required: false,
  },
];

const FSSAI: DocRequirement = {
  key: 'fssai',
  label: 'FSSAI Registration / License',
  hi: 'FSSAI रजिस्ट्रेशन / लाइसेंस',
  hint: '14-digit FoSCoS number for food/kitchen/dairy sellers',
  required: false,
  numberPlaceholder: '10012022000123',
};

const DRUG_LICENSE: DocRequirement = {
  key: 'drugLicense',
  label: 'Drug License (Form 20 / 21)',
  hi: 'ड्रग लाइसेंस (फ़ॉर्म 20 / 21)',
  hint: 'State FDA drug license for pharmacy/medical stores',
  required: false,
  numberPlaceholder: 'DL-12345',
};

const SHOP_LICENSE: DocRequirement = {
  key: 'shopLicense',
  label: 'Shop / Vendor Certificate',
  hi: 'दुकान / वेंडर प्रमाणपत्र',
  hint: 'Gumasta, Udyam MSME, or Street Vendor ID',
  required: false,
  numberPlaceholder: 'UDYAM-XX-00-0000000',
};

/**
 * Returns the simplified checklist for any shop category.
 * Always requires PAN, Owner ID Proof, and GSTIN; other papers remain optional.
 */
export function requiredDocsFor(type: ShopType): DocRequirement[] {
  if (type === 'dairy' || type === 'fruits' || type === 'kirana') {
    return [...MANDATORY_DOCS, FSSAI, ...OPTIONAL_COMMON, SHOP_LICENSE];
  }
  if (type === 'pharmacy') {
    return [...MANDATORY_DOCS, DRUG_LICENSE, ...OPTIONAL_COMMON, SHOP_LICENSE];
  }
  return [...MANDATORY_DOCS, ...OPTIONAL_COMMON, SHOP_LICENSE];
}

export type ComplianceState = {
  sellMode?: 'listing' | 'online';
  verificationStatus?: 'unverified' | 'pending' | 'verified';
  verificationSubmittedAt?: number;
  gstNumber?: string;
  panNumber?: string;
  fssaiNumber?: string;
  drugLicenseNumber?: string;
  shopLicenseNumber?: string;
  documents?: Partial<Record<DocKey, string>>;
};

export function missingRequiredDocs(type: ShopType, state: ComplianceState): DocRequirement[] {
  const reqs = requiredDocsFor(type).filter((d) => d.required);
  return reqs.filter((doc) => {
    const hasFile = !!state.documents?.[doc.key];
    const hasNumber =
      (doc.key === 'gst' && !!state.gstNumber?.trim()) ||
      (doc.key === 'pan' && !!state.panNumber?.trim()) ||
      (doc.key === 'fssai' && !!state.fssaiNumber?.trim()) ||
      (doc.key === 'drugLicense' && !!state.drugLicenseNumber?.trim()) ||
      (doc.key === 'shopLicense' && !!state.shopLicenseNumber?.trim());
    return !hasFile && !hasNumber;
  });
}

export function verificationDaysLeft(submittedAt?: number, now = Date.now()): number {
  if (!submittedAt) return VERIFICATION_WAIT_DAYS;
  const elapsedDays = Math.floor((now - submittedAt) / (24 * 60 * 60 * 1000));
  return Math.max(0, VERIFICATION_WAIT_DAYS - elapsedDays);
}

/** Buyers may only add to cart & order online if the shop chose online mode AND is verified. */
export function canSellOnline(shop: {
  sellMode?: 'listing' | 'online';
  verificationStatus?: 'unverified' | 'pending' | 'verified';
}): boolean {
  return shop.sellMode === 'online' && shop.verificationStatus === 'verified';
}

import type { DocKey, DocRequirement, StoreDetailValues } from './types';

export const docPan = (required = true): DocRequirement => ({
  key: 'pan',
  label: 'PAN Card',
  hi: 'पैन कार्ड',
  hint: 'Business or proprietor PAN',
  required,
  numberPlaceholder: 'ABCDE1234F',
});

export const docIdProof = (required = true): DocRequirement => ({
  key: 'idProof',
  label: 'Owner ID Proof',
  hi: 'मालिक का पहचान पत्र',
  hint: 'Aadhaar / Voter ID / Driving License',
  required,
});

export const docGst = (required: boolean): DocRequirement => ({
  key: 'gst',
  label: 'GSTIN / Enrolment Number',
  hi: 'GSTIN / एनरोलमेंट नंबर',
  hint: required
    ? 'Required for this seller category (regular GSTIN or state enrolment)'
    : 'Optional regular GSTIN or state PAN-based GST enrolment number',
  required,
  numberPlaceholder: '22AAAAA0000A1Z5',
  showOnStore: true,
  storeLabel: ['GSTIN', 'GSTIN'],
});

export const docBankProof: DocRequirement = {
  key: 'bankProof',
  label: 'Bank Account Proof / UPI',
  hi: 'बैंक खाते का प्रमाण / UPI',
  hint: 'Cancelled cheque or passbook matching ID name',
  required: false,
};

export const docAddressProof: DocRequirement = {
  key: 'addressProof',
  label: 'Address / Live Spot Proof',
  hi: 'पते या जगह की फ़ोटो',
  hint: 'Rent agreement, utility bill, or live setup photo',
  required: false,
};

export const docFssai = (required: boolean): DocRequirement => ({
  key: 'fssai',
  label: 'FSSAI Registration / License',
  hi: 'FSSAI रजिस्ट्रेशन / लाइसेंस',
  hint: '14-digit FoSCoS number for food, kitchen, grocery, or dairy sellers',
  required,
  numberPlaceholder: '10012022000123',
  showOnStore: true,
  storeLabel: ['FSSAI', 'FSSAI'],
});

export const docDrugLicense = (required: boolean): DocRequirement => ({
  key: 'drugLicense',
  label: 'Drug License (Form 20 / 21)',
  hi: 'ड्रग लाइसेंस (फ़ॉर्म 20 / 21)',
  hint: 'State FDA drug license number required to verify medicine sellers',
  required,
  numberPlaceholder: 'DL-20B/21B-12345',
  showOnStore: true,
  storeLabel: ['Drug License', 'ड्रग लाइसेंस'],
});

export const docPharmacistReg: DocRequirement = {
  key: 'pharmacistReg',
  label: 'Pharmacist Registration No.',
  hi: 'फार्मासिस्ट पंजीकरण नंबर',
  hint: 'State Pharmacy Council registration number of the licensed pharmacist',
  required: false,
  numberPlaceholder: 'PC-12345',
  showOnStore: true,
  storeLabel: ['Pharmacist Reg.', 'फार्मासिस्ट पंजी.'],
};

export const docRegistration = (label: string, hi: string, hint: string, required = false): DocRequirement => ({
  key: 'registration',
  label,
  hi,
  hint,
  required,
  numberPlaceholder: 'REG-12345',
  showOnStore: true,
  storeLabel: ['Reg. No.', 'पंजी. नंबर'],
});

export const docShopLicense = (required = false): DocRequirement => ({
  key: 'shopLicense',
  label: 'Shop / Vendor Certificate',
  hi: 'दुकान / वेंडर प्रमाणपत्र',
  hint: 'Gumasta, Udyam MSME, Trade License, or Street Vendor ID',
  required,
  numberPlaceholder: 'UDYAM-XX-00-0000000',
  showOnStore: true,
  storeLabel: ['License', 'लाइसेंस'],
});

/** Reads the credential number string for a given DocKey. */
export function readDocNumber(key: DocKey, values: StoreDetailValues): string {
  switch (key) {
    case 'gst':
      return values.gstNumber ?? '';
    case 'pan':
      return values.panNumber ?? '';
    case 'fssai':
      return values.fssaiNumber ?? '';
    case 'drugLicense':
      return values.drugLicenseNumber ?? '';
    case 'pharmacistReg':
      return values.pharmacistRegNumber ?? '';
    case 'registration':
      return values.registrationNumber ?? '';
    case 'shopLicense':
      return values.shopLicenseNumber ?? '';
    default:
      return '';
  }
}

/** Returns the Shop field patch for a given DocKey number input. */
export function docNumberPatch(key: DocKey, value: string): Partial<StoreDetailValues> {
  switch (key) {
    case 'gst':
      return { gstNumber: value };
    case 'pan':
      return { panNumber: value };
    case 'fssai':
      return { fssaiNumber: value };
    case 'drugLicense':
      return { drugLicenseNumber: value };
    case 'pharmacistReg':
      return { pharmacistRegNumber: value };
    case 'registration':
      return { registrationNumber: value };
    case 'shopLicense':
      return { shopLicenseNumber: value };
    default:
      return {};
  }
}

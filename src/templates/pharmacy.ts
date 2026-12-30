import { docAddressProof, docBankProof, docDrugLicense, docGst, docIdProof, docPan, docPharmacistReg, docShopLicense } from './shared';
import type { SellerTemplate } from './types';

export const pharmacyTemplate: SellerTemplate = {
  icon: 'storefront',
  label: ['Pharmacy', 'फार्मेसी'],
  keywords: [
    'pharmacy',
    'medical',
    'medical store',
    'medics',
    'medic',
    'medicine',
    'medicines',
    'chemist',
    'drugstore',
    'dawa',
    'dawai',
    'फार्मेसी',
    'मेडिकल',
    'दवा',
    'दवाई',
    'केमिस्ट',
  ],
  sellsServices: false,
  hasStock: true,
  hasAppointments: false,
  starter: [],
  // Medicine sellers MUST provide a Drug License number to verify (shown publicly on their store).
  verificationDocs: [
    docDrugLicense(true),
    docPharmacistReg,
    docPan(true),
    docIdProof(true),
    docGst(false),
    docBankProof,
    docAddressProof,
    docShopLicense(false),
  ],
};

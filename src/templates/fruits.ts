import { docAddressProof, docBankProof, docFssai, docGst, docIdProof, docPan, docShopLicense } from './shared';
import type { SellerTemplate } from './types';

export const fruitsTemplate: SellerTemplate = {
  icon: 'basket',
  label: ['Fruits & Veg', 'फल और सब्ज़ी'],
  keywords: ['fruit', 'vegetable', 'veg', 'फल', 'सब्ज़ी'],
  sellsServices: false,
  hasStock: true,
  hasAppointments: false,
  starter: [
    { name: ['Apple', 'सेब'], price: 120 },
    { name: ['Mango', 'आम'], price: 100 },
    { name: ['Tomato (1 kg)', 'टमाटर (1 किलो)'], price: 40 },
  ],
  verificationDocs: [
    docFssai(false),
    docIdProof(true),
    docPan(false),
    docGst(false),
    docShopLicense(false),
    docBankProof,
    docAddressProof,
  ],
};

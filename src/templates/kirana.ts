import { docAddressProof, docBankProof, docFssai, docGst, docIdProof, docPan, docShopLicense } from './shared';
import type { SellerTemplate } from './types';

export const kiranaTemplate: SellerTemplate = {
  icon: 'basket',
  label: ['Kirana / Grocery', 'किराना / किराना सामान'],
  keywords: ['kirana', 'grocery', 'general store', 'ration', 'किराना', 'राशन'],
  sellsServices: false,
  hasStock: true,
  hasAppointments: false,
  starter: [
    { name: ['Rice (1 kg)', 'चावल (1 किलो)'], price: 60 },
    { name: ['Wheat flour (1 kg)', 'आटा (1 किलो)'], price: 45 },
    { name: ['Sugar (1 kg)', 'चीनी (1 किलो)'], price: 48 },
  ],
  verificationDocs: [
    docFssai(true),
    docPan(true),
    docIdProof(true),
    docGst(false),
    docShopLicense(false),
    docBankProof,
    docAddressProof,
  ],
};

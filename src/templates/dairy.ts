import { docAddressProof, docBankProof, docFssai, docGst, docIdProof, docPan, docShopLicense } from './shared';
import type { SellerTemplate } from './types';

export const dairyTemplate: SellerTemplate = {
  icon: 'basket',
  label: ['Dairy / Milk', 'डेयरी / दूध'],
  keywords: ['dairy', 'milk', 'डेयरी', 'दूध'],
  sellsServices: false,
  hasStock: true,
  hasAppointments: false,
  starter: [
    { name: ['Milk (1 L)', 'दूध (1 लीटर)'], price: 60 },
    { name: ['Curd (500 g)', 'दही (500 ग्राम)'], price: 35 },
    { name: ['Butter (100 g)', 'मक्खन (100 ग्राम)'], price: 60 },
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

import { docAddressProof, docBankProof, docGst, docIdProof, docPan, docShopLicense } from './shared';
import type { SellerTemplate } from './types';

export const repairTemplate: SellerTemplate = {
  icon: 'construct',
  label: ['Repair & Tech', 'मरम्मत और टेक'],
  keywords: ['repair', 'tech', 'mobile', 'computer', 'मरम्मत', 'मोबाइल'],
  sellsServices: true,
  hasStock: false,
  hasAppointments: true,
  starter: [
    { name: ['Device check', 'डिवाइस जाँच'], price: 100 },
    { name: ['Repair visit', 'मरम्मत विज़िट'], price: 300 },
  ],
  verificationDocs: [
    docIdProof(true),
    docShopLicense(false),
    docGst(false),
    docPan(false),
    docBankProof,
    docAddressProof,
  ],
};

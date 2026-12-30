import { docAddressProof, docBankProof, docGst, docIdProof, docPan, docShopLicense } from './shared';
import type { SellerTemplate } from './types';

export const otherServiceTemplate: SellerTemplate = {
  icon: 'storefront',
  label: ['Other service', 'अन्य सेवा'],
  keywords: [],
  sellsServices: true,
  hasStock: false,
  hasAppointments: true,
  starter: [],
  verificationDocs: [
    docIdProof(true),
    docPan(false),
    docGst(false),
    docShopLicense(false),
    docBankProof,
    docAddressProof,
  ],
};

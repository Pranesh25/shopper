import { docAddressProof, docBankProof, docGst, docIdProof, docPan, docShopLicense } from './shared';
import type { SellerTemplate } from './types';

export const generalTemplate: SellerTemplate = {
  icon: 'storefront',
  label: ['Other shop', 'अन्य दुकान'],
  keywords: [],
  sellsServices: false,
  hasStock: true,
  hasAppointments: false,
  starter: [],
  verificationDocs: [
    docPan(true),
    docIdProof(true),
    docGst(true),
    docShopLicense(false),
    docBankProof,
    docAddressProof,
  ],
};

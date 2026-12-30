import { docAddressProof, docBankProof, docGst, docIdProof, docPan, docShopLicense } from './shared';
import type { SellerTemplate } from './types';

export const spaTemplate: SellerTemplate = {
  icon: 'cut',
  label: ['Spa & Massage', 'स्पा और मसाज'],
  keywords: ['spa', 'massage', 'मसाज', 'स्पा'],
  sellsServices: true,
  hasStock: false,
  hasAppointments: true,
  starter: [
    { name: ['Full Body Massage', 'फुल बॉडी मसाज'], price: 800 },
    { name: ['Facial', 'फेशियल'], price: 500 },
    { name: ['Head massage', 'सिर की मालिश'], price: 150 },
  ],
  verificationDocs: [
    docIdProof(true),
    docShopLicense(true),
    docPan(false),
    docGst(false),
    docBankProof,
    docAddressProof,
  ],
};
